/** Focused ending13 route checks (no browser, no long run).
 *
 * Exercises the real pure pieces of `tests/headless/fresh-ending13-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 261-step ending13 -> kind-3 gameover-terminal campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract (real behavior, never source-string checks):
 * - `runFreshEnding13` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once.
 * - step selection: 261 frozen steps n=1..210,212..262 (n=211 folded into the
 *   n=210 stair transition); to-select openers carry the answer identity
 *   with pick null while the thirteen answers carry the exact picks
 *   (including the M18 press answer chained into the M17 follow select and
 *   the M26 lead pick).
 * - exact title `엔딩13 [추락]`: recorded + deduped; wrong titles and
 *   plain `엔딩13` substrings reject.
 * - native canvas terminal for kind 3 / map31 with the exact pending
 *   gameover3 receipt contract.
 * - profile bank transition [2,0,0] -> [2,32,0] (byte-1 mask 32 new,
 *   ending-1 retained); wrong-bit/preloaded cases fail; the actual final
 *   evidence object proves ending 13 through the unchanged maintained
 *   `validateEndingEvidence` policy while a wrong end bit and a wrong
 *   readback both reject.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   stubbed route functions with the private prefix sentinel.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ENDING13_BIT_MASK,
  ENDING13_CHAIN_TIMEOUT_MS,
  ENDING13_CHOICE_SITES,
  ENDING13_CLICK_MARGIN,
  ENDING13_GAMEOVER_KIND,
  ENDING13_PROFILE_AFTER,
  ENDING13_PROFILE_BEFORE,
  ENDING13_PROFILE_ENDINGS,
  ENDING13_PROFILE_OPTIONS,
  ENDING13_STORE_PATH,
  ENDING13_TERMINAL_MAP,
  ENDING13_TEXT,
  buildEnding13Evidence,
  ending13ChoiceSite,
  ending13NativeOf,
  isEnding13ChoiceBody,
  isEnding13Clickable,
  isEnding13Interior,
  isEnding13OptionsPreserved,
  isEnding13ProfileEnvelope,
  isEnding13ProfileTransition,
  isEnding13ReceiptCurrent,
  isEnding13TerminalInventory,
  isEnding13TerminalReady,
  noteEnding13Sighting,
  runFreshEnding13,
  selectEnding13Steps,
} from './headless/fresh-ending13-route.mjs';
import {
  ENDING13_NEW_STEPS,
  ENDING13_PREFIX_ACTIONS,
  ENDING13_TERMINAL,
} from './headless/fresh-ending13-data.mjs';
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
    mapId: 31,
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
    mapId: 31,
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
    mapId: 31,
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
    { step: 'fresh-ending13-auto-newcycle', t: t0 },
    ...ENDING13_CHOICE_SITES.map((s, i) => ({ step: `fresh-ending13-choice-${s.key}`, t: t0 + i + 1 })),
    { step: 'fresh-ending13-terminal-gameover3-ending13', t: t0 + 100 },
  ];
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding13(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding13(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding13(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding13(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding13(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding13(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 261 frozen steps 1..210,212..262 with exact answer identities', () => {
  assert.equal(ENDING13_PREFIX_ACTIONS, 155, '155-action ending-1 prefix');
  const selected = selectEnding13Steps();
  assert.equal(selected.length, 261, 'new second-cycle actions');
  assert.deepEqual(
    selected.map((s) => s.n),
    [...Array.from({ length: 210 }, (_, i) => 1 + i), ...Array.from({ length: 51 }, (_, i) => 212 + i)],
    'n=1..210,212..262 (n=211 folded into the stair transition)',
  );
  assert.ok(selected.every((s) => Object.isFrozen(s)), 'every step frozen');
  assert.equal(ENDING13_NEW_STEPS.length, 261);
  const byN = (n) => ENDING13_NEW_STEPS.find((s) => s.n === n);
  assert.equal(byN(211), undefined, 'n=211 edge removed as redundant');
  assert.equal(byN(210).after, 27, 'n=210 stair click lands on map 27');
  assert.deepEqual([...byN(210).expInv], [42, 52], 'n=210 consumes item 41');
  assert.deepEqual([...byN(210).expUse], [-1, -1, -1], 'n=210 clears useData');
  // To-select openers carry the answer identity with pick null (the answer
  // is the immediately following route step); the n114 answer keeps pick 0.
  for (const n of [3, 29, 37, 53, 80, 84, 97, 99, 113, 156, 171, 173]) {
    assert.equal(byN(n).wait, 'select', `step ${n} waits on select`);
    assert.equal(byN(n).select.pick, null, `step ${n} opener carries pick null`);
  }
  assert.equal(byN(3).select.body, byN(4).select.body, 'opener n3 copies the n4 answer body');
  assert.deepEqual([...byN(3).select.labels], [...byN(4).select.labels], 'opener n3 copies the n4 answer labels');
  assert.equal(byN(113).select.body, byN(114).select.body, 'opener n113 copies the n114 answer body');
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
  assert.deepEqual(byN(262).pend, { type: 'gameover', id: 3 }, 'terminal inspect carries the GO3 pending oracle');
  assert.equal(byN(262).wait, 'gameover', 'terminal inspect waits on gameover');
  assert.deepEqual([...byN(262).expUse], [53, 1, 0], 'terminal inspect arms item 53 in slot 1');
  assert.deepEqual([...byN(262).expInv], [42, 53, 39, 50], 'terminal inventory');
  assert.equal(isEnding13ChoiceBody({ bodyTextId: 64 }, 64), true);
  assert.equal(isEnding13ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  assert.equal(isEnding13ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(ENDING13_CHOICE_SITES.length, 13, 'thirteen answered choices');
  for (const site of ENDING13_CHOICE_SITES) {
    assert.deepEqual(ending13ChoiceSite(site.n), site, `site lookup for step ${site.n}`);
  }
  assert.equal(ending13ChoiceSite(3), null, 'to-select inspect has no site');
  assert.equal(ending13ChoiceSite(262), null, 'terminal inspect has no site');
  assert.equal(ending13ChoiceSite(999), null, 'unknown step has no site');
});

test('transfer rows map to the exact recipient profiles', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  const byN = (n) => ENDING13_NEW_STEPS.find((s) => s.n === n);
  assert.deepEqual([byN(6).action.transfer.item, byN(6).action.transfer.row], [0, 0]);
  assert.deepEqual(byN(6).expUse, [0, 0, 1]);
  assert.deepEqual(byN(25).expUse, [11, 1, 2]);
  assert.equal(byN(37).action.transferRow, 20, 'inline row-20 transfer before the body-57 select');
  assert.equal(byN(129).action.transferRow, 14, 'inline row-14 transfer on the map-19 leg');
  assert.equal(byN(210).action.transferRow, 24, 'folded n=210 keeps the row-24 transfer arm');
  // Approved ROP1-B223 (S02-V02): the former n=232 transferred item use on the
  // map-20 open door walked through via the original bug (no COND 6 branch).
  // The corrected port answers a held item with the room's wrong-item line, so
  // the route now walks through the open door with the foot cursor (plain
  // inspect); the row-24 transfer is still covered by n=210.
  assert.equal(byN(232).action.use, undefined, 'n=232 no longer arms an item on the open door');
  assert.equal(byN(232).action.transferRow, undefined, 'n=232 is a plain foot-cursor inspect');
});

test('terminal identity: M31 GO3 op54[13] with the exact bank transition', () => {
  assert.equal(ENDING13_TEXT, '엔딩13 [추락]');
  assert.equal(ENDING13_TERMINAL_MAP, 31);
  assert.equal(ENDING13_GAMEOVER_KIND, 3);
  assert.deepEqual(
    { mapId: ENDING13_TERMINAL.mapId, gameoverKind: ENDING13_TERMINAL.gameoverKind, opcode54Operand: ENDING13_TERMINAL.opcode54Operand },
    { mapId: 31, gameoverKind: 3, opcode54Operand: 13 },
  );
  assert.ok(String(ENDING13_TERMINAL.endingText).includes(ENDING13_TEXT), 'model terminal text carries the exact title');
  assert.deepEqual([...ENDING13_PROFILE_BEFORE], [2, 0, 0]);
  assert.deepEqual([...ENDING13_PROFILE_AFTER], [2, 32, 0]);
  assert.equal(ENDING13_BIT_MASK, 32);
  assert.equal(ENDING13_STORE_PATH, 'endings.1');
  assert.equal(isEnding13TerminalInventory([42, 53, 39, 50]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [42, 53, 39, 50, 12]],
    ['missing item', [42, 53, 39]],
    ['wrong item', [42, 53, 39, 51]],
    ['wrong order', [53, 42, 39, 50]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding13TerminalInventory(types), false, name);
  }
  assert.equal(isEnding13ProfileTransition([2, 0, 0], [2, 32, 0]), true, 'only bit 13 newly set');
  assert.equal(isEnding13ProfileTransition([2, 32, 0], [2, 32, 0]), false, 'preloaded bit rejects');
  assert.equal(isEnding13ProfileTransition([2, 0, 0], [3, 32, 0]), false, 'wrong extra bit rejects');
  assert.equal(isEnding13ProfileTransition([2, 0, 0], [2, 0, 0]), false, 'unset bit rejects');
});

test('exact title recorded + deduped; wrong titles reject', () => {
  const seen = [];
  const key = noteEnding13Sighting(seen, 'prefix }엔딩13 [추락]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding13Sighting(seen, 'prefix }엔딩13 [추락]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [종극]'],
    ['ending16 text', '엔딩16 [눈부신 하늘]'],
    ['wrong ending13 title', '엔딩13 [다른 추락]'],
    ['plain substring', '엔딩13 추락'],
    ['bare number', '엔딩13'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding13Sighting([], text), null, name);
  }
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding13ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding13TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding13ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding13ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding13ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding13ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding13ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding13ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding13ReceiptCurrent(paintReceipt(live, { kind: 2, pending: { type: 'gameover', id: 2 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding13ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: ['메뉴로'],
    mapId: 31,
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding13TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding13TerminalReady(terminalUi(live, receipt, { buttons: ['메뉴로'] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding13TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind2Live = liveIdentity({ kind: 2, mapId: 33, pending: { type: 'gameover', id: 2 } });
  const kind2Receipt = paintReceipt(kind2Live, { kind: 2, mapId: 33, pending: { type: 'gameover', id: 2 } });
  assert.equal(
    isEnding13TerminalReady(terminalUi(kind2Live, kind2Receipt, {
      mapId: 33,
      pending: { type: 'gameover', id: 2 },
    })),
    false,
    'wrong GO kind/map never passes the kind-3 consumer',
  );
  assert.equal(isEnding13TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('profile envelope, options preservation, and the byte-1 mask-32 bank transition', () => {
  assert.equal(ENDING13_PROFILE_OPTIONS, 5);
  assert.equal(ENDING13_PROFILE_ENDINGS, 3);
  assert.equal(isEnding13ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding13ProfileEnvelope(fullProfile([2, 32, 0], [5, 0, 0, 3, 0])), true);
  assert.equal(isEnding13ProfileEnvelope({ version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }), false, 'legacy unenveloped tail');
  assert.equal(isEnding13ProfileEnvelope(fullProfile([2, 0])), false, 'truncated endings');
  assert.equal(isEnding13OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding13OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 1]), false, 'altered option');
  const good = (trace, readback, sighting, before, after) => buildEnding13Evidence({
    trace, readback, sighting, beforeEndings: before, afterEndings: after,
  });
  const sighting = `x ${ENDING13_TEXT} y`;
  const entry = good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 32, 0]);
  assert.equal(entry.ending, 13);
  assert.equal(entry.store.path, 'endings.1');
  assert.equal(entry.store.bitMask, 32);
  assert.equal(entry.terminal.boundary, 'gameover-ending13');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 0, 0]), /bank after|only bit 13|bank transition/, 'unset bit rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 32, 0], [2, 32, 0]), /bank before|unset|only bit 13|bank transition/, 'preloaded bit rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 33, 0]), /bank after/, 'wrong bit rejects');
  assert.throws(() => good(validTrace(), 'bogus readback', sighting, [2, 0, 0], [2, 32, 0]), /readback/, 'wrong readback rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, 'no title here', [2, 0, 0], [2, 32, 0]), /sighting/, 'wrong sighting rejects');
  assert.throws(() => good([{ step: 'only-one', t: 1 }], `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 32, 0]), /at least 2 steps|>= 2 steps/, 'short trace rejects');
});

test('camera mapping: world point through the live camera, edge-exact clicks rejected', () => {
  assert.equal(ENDING13_CLICK_MARGIN, 15);
  assert.deepEqual(ending13NativeOf({ camera: { x: 91, y: 0 }, viewport: { origin: { x: 0, y: 0 } } }, { x: 331, y: 122 }), { x: 240, y: 122 });
  assert.equal(isEnding13Interior({ x: 240, y: 122 }), false, 'edge-exact point is not interior');
  assert.equal(isEnding13Interior({ x: 225, y: 200 }), true, 'margin-respecting point is interior');
  assert.equal(isEnding13Interior(null), false, 'missing point rejects');
  assert.equal(isEnding13Clickable({ x: 227.4, y: 244.6 }), true, 'maxscroll map-7 point is clickable');
  assert.equal(isEnding13Clickable({ x: 241, y: 200 }), false, 'outside-canvas point rejects');
  assert.deepEqual(ending13NativeOf({}, { x: 10, y: 20 }), { x: 10, y: 20 });
});

test('registry metadata: chained ending13 case registered with the 3600s budget', () => {
  const c = cases.find((x) => x.id === 'fresh-chain-ending13-native');
  assert.ok(c, 'ending13 chain case registered');
  assert.equal(c.layer, 'browser-live');
  assert.deepEqual([...c.tags].sort(), ['chain', 'ending', 'ending13', 'extended', 'second-cycle'].sort());
  assert.equal(c.timeoutMs, 3_600_000);
  assert.equal(c.timeoutMs, ENDING13_CHAIN_TIMEOUT_MS);
});

test('registry behavior: actual ending13 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending13-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding13', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding13Stub = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 31], endingEvidence: [{ ending: 13 }], marker: 'e13-route' };
  };
  const out = await run(ctx, runFreshEnding13Stub, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [13], 'only ending 13 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 31]);
  assert.deepEqual(out.endingEvidence, [{ ending: 13 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending13-native'), 'case recorded');
});

test('evidence policy: [2,0,0] -> [2,32,0] proves ending 13; wrong bit and wrong readback reject', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending13-auto-newcycle',
    ...ENDING13_CHOICE_SITES.map((s) => `fresh-ending13-choice-${s.key}`),
    'fresh-ending13-terminal-gameover3-ending13',
  ];
  const terminalText = `[{"family": "gameover", "kind": 3, "mapId": 31, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]`;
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
    ending: 13,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real thirteen-choice second-cycle route with six minigames to the gameover-3 terminal of ending13',
      trace: traceSteps.map((step, i) => ({ step, t: i + 1 })),
    },
    terminal: {
      readback,
      boundary: 'gameover-ending13',
    },
    store: { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 32 },
  });
  const details = (readback) => ({
    coverage: { maps: [105, 106, 0, 31], endings: [13], features: ['second-cycle', 'ending13'] },
    mapsSeen: [105, 106, 0, 31],
    endingEvidence: [evidence(readback)],
  });
  assert.equal((32 & 32), 32, 'ending-13 mask 32 newly set in byte 1');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained in byte 0');
  const proven = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 0], [2, 32, 0]));
  assert.deepEqual(proven.proven, [13], 'intermediate [2,0,0] -> [2,32,0] proves ending 13');
  assert.deepEqual(proven.unproven, []);
  const wrongBit = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 0], [2, 1, 0]));
  assert.deepEqual(wrongBit.proven, [], 'unset claimed bit never proves ending 13');
  assert.equal(wrongBit.unproven.length, 1);
  const preloaded = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 32, 0], [2, 32, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const wrongReadback = validateEndingEvidence(details('bogus readback'), observed([2, 0, 0], [2, 32, 0]));
  assert.deepEqual(wrongReadback.proven, [], 'wrong readback never proves');
  assert.equal(wrongReadback.unproven.length, 1);
});
