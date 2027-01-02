// Consolidated unit suite (13 source files): tests/unit/audit/audit-rop3-fast.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import * as cursor from '../../../src/packs/rop3/domain/cursor.js';
import * as __imp_0_contract from '../../../src/packs/rop3/domain/minigames/contract.js';
import * as rules from '../../../src/packs/rop3/domain/minigames/index.js';
import * as touch from '../../../src/packs/rop3/application/minigames/touch.js';
import * as scenario from '../../../src/packs/rop3/domain/scenario.js';
import * as __imp_1_state from '../../../src/packs/rop3/domain/state.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import * as painter from '../../../src/packs/rop3/presentation/render/minigame.js';
import * as sprite from '../../../src/packs/rop3/presentation/render/sprite.js';
import * as layouts from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { recordingContext } from '../../../tools/rop-audit/rop2-primitive-fast-audit.mjs';
import { ANA_ART_PIN, dialRoute, inspectAnaMount, nativeAnaAnswer, nativeAnaContent, nativeAnaKey, nativeAnaVerdict, rawStream, reachableAnaStates, readAnaContract, runAnaAudit, webAnaContent } from '../../../tools/rop-audit/rop3-ana-fast-audit.mjs';
import { classifyPollErrors, clockSnapshot, createClockRouteHost, extractClockRouteHost, readClockRouteContract, readClockRouteRecord, runClockRouteAudit, setupTimedPressRoute } from '../../../tools/rop-audit/rop3-clock-route-fast-audit.mjs';
import { digiView, graspView, nativeDigiCommand, nativeDigiCreate, nativeDigiFrame, nativeDigiKey, nativeDigiStart, nativeGraspCreate, nativeGraspFrame, nativeGraspKey, readDigiGraspContract, runDigiGraspAudit } from '../../../tools/rop-audit/rop3-digi-grasp-fast-audit.mjs';
import { ART_PINS, loadOriginalArt, nativeGraspContent, originalDimensions, packedDimensions, readRenderContract, runRenderAudit } from '../../../tools/rop-audit/rop3-digi-grasp-render-fast-audit.mjs';
import { DIGI_ART_PIN, nativeDigiContent, nativeDigiEchoFrame, nativeDigiEchoKey, readDigiRenderContract, runDigiRenderAudit, webDigiContent } from '../../../tools/rop-audit/rop3-digi-render-fast-audit.mjs';
import { createFrameRenderer, createMountedFrameHost, extractFrameHost, FRAME_RECORDS, nativeFrameFills, readFrameContract, runFrameAudit } from '../../../tools/rop-audit/rop3-frame-fast-audit.mjs';
import { CLOCK_RECORDS, clockState, clockView, createClockSession, nativeChapterOff, nativeClockPoll, nativeROffNoScore, nativeTimePlus, nativeTimerDelta, readGameClockContract, runClockOp, runGameClockAudit, setupClockScene } from '../../../tools/rop-audit/rop3-gameclock-fast-audit.mjs';
import { createRop3MiniHost, extractGaugeHost, findReleaseFinish, nativeGaugeFrame, nativePressKey, readGaugeContract, readRop3HostSources, runGaugeClockAudit } from '../../../tools/rop-audit/rop3-gauge-clock-fast-audit.mjs';
import { decodeBranchTable, gaugeGeometry, nativeGaugeWidth, readReviewedRop3Native, runFastAudit } from '../../../tools/rop-audit/rop3-minigame-fast-audit.mjs';
import { extractPopupTextParser, nativeAlpha255, nativePopupFrame, nativePopupGate, nativePopupText, POP_ART_PIN, POP_TEXT_PINS, popupSwitchBytes, readPopupContract, readPopupText, runPopupAudit, webPopupContent } from '../../../tools/rop-audit/rop3-popup-fast-audit.mjs';
import { liveRRouteTarget, R_ROUTE_RECORDS, R_ROUTE_ROOMS, readRRouteContract, readRRouteRoom, readRRouteScripts, runRClockRouteAudit, setupRReleaseRoute } from '../../../tools/rop-audit/rop3-rclock-route-fast-audit.mjs';
import { createReturnHost, dimensionRenderer, extractReturnHost, readReturnContract, readReturnRecord, readRop3HostLaneSources, RETURN_RECORDS, runReturnAudit, setupOriginalPressRoute } from '../../../tools/rop-audit/rop3-return-fast-audit.mjs';
import { generatedCalendarCodes, imageBox, inspectMiniArtLoader, lightReachableGraph, nativeCalendarImages, nativeExitImage, nativeLightArrows, nativeLightCounterFills, nativeLightImages, nativeLightStep, nativePuzzleImages, nativeRuleImages, readStaticContract, runStaticRenderAudit, solvePuzzleStarts, STATIC_ART_PINS, webStaticContent } from '../../../tools/rop-audit/rop3-static-render-fast-audit.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop-audit-fast-rop3-ana.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-ana", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readAnaContract(readFileSync(ELF)), art = () => loadOriginalArt(ROOT, [ANA_ART_PIN]);
const state = (extra = {}) => ({ slot: 0, code: [0, 1, 2, 3], cursor: 0, armed: 0, cells: Array(10).fill(0), count: 0, popup: 'play', ...extra });

test('Ana contract follows original GOT tables, skips Y padding and derives logical400px DPY45', fixture, () => {
  const c = contract(); assert.deepEqual(c.x, [-38, 14]); assert.deepEqual(c.selX, [-72, 64, -28]);
  assert.deepEqual(c.y, [49, 79, 109, 139, 168, 203]); assert.equal(c.display.dpy, 45); assert.equal(c.cursorBias, 4);
  assert.deepEqual(c.codes, { 13: [2, 4, 6, 9], 14: [7, 6, 2, 5], 15: [2, 5, 4, 7] });
});

test('Ana contract rejects changed native bytes before using an apparent coordinate table', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x79fec] ^= 1;
  assert.throws(() => readAnaContract(bytes), /Unreviewed native binary/);
});

test('Ana mark and cursor original children have reviewed29x24 and16x12 dimensions', fixture, () => {
  const a = art(); assert.deepEqual(a.evidence[0].dimensions, [{ width: 29, height: 24 }, { width: 16, height: 12 }]);
  assert.match(a.evidence[0].png_check, /NOT checked/);
});

test('Original fourth digit rejects equality with the first or second digit, not merely the third', () => {
  const r = rawStream([0, 0, 0, 3]); assert.deepEqual(nativeAnaAnswer(r.rng), [0, 1, 2, 3]); assert.equal(r.calls(), 4);
  const second = rawStream([0, 0, 1, 4]); assert.deepEqual(nativeAnaAnswer(second.rng), [0, 1, 2, 4]); assert.equal(second.calls(), 4);
});

test('Original rejection rescans earlier digits after later collisions and keeps inclusive reroll bounds', () => {
  const values = [0, 1, 2, 1, 0, 3], ranges = []; let at = 0;
  const out = nativeAnaAnswer((lo, hi) => { ranges.push([lo, hi]); return values[at++]; });
  assert.deepEqual(out, [0, 1, 2, 3]); assert.equal(at, 6);
  assert.deepEqual(ranges, [[0, 1], [1, 9], [0, 8], [0, 8], [0, 8], [0, 8]]);
});

test('Original month branch and all forced third-digit arms preserve four distinct digits', () => {
  for (const [raw, answer] of [
    [[0, 0, 3], [0, 1, 2, 3]], [[0, 1, 3], [0, 2, 1, 3]],
    [[1, 0, 3], [1, 0, 2, 3]], [[1, 1, 3], [1, 2, 0, 3]], [[1, 2, 3], [1, 2, 0, 3]],
  ]) assert.deepEqual(nativeAnaAnswer(rawStream(raw).rng), answer);
  assert.throws(() => nativeAnaAnswer(() => 99), /inclusive bounds/);
  assert.throws(() => nativeAnaAnswer((lo) => lo), /budget exhausted/);
  assert.throws(() => rawStream([-1]), /Nonnegative/);
});

test('Ana arrows and numeric aliases share column-major movement, clamps and submit-row arming', () => {
  for (let cursor = 0; cursor < 10; cursor += 1) for (const [key, alias] of [[-1, 50], [-2, 56], [-3, 52], [-4, 54], [-5, 53]]) {
    assert.deepEqual(nativeAnaKey(state({ cursor }), key), nativeAnaKey(state({ cursor }), alias));
  }
  assert.equal(nativeAnaKey(state(), -1).cursor, 0);
  assert.equal(nativeAnaKey(state({ cursor: 9 }), -4).cursor, 9);
  const armed = nativeAnaKey(state({ cursor: 4 }), -2); assert.equal(armed.armed, 1); assert.equal(armed.cursor, 4);
  const up = nativeAnaKey(armed, -1); assert.equal(up.armed, 0); assert.equal(up.cursor, 4);
  assert.equal(nativeAnaKey(armed, -4).cursor, 9);
  assert.deepEqual(nativeAnaKey(state(), -16), state());
});

test('Four selections block a fifth but an existing selection can still be cleared', () => {
  const s = state({ cells: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0], count: 4, cursor: 4 });
  assert.deepEqual(nativeAnaKey(s, -5), s);
  const off = nativeAnaKey({ ...s, cursor: 3 }, -5); assert.equal(off.count, 3); assert.equal(off.cells[3], 0);
  assert.equal(s.count, 4); assert.equal(s.cells[3], 1);
});

test('Equal-code verdict checks membership: duplicate answer can win with three cells, isolating generator responsibility', () => {
  const cells = [1, 1, 0, 0, 0, 0, 0, 0, 0, 1];
  assert.equal(nativeAnaVerdict([0, 1, 2, 3], cells), false);
  assert.equal(nativeAnaVerdict([0, 1, 2, 0], cells), true);
  assert.equal(nativeAnaKey(state({ cursor: 4, armed: 1, cells, count: 3 }), -5).popup, 'failure');
  assert.throws(() => nativeAnaVerdict([10, 1, 2, 3], cells), /verdict domain/);
});

test('Reachability closes exactly on386 legal masks times12 cursor/armed states, without submitting to leave play', () => {
  const states = reachableAnaStates([0, 1, 2, 3]); assert.equal(states.length, 4632);
  assert.equal(new Set(states.map((s) => s.cells.join(''))).size, 386);
  assert.ok(states.every((s) => s.count <= 4 && s.popup === 'play' && (!s.armed || s.cursor % 5 === 4)));
});

test('Native marks use mark X but cursor uses its separate X table and DPY plus true Y', fixture, () => {
  const c = contract(), a = art();
  const s = state({ cells: [1, 0, 0, 0, 0, 0, 0, 0, 0, 1], count: 2 });
  const out = nativeAnaContent(s, c, a.images);
  assert.deepEqual(out.marks, [{ child: 0, x: 82, y: 94, width: 29, height: 24 }, { child: 0, x: 134, y: 213, width: 29, height: 24 }]);
  assert.deepEqual(out.cursor, { child: 1, x: 48, y: 98, width: 16, height: 12 });
  assert.deepEqual(nativeAnaContent({ ...s, cursor: 9 }, c, a.images).cursor, { child: 1, x: 184, y: 217, width: 16, height: 12 });
  assert.deepEqual(nativeAnaContent({ ...s, cursor: 4, armed: 1 }, c, a.images).cursor, { child: 1, x: 92, y: 252, width: 16, height: 12 });
});

test('Oracle rejects count/cell inconsistencies and impossible armed rows instead of validating synthetic garbage', fixture, () => {
  for (const extra of [{ slot: 1 }, { count: 1 }, { cursor: 10 }, { armed: 1 }, { cells: Array(10).fill(1), count: 10 }, { cells: Array(10).fill(2), count: 20 }]) {
    assert.throws(() => nativeAnaKey(state(extra), -1), /reachable Ana state/);
  }
  assert.throws(() => nativeAnaKey(state(), NaN), /Ana play key/);
  const s = Object.freeze(state({ cells: Object.freeze(Array(10).fill(0)) }));
  assert.equal(nativeAnaContent(s, contract(), art().images).marks.length, 0);
});

test('Actual mount inspector fails if origin propagation changes or mount is missing', () => {
  // 2026-10-01 parity port: the native inputs ride on the create ctx and the
  // painter env is the room-image call (move-back-means: env:{backImgIdx}).
  const source = 'function mountRoP3Minigame(){createCtx.backImgIdx=0;createCtx.dpy=45;createCtx.showY=45;createCtx.touch=1;rop3Mini={env:rop3MiniRoomEnv()};}';
  assert.deepEqual(inspectAnaMount(source).environment_keys, ['backImgIdx', 'dpy', 'showY', 'touch']);
  assert.throws(() => inspectAnaMount(source.replace('createCtx.dpy=45;', '')), /environment changed/);
  assert.throws(() => inspectAnaMount('function renamed(){}'), /mount declaration/);
});

test('Painter projection can match native geometry without hardcoding known game defects', fixture, () => {
  const a = art(), c = contract(), s = state(), expected = nativeAnaContent(s, c, a.images);
  const painter = {
    describeRoP3MinigameDraw: () => ({ draws: [] }),
    paintRoP3Minigame: (ctx) => { for (const p of [...expected.marks, expected.cursor]) ctx.drawImage(a.images[ANA_ART_PIN.name][p.child], p.x, p.y); },
  };
  assert.deepEqual(webAnaContent(painter, s, a), expected);
});

test('Automatic short routes reach a result through ordinary movement and one confirmation per selected cell', () => {
  const codes = [[0, 1, 2, 3], [2, 4, 6, 9], [7, 6, 2, 5], [2, 5, 4, 7]];
  const map = { ArrowUp: -1, ArrowDown: -2, ArrowLeft: -3, ArrowRight: -4, Enter: -5 };
  for (const code of codes) {
    let s = state({ code }); for (const key of dialRoute(code)) if (key) s = nativeAnaKey(s, map[key]);
    assert.equal(s.popup, 'success'); assert.equal(s.count, 4);
  }
});

test('Ana audit checks declared finite domains, native-record sites and live host without certifying unsealed parity', fixture, async () => {
  const r = await runAnaAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.deepEqual(r.checks.slice(0, 8).map((c) => c.cases), [4, 11, 5400, 5095200, 18528, 12, 1945440, 1]);
  const frames = r.host_traces.reduce((n, t) => n + t.frames.length, 0);
  assert.deepEqual(r.checks.slice(8).map((c) => c.cases), [frames, frames]); assert.equal(r.cases, 7064596 + 2 * frames);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0)); assert.equal(r.host_traces.length, 4);
  assert.equal(r.script_sites.chunks, 3774); assert.equal(r.script_sites.sites.length, 6); assert.equal(Object.keys(r.host_sha256).length, 14); // + text/env seams, both real v6 delivery helpers and the keydown/keyup owners
  assert.equal(r.diagnostics.excluded_selection_masks_over_four, 638);
  // Deliberately do not pin current game mismatch counts or a bad generated code.
  await assert.rejects(runAnaAudit(ROOT), /fresh process/);
});

test('Ana CLI rejects unknown switches and preserves an existing result file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-ana-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-ana-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-ana-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-clock-route.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-clock-route", async () => {
  const contract = __imp_0_contract;
  const state = __imp_1_state;
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const RECORD = resolve(ROOT, '.analysis/rop3/analysis/records', CLOCK_RECORDS[0].file);
const app = () => readRop3HostLaneSources(ROOT);
const read = (p) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', p)));
const modules = [rules, contract, touch, layouts, sprite, state];
const fixture = { skip: ![ELF, RECORD, ...['manifest.json', 'maps.json', 'shell-records.json', 'linked-text.json', 'sprites.json']
  .map((p) => resolve(ROOT, 'public/assets3', p))].every(existsSync) && 'Original Pack3 clock-route fixtures unavailable' };
async function prepared() {
  const renderer = dimensionRenderer(read('manifest.json'));
  const boot = await createRoP3Boot({ renderer, fetchJson: async (p) => read(p), href: 'http://audit.invalid/' });
  const setup = await setupTimedPressRoute(boot);
  const host = (opts = {}) => createClockRouteHost(extractClockRouteHost(app()), boot, renderer, modules,
    opts.fetchJson ?? (async (p) => read(p)), opts.withoutLayouts ? null : layouts.loadTouchLayouts(read('shell-records.json')), opts);
  return { boot, renderer, setup, host };
}

test('Clock route extracts all eight actual app owners and all five session adapters', () => {
  const h = extractClockRouteHost(app()); assert.equal(Object.keys(h.hashes).length, 15); // + rop3MiniTextFn / rop3MiniRoomEnv native-frame host seams; + minigameBankClock / pauseRoP3Timers (SB-03 audit fix round)
  assert.ok(Object.values(h.hashes).every((v) => /^[a-f0-9]{64}$/.test(v)));
  assert.match(h.source, /async function rop3GameSlice/); assert.match(h.source, /minigameAdvanceClock\(deltaMs\)/);
});

test('Clock route seam extraction rejects missing functions, adapters and duplicate owners', () => {
  const source = app(), mutate = (from, to) => source.map((text) => text.replace(from, to));
  assert.throws(() => extractClockRouteHost(mutate('async function rop3GameSlice(c) {', 'async function unreviewedSlice(c) {')), /Missing clock route seam/);
  assert.throws(() => extractClockRouteHost(mutate('minigameAdvanceClock: (deltaMs) =>', 'unreviewedClock: (deltaMs) =>')), /Missing clock route adapter/);
  assert.throws(() => extractClockRouteHost([...source, 'function differentScope(){function rop3GameSlice(){}}']), /Duplicate clock route seam/);
});

test('Clock route source hashes normalize only CRLF, not logic changes', () => {
  const source = app().map((text) => text.replace(/\r\n/g, '\n')), h = extractClockRouteHost(source);
  assert.deepEqual(h.hashes, extractClockRouteHost(source.map((text) => text.replace(/\n/g, '\r\n'))).hashes);
  assert.notEqual(h.hashes.rop3GameSlice, extractClockRouteHost(source.map((text) => text.replace('async function rop3GameSlice(c) {', 'async function rop3GameSlice(c) { void 1;'))).hashes.rop3GameSlice);
});

test('Clock route native contract also pins player text waits and camera-effect BUSY', fixture, () => {
  const c = readClockRouteContract(readFileSync(ELF)); assert.equal(c.reviewed.length, 25);
  assert.ok(c.reviewed.every((r) => /^[a-f0-9]{64}$/.test(r.sha256)));
});

test('Clock route refuses an altered original effect-wait instruction', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x49fc4] ^= 1;
  assert.throws(() => readClockRouteContract(bytes), /Unreviewed native binary/);
});

test('Scene22 return wait references are from the pinned original record, not app output', fixture, () => {
  const scene = read('maps.json').scenes.find((s) => s.id === 22), bytes = readFileSync(RECORD);
  const r = readClockRouteRecord(bytes, scene);
  assert.deepEqual([r.firstWait.success.textId, r.firstWait.failure.textId], [24, 22]);
  for (const wait of Object.values(r.firstWait)) {
    assert.equal(bytes[wait.recordOffset], 56); assert.equal(bytes[wait.recordOffset + 2], wait.textId);
    assert.equal(wait.text, scene.strings.entries[wait.textId].text);
  }
  const changed = structuredClone(scene); changed.strings.entries[24].text += 'altered';
  assert.throws(() => readClockRouteRecord(bytes, changed), /Staged return dialogue/);
});

function busyPoll() {
  const error = 'dispatchEvent: event busy (wait=screenFx, queued=1)', phase = 'first-room-poll';
  return { dataset: { rop3HostError: error }, observations: [
    { phase, method: 'advanceGameClock', args: [50], error },
    { phase, method: 'dispatchEvent', args: [255, 3], result: true, before: { wait: null }, after: { wait: 'screenFx' } },
    { phase, method: 'dispatchEvent', args: [255, 3], error, before: { wait: 'screenFx', queue: [{ id: 8, pc: 3 }] } },
  ] };
}

test('Poll error classifier accepts a clean control and a fully linked VM double dispatch', () => {
  assert.equal(classifyPollErrors([], {}), 'none');
  const r = busyPoll(); assert.equal(classifyPollErrors(r.observations, r.dataset), 'double-dispatch-busy');
});

test('Poll error classifier rejects missing bindings, orphan errors and unrelated busy states', () => {
  assert.throws(() => classifyPollErrors([], { rop3HostError: 'renderer is not defined' }), /Unreviewed host error/);
  for (const mutate of [
    (r) => { delete r.dataset.rop3HostError; }, (r) => { r.observations.pop(); },
    (r) => { r.observations[2].before.queue[0].id = 9; }, (r) => { r.observations[1].result = false; },
    (r) => { r.observations[2].phase = 'play'; }, (r) => { r.observations[2].args[1] = 7; },
  ]) { const r = busyPoll(); mutate(r); assert.throws(() => classifyPollErrors(r.observations, r.dataset)); }
});

test('Timed Press preparation obtains item45 only after original timeout and explicit gameover confirmation', fixture, async () => {
  const { boot, setup } = await prepared();
  assert.deepEqual(setup.checkpoints[0].inventory, [47]); assert.equal(setup.checkpoints[1].gameover, 5);
  assert.deepEqual(setup.checkpoints[2].inventory, [45, 47]);
  assert.equal(setup.inputs.filter((i) => i.method === 'resolveGameOver').length, 1);
  assert.equal(setup.inputs.filter((i) => i.method === 'inspect').length, 2);
  assert.equal(setup.inputs.filter((i) => i.method === 'confirmItemUseSlot').length, 1);
  assert.deepEqual([boot.session.mapId, boot.session.wait, setup.request.slot], [22, 'minigame', 6]);
  assert.equal(setup.timer.limitMs - setup.timer.elapsedMs, 1500); assert.deepEqual(setup.alarm, [1, 3]);
});

test('Clock snapshots detach clock and queue fields from subsequent VM updates', fixture, async () => {
  const { boot } = await prepared(), s = boot.session;
  s.advanceGameClock(50); // first PLAY render re-anchors the load-paused clocks
  const old = clockSnapshot(s, state.getSwitchEventRop3);
  const saved = structuredClone(old); s.advanceGameClock(50);
  assert.deepEqual(old, saved); assert.notEqual(s.game.timer2.elapsedMs, old.chapter.elapsedMs);
});

test('Actual mount rejects a missing touch-layout bank even when the app clears its own error string', fixture, async () => {
  const { host } = await prepared(); await assert.rejects(host({ withoutLayouts: true }).mount(), /art\/STU/);
});

test('Actual mount rejects a degraded text-bank load', fixture, async () => {
  const { host } = await prepared(); await assert.rejects(host({ fetchJson: async () => ({ format: 'invalid' }) }).mount(), /text-bank/);
});

test('Actual mount renderer failure is an audit failure, not a native game difference', fixture, async () => {
  const { host, renderer } = await prepared(); renderer.loadImage = async () => { throw new Error('test raster loader unavailable'); };
  await assert.rejects(host().mount(), /test raster loader unavailable/);
});

test('Clock route cannot finish an introduction or fabricate a minigame result', fixture, async () => {
  const { host } = await prepared(), h = host(); await h.mount(); await assert.rejects(h.finish());
  assert.equal(h.state().popup, 'intro');
});

test('Passive observer detects even a VM error swallowed by the actual minigame clock adapter', fixture, async () => {
  const { boot, host } = await prepared();
  boot.session.advanceGameClock = () => { throw new Error('test clock owner unavailable'); };
  const h = host(); await h.mount(); h.key('Enter');
  await assert.rejects(h.slice(), /Unexpected VM error: test clock owner unavailable/);
});

test('Integrated route audit earns both outcomes, separates counterfactual controls and never certifies unsealed results', fixture, async () => {
  const r = await runClockRouteAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.cases, 16); assert.equal(r.routes.length, 4); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.checks.find((c) => c.id === 'actual-mini-play-suppression').mismatches, 0);
  assert.equal(r.checks.find((c) => c.id === 'actual-return-uncommanded-answers').mismatches, 0);
  assert.equal(r.checks.find((c) => c.id === 'actual-timeout-first-player-wait').mismatches, 0);
  for (const route of r.routes) {
    assert.equal(route.dataset.rop3MiniOutcome, route.outcome); assert.equal(route.setup.request.slot, 6);
    assert.equal(route.expected_first_player_wait.opcode, 56);
    assert.equal(route.uncommanded.length + route.explicit.length, 2);
    // [P3-C20] the shipping handler no longer drains: uncommanded answers are 0
    // and the counterfactual control equals the shipping host (no suppression).
    assert.equal(route.uncommanded.length, 0, 'no host path answers a player wait');
    assert.equal(route.events.filter((e) => e.type === 'suppressed-return-drain').length, 0, 'the live return never calls runToIdle');
    assert.deepEqual(route.expectedPoll.calls, [[255, 3]]); assert.equal(route.expectedPoll.timeout, false);
    assert.equal(route.afterPoll.wait, 'screenFx');
    assert.deepEqual(route.timeoutPrefix.firstWait, { map: 22, wait: 'dialogue', textId: 35 });
    assert.deepEqual(route.timeoutPrefix.heldBefore, route.timeoutPrefix.heldAfter);
  }
  // Shipping explicit texts equal the controls.
  const explicitTexts = (outcome) => r.routes.filter((x) => x.outcome === outcome).map((x) => x.explicit.map((e) => e.text));
  assert.deepEqual(explicitTexts('success'), [[24, 25], [24, 25]]);
  assert.deepEqual(explicitTexts('failure'), [[22, 23], [22, 23]]);
  assert.deepEqual(r.routes[0].beforePoll, r.routes[2].beforePoll); assert.deepEqual(r.routes[1].beforePoll, r.routes[3].beforePoll);
  assert.match(r.not_checked.join(' '), /not New Game/); assert.match(r.not_checked.join(' '), /no state\/verdict\/clock injection/);
  // Do not require automatic answers, a double dispatch or a host error to persist.
  await assert.rejects(runClockRouteAudit(ROOT), /fresh process/);
});

test('Clock route CLI rejects malformed arguments and preserves existing evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-clock-route-fast-audit.mjs');
  for (const args of [['--unknown'], ['--root']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop3-clock-route-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-clock-route-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-digi-grasp.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-digi-grasp", async () => {
  const artContract = __imp_0_contract;
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readDigiGraspContract(readFileSync(ELF));
const rng = (start = 0) => { let at = start; return (lo, hi) => { assert.equal(lo, 0); assert.equal(hi, 11); return at++ % 12; }; };
const digiState = (c, slot = 4, round = 0) => nativeDigiStart({ ...nativeDigiCreate(slot, c), round: round - 1 }, rng(), c);

function armedGaugeHost() {
  // The real modular host stack arms its own 10 ms pump deadline in start()
  // (MyTimer_setTimer @0x7ea1c); the audited source fingerprint stays modular.
  return extractGaugeHost(readRop3HostSources(ROOT));
}

test('Digi/Grasp native contract resolves target bytes, length bases and all61 key branches', fixture, () => {
  const c = contract();
  assert.deepEqual(c.digiBase, { 4: 3, 5: 5 });
  assert.deepEqual(c.graspTarget, [0, 4, 5, 6, 1, 2, 7, 13, 9, 10, 12, 15, 11, 14, 3, 8]);
  assert.equal(c.graspKeyTargets.length, 61);
  for (const [key, target] of [[-4, 0x7db8c], [-3, 0x7db54], [-2, 0x7db30], [-1, 0x7dad4], [54, 0x7db8c], [52, 0x7db54], [56, 0x7db30], [50, 0x7dad4]]) assert.equal(c.graspKeyTargets[key + 4], target);
});

test('Changed original bytes are rejected before either model is used', fixture, () => {
  const changed = Buffer.from(readFileSync(ELF)); changed[0x7c510] ^= 1;
  assert.throws(() => readDigiGraspContract(changed), /Unreviewed native binary/);
});

test('Native Digi rejects nonadjacent repeats and generates sequentially, not all digits upfront', () => {
  for (const [source, len, expected, calls] of [
    [[0, 1, 0, 2], 3, [0, 1, 2], 4],
    [[0, 0, 1, 2, 3], 4, [0, 1, 2, 3], 5],
    [[0, 1, 2, 2, 1, 0, 3], 4, [0, 1, 2, 3], 7],
  ]) {
    let at = 0;
    const result = nativeDigiCommand((lo, hi) => { assert.equal(lo, 0); assert.equal(hi, 11); return source[at++]; }, len);
    assert.deepEqual(result, expected); assert.equal(at, calls);
  }
});

test('Digi command oracle refuses unsupported lengths, invalid rolls and nonterminating rejection streams', () => {
  for (const len of [0, 2, 8, 3.5]) assert.throws(() => nativeDigiCommand(rng(), len), /length3..7/);
  for (const value of [-1, 12, 0.5, NaN]) assert.throws(() => nativeDigiCommand(() => value, 3), /inclusive0..11/);
  let calls = 0;
  assert.throws(() => nativeDigiCommand(() => { calls += 1; return 0; }, 3), /rejection budget/);
  assert.equal(calls, 1000);
});

test('Digi native intro stays phase-1 until close, with base length and no RNG consumption', fixture, () => {
  const c = contract();
  for (const slot of [4, 5]) {
    const initial = nativeDigiCreate(slot, c);
    assert.equal(initial.phase, -1); assert.equal(initial.round, -1); assert.equal(initial.popup, 'intro');
    assert.equal(initial.len, c.digiBase[slot]); assert.equal(initial.pos, 0);
    const opened = nativeDigiStart(initial, rng(), c);
    assert.equal(opened.phase, 0); assert.equal(opened.tick, 0); assert.equal(opened.round, 0); assert.equal(opened.popup, 'play');
    assert.equal(initial.phase, -1, 'opening does not mutate input state');
  }
});

test('Digi every reviewed round opens input exactly after4+4+5*len render updates', fixture, () => {
  const c = contract();
  for (const slot of [4, 5]) for (let round = 0; round <= 2; round += 1) {
    let s = digiState(c, slot, round); const frames = 8 + 5 * s.len;
    for (let frame = 1; frame <= frames; frame += 1) {
      s = nativeDigiFrame(s, rng(), c);
      assert.equal(s.phase === 3, frame === frames);
    }
    assert.equal(s.playIdx, s.len); assert.equal(s.tick, 0);
  }
});

test('Digi key mapping covers all12 literal digits; play CLR and non-input phases are inert', fixture, () => {
  const c = contract(), base = digiState(c), input = { ...base, phase: 3 };
  for (const [i, char] of [...'123456789*0#'].entries()) {
    const next = nativeDigiKey(input, char.charCodeAt(0));
    assert.equal(next.pos, 1); assert.equal(next.input[0], i); assert.equal(next.last, i);
  }
  for (const key of [-16, -5, -4, -9999, 0, 255]) assert.deepEqual(nativeDigiKey(input, key), input);
  for (const phase of [0, 1, 2]) assert.deepEqual(nativeDigiKey({ ...base, phase }, 49), { ...base, phase });
  assert.equal(input.pos, 0);
});

test('Digi correct nonfinal verdict updates next-round tick in the same frame, final round opens success', fixture, () => {
  const c = contract();
  for (const slot of [4, 5]) for (let round = 0; round <= 2; round += 1) {
    const base = digiState(c, slot, round), s = { ...base, phase: 3, pos: base.len, input: [...base.cmd], last: base.cmd.at(-1) };
    const end = nativeDigiFrame(s, rng(), c);
    if (round === 2) { assert.equal(end.popup, 'success'); assert.equal(end.round, 2); }
    else { assert.equal(end.phase, 0); assert.equal(end.tick, 1); assert.equal(end.round, round + 1); assert.equal(end.len, base.len + 1); assert.equal(end.pos, 0); }
    assert.equal(s.phase, 3); assert.equal(s.round, round);
  }
});

test('Digi every single wrong completed digit fails; partial matching inputs do not judge', fixture, () => {
  const c = contract(), base = digiState(c, 5, 2);
  for (let pos = 0; pos < base.len; pos += 1) {
    const partial = { ...base, phase: 3, pos, input: base.cmd.slice(0, pos), last: pos ? base.cmd[pos - 1] : -9999 };
    assert.equal(nativeDigiFrame(partial, rng(), c).popup, 'play');
    const input = [...base.cmd]; input[pos] = (input[pos] + 1) % 12;
    assert.equal(nativeDigiFrame({ ...base, phase: 3, pos: base.len, input, last: input.at(-1) }, rng(), c).popup, 'failure');
  }
});

test('Digi reference refuses out-of-scope state and distinguishes full input key boundary from frame verdict', fixture, () => {
  const c = contract(), s = digiState(c);
  for (const extras of [{ slot: 10 }, { phase: -1 }, { phase: 4 }, { round: 3 }, { len: 7 }, { tick: 4 }, { pos: 1 }, { popup: 'intro' }, { cmd: [12, 1, 2] }]) assert.throws(() => nativeDigiFrame({ ...s, ...extras }, rng(), c), /Unreviewed Digi/);
  assert.throws(() => nativeDigiKey(s, 1.5), /signed32/);
  const full = { ...s, phase: 3, pos: s.len, input: [...s.cmd], last: -9999 };
  assert.throws(() => nativeDigiKey(full, 49), /Full Digi input key boundary/);
  assert.throws(() => nativeDigiFrame(full, rng(), c), /last-digit latch/);
});

test('Visible projections omit dead playback indices, untyped storage and swapStage-only diagnostics', fixture, () => {
  const s = { ...digiState(contract()), phase: 3 };
  assert.deepEqual(digiView({ ...s, playIdx: 3, tick: 0 }), digiView({ ...s, playIdx: -1, tick: 3, input: [99] }));
  const g = nativeGraspCreate(); assert.deepEqual(graspView(g), graspView({ ...g, swapStage: 1 }));
});

test('Grasp control branches clamp every grid edge and support native numeric aliases', fixture, () => {
  const c = contract();
  for (let cursor = 0; cursor < 16; cursor += 1) for (const [keys, expected] of [
    [[-1, 50], cursor > 3 ? cursor - 4 : cursor], [[-2, 56], cursor <= 11 ? cursor + 4 : cursor],
    [[-3, 52], cursor % 4 ? cursor - 1 : cursor], [[-4, 54], cursor % 4 < 3 ? cursor + 1 : cursor],
  ]) for (const key of keys) assert.equal(nativeGraspKey({ ...nativeGraspCreate(), cursor }, key, c).cursor, expected);
  assert.equal(nativeGraspKey(nativeGraspCreate(), -16, c).done, true);
  assert.equal(nativeGraspKey(nativeGraspCreate(), -16, c).success, false);
});

test('Grasp swaps once, clears selection immediately, then clears next-frame new selection during recovery', fixture, () => {
  const c = contract(), s = { ...nativeGraspCreate(), held: 0, cursor: 1, swapStage: 2 };
  const swapped = nativeGraspFrame(s, c);
  assert.deepEqual(swapped.tiles.slice(0, 3), [1, 0, 2]); assert.equal(swapped.held, -1); assert.equal(swapped.swapStage, 1);
  const selected = nativeGraspKey(swapped, -5, c); assert.equal(selected.held, 1);
  const recovered = nativeGraspFrame(selected, c); assert.equal(recovered.held, -1); assert.equal(recovered.swapStage, 0);
  assert.deepEqual(recovered.tiles, swapped.tiles); assert.equal(s.tiles[0], 0);
});

test('Grasp identity/target and same-cell swaps use exact target equality, with unsupported contexts rejected', fixture, () => {
  const c = contract();
  for (const [tiles, expected] of [[nativeGraspCreate().tiles, 'play'], [c.graspTarget, 'success']]) {
    const s = { ...nativeGraspCreate(), tiles, held: 7, cursor: 7, swapStage: 2 };
    assert.equal(nativeGraspFrame(s, c).popup, expected);
    assert.deepEqual(nativeGraspFrame(s, c).tiles, tiles);
  }
  for (const extras of [{ cursor: 16 }, { held: -2 }, { swapStage: 2 }, { tiles: Array(16).fill(0) }, { popup: 'success' }]) assert.throws(() => nativeGraspFrame({ ...nativeGraspCreate(), ...extras }, c), /Unreviewed Grasp/);
});

// 2026-10-01 parity port (move-back-means): keyup is MiniGame_KeyReleased
// @0x78ce8 for EVERY slot (it clears _iKeyCode/_lMouseCTime), and a key is
// latched by KeyPressed @0x7d720 and consumed by the next frame's KeyProc.
test('Shared actual-host harness does not auto-select no-intro Grasp; a latched key acts on the next frame', async () => {
  const host = armedGaugeHost();
  const live = createRop3MiniHost(host, rules, painter, artContract);
  live.start(10); assert.equal(live.state().held, -1);
  live.key('Enter', true); assert.equal(live.state().held, -1);
  live.key('Enter'); assert.equal(live.state().held, -1, 'latched only'); await live.pump(150);
  assert.equal(live.state().held, 0, 'the frame KeyProc took the OK (0x7db28)');
  assert.ok(live.plan().draws.some((d) => d.k === 'rect' && d.w === 0x1e), 'Grasp_drawCursor @0x78ffc outer rect');
  live.start(4, { ctx: { rng: rng() }, closeIntro: false });
  assert.equal(live.state().popup, 'intro'); await live.pump(200); live.paint(); assert.ok(live.plan().draws.some((d) => d.k === 'textOutline'));
  assert.ok(live.images().some((d) => d.src === 'i/MGR_MINI_POP'));
  live.key('Enter', true); assert.equal(live.state().popup, 'intro');
});

test('Shared actual-host harness executes real visibility and pause gates on DOWN and UP', async () => {
  const live = createRop3MiniHost(armedGaugeHost(), rules, painter, artContract);
  let now = 100;
  for (const blocked of [{ hidden: true }, { paused: true }]) {
    live.inputState(); live.start(10);
    live.inputState(blocked); live.key('Enter'); live.key('Enter', true);
    live.inputState(); await live.pump(now += 50);
    assert.equal(live.state().held, -1, 'blocked DOWN cannot become a later pickup');
  }
  for (const blocked of [{ hidden: true }, { paused: true }]) {
    live.inputState(); live.start(10); live.key('Enter');
    live.inputState(blocked); live.key('Enter', true);
    live.inputState(); await live.pump(now += 50);
    assert.equal(live.state().held, 0, `blocked UP cannot erase a visible latched key (${JSON.stringify(blocked)})`);
  }
});

test('Digi/Grasp audit covers declared finite domains, separates diagnostics and refuses unsealed certification', fixture, async () => {
  const r = await runDigiGraspAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.tools_unchanged, true); assert.equal(r.source_before, null);
  assert.deepEqual(r.checks.map((row) => row.cases), [8640, 13200, 6768, 1, 220000, 149600, 31232, 2, 2, 2, 1]);
  assert.equal(r.cases, 429448); assert.equal(r.mismatches, r.checks.reduce((n, row) => n + row.mismatches, 0));
  assert.equal(r.host_traces.length, 7); assert.equal(Object.keys(r.host_sha256).length, 14); // includes text/env seams, both real v6 delivery helpers and the keydown/keyup owners
  assert.ok(r.diagnostics.grasp_stage_only_differences <= r.diagnostics.grasp_stage_differences);
  assert.equal(r.diagnostics.grasp_unreachable_recovery_contexts_excluded, 70400);
  assert.equal(r.script_census.chunks, 3774);
  assert.deepEqual(r.script_census.sites.map((s) => [s.scene, s.chunk, s.slot]), [[41, 27, 4], [63, 24, 10], [63, 25, 10]]);
  assert.ok(r.not_checked.some((s) => s.includes('pos==len')));
  // Do not pin current game defects as required test outcomes. A later game
  // repair may reduce mismatch counts without weakening these audit domains.
  await assert.rejects(runDigiGraspAudit(ROOT), /fresh process/);
});

test('Digi/Grasp CLI rejects unknown options and cannot overwrite prior audit evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-digi-grasp-fast-audit.mjs');
  const unknown = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(unknown.status, 2); assert.match(unknown.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-digi-grasp-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-digi-grasp-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-digi-render.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-digi-render", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readDigiRenderContract(readFileSync(ELF));
const rulesContract = () => readDigiGraspContract(readFileSync(ELF));
const art = () => loadOriginalArt(ROOT, [DIGI_ART_PIN]);
const state = (extras = {}) => ({ slot: 4, round: 0, len: 3, cmd: [0, 1, 2], input: [], pos: 0,
  phase: 0, tick: 0, playIdx: 0, last: -9999, echoCounter: -1, popup: 'play', ...extras });
const content = (s) => nativeDigiContent(s, contract(), art().images);

test('Digi render contract reads original signed XY tables including the separate upper indicator row', fixture, () => {
  const c = contract(); assert.deepEqual(c.x, [-61, -20, 20, -40]); assert.deepEqual(c.y, [-78, -39, 1, 39, -91]);
  assert.deepEqual(c.inset, [10, 11]); assert.equal(c.size, 19); assert.equal(c.litColor, 0xfff5b0);
  assert.equal(c.darkColor, 0); assert.equal(c.cellMode, 4); assert.equal(c.indicatorMode, 2);
});

test('Digi rendering fails closed on an unreviewed native instruction byte', fixture, () => {
  const changed = Buffer.from(readFileSync(ELF)); changed[0x7c67c] ^= 1;
  assert.throws(() => readDigiRenderContract(changed), /Unreviewed native binary/);
});

test('Shared original-art loader checks Digi grouped EOF/hash and PNG dimensions with no pixel claim', fixture, () => {
  const a = art(); assert.deepEqual(a.evidence[0].dimensions, [{ width: 40, height: 43 }, { width: 76, height: 12 }]);
  assert.match(a.evidence[0].png_check, /NOT checked/);
  assert.throws(() => loadOriginalArt(ROOT, [{ ...DIGI_ART_PIN, sha256: '0'.repeat(64) }]), /Unreviewed original art/);
});

test('Phase0 lights all12 insets pale yellow, then draws12 cell faces; phase1 has black insets and no faces', fixture, () => {
  const a = content(state()), b = content(state({ phase: 1 }));
  assert.equal(a.fills.length, 12); assert.equal(a.cells.length, 12); assert.equal(a.indicator.length, 0);
  assert.deepEqual(a.fills[0], { x: 69, y: 133, w: 19, h: 19, color: '#fff5b0' });
  assert.deepEqual(a.fills[11], { x: 150, y: 250, w: 19, h: 19, color: '#fff5b0' });
  assert.deepEqual(a.order, [...Array(12).fill('fill'), ...Array(12).fill('cell')]);
  assert.ok(b.fills.every((f) => f.color === '#000000')); assert.equal(b.cells.length, 0);
  assert.deepEqual(b.fills.map(({ color: _c, ...v }) => v), a.fills.map(({ color: _c, ...v }) => v));
});

test('Phase2 uses precisely one selected command cell for all12 digits and each playback position', fixture, () => {
  const c = contract(), a = art();
  for (let rotation = 0; rotation < 12; rotation += 1) for (let playIdx = 0; playIdx < 3; playIdx += 1) {
    const s = state({ phase: 2, playIdx, cmd: [rotation, (rotation + 1) % 12, (rotation + 2) % 12] });
    const out = nativeDigiContent(s, c, a.images), d = s.cmd[playIdx];
    assert.equal(out.fills.length, 1); assert.equal(out.cells.length, 1);
    assert.equal(out.cells[0].x, 120 + c.x[d % 3]); assert.equal(out.cells[0].y, 200 + c.y[Math.floor(d / 3)]);
    assert.equal(out.fills[0].x, out.cells[0].x + 10); assert.equal(out.fills[0].y, out.cells[0].y + 11);
    assert.deepEqual(out.effectModes, { cell: [4], indicator: [] });
  }
});

test('Untyped input phase draws only the76x12 indicator at80,109, not the digit row at80,161', fixture, () => {
  const out = content(state({ phase: 3 })); assert.deepEqual(out.fills, []); assert.deepEqual(out.cells, []);
  assert.deepEqual(out.indicator, [{ child: 1, x: 80, y: 109, width: 76, height: 12 }]);
  assert.deepEqual(out.effectModes, { cell: [], indicator: [2] });
});

test('An accepted key blanks echo for one frame; subsequent frame draws only the latest cell behind/after the indicator', fixture, () => {
  const s = state({ phase: 3 }), pressed = nativeDigiEchoKey(s, '5'.charCodeAt(0));
  assert.equal(s.pos, 0); assert.equal(pressed.last, 4); assert.equal(pressed.echoCounter, -1);
  assert.equal(content(pressed).fills.length, 0); assert.equal(content(pressed).cells.length, 0);
  const next = nativeDigiEchoFrame(pressed, () => 0, rulesContract()), shown = content(next);
  assert.equal(next.echoCounter, 0); assert.deepEqual(shown.order, ['fill', 'indicator', 'cell']);
  assert.deepEqual(shown.cells, [{ child: 0, x: 100, y: 161, width: 40, height: 43 }]);
  assert.deepEqual(shown.fills, [{ x: 110, y: 172, w: 19, h: 19, color: '#fff5b0' }]);
});

test('Counter0..99 never hides the echoed digit and99 wraps to0 without a blank frame', fixture, () => {
  const c = contract(), a = art(), base = state({ phase: 3, pos: 1, input: [11], last: 11, echoCounter: 0 });
  const first = nativeDigiContent(base, c, a.images);
  for (let echoCounter = 0; echoCounter < 100; echoCounter += 1) assert.deepEqual(nativeDigiContent({ ...base, echoCounter }, c, a.images), first);
  const next = nativeDigiEchoFrame({ ...base, echoCounter: 99 }, () => 0, rulesContract());
  assert.equal(next.echoCounter, 0); assert.deepEqual(nativeDigiContent(next, c, a.images), first);
});

test('Ignored keys preserve feedback and a second key replaces, rather than accumulates, the cell echo', fixture, () => {
  const base = state({ phase: 3, pos: 1, input: [4], last: 4, echoCounter: 12 });
  assert.deepEqual(nativeDigiEchoKey(base, -5), base);
  const next = nativeDigiEchoKey(base, 35); assert.equal(next.last, 11); assert.equal(next.echoCounter, -1);
  const out = content(nativeDigiEchoFrame(next, () => 0, rulesContract()));
  assert.equal(out.cells.length, 1); assert.equal(out.cells[0].x, 140); assert.equal(out.cells[0].y, 239);
});

test('Original display ignores older typed digits and stale untyped backing bytes', fixture, () => {
  const a = state({ slot: 5, len: 5, cmd: [0, 1, 2, 3, 4], phase: 3, pos: 3, input: [0, 1, 2], last: 2, echoCounter: 20 });
  assert.deepEqual(content(a), content({ ...a, input: [11, 11, 2, 10, 7] }));
});

test('The final accepted digit is blank before its verdict; next-round state resets echo counter', fixture, () => {
  const c = rulesContract(); let roll = 0;
  const full = state({ phase: 3, pos: 3, input: [0, 1, 2], last: 2 });
  assert.deepEqual(content(full).cells, []);
  const next = nativeDigiEchoFrame(full, () => roll++ % 12, c);
  assert.equal(next.round, 1); assert.equal(next.echoCounter, -1); assert.equal(next.last, -9999); assert.equal(next.tick, 1);
});

test('The last playback frame updates to input without incrementing its echo counter yet', fixture, () => {
  const c = rulesContract(), s = state({ phase: 2, tick: 4, playIdx: 2 });
  const next = nativeDigiEchoFrame(s, () => 0, c); assert.equal(next.phase, 3); assert.equal(next.echoCounter, -1);
  assert.equal(nativeDigiEchoFrame(next, () => 0, c).echoCounter, 0);
});

test('Content projection supports integer origins without mutating source state', fixture, () => {
  const s = Object.freeze(state({ phase: 2, cmd: Object.freeze([0, 1, 2]), input: Object.freeze([]) }));
  const c = contract(), a = art(), out = nativeDigiContent(s, c, a.images, { ox: 100, oy: 180 });
  assert.equal(out.cells[0].x, 39); assert.equal(out.cells[0].y, 102);
  assert.throws(() => nativeDigiContent(s, c, a.images, { ox: 0.5, oy: 0 }), /Integer origin/);
});

test('Render reference rejects unreachable echoes, bad playback indexes, duplicate commands and unknown phases', fixture, () => {
  const c = contract(), a = art();
  for (const extra of [{ slot: 6 }, { phase: 4 }, { cmd: [0, 0, 1] }, { echoCounter: 100 }, { phase: 2, playIdx: 3 },
    { phase: 3, pos: 1, input: [0], last: 1 }, { phase: 3, pos: 3, input: [0, 1, 2], last: 2, echoCounter: 0 }, { pos: 1, input: [0], last: 0 }]) {
    assert.throws(() => nativeDigiContent(state(extra), c, a.images), /Reviewed Digi rendering/);
  }
  assert.deepEqual(nativeDigiContent(nativeDigiCreate(4, rulesContract()), c, a.images).order, []);
  let roll = 0; const fresh = nativeDigiStart(nativeDigiCreate(4, rulesContract()), () => roll++ % 12, rulesContract());
  assert.equal(content({ ...fresh, echoCounter: -1 }).cells.length, 12);
});

test('Painter projection accepts a geometry-correct alternative, keeping mode arguments as a separate diagnostic', fixture, () => {
  const a = art(), s = state({ phase: 3, pos: 1, input: [5], last: 5, echoCounter: 0 }), expected = content(s);
  const stub = {
    describeRoP3MinigameDraw: () => ({ draws: [] }),
    paintRoP3Minigame(ctx) {
      for (const f of expected.fills) { ctx.fillStyle = f.color; ctx.fillRect(f.x, f.y, f.w, f.h); }
      for (const i of [...expected.indicator, ...expected.cells]) ctx.drawImage(a.images[DIGI_ART_PIN.name][i.child], i.x, i.y);
    },
  };
  const actual = webDigiContent(stub, s, a);
  assert.deepEqual({ ...actual, effectModes: expected.effectModes }, expected);
  assert.deepEqual(actual.effectModes, { cell: [0], indicator: [0] });
  stub.paintRoP3Minigame = (ctx) => { ctx.globalCompositeOperation = 'screen'; ctx.drawImage(a.images[DIGI_ART_PIN.name][0], 0, 0); };
  assert.throws(() => webDigiContent(stub, s, a), /compositing requires review/);
});

test('Fast rendering audit covers finite components and24 actual-host sequences but cannot certify unsealed results', fixture, async () => {
  const r = await runDigiRenderAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.deepEqual(r.checks.map((c) => c.cases), [2, 48, 1800, 29766, 3336]); assert.equal(r.cases, 34952);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0)); assert.equal(r.effect_mode_diagnostic.cases, r.cases);
  assert.equal(r.host_traces.length, 2); assert.equal(r.host_traces[0].frames.length, 15); assert.equal(Object.keys(r.host_sha256).length, 14); // includes text/env seams, both real v6 delivery helpers and the keydown/keyup owners
  assert.ok(r.not_checked.some((s) => s.includes('EXCLUDED from mismatch totals')));
  // No known web bug is required to remain unfixed for this test to pass.
  await assert.rejects(runDigiRenderAudit(ROOT), /fresh process/);
});

test('Digi rendering CLI rejects unknown arguments and never overwrites previous evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-digi-render-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-digi-render-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-digi-render-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-frame.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-frame", async () => {
  const contract = __imp_0_contract;
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const read = (p) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', p)));
const app = () => readRop3HostLaneSources(ROOT);
const fixture = { skip: ![ELF, ...[RETURN_RECORDS[0], ...FRAME_RECORDS].map((p) => resolve(ROOT, '.analysis/rop3/analysis/records', p.file)),
  ...['manifest.json', 'maps.json', 'shell-records.json', 'linked-text.json', 'sprites.json'].map((p) => resolve(ROOT, 'public/assets3', p))].every(existsSync) && 'Original Pack3 common-frame fixtures unavailable' };

test('Common frame reference pins BOTH native dim calls and callee stack argument domains', fixture, () => {
  const c = readFrameContract(readFileSync(ELF)); assert.equal(c.dimPercent, 60); assert.equal(c.dimByte, 153);
  assert.equal(c.lcd, 0xbc1d4); assert.equal(c.widthOffset, 0x4c); assert.equal(c.heightOffset, 0x4e);
  assert.equal(c.reviewed.length, 5); assert.ok(c.reviewed.every((r) => /^[a-f0-9]{64}$/.test(r.sha256)));
  const fills = nativeFrameFills(c); assert.deepEqual(fills.map(({ w, h, alpha }) => [w, h, alpha]), [[240, 400, 1], [240, 400, 0.6]]);
});

test('Common frame rejects altered native inputs instead of silently reusing reference facts', fixture, () => {
  const b = Buffer.from(readFileSync(ELF)); b[100] ^= 1; assert.throws(() => readFrameContract(b), /Unreviewed native binary/);
});

test('Native common dim follows LCD dimensions;60 is opacity, never height', () => {
  const c = { dimByte: 153 }, fills = nativeFrameFills(c, 320, 480);
  assert.equal(fills[1].h, 480); assert.equal(fills[1].w, 320); assert.equal(fills[1].alpha, 0.6);
  for (const bad of [0, -1, 1.5, 32768, NaN]) assert.throws(() => nativeFrameFills(c, 240, bad));
});

test('Frame extraction includes actual mount, async resource loader, paint owner and create-context adapter', () => {
  const h = extractFrameHost(app()); assert.equal(Object.keys(h.hashes).length, 10); // + rop3MiniTextFn / rop3MiniRoomEnv
  for (const n of ['mountRoP3Minigame', 'ensureRoP3MiniArt', 'rop3PaintFrame', 'minigameCreateCtx']) assert.ok(h.hashes[n]);
  assert.throws(() => extractFrameHost('function paintRoP3MiniFrame(){}'), /Missing frame seam/);
});

test('Frame extraction detects implementation changes and rejects duplicate seams', () => {
  const source = app(), a = extractFrameHost(source), b = extractFrameHost(source.map((text) => text.replace('function mountRoP3Minigame(c) {', 'function mountRoP3Minigame(c) {\nvoid 0;')));
  assert.notEqual(a.hashes.mountRoP3Minigame, b.hashes.mountRoP3Minigame);
  assert.throws(() => extractFrameHost([...source, 'function mountRoP3Minigame(){}']), /Duplicate frame seam/);
});

test('Frame image loader records exact dimensions and fails on absent or ambiguous metadata', async () => {
  const r = createFrameRenderer({ images: [{ src: 'assets3/x.png', width: 7, height: 9 }] });
  const im = await r.loadImage('/assets3/x.png', 'rgb565'); assert.equal(im.width, 7); assert.equal(im.height, 9);
  assert.equal('px' in im, false); assert.equal(r.loads.length, 1);
  await assert.rejects(r.loadImage('/missing.png'), /Unique frame image/);
  await assert.rejects(createFrameRenderer({ images: [{ src: 'x' }, { src: 'x' }] }).loadImage('x'), /Unique frame image/);
});

test('Real painter accepts a corrected common-fill control without pinning the broken game constants', () => {
  const plan = painter.describeRoP3MinigameDraw(rules.createMiniGame(7)), r = recordingContext();
  const fills = nativeFrameFills({ dimByte: 153 });
  // native leaf vocabulary (2026-10-01 parity port): DM_FillRectRGB + DM_FillRectAlphaRGB(60 %)
  const draws = [{ k: 'fill', x: 0, y: 0, w: 240, h: 400, rgb: 0 },
    { k: 'fillA', x: 0, y: 0, w: 240, h: 400, alphaPct: 60, rgb: 0 }];
  painter.paintRoP3Minigame(r.ctx, { ...plan, draws }, {}); r.assertBalanced(); assert.deepEqual(r.calls, fills);
});

test('Room-backdrop component is drawable when the host actually supplies metadata and art', () => {
  const plan = painter.describeRoP3MinigameDraw(rules.stepMiniGame(rules.createMiniGame(7), { type: 'tick', nowMs: 50, frames: 1 }).state, { roomImage: 'mt/IMG_M_00' }), r = recordingContext();
  const image = { name: 'original-bg', width: 280, height: 280 };
  painter.paintRoP3Minigame(r.ctx, { ...plan, draws: plan.draws.filter((d) => d.k === 'img' && d.src === 'room') }, { images: { 'mt/IMG_M_00': [image] } });
  assert.equal(r.calls.filter((c) => c.kind === 'image' && c.src === 'original-bg').length, 1); r.assertBalanced();
});

async function mounted({ failImage = false, failText = false } = {}) {
  const renderer = createFrameRenderer(read('manifest.json'));
  if (failImage) renderer.loadImage = async () => { throw new Error('frame image unavailable'); };
  const fetchJson = async (p) => { if (failText && p === 'linked-text.json') throw new Error('text unavailable'); return read(p); };
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://audit.invalid/' }); await setupOriginalPressRoute(boot);
  const host = createMountedFrameHost(extractFrameHost(app()), boot, renderer, [rules, painter, contract, touch, layouts, sprite], fetchJson, layouts.loadTouchLayouts(read('shell-records.json')));
  await host.mount(); return host;
}

test('Real original-scene mount initializes actual touch pages, parses sprite bytes in one realm and paints intro/PLAY', fixture, async () => {
  const h = await mounted(); const intro = h.paint(); assert.equal(intro.popup, 'intro'); assert.ok(intro.attached_pages.length);
  h.key('Enter'); const play = h.paint(); assert.equal(play.popup, 'play');
  assert.ok(play.loaded_records.includes('i/MGR_MINI_06_1')); assert.ok(play.calls.length);
  assert.ok(!h.dataset.rop3MiniError); // no assertion that an absent background or bad dim must persist
});

test('Async image failure is a failed frame audit, not a parity difference', fixture, async () => {
  await assert.rejects(mounted({ failImage: true }), /frame image unavailable/);
});

test('Degraded linked-text fallback cannot masquerade as an intact mounted-frame audit', fixture, async () => {
  await assert.rejects(mounted({ failText: true }), /degraded text-bank mount/);
});

test('Integrated common-frame run retains separate synthetic domains, actual setup and result endpoints; no unsealed pass', fixture, async () => {
  const r = await runFrameAudit(ROOT, { measureSource: false }); assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.cases, 268); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.checks.find((c) => c.id === 'common-black-clear-control').mismatches, 0);
  for (const t of r.traces) { assert.equal(t.setup.request.slot, 7); assert.equal(t.setup.inputs.length, 13); assert.deepEqual(t.frames.map((f) => f.popup), ['intro', 'play', t.outcome]); }
  assert.match(r.not_checked.join(' '), /unused slot5/); await assert.rejects(runFrameAudit(ROOT), /fresh process/);
});

test('Common-frame CLI rejects unknown arguments and preserves existing evidence files', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-frame-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, windowsHide: true, encoding: 'utf8' }); assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-frame-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, windowsHide: true, encoding: 'utf8' });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-frame-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-gameclock.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-gameclock", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const read = (p) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', p)));
const fixture = { skip: ![ELF, ...CLOCK_RECORDS.map((p) => resolve(ROOT, '.analysis/rop3/analysis/records', p.file)),
  ...['manifest.json', 'maps.json', 'shell-records.json', 'linked-text.json', 'sprites.json'].map((p) => resolve(ROOT, 'public/assets3', p))].every(existsSync) && 'Original Pack3 clock fixtures unavailable' };

test('Clock oracle pins both selected expiry branches, callback ordering and strict-negative TimePlus', fixture, () => {
  const c = readGameClockContract(readFileSync(ELF)); assert.equal(c.eventBit, 44); assert.equal(c.expiryEvent, 3);
  assert.equal(c.reviewed.length, 17); assert.ok(c.reviewed.every((r) => /^[a-f0-9]{64}$/.test(r.sha256)));
});

test('Clock oracle refuses a changed original binary', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x51348] ^= 1;
  assert.throws(() => readGameClockContract(bytes), /Unreviewed native binary/);
});

test('Native R selection masks expired chapter, then R expiry invokes chapter-off terminus', () => {
  const g = clockState({ chapter: 1000, chapterElapsed: 1100, r: 2000, rElapsed: 1999 }); nativeClockPoll(g);
  assert.equal(g.timeout, false); assert.equal(g.chapter.limit, 1000);
  g.r.elapsed = 2000; nativeClockPoll(g);
  assert.equal(g.timeout, true); assert.equal(g.chapter.limit, 0); assert.equal(g.r.limit, 2000);
  assert.deepEqual(g.calls, [[255, 3]]);
});

test('Native alarm threshold is strict and missed handler preserves both alarm fields', () => {
  const g = clockState({ chapter: 5000, chapterElapsed: 3000, alarm: 2, event: 7 });
  nativeClockPoll(g); assert.deepEqual(g.calls, []);
  g.chapter.elapsed += 1; nativeClockPoll(g);
  assert.deepEqual([g.alarm, g.event], [2, 7]); assert.deepEqual(g.calls, [[255, 7]]);
});

test('Native alarm callback sees old fields; positive rearm survives only below sampled remaining', () => {
  for (const [rearm, wanted] of [[0, -1], [1, 1], [2, -1], [3, -1]]) {
    const g = clockState({ chapter: 5000, chapterElapsed: 3500, alarm: 2, event: 7 });
    nativeClockPoll(g, { callback(state, event) {
      assert.deepEqual([state.alarm, state.event, event], [2, 7, 7]); state.alarm = rearm; state.event = 9; return true;
    } });
    assert.equal(g.alarm, wanted); assert.equal(g.event, wanted === -1 ? -1 : 9);
  }
});

test('Native successful alarm never falls through to expiry in the same poll', () => {
  const g = clockState({ chapter: 1000, chapterElapsed: 1001, alarm: 0, event: 7 });
  nativeClockPoll(g, { callback: () => true }); assert.equal(g.alarm, -1); assert.equal(g.timeout, false);
  nativeClockPoll(g); assert.equal(g.timeout, true); assert.deepEqual(g.calls, [[255, 7], [255, 3]]);
});

test('Minigame mode suppresses native alarm AND expiry, including elapsed clocks', () => {
  for (const config of [{ chapter: 1000 }, { r: 1000 }, { chapter: 1000, r: 1000 }]) for (const alarm of [-1, 1]) {
    const g = clockState({ ...config, chapterElapsed: 2000, rElapsed: 2000, alarm, event: alarm === -1 ? -1 : 7 });
    const before = clockView(g); nativeClockPoll(g, { mode: 1 }); assert.deepEqual(clockView(g), before);
  }
});

test('Native chapter-off clears an armed alarm even without a chapter resource', () => {
  const g = clockState({ r: 2000, alarm: 5, event: 7 }); nativeChapterOff(g);
  assert.deepEqual([g.alarm, g.event], [-1, -1]); assert.equal(g.rOn, true); assert.equal(g.r.limit, 2000);
});

test('Native RTimerOff(0) retains stored time; active-clock projection does not claim a persistence audit', () => {
  const g = clockState({ r: 600000, rElapsed: 599050 }); nativeROffNoScore(g);
  assert.equal(g.rOn, false); assert.equal(g.r.loaded, false); assert.deepEqual([g.r.limit, g.r.elapsed], [600000, 599050]);
  assert.equal(clockView(g).activeRLimit, 0);
});

test('Native TimePlus always adjusts chapter; signed8 wrap uses the full zero/nonzero sign partition', () => {
  for (const sign of [1, 127, 128, 255]) assert.equal(nativeTimerDelta(0x1080, sign), -128);
  assert.equal(nativeTimerDelta(0xffff, 0), 1); assert.equal(nativeTimerDelta(0x7fff, 255), -1);
  const g = clockState({ chapter: 1000, r: 2000 }); nativeTimePlus(g, 1, 1);
  assert.deepEqual([g.chapter.limit, g.r.limit], [2000, 2000]); assert.equal(g.rOn, true);
});

test('TimePlus zero does nothing special; strictly negative unarmed limit fires bit44/event3', () => {
  const g = clockState({ chapter: 1000 }); nativeTimePlus(g, 1, 0); assert.equal(g.chapter.limit, 0); assert.equal(g.timeout, false);
  nativeTimePlus(g, 1, 0); assert.equal(g.chapter.limit, 0); assert.equal(g.timeout, true); assert.deepEqual(g.calls, [[255, 3]]);
});

test('TimePlus armed-negative path has a distinct post-handler rule and retains missed alarms', () => {
  for (const hit of [false, true]) {
    const g = clockState({ chapter: 1000, alarm: 5, event: 7 }); nativeTimePlus(g, 2, 0, () => hit);
    assert.equal(g.chapter.limit, -1000); assert.equal(g.timeout, false); assert.deepEqual([g.alarm, g.event], [5, 7]);
  }
  const g = clockState({ chapter: 1000, alarm: 5, event: 7 });
  nativeTimePlus(g, 2, 0, (s) => { s.alarm = 0; return true; }); assert.deepEqual([g.alarm, g.event], [-1, -1]);
});

test('Clock reference rejects unreviewed domains and malformed callback results', () => {
  for (const elapsed of [NaN, Infinity, 1.5, 0x80000000]) assert.throws(() => nativeClockPoll(clockState({ chapter: 1000, chapterElapsed: elapsed })));
  for (const raw of [-1, 65536, 0.1]) assert.throws(() => nativeTimerDelta(raw, 0));
  assert.throws(() => nativeClockPoll(clockState(), { mode: 2 }));
  assert.throws(() => nativeClockPoll(clockState({ chapter: 1000, alarm: 1 })), /u8 event/);
  assert.throws(() => nativeClockPoll(clockState({ chapter: 1000, chapterElapsed: 1001, alarm: 1, event: 7 }), { callback: () => undefined }));
});

test('Actual VM clock helper arms ordinary timers and retains a matching positive TimePlus control', () => {
  const s = createClockSession(RoP3GameSession, ROP3_PACK, { chapter: 1000 });
  assert.equal(s.game.timer2.paused, true); runClockOp(s, 32, [1, 0, 1]); assert.equal(s.game.timer2.limitMs, 2000);
  s.pauseRoP3Timers(false); s.advanceGameClock(50); assert.equal(s.game.timer2.elapsedMs, 50);
});

test('Pinned clock scenes compare every original script chunk and text, rejecting altered staging', fixture, () => {
  const maps = read('maps.json');
  for (const pin of CLOCK_RECORDS) {
    const scene = maps.scenes.find((s) => s.id === pin.scene), bytes = readFileSync(resolve(ROOT, '.analysis/rop3/analysis/records', pin.file));
    const r = readReturnRecord(bytes, pin, scene); assert.ok(r.functions.length > 9); assert.ok(r.texts.length);
    const changed = structuredClone(scene); changed.functions.chunks[0].hex += '00';
    assert.throws(() => readReturnRecord(bytes, pin, changed), /Staged script chunks/);
  }
});

test('Original scene74 setup explicitly answers dialogue/popups and stops at idle before clock playback', fixture, async () => {
  const boot = await createRoP3Boot({ renderer: dimensionRenderer(read('manifest.json')), fetchJson: async (p) => read(p), href: 'http://audit.invalid/' });
  const setup = await setupClockScene(boot, 74); assert.equal(setup.inputs.filter((i) => i.type === 'dialogue-confirm').length, 34);
  assert.equal(setup.inputs.filter((i) => i.type === 'popup-confirm').length, 1);
  assert.equal(boot.session.wait, null); assert.equal(boot.session.game.rTimer.elapsedMs, 0);
});

test('Integrated clock audit separates controls, synthetic callbacks, injected verdicts and original routes; never certifies unsealed run', fixture, async () => {
  const r = await runGameClockAudit(ROOT, { measureSource: false }); assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.cases, 132441); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  for (const id of ['timeplus-signed-byte-control', 'minigame-alarm-expiry-suppression-control', 'original-scene-alarm-controls']) {
    assert.equal(r.checks.find((c) => c.id === id).mismatches, 0); // no assertion that known defects must persist
  }
  assert.deepEqual(r.traces.map((t) => t.scene), [22, 23, 74]);
  assert.equal(r.traces[2].samples.at(-1).elapsedMs, 599150, 'wall time includes the two 50ms resume frames');
  assert.equal(r.traces[2].samples.at(-1).resumeFrames, 2, 'TimerOn and the first alarm each leave a paused clock');
  assert.equal(r.traces[2].journal.length, 2); assert.ok(r.traces[2].journal.every((j) => j.hit));
  assert.equal(Object.keys(r.witnesses).length, 10);
  assert.deepEqual(r.witnesses['timeplus-target'].expected, { chapterLimit: 2000, activeRLimit: 2000, rOn: true, alarm: [-1, -1], timeout: false, calls: [] });
  assert.equal(r.witnesses['controlled-r-minigame-return'].input.slot, 7); // counted domain case, not an extra route
  assert.equal(r.traces[2].samples.at(-1).storedRClock.native.limit, 600000);
  assert.equal(r.traces[2].samples.at(-1).storedRClock.native.elapsed, 599050);
  assert.equal(r.traces[2].samples.at(-1).storedRClock.web.elapsed, 599050);
  assert.match(r.not_checked.join(' '), /unused slot5/); await assert.rejects(runGameClockAudit(ROOT), /fresh process/);
});

test('Clock CLI rejects malformed arguments and never overwrites prior evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-gameclock-fast-audit.mjs');
  for (const args of [['--unknown'], ['--root']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { cwd: ROOT, windowsHide: true, encoding: 'utf8' }); assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop3-gameclock-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, windowsHide: true, encoding: 'utf8' });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-gameclock-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-gauge-clock.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-gauge-clock", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readGaugeContract(readFileSync(ELF));
const state = (slot = 7, extras = {}) => ({ slot, gauge: 0, decayClock: 8, held: false, popup: 'play', ...extras });

test('Gauge contract decodes four durations/steps and resolves the ftime PLT import', fixture, () => {
  const c = contract();
  assert.deepEqual(c.slots, { 6: { durationMs: 10000, step: 6 }, 7: { durationMs: 8000, step: 4 }, 8: { durationMs: 10000, step: 3 }, 9: { durationMs: 8000, step: 3 } });
  assert.equal(c.decayReset, 8); assert.match(c.clock, /^ftime seconds \*1000/);
});

test('Gauge contract rejects changed original instructions before trusting a clock or model', fixture, () => {
  const changed = Buffer.from(readFileSync(ELF)); changed[0x7c1b4] ^= 1;
  assert.throws(() => readGaugeContract(changed), /Unreviewed native binary/);
});

test('Native Press exact100 does not judge; next OK beyond100 does', fixture, () => {
  const c = contract();
  const exact = nativePressKey(state(7, { gauge: 96 }), -5, c);
  assert.equal(exact.gauge, 100); assert.equal(exact.popup, 'play');
  const overflow = nativePressKey(exact, 53, c);
  assert.equal(overflow.gauge, 100); assert.equal(overflow.popup, 'success');
  assert.equal(exact.gauge, 100, 'input state is not mutated');
});

test('Native timer retains positive fractional seconds, and zero/negative remaining judges', () => {
  for (const ms of [1, 50, 999]) assert.equal(nativeGaugeFrame(state(), ms).popup, 'play');
  for (const ms of [0, -1]) {
    assert.equal(nativeGaugeFrame(state(), ms).popup, 'failure');
    assert.equal(nativeGaugeFrame(state(7, { gauge: 100 }), ms).popup, 'success');
  }
});

test('Native expiry judges before decay and the new popup freezes the core immediately', () => {
  const s = state(7, { gauge: 100, decayClock: 0 }), end = nativeGaugeFrame(s, 0);
  assert.equal(end.gauge, 100); assert.equal(end.decayClock, 0); assert.equal(end.popup, 'success');
  const live = nativeGaugeFrame(s, 1);
  assert.equal(live.gauge, 97); assert.equal(live.decayClock, 8); assert.equal(live.popup, 'play');
});

test('Native held gain happens before expiry but a win skips the same-frame decay', () => {
  const s = state(8, { gauge: 99, decayClock: 0, held: true });
  for (const ms of [0, 1, 5000]) {
    const end = nativeGaugeFrame(s, ms);
    assert.equal(end.gauge, 100); assert.equal(end.popup, 'success'); assert.equal(end.decayClock, 0);
  }
  const exact = nativeGaugeFrame(state(8, { gauge: 97, held: true }), 1);
  assert.equal(exact.gauge, 100); assert.equal(exact.popup, 'play');
});

test('Native decay reload is a nine-frame cycle and clamps a small gauge at zero', () => {
  let s = state(6, { gauge: 2 });
  for (let i = 0; i < 8; i += 1) s = nativeGaugeFrame(s, 5000);
  assert.equal(s.gauge, 2); assert.equal(s.decayClock, 0);
  s = nativeGaugeFrame(s, 5000); assert.equal(s.gauge, 0); assert.equal(s.decayClock, 8);
});

test('Oracle rejects unsupported gauge, hold, timer and slot domains', fixture, () => {
  for (const invalid of [{ gauge: 101 }, { gauge: -1 }, { decayClock: 9 }, { decayClock: -1 }, { held: 1 }, { popup: 'other' }, { popup: 'success' }, { popup: 'intro' }, { slot: 4 }]) assert.throws(() => nativeGaugeFrame(state(7, invalid), 1), /Unreviewed gauge/);
  for (const ms of [1.5, NaN, 10001]) assert.throws(() => nativeGaugeFrame(state(), ms), /remaining milliseconds/);
  assert.throws(() => nativePressKey(state(8), -5, contract()), /Press integer-key/);
});

test('Reach search produces a live ordinary hold route without setting gauge or timer mid-play', fixture, () => {
  const c = contract();
  for (const slot of [8, 9]) {
    const route = findReleaseFinish(c, slot); let s = state(slot);
    assert.ok(route.actions.length * 50 < c.slots[slot].durationMs);
    for (const [i, held] of route.actions.entries()) {
      assert.equal(s.popup, 'play'); s = nativeGaugeFrame({ ...s, held }, c.slots[slot].durationMs - (i + 1) * 50);
    }
    assert.deepEqual(s, route.after); assert.equal(s.popup, 'success'); assert.equal(s.gauge, 100);
    assert.equal(route.before.decayClock, 0); assert.ok(route.before.gauge + 3 > 100);
  }
});

test('Host extraction keeps actual input, pump, clock slice and painter, rejecting missing or duplicated seams', () => {
  const sources = readRop3HostSources(ROOT), extracted = extractGaugeHost(sources);
  const mutate = (from, to) => sources.map(({ name, text }) => ({ name, text: text.replace(from, to) }));
  assert.equal(Object.keys(extracted.hashes).length, 14); // includes text/env seams, both real v6 delivery helpers and the keydown/keyup owners
  assert.ok(extracted.hashes.hostKeyDeliveryAllowed && extracted.hashes.rop3InputLive, 'real delivery dependencies are fingerprinted');
  assert.throws(() => extractGaugeHost(mutate('function hostKeyDeliveryAllowed', 'function excludedDelivery')), /Missing host seam/);
  assert.throws(() => extractGaugeHost(mutate('function rop3InputLive(c)', 'function excludedLive(c)')), /Missing host seam/);
  assert.throws(() => extractGaugeHost([...sources, { name: 'injected.js', text: 'const rop3InputLive = () => false;' }]), /Duplicate host seam/);
  assert.match(extracted.source, /async function rop3GameSlice\(/);
  assert.ok(extracted.hashes.actual_keydown && extracted.hashes.actual_keyup && extracted.hashes.rop3Pump);
  assert.throws(() => extractGaugeHost(mutate('function rop3GameSlice(c)', 'function excludedGameSlice(c)')), /Missing host seam/);
  assert.throws(() => extractGaugeHost([...sources, { name: 'injected.js', text: 'function rop3MiniStep() {}' }]), /Duplicate host seam/);
});

test('Gauge clock audit declares complete selected domains, separates internal diagnostics and refuses unsealed certification', fixture, async () => {
  const r = await runGaugeClockAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.tools_unchanged, true); assert.equal(r.source_before, null);
  assert.deepEqual(r.checks.map((row) => row.cases), [4, 55550, 36008, 32724, 12, 2]);
  assert.equal(r.cases, 124300); assert.equal(r.mismatches, r.checks.reduce((n, row) => n + row.mismatches, 0));
  assert.equal(r.host_traces.length, 14); assert.equal(Object.keys(r.host_sha256).length, 14);
  assert.ok(r.phase_internal_diagnostics.clock_only_differences <= r.phase_internal_diagnostics.decay_clock_differences);
  assert.ok(r.not_checked.some((s) => s.includes('expiry+decay overlap')));
  for (const trace of r.host_traces.filter((t) => t.kind === 'release-finish')) {
    assert.equal(trace.actions.length, trace.frames.length); assert.ok(trace.painterBars.length);
  }
  // Current game defects are NOT required outcomes: future game fixes may
  // change mismatches without weakening the selected coverage or reference.
  await assert.rejects(runGaugeClockAudit(ROOT), /fresh process/);
});

test('Gauge clock CLI rejects unknown options and preserves an existing evidence file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-gauge-clock-fast-audit.mjs');
  const unknown = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(unknown.status, 2); assert.match(unknown.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-gauge-clock-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-gauge-clock-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-popup.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-popup", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32'), POP = POP_ART_PIN.name;
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readPopupContract(readFileSync(ELF)), art = () => loadOriginalArt(ROOT, [POP_ART_PIN]);
const textBytes = (i) => readFileSync(resolve(ROOT, '.analysis/rop3/analysis/records', POP_TEXT_PINS[i].file));
const hash = (b) => createHash('sha256').update(b).digest('hex');
const paintStub = (paint) => ({ describeRoP3MinigameDraw: () => ({ draws: [] }), paintRoP3Minigame: paint });

test('Popup contract follows percent-to-byte conversion, true fill/divider colors and signed outcome tables', fixture, () => {
  const c = contract(); assert.equal(c.alphaPct, 90); assert.equal(c.alpha255, 229);
  assert.equal(c.fillRgb, 0x736d64); assert.equal(c.dividerRgb, 0x423e37); assert.equal(c.titleOutlineRgb, 0x423e47);
  assert.equal(c.bodyRgb, 0xcbcbcb); assert.equal(c.bodyOutlineRgb, 0x615b54); assert.equal(c.reviewed.length, 6);
  assert.deepEqual(c.success, [51, 255, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 255, 69, 71, 73]);
  assert.deepEqual(c.failure, [255, 255, 255, 255, 55, 57, 59, 61, 63, 65, 255, 255, 255, 70, 72, 74]);
});

test('Popup contract rejects changed native bytes before accepting an apparent alpha literal', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x7a590] ^= 1;
  assert.throws(() => readPopupContract(bytes), /Unreviewed native binary/);
});

test('Native alpha conversion truncates percent times255 over100 rather than treating90 as a byte', () => {
  assert.deepEqual([0, 1, 50, 90, 100].map(nativeAlpha255), [0, 2, 127, 229, 255]);
  for (let p = 0; p <= 100; p += 1) { const n = nativeAlpha255(p); assert.ok(n <= p * 2.55 + 1e-12 && n > p * 2.55 - 1 - 1e-12); }
  for (const p of [-1, 101, NaN, 1.5]) assert.throws(() => nativeAlpha255(p), /alpha percent/);
});

test('Event switch comparison treats absent bytes as zero but preserves every one of the94 native bytes', () => {
  const sparse = []; sparse[1] = 16; sparse[6] = 8;
  const dense = Array(94).fill(0); dense[1] = 16; dense[6] = 8;
  assert.notEqual(JSON.stringify(sparse), JSON.stringify(dense));
  assert.deepEqual(popupSwitchBytes(sparse), dense);
  assert.deepEqual(popupSwitchBytes(new Uint8Array(dense)), dense);
  for (let byte = 0; byte < 94; byte += 1) for (let bit = 0; bit < 8; bit += 1) {
    const changed = dense.slice(); changed[byte] ^= 1 << bit;
    assert.notDeepEqual(popupSwitchBytes(sparse), popupSwitchBytes(changed));
  }
  assert.equal(sparse.length, 7); assert.equal(0 in sparse, false); // No source mutation.
});

test('Event switch comparison rejects malformed bytes or overflowing banks instead of hiding them', () => {
  for (const value of [-1, 256, 1.5, NaN, null, '0']) assert.throws(() => popupSwitchBytes([value]), /Invalid event switch byte/);
  assert.throws(() => popupSwitchBytes(Array(95)), /capacity/);
  assert.throws(() => popupSwitchBytes({ length: 0 }), /switch bank/);
});

test('Original popup art consists of7x72 and113x7 pieces, not a precomposed full-screen card', fixture, () => {
  const a = art(); assert.deepEqual(a.evidence[0].dimensions, [{ width: 7, height: 72 }, { width: 113, height: 7 }]);
  assert.match(a.evidence[0].png_check, /NOT checked/);
});

test('Both original CP949 tables decode70 exact-EOF entries and retain keypad versus touch instructions', fixture, () => {
  const [keypad, touch] = POP_TEXT_PINS.map((p, i) => readPopupText(textBytes(i), p));
  assert.equal(keypad.length, 70); assert.equal(touch.length, 70);
  assert.equal(keypad[0], '아날로그 도어락'); assert.equal(touch[0], keypad[0]);
  assert.equal(keypad[12], '---;좌우: 조합 선택;OK: 조합 입력'); assert.equal(touch[12], '---;터치: 조합 선택;OK 터치: 조합 입력');
  assert.equal(keypad[69], ''); assert.equal(touch[69], '');
});

test('Text reader rejects changed hashes, total lengths, nonmonotonic offsets and missing NUL terminators', fixture, () => {
  const original = textBytes(0); assert.throws(() => readPopupText(original, { ...POP_TEXT_PINS[0], sha256: '0'.repeat(64) }), /Unreviewed/);
  for (const change of [(b) => b.writeUInt16LE(b.length - 1), (b) => b.writeUInt16LE(143, 4), (b) => b.writeUInt16LE(144, 6), (b) => { b[b.length - 1] = 65; }]) {
    const b = Buffer.from(original); change(b); assert.throws(() => readPopupText(b, { ...POP_TEXT_PINS[0], sha256: hash(b) }));
  }
});

test('Popup text indexing shares variant groups but preserves independent title/description/controls/results', () => {
  const entries = Array.from({ length: 70 }, (_, i) => String(i)), bases = [0, 5, 10, 10, 20, 20, 30, 30, 40, 40, 50, 55, 60, 0, 0, 0];
  for (const [slot, base] of bases.entries()) {
    assert.deepEqual(nativePopupText(slot, 'intro', entries), { title: String(base), body: [String(base + 1), String(base + 2)] });
    for (const [popup, delta] of [['success', 3], ['failure', 4]]) assert.deepEqual(nativePopupText(slot, popup, entries), { title: String(base), body: [String(base + delta)] });
  }
});

test('Popup OK,5 and CLR open intro or exit results; only timed slots resume their paused timer', () => {
  for (let slot = 0; slot < 16; slot += 1) for (const key of [-5, 53, -16]) {
    assert.deepEqual(nativePopupGate(slot, 'intro', key), { popup: 'play', done: false, success: false, timerPaused: slot >= 6 && slot <= 9 ? false : null });
    for (const popup of ['success', 'failure']) {
      const r = nativePopupGate(slot, popup, key); assert.equal(r.done, true); assert.equal(r.success, popup === 'success'); assert.equal(r.popup, popup);
    }
    assert.equal(nativePopupGate(slot, 'intro', -1).popup, 'intro'); assert.equal(nativePopupGate(slot, 'success', -9999).done, false);
  }
});

test('Native intro uses eight pieces, results six, with explicit caller flags/180-degree anchors retained', fixture, () => {
  const a = art(), c = contract(), intro = nativePopupFrame('intro', c, a.images), result = nativePopupFrame('success', c, a.images);
  assert.deepEqual(intro.images.map((i) => i.child), [1, 1, 1, 1, 0, 0, 0, 0]);
  assert.deepEqual(result.images.map((i) => i.child), [1, 1, 1, 1, 0, 0]);
  assert.deepEqual(intro.images.map((i) => [i.x, i.y]), [[8, 110], [121, 110], [8, 261], [121, 261], [6, 117], [6, 189], [229, 117], [229, 189]]);
  assert.deepEqual(result.images.map((i) => [i.x, i.y]), [[8, 155], [121, 155], [8, 234], [121, 234], [6, 162], [229, 162]]);
  assert.deepEqual(intro.raw_image_calls.filter((i) => i.angle === 180).map((i) => [i.x, i.y, i.anchor]), [[177, 264, 18], [232, 225, 18]]);
  assert.ok(intro.images.every((i) => i.alpha === 229 / 255)); assert.deepEqual(nativePopupFrame('failure', c, a.images), result);
});

test('Native center fills and divider keep their own dimensions, colors and alpha domains', fixture, () => {
  const c = contract(), a = art();
  for (const [popup, y, height] of [['intro', 117, 144], ['success', 162, 72], ['failure', 162, 72]]) {
    assert.deepEqual(nativePopupFrame(popup, c, a.images).fills, [
      { x: 13, y, w: 216, h: height, color: '#736d64', alpha: 0.9, composite: 'source-over' },
      { x: 47, y: y + 31, w: 146, h: 1, color: '#423e37', alpha: 1, composite: 'source-over' },
    ]);
  }
});

test('Popup oracle rejects invalid states and keys instead of treating them as a known result phase', fixture, () => {
  assert.throws(() => nativePopupGate(16, 'intro', -5), /popup domain/);
  assert.throws(() => nativePopupGate(0, 'play', -5), /popup domain/);
  assert.throws(() => nativePopupGate(0, 'intro', 2 ** 31), /signed popup key/);
  assert.throws(() => nativePopupFrame('play', contract(), art().images), /popup domain/);
  assert.throws(() => nativePopupText(0, 'intro', []));
});

test('Corrected painter call projection can match geometry, fills and alpha without retaining existing game defects', fixture, () => {
  const a = art(), expected = nativePopupFrame('intro', contract(), a.images);
  const painter = paintStub((ctx) => {
    for (const i of expected.images) { ctx.globalAlpha = i.alpha; ctx.drawImage(a.images[i.src][i.child], i.x, i.y); }
    for (const f of expected.fills) { ctx.globalAlpha = f.alpha; ctx.fillStyle = f.color; ctx.fillRect(f.x, f.y, f.w, f.h); }
  });
  const actual = webPopupContent(painter, {}, a, {}); assert.deepEqual(actual.images, expected.images); assert.deepEqual(actual.fills, expected.fills);
  assert.deepEqual(actual.fonts, []); // This is a call-box control, NOT transformed pixel equivalence.
});

test('Popup projection fails closed for new image/fill compositing, unknown art, scaling, filters and invalid alpha', fixture, () => {
  const a = art(), im = a.images[POP][0], project = (paint) => webPopupContent(paintStub(paint), {}, a, {});
  for (const paint of [(ctx) => ctx.drawImage(im, 0, 0), (ctx) => ctx.fillRect(0, 0, 1, 1)]) {
    assert.throws(() => project((ctx) => { ctx.globalCompositeOperation = 'lighter'; paint(ctx); }), /blending/);
    assert.throws(() => project((ctx) => { ctx.globalAlpha = NaN; paint(ctx); }), /alpha fraction/);
  }
  assert.throws(() => project((ctx) => ctx.drawImage({ ...im }, 0, 0)), /popup image only/);
  assert.throws(() => project((ctx) => ctx.drawImage(im, 0, 0, 1, 1, 0, 0, 2, 2)), /scaling/);
  assert.throws(() => project((ctx) => { ctx.filter = 'blur(2px)'; }), /filter/);
});

test('Actual parser extraction is hash-tracked and permits a future bank-selection implementation', () => {
  const source = 'function parseRoP3MiniTexts(json){return json.banks["t/T_MINI"];}';
  const a = extractPopupTextParser(source), b = extractPopupTextParser(source.replace('t/T_MINI', 't/T_TOUCH_MINI'));
  const json = { banks: { 't/T_MINI': 'keypad', 't/T_TOUCH_MINI': 'touch' } };
  assert.equal(a.parse(json), 'keypad'); assert.equal(b.parse(json), 'touch'); assert.notEqual(a.sha256, b.sha256);
  assert.throws(() => extractPopupTextParser('function renamed(){}'), /parser declaration/);
});

test('Popup audit covers declared domains, real host popup paths and synthetic VM returns without certifying unsealed parity', fixture, async () => {
  const r = await runPopupAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.deepEqual(r.checks.map((c) => c.cases), [140, 13200, 48, 48, 48, 48, 48, 32, 27]); assert.equal(r.cases, 13639);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.host_traces.filter((t) => t.target === 'intro').length, 13); assert.equal(r.host_traces.filter((t) => t.slot === 11 && t.target === 'success').length, 6);
  assert.equal(r.original_text.length, 2); assert.equal(r.original_art.length, 1); assert.equal(Object.keys(r.host_sha256).length, 14); // includes text/env seams, both real v6 delivery helpers and the keydown/keyup owners
  // DrawPopUp @0x7ade8 `movne r7,#0xb` selects bank 0xb (t/T_TOUCH_MINI) because the
  // shipped build's _isTouchPhone (0xb3357) is 1 (pinned in rop3-parity-minigames):
  // the native popup text is the touch bank, so that is the zero-mismatch domain,
  // not the keypad bank 4 (move back only if a keypad build is targeted).
  for (const id of ['original-staged-text-control', 'popup-key-gate-control', 'popup-touch-text-bank', 'vm-exit-switch-control']) {
    assert.equal(r.checks.find((c) => c.id === id).mismatches, 0, id);
  }
  assert.match(r.not_checked.join(' '), /synthetic map/); assert.match(r.diagnostics.typography, /NOT compared/);
  // Do not assert that the current missing frame, wrong alpha or keypad-only choice persists.
  await assert.rejects(runPopupAudit(ROOT), /fresh process/);
});

test('Popup CLI rejects unknown switches and preserves existing evidence files', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-popup-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-popup-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-popup-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-rclock-route.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-rclock-route", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const record = (pin) => readFileSync(resolve(ROOT, '.analysis/rop3/analysis/records', pin.file));
const read = (p) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', p)));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const fixture = { skip: ![ELF, ...[...R_ROUTE_RECORDS, ...R_ROUTE_ROOMS].map((p) => resolve(ROOT, '.analysis/rop3/analysis/records', p.file)),
  ...['manifest.json', 'maps.json', 'shell-records.json', 'linked-text.json', 'sprites.json'].map((p) => resolve(ROOT, 'public/assets3', p))]
  .every(existsSync) && 'Original Pack3 R-route fixtures unavailable' };
async function prepared(remainingMs = 3000) {
  const renderer = dimensionRenderer(read('manifest.json'));
  const boot = await createRoP3Boot({ renderer, fetchJson: async (p) => read(p), href: 'http://audit.invalid/' });
  const setup = await setupRReleaseRoute(boot, { ...sprite, ...scenario, ...cursor }, remainingMs);
  return { boot, setup };
}

test('R route pins four original scripts and four rooms, not an arithmetic archive ordinal', () => {
  assert.deepEqual(R_ROUTE_RECORDS.map((p) => p.scene), [74, 82, 103, 104]);
  assert.deepEqual(R_ROUTE_ROOMS.map((p) => p.room), [5, 115, 3, 108]);
  assert.equal(R_ROUTE_RECORDS[2].file, '0607-fbd2c97b.bin');
  const pins = [...R_ROUTE_RECORDS, ...R_ROUTE_ROOMS]; assert.equal(new Set(pins.map((p) => p.file)).size, 8);
  assert.ok(pins.every((p) => /^[a-f0-9]{64}$/.test(p.sha256) && p.size > 0));
});

test('R route native contract pins op33 dispatch and zero-Off in addition to clock and wait spans', fixture, () => {
  const c = readRRouteContract(readFileSync(ELF)); assert.equal(c.reviewed.length, 28);
  assert.ok(c.reviewed.every((r) => /^[a-f0-9]{64}$/.test(r.sha256)));
  for (const address of [0x4ad0c, 0x4b3d8, 0x45b18, 0x4ff78, 0x4fed4]) assert.ok(c.reviewed.some((r) => r.address === address));
});

test('R route rejects an altered original op33-to-Off branch', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x45c6c] ^= 1;
  assert.throws(() => readRRouteContract(bytes), /Unreviewed native binary/);
});

test('R route script checks include every chunk and text, with original return player waits', fixture, () => {
  const scripts = readRRouteScripts(ROOT, read('maps.json')), s = scripts.get(103), raw = record(R_ROUTE_RECORDS[2]);
  assert.equal(scripts.size, 4);
  for (const [fn, offset, text] of [[39, 27, 58], [40, 22, 60]]) {
    assert.equal(raw[s.functions[fn].offset + offset], 56);
    assert.equal(raw[s.functions[fn].offset + offset + 2], text);
    assert.ok(s.texts[text].length > 0);
  }
  assert.ok(s.functions[6].hex.startsWith('2100005c115405'));
});

test('R route refuses staged dialogue or function drift in any reviewed scene', fixture, () => {
  for (const id of [74, 82, 103, 104]) {
    const maps = read('maps.json'); maps.scenes.find((s) => s.id === id).strings.entries[0].text += 'altered';
    assert.throws(() => readRRouteScripts(ROOT, maps), /Staged return dialogue/);
  }
  const maps = read('maps.json'); maps.scenes.find((s) => s.id === 103).functions.chunks[6].hex += '00';
  assert.throws(() => readRRouteScripts(ROOT, maps));
});

test('R route raw rooms consume EOF and reproduce all staged fields', fixture, () => {
  const maps = read('maps.json');
  for (const p of R_ROUTE_ROOMS) {
    const r = readRRouteRoom(record(p), p, maps.maps.find((m) => m.id === p.room));
    assert.equal(r.consumedBytes, p.size); assert.equal(r.byteLength, p.size);
  }
});

test('R route raw room digest rejects altered coordinates before execution', fixture, () => {
  const p = R_ROUTE_ROOMS[0], b = Buffer.from(record(p)); b[b.length - 1] ^= 1;
  assert.throws(() => readRRouteRoom(b, p, read('maps.json').maps.find((m) => m.id === p.room)), /Unreviewed original room/);
});

test('R route room comparison rejects staging changes, not just byte-count changes', fixture, () => {
  const p = R_ROUTE_ROOMS[2], staged = read('maps.json').maps.find((m) => m.id === p.room);
  staged.doors[0].x += 1;
  assert.throws(() => readRRouteRoom(record(p), p, staged), /Staged room must equal original/);
});

test('R route room decoder rejects truncation and trailing bytes even under a supplied matching digest', fixture, () => {
  const p = R_ROUTE_ROOMS[0], original = record(p), staged = read('maps.json').maps.find((m) => m.id === p.room);
  for (const b of [original.subarray(0, -1), Buffer.concat([original, Buffer.from([0])])]) {
    assert.throws(() => readRRouteRoom(b, { ...p, size: b.length, sha256: sha(b) }, staged));
  }
});

function targetFixture() {
  const placed = { resourceId: 7, eventId: 6, x: 8, y: 9 };
  const boot = { session: { mapId: 103, game: { doors: [], zones: [], objShow: {}, objPos: {} }, spriteMotion: () => 3 },
    pack3: { scenario: { byScene: new Map([[103, { sprites: [placed] }]]) }, spritesJson: { sprites: [{ name: 'sprite7', payloadHex: '00' }] } } };
  const modules = { spriteName: (id) => `sprite${id}`, parseSpriteRecord3: () => ({ collision: 'collision-bank' }),
    spriteCollisionRectRoP3: (bank, action) => { assert.equal(bank, 'collision-bank'); assert.equal(action, 3); return { x: -2, y: -3, w: 4, h: 5 }; } };
  return { boot, modules };
}

test('R route door proof requires live existence, visibility state and positive dimensions', () => {
  const { boot, modules } = targetFixture(), door = { eventId: 12, x: 1, y: 2, w: 3, h: 4, imageIndex: 0, state: 1 };
  boot.session.game.doors = [door]; assert.equal(liveRRouteTarget(boot, 12, modules).kind, 'door');
  for (const change of [{ exist: false }, { state: 0 }, { w: 0 }, { h: 0 }]) {
    boot.session.game.doors = [{ ...door, ...change }]; assert.throws(() => liveRRouteTarget(boot, 12, modules), /No live original route target/);
  }
  boot.session.game.doors = [{ ...door, imageIndex: -1, state: 0 }]; assert.equal(liveRRouteTarget(boot, 12, modules).kind, 'door');
});

test('R route zone proof rejects disabled or empty regions and missing events', () => {
  const { boot, modules } = targetFixture(), zone = { eventId: 12, x: 1, y: 2, w: 3, h: 4, enabled: true };
  boot.session.game.zones = [zone]; assert.equal(liveRRouteTarget(boot, 12, modules).kind, 'zone');
  for (const change of [{ enabled: false }, { w: 0 }, { h: 0 }]) {
    boot.session.game.zones = [{ ...zone, ...change }]; assert.throws(() => liveRRouteTarget(boot, 12, modules));
  }
  assert.throws(() => liveRRouteTarget(boot, 99, modules), /No live original route target/);
});

test('R route object proof uses live motion and moved coordinates, preserving invalid-axis fallback', () => {
  const { boot, modules } = targetFixture();
  boot.session.game.objPos['3:0'] = { x: 91, y: 92 };
  const moved = liveRRouteTarget(boot, 6, modules); assert.deepEqual([moved.x, moved.y, moved.action], [91, 92, 3]);
  boot.session.game.objPos['3:0'].y = 1.5;
  assert.equal(liveRRouteTarget(boot, 6, modules).y, 9); assert.equal(moved.y, 92);
});

test('R route object proof cannot invent a hidden object, collision area or missing resource', () => {
  const { boot, modules } = targetFixture(); boot.session.game.objShow['3:0'] = false;
  assert.throws(() => liveRRouteTarget(boot, 6, modules), /No live original route target/);
  boot.session.game.objShow['3:0'] = true;
  assert.throws(() => liveRRouteTarget(boot, 6, { ...modules, spriteCollisionRectRoP3: () => ({ w: 0, h: 5 }) }));
  boot.pack3.spritesJson.sprites = []; assert.throws(() => liveRRouteTarget(boot, 6, modules));
});

test('R route rejects unreviewed launch times before touching a session', async () => {
  for (const remaining of [0, 1499, 3001, NaN]) await assert.rejects(setupRReleaseRoute(null, null, remaining), /Reviewed launch times only/);
});

test('R route obtains and consumes the original retry item and follows actual map targets and choice', fixture, async () => {
  const { boot, setup } = await prepared();
  assert.deepEqual(setup.checkpoints.map((p) => p.point), ['original-gameover', 'retry']);
  assert.ok(setup.checkpoints[1].items.includes(43)); assert.ok(!boot.session.game.itemSlots.includes(43));
  assert.deepEqual(setup.transitions.map((t) => t.to), [74, 74, 82, 74, 104, 103]);
  assert.deepEqual(setup.targets.map((p) => [p.map, p.target.kind, p.target.eventId]), [[74, 'object', 12], [104, 'door', 12], [103, 'door', 6]]);
  for (const target of setup.targets) assert.deepEqual(setup.inputs[target.inputIndex].args, [target.target.eventId]);
  assert.deepEqual(setup.inputs.find((i) => i.method === 'respondSelect').args, [1]);
  assert.deepEqual(setup.inputs.find((i) => i.method === 'moveEdge').args, [2]);
  assert.equal(setup.inputs.filter((i) => i.method === 'resolveGameOver').length, 1);
  assert.equal(setup.inputs.filter((i) => i.method === 'confirmItemUseSlot').length, 1);
  assert.equal(setup.inputs.some((i) => i.method === 'target-proof'), false);
  assert.deepEqual([boot.session.mapId, boot.session.wait, setup.request.slot], [103, 'minigame', 9]);
  assert.equal(setup.r.limitMs - setup.r.elapsedMs, 3000);
});

test('R route setup provenance does not acquire later map transitions or clock writes', fixture, async () => {
  const { boot, setup } = await prepared(), saved = structuredClone(setup);
  // Isolated observer unit test, NOT a claimed original gameplay route.
  boot.session.enterMap(103); boot.session.advanceGameClock(50);
  assert.deepEqual(setup, saved);
});

test('Integrated R route earns both results, isolates auto-answer controls and keeps full coverage unproven', fixture, async () => {
  const r = await runRClockRouteAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.routes.length, 8); assert.equal(r.cases, 30);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  for (const id of ['r-mini-holds-and-play-control', 'r-first-room-alarm-control', 'r-timeout-first-dialogue-control', 'r-return-uncommanded-answers']) {
    assert.equal(r.checks.find((c) => c.id === id).mismatches, 0);
  }
  for (const route of r.routes) {
    assert.equal(route.dataset.rop3MiniOutcome, route.outcome); assert.equal(route.setup.request.slot, 9);
    assert.equal(route.setup.transitions.length, 6); assert.equal(route.expected_first_player_wait.opcode, 56);
    assert.equal(route.uncommanded.length + route.explicit.length, route.outcome === 'success' ? 6 : 2);
    // [P3-C20] the shipping handler never drains: uncommanded answers are 0 and
    // the counterfactual control equals the shipping host (no suppression).
    assert.equal(route.uncommanded.length, 0, 'no host path answers a player wait');
    assert.equal(route.events.filter((e) => e.type === 'suppressed-return-drain').length, 0, 'the live return never calls runToIdle');
    assert.deepEqual(route.introBefore, route.introAfter); assert.deepEqual(route.resultBefore, route.resultAfter);
    assert.deepEqual(route.actualPoll, route.expectedPoll);
    if (route.timeoutPrefix) {
      assert.deepEqual(route.timeoutPrefix.firstWait, { map: 103, wait: 'dialogue', textId: 0 });
      assert.deepEqual(route.timeoutPrefix.heldBefore, route.timeoutPrefix.heldAfter);
    }
    const pair = r.routes.filter((p) => p.remainingMs === route.remainingMs && p.outcome === route.outcome);
    assert.deepEqual(pair[0].beforePoll, pair[1].beforePoll);
  }
  // Shipping explicit texts equal the controls.
  const explicitTexts = (outcome) => r.routes.filter((x) => x.outcome === outcome).map((x) => x.explicit.map((e) => e.text));
  for (const texts of explicitTexts('success')) assert.deepEqual(texts, [60, 61, 62, 63, 64, 65]);
  for (const texts of explicitTexts('failure')) assert.deepEqual(texts, [58, 59]);
  assert.equal(r.routes.filter((p) => p.timeoutPrefix).length, 6);
  assert.match(r.not_checked.join(' '), /not New Game/); assert.match(r.not_checked.join(' '), /no inventory\/switch\/clock\/verdict assignment/);
  // Do not require any uncommanded answer or mismatch to persist.
  await assert.rejects(runRClockRouteAudit(ROOT), /fresh process/);
});

test('R route CLI rejects malformed arguments and will not overwrite prior evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-rclock-route-fast-audit.mjs');
  for (const args of [['--unknown'], ['--root']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop3-rclock-route-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-rclock-route-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-render.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-render", async () => {
  const artContract = __imp_0_contract;
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readRenderContract(readFileSync(ELF));
const original = (pin) => readFileSync(resolve(ROOT, '.analysis/rop3/analysis/records', pin.file));
const art = () => Object.fromEntries(ART_PINS.map((pin) => [pin.name, originalDimensions(original(pin), pin).map((dim, child) => ({ ...dim, record: pin.name, name: pin.name, child }))]));
const state = (extras = {}) => ({ slot: 10, tiles: Array.from({ length: 16 }, (_, i) => i), cursor: 0, held: -1, swapStage: 0, ...extras });

test('Render contract decodes original mapping, backing and cursor colors, and signed HSB deltas', fixture, () => {
  const c = contract();
  assert.deepEqual(c.mapping, [0, 1, 2, 1, 3, 4, 2, 5, 6, 7, 3, 8, 9, 6, 10, 11]);
  assert.equal(c.backingSize, 131); assert.equal(c.backingColor, 0x2a2924);
  assert.deepEqual(c.cursorColors, [0xdcdcd8, 0x42403b]);
  assert.equal(c.headerChild, 28); assert.equal(c.heldBrightness, -35); assert.equal(c.cursorBrightness, -15);
});

test('Render reference rejects changed original code before trusting primitive constants', fixture, () => {
  const changed = Buffer.from(readFileSync(ELF)); changed[0x79098] ^= 1;
  assert.throws(() => readRenderContract(changed), /Unreviewed native binary/);
});

test('All29 Grasp children and the Digi panel are measured from pinned original records', fixture, () => {
  const images = art(), grasp = images['i/MGR_MINI_10'], panel = images['i/IMG_MINI_B_04'];
  assert.equal(grasp.length, 29);
  assert.deepEqual(grasp.map((i) => [i.width, i.height]), [
    ...Array.from({ length: 12 }, () => [28, 28]), ...Array.from({ length: 13 }, () => [23, 22]),
    [23, 21], [23, 22], [23, 22], [163, 69],
  ]);
  assert.equal(panel.length, 1); assert.equal(panel[0].width, 161); assert.equal(panel[0].height, 191);
  const changed = Buffer.from(original(ART_PINS[0])); changed[10] ^= 1;
  assert.throws(() => originalDimensions(changed, ART_PINS[0]), /Unreviewed original art/);
});

test('Packed dimension inspection supports both flag states but rejects invalid storage; no pixel interpretation claim', () => {
  for (const kind of [4, 8, 0x14, 0x18]) {
    const bytes = Buffer.alloc(9); bytes[0] = kind; bytes[1] = 1; bytes.writeUInt16LE(1, 2); bytes.writeUInt16LE(1, 4);
    assert.deepEqual(packedDimensions(bytes), { width: 1, height: 1 });
    assert.throws(() => packedDimensions(bytes.subarray(0, 8)), /exact EOF/);
  }
  assert.throws(() => packedDimensions(Buffer.alloc(2)), /header/);
  const bad = Buffer.alloc(9); bad[0] = 2; bad[1] = 1; bad.writeUInt16LE(1, 2); bad.writeUInt16LE(1, 4);
  assert.throws(() => packedDimensions(bad), /dimension-only/);
});

test('Fresh Grasp content includes the upper hint,131-square backing, selected glyph and three nested rectangles', fixture, () => {
  const out = nativeGraspContent(state(), contract(), art());
  assert.deepEqual(out.header, [{ child: 28, x: 39, y: 96, width: 163, height: 69 }]);
  assert.deepEqual(out.backing, [{ x: 54, y: 171, w: 131, h: 131, color: '#2a2924' }]);
  assert.equal(out.tiles.length, 16); assert.equal(out.tiles[0].brightness, -15);
  assert.deepEqual(out.glyphs, [{ child: 12, x: 61, y: 178, width: 23, height: 22, brightness: 0, blendMode: 4 }]);
  assert.deepEqual(out.cursor, [
    { kind: 'outline', x: 57, y: 174, w: 30, h: 30, color: '#dcdcd8' },
    { kind: 'outline', x: 58, y: 175, w: 28, h: 28, color: '#dcdcd8' },
    { kind: 'outline', x: 59, y: 176, w: 26, h: 26, color: '#42403b' },
  ]);
});

test('Held tile shifts two pixels down and wins brightness priority when cursor and selection overlap', fixture, () => {
  const c = contract(), images = art();
  const apart = nativeGraspContent(state({ held: 3, cursor: 7 }), c, images);
  assert.equal(apart.tiles[3].y, 177); assert.equal(apart.tiles[3].brightness, -35);
  assert.equal(apart.tiles[7].brightness, -15); assert.equal(apart.glyphs[0].child, 19);
  const same = nativeGraspContent(state({ held: 3, cursor: 3 }), c, images);
  assert.equal(same.tiles[3].brightness, -35); assert.equal(same.glyphs.length, 0);
});

test('Requested swap omits the selected pair before updating state; recovery suppresses cursor and effects', fixture, () => {
  const c = contract(), images = art();
  for (const cursor of [0, 1]) {
    const out = nativeGraspContent(state({ held: 0, cursor, swapStage: 2 }), c, images);
    assert.equal(out.tiles.length, cursor === 0 ? 15 : 14);
    assert.equal(out.cursor.length, 0); assert.equal(out.glyphs.length, 0);
    assert.ok(out.tiles.every((t) => t.brightness === 0));
  }
  const recovered = nativeGraspContent(state({ swapStage: 1 }), c, images);
  assert.equal(recovered.tiles.length, 16); assert.equal(recovered.cursor.length, 0);
  assert.ok(recovered.tiles.every((t) => t.brightness === 0));
});

test('Cursor geometry is static for every position; the render reference does not consume or mutate state', fixture, () => {
  const c = contract(), images = art();
  for (let cursor = 0; cursor < 16; cursor += 1) {
    const s = Object.freeze({ ...state({ cursor }), tiles: Object.freeze(state().tiles) });
    const a = nativeGraspContent(s, c, images), b = nativeGraspContent({ ...s, frameCounter: 100 }, c, images);
    assert.deepEqual(a, b); assert.equal(a.cursor[0].x, 57 + (cursor % 4) * 32);
    assert.equal(a.cursor[0].y, 174 + Math.floor(cursor / 4) * 32);
  }
});

test('Render oracle rejects malformed boards, unreviewed phases and invalid pending swaps', fixture, () => {
  for (const extras of [{ tiles: [0] }, { tiles: Array(16).fill(0) }, { cursor: 16 }, { held: -2 }, { swapStage: 3 }, { swapStage: 2 }, { slot: 4 }]) {
    assert.throws(() => nativeGraspContent(state(extras), contract(), art()), /Reviewed Grasp render state/);
  }
});

test('Actual host harness accepts supplied background environment and complete original-dimension banks', fixture, async () => {
  const images = art(), h = createRop3MiniHost(extractGaugeHost(readRop3HostSources(ROOT)), rules, painter, artContract);
  let roll = 0; h.start(4, { ctx: { rng: () => roll++ % 12 }, closeIntro: false, env: { backImgIdx: 4 }, images });
  h.paint(); assert.equal(h.plan().backImgIdx, 4); assert.equal(h.state().popup, 'intro');
  h.key('Enter'); await h.pump(150); assert.equal(h.plan().backImgIdx, 4);
  h.start(10, { images }); assert.equal(h.state().held, -1); h.paint();
  assert.ok(h.images().every((call) => Number.isInteger(call.child)));
});

test('Rendering audit covers declared components and host routes without claiming unsealed or pixel parity', fixture, async () => {
  const r = await runRenderAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.tools_unchanged, true); assert.deepEqual(r.checks.map((c) => c.cases), [16, 20, 8704, 4, 5]);
  assert.equal(r.cases, 8749); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.host_traces.length, 5); assert.equal(r.host_traces.at(-1).frames.length, 5);
  assert.equal(r.original_art[0].dimensions.length, 29); assert.equal(Object.keys(r.host_sha256).length, 14); // includes text/env seams, both real v6 delivery helpers and the keydown/keyup owners
  assert.ok(r.not_checked.some((s) => s.includes('HSB numerical')));
  // No known web bug count is pinned as the required outcome of this test.
  await assert.rejects(runRenderAudit(ROOT), /fresh process/);
});

test('Rendering CLI is fail-closed on unknown options and cannot replace existing evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-digi-grasp-render-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-render-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-render-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-return.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-return", async () => {
  const state = __imp_1_state;
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const recordPath = (pin) => resolve(ROOT, '.analysis/rop3/analysis/records', pin.file);
const fixture = { skip: ![ELF, ...RETURN_RECORDS.map(recordPath), resolve(ROOT, 'public/assets3/maps.json')].every(existsSync) && 'Original Pack3 return fixtures unavailable' };
const app = () => readRop3HostLaneSources(ROOT);
const scenes = () => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/maps.json'))).scenes;
const hash = (b) => createHash('sha256').update(b).digest('hex');

test('Return contract pins real text WAIT/OK branches, both exit pauses and slot7 clock/outcome constants', fixture, () => {
  const c = readReturnContract(readFileSync(ELF));
  assert.equal(c.successBit, 60); assert.equal(c.failureBit, 61); assert.equal(c.durationMs, 8000); assert.equal(c.pressStep, 4);
  assert.equal(c.reviewed.length, 9); assert.ok(c.reviewed.every((r) => /^[0-9a-f]{64}$/.test(r.sha256)));
});

test('Return reference rejects an altered original ELF', fixture, () => {
  const b = Buffer.from(readFileSync(ELF)); b[100] ^= 1;
  assert.throws(() => readReturnContract(b), /Unreviewed native binary/);
});

test('Both complete original return records match staged condition/function chunks and CP949 strings', fixture, () => {
  for (const pin of RETURN_RECORDS) {
    const staged = scenes().find((s) => s.id === pin.scene), r = readReturnRecord(readFileSync(recordPath(pin)), pin, staged);
    assert.equal(r.conditions.length, staged.conditions.count); assert.equal(r.functions.length, staged.functions.count);
    assert.equal(r.texts.length, staged.strings.count); assert.equal(r.room, staged.header.room);
  }
});

test('Return script pins reject changed SHA or size', fixture, () => {
  const pin = RETURN_RECORDS[0], b = readFileSync(recordPath(pin)), s = scenes().find((s) => s.id === pin.scene);
  assert.throws(() => readReturnRecord(b, { ...pin, sha256: '0'.repeat(64) }, s), /Unreviewed original/);
  assert.throws(() => readReturnRecord(b, { ...pin, size: b.length + 1 }, s));
});

test('Return record parser independently rejects malformed framing and trailing bytes', fixture, () => {
  const pin = RETURN_RECORDS[0], raw = readFileSync(recordPath(pin)), s = scenes().find((s) => s.id === pin.scene);
  for (const make of [(b) => { b[0] = 3; return b; }, (b) => Buffer.concat([b, Buffer.from([0])]), (b) => b.subarray(0, b.length - 1)]) {
    const b = make(Buffer.from(raw)); assert.throws(() => readReturnRecord(b, { ...pin, size: b.length, sha256: hash(b) }, s));
  }
});

test('Return record checks do not trust staged bytecode or displayed text just because its source manifest is pinned', fixture, () => {
  const pin = RETURN_RECORDS[0], b = readFileSync(recordPath(pin)), original = scenes().find((s) => s.id === pin.scene);
  for (const corrupt of [(s) => { s.functions.chunks[0].hex = '00'; }, (s) => { s.strings.entries[19].text = 'changed'; }, (s) => { s.header.room ^= 1; }]) {
    const s = structuredClone(original); corrupt(s); assert.throws(() => readReturnRecord(b, pin, s));
  }
});

test('Return host extracts six unique app functions and the actual minigameResolve adapter', () => {
  const h = extractReturnHost(app());
  assert.deepEqual(Object.keys(h.hashes).sort(), ['minigameResolve', 'resolveRoP3Minigame', 'rop3MiniKeyForEvent', 'rop3MiniStep', 'rop3MiniTextFn', 'rop3MiniRoomEnv', 'rop3RenderRoomWithBand'].sort()); // + the native-frame host seam helpers
  assert.ok(h.source.includes('rop3.session.resolveMinigame(pack)'));
  assert.throws(() => extractReturnHost('function rop3MiniStep(){}'), /Missing return seam/);
});

test('Host extraction hashes implementation changes without pinning the current broken drain', () => {
  const source = app(), first = extractReturnHost(source), second = extractReturnHost(source.map((text) => text.replace('async function resolveRoP3Minigame(c, s) {', 'async function resolveRoP3Minigame(c, s) {\nvoid 0;')));
  assert.notEqual(first.hashes.resolveRoP3Minigame, second.hashes.resolveRoP3Minigame);
  assert.throws(() => extractReturnHost([...source, 'function resolveRoP3Minigame(){}']), /Duplicate return seam/);
});

test('Dimension renderer uses exact staged dimensions and transparent placeholders, rejecting unknown images', async () => {
  const r = dimensionRenderer({ images: [{ src: 'assets3/a.png', width: 7, height: 9 }] });
  const i = await r.loadImage('/assets3/a.png', 'rgba'); assert.equal(i.width, 7); assert.equal(i.height, 9);
  assert.equal(i.px.length, 7 * 9 * 4); assert.ok(i.px.every((b) => b === 0));
  await assert.rejects(r.loadImage('missing.png'), /Unique staged image/);
  assert.equal(r.loads.length, 1);
});

function controlBoot({ renderError = false, resolveError = false } = {}) {
  const chunk = (hex) => ({ id: 0, position: 0, length: hex.length / 2, hex });
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [chunk('00')] }, functions: { count: 1, chunks: [chunk('1707ff')] }, strings: { count: 0, entries: [] } };
  const session = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0, endSections: null });
  session.enterMap(0); session.tick(); assert.equal(session.wait, 'minigame');
  if (resolveError) session.resolveMinigame = () => { throw new Error('resolve unavailable'); };
  return { session, currentSceneId: 0, syncSceneFromVm() {}, runToIdle() {},
    async renderRoom() { if (renderError) throw new Error('renderer unavailable'); return { roomId: 0 }; } };
}

test('Actual return handler can preserve the real VM verdict with a non-auto-answering drain control', async () => {
  const boot = controlBoot(), host = createReturnHost(extractReturnHost(app()), boot, rules, state);
  host.key('Enter');
  for (let i = 0; i < 26 && host.state()?.popup === 'play'; i += 1) host.key('Enter');
  assert.equal(host.state().popup, 'success'); await host.finish();
  // MiniGame_ExitMiniGame @0x7d5a0 only requests loader4; the origin re-entry
  // is the next frame's LoadFrame_Process/Finalize. MiniGame_ExitMiniGame
  // @0x7d538 and MiniGame_Render @0x7dd98 (freed mini-info @0x7ddd0-@0x7ddd8)
  // paint nothing, so the exit frame performs NO room render (S21-09).
  assert.equal(boot.session.wait, 'loader'); assert.equal(host.dataset.rop3MiniLatched, '60'); assert.equal(host.dataset.rop3MiniOutcome, 'success');
  // S13-03 / S21-09: MiniGame_ExitMiniGame @0x7d538 does not paint the room on acknowledgement
  assert.equal(host.events.filter((e) => e.type === 'room-render').length, 0);
});

test('Actual timeout verdict remains failure and clears the pending minigame', async () => {
  const boot = controlBoot(), host = createReturnHost(extractReturnHost(app()), boot, rules, state);
  host.key('Enter'); host.tick(8000); assert.equal(host.state().popup, 'failure'); await host.finish();
  assert.equal(host.dataset.rop3MiniLatched, 'fail:61'); assert.equal(host.dataset.rop3MiniOutcome, 'failure');
  assert.equal(boot.session.pendingRequest?.type === 'minigame', false);
});

test('Return host rejects a finish before the result rather than fabricating a verdict', async () => {
  const host = createReturnHost(extractReturnHost(app()), controlBoot(), rules, state);
  await assert.rejects(host.finish()); assert.equal(host.state().popup, 'intro');
});

test('Return handler failure is a failed audit, not a supposed native-parity mismatch', async () => {
  const host = createReturnHost(extractReturnHost(app()), controlBoot({ resolveError: true }), rules, state);
  host.key('Enter'); host.tick(8000);
  await assert.rejects(host.finish(), /Do not interpret harness/);
  assert.equal(host.dataset.rop3MiniOutcome, 'error');
});

test('Return exit boundary owns no room render; renderer work belongs to the next loader frame', async () => {
  // S21-09: MiniGame_ExitMiniGame @0x7d538 installs lw4 and MiniGame_Render
  // @0x7dd98 returns on the freed mini-info (@0x7ddd0-@0x7ddd8) without
  // drawing. The renderer failure path therefore cannot fire on the exit
  // frame; it belongs to the next LoadFrame_Process/Finalize render.
  const boot = controlBoot({ renderError: true });
  const host = createReturnHost(extractReturnHost(app()), boot, rules, state);
  host.key('Enter'); host.tick(8000);
  await host.finish();
  assert.equal(host.dataset.rop3MiniOutcome, 'failure');
  assert.equal(boot.events?.filter?.((e) => e.type === 'room-render').length ?? 0, 0);
});

test('Original local return routes retain setup inputs and native wait provenance without certifying unsealed parity', fixture, async () => {
  const r = await runReturnAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.routes.length, 2); assert.equal(r.cases, 6); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.checks.find((c) => c.id === 'return-verdict-control').mismatches, 0);
  // [P3-C20] the return script PARKS on its first authored text; no host path
  // answers a player wait, and the renderer stays on the origin scene.
  assert.equal(r.checks.find((c) => c.id === 'return-player-waits').mismatches, 0);
  assert.equal(r.checks.find((c) => c.id === 'return-render-scene').mismatches, 0);
  for (const route of r.routes) {
    assert.equal(route.setup.request.slot, 7); assert.equal(route.setup.inputs.length, 13);
    assert.equal(route.expected_first_player_wait.opcode, 56); assert.equal(route.expected_first_player_wait.map, 39);
    assert.equal(route.dataset.rop3MiniOutcome, route.outcome); assert.equal(route.render.length, 0); // S21-09: the exit frame paints nothing
    assert.deepEqual(route.after, { map: 39, wait: 'loader', renderScene: 39, textId: null });
    assert.equal(route.uncommanded_answers.length, 0, 'the return handler answers no player wait');
    assert.equal(route.dataset.rop3MiniSwitch, route.control.expected_latch, 'the SUC/FAIL bit is still set at the resolve instant');
  }
  assert.match(r.not_checked.join(' '), /not a route from New Game/);
  // Do not require the current auto-answer or stale scene to persist.
  await assert.rejects(runReturnAudit(ROOT), /fresh process/);
});

test('[P3-C20] the actual return handler never drains: the origin parks on its first authored text with the bit still set', fixture, async () => {
  const read = (p) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', p)));
  const manifest = read('manifest.json');
  const fetchJson = async (p) => read(p);
  const bootAt = () => createRoP3Boot({ renderer: dimensionRenderer(manifest), fetchJson, href: 'http://audit.invalid/?game=3' });
  const cases = [
    { outcome: 'success', textId: 19, bit: 60, otherBit: 61 },
    { outcome: 'failure', textId: 13, bit: 61, otherBit: 60 },
  ];
  for (const { outcome, textId, bit, otherBit } of cases) {
    const boot = await bootAt();
    await setupOriginalPressRoute(boot);
    // A live return must never drain; the thrower proves the handler does not.
    boot.runToIdle = () => { throw new Error('[P3-C20] a live return must never drain'); };
    const live = createReturnHost(extractReturnHost(app()), boot, rules, state);
    live.key('Enter'); // close the intro
    for (let now = 50; live.state().popup === 'play' && now <= 8000; now += 50) {
      if (outcome === 'success') live.key('Enter');
      if (live.state().popup === 'play') live.tick(now);
    }
    assert.equal(live.state().popup, outcome, `${outcome}: the rules reach the target result`);
    await live.finish(); // resolves rop3MiniOutcome without any advance/select/popup call
    const s = boot.session;
    let n = 0;
    while (n < 400 && s.wait !== 'dialogue') { s.tick(); n += 1; }
    assert.equal(s.wait, 'dialogue', `${outcome}: the origin re-entry parks on authored text`);
    assert.equal(s.dialogue.textId, textId, `${outcome}: first authored text`);
    assert.equal(s.dialogue.opcode, 56, `${outcome}: op56 tap box`);
    assert.equal(s.dialogue.dwell, null, `${outcome}: tap box carries no dwell`);
    assert.equal(state.getSwitchEventRop3(s.game, bit), 1, `${outcome}: SUC/FAIL bit ${bit} is still set at the park`);
    assert.equal(s.mapId, 39, `${outcome}: the park holds the origin map`);
    for (let i = 0; i < 30; i += 1) s.tick();
    assert.equal(s.wait, 'dialogue', `${outcome}: 30 frames leave the box parked (tickMovie @0x49f94)`);
    assert.equal(s.dialogue.textId, textId, `${outcome}: the text did not advance without a key`);
    assert.equal(state.getSwitchEventRop3(s.game, otherBit), 0, `${outcome}: the other bit stays clear`);
  }
});

test('Return CLI rejects unknown switches and never overwrites an existing result', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-return-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-return-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-return-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3-static-render.test.js ---
await __suiteDescribe("rop-audit-fast-rop3-static-render", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readStaticContract(readFileSync(ELF)), art = () => loadOriginalArt(ROOT, STATIC_ART_PINS);
const CAL = 'i/MGR_MINI_01', LIGHT = 'i/MGR_MINI_02', PUZZLE = 'i/MGR_MINI_11', RULE = 'i/MGR_MINI_12', GUI = 'i/MGR_GUI', TIMER = 'i/MGR_TIMER';
const lightState = (extra = {}) => ({ variant: 0, mask: 0, attempts: 5, combo: 0, popup: 'play', ...extra });
const painterFor = (paint) => ({ describeRoP3MinigameDraw: () => ({ draws: [] }), paintRoP3Minigame: paint });
const hash = (b) => createHash('sha256').update(b).digest('hex');

test('Static contract resolves true calendar and Light signed GOT tables and original resource banks', fixture, () => {
  const c = contract(); assert.deepEqual(c.monthX, [-23, -11]); assert.equal(c.monthY, -64);
  assert.deepEqual(c.day, [-82, 23, 3, 24]); assert.deepEqual(c.lightX, [-60, -31, 0, 27, -71]);
  assert.deepEqual(c.lightY, [-65, -37, -10, 18, 67]); assert.deepEqual(c.counterColors, [0xb7823a, 0x434343]);
  assert.equal(c.arrowColor, 0x737373); assert.equal(c.units.length, 4); assert.equal(c.stamps.length, 17); assert.equal(c.starts.length, 6);
});

test('Static contract rejects an unreviewed native ELF before reading apparently valid tables', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x797ac] ^= 1;
  assert.throws(() => readStaticContract(bytes), /Unreviewed native binary/);
});

test('Dimension loader distinguishes a one-child MGR group from a raw one-image IMG without guessing', () => {
  const raw = Buffer.alloc(11); raw[0] = 4; raw[1] = 1; raw.writeUInt16LE(2, 2); raw.writeUInt16LE(3, 4);
  const group = Buffer.alloc(raw.length + 8); group.writeUInt32LE(1); group.writeUInt32LE(raw.length, 4); raw.copy(group, 8);
  const pin = (b, grouped = false) => ({ name: 'test', sha256: hash(b), children: 1, grouped });
  assert.deepEqual(originalDimensions(raw, pin(raw)), [{ width: 2, height: 3 }]);
  assert.deepEqual(originalDimensions(group, pin(group, true)), [{ width: 2, height: 3 }]);
  assert.throws(() => originalDimensions(group, pin(group)), /packed format/);
  assert.throws(() => originalDimensions(raw, pin(raw, true)));
  const extra = Buffer.concat([group, Buffer.from([0])]);
  assert.throws(() => originalDimensions(extra, pin(extra, true)), /Grouped art exact EOF/);
  assert.throws(() => originalDimensions(group, { ...pin(group, true), sha256: hash(raw) }), /Unreviewed original art/);
});

test('Six original art records include Rule117x162, Back42x18 and Timer99x14 without claiming pixel equivalence', fixture, () => {
  const a = art(); assert.equal(a.evidence.length, 6);
  assert.deepEqual(a.evidence.find((e) => e.name === RULE).dimensions, [{ width: 117, height: 162 }]);
  for (const child of [5, 28]) assert.deepEqual([a.images[GUI][child].width, a.images[GUI][child].height], [42, 18]);
  assert.deepEqual([a.images[TIMER][1].width, a.images[TIMER][1].height], [99, 14]);
  assert.ok(a.evidence.every((e) => e.png_check.includes('NOT checked')));
});

test('Calendar generation domain has118 unique witnessed codes,13 with a two-digit month', () => {
  const codes = generatedCalendarCodes(); assert.equal(codes.length, 118);
  assert.equal(new Set(codes.map((a) => a.join(','))).size, 118); assert.equal(codes.filter((a) => a[0] === 1).length, 13);
  assert.ok(codes.every((a) => new Set(a).size === 4 && a[2] * 10 + a[3] <= 28));
  assert.deepEqual([...new Set(codes.map(([a, b]) => a * 10 + b))].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);
});

test('Calendar two-digit month draws tens then returns to the common ones-digit branch', fixture, () => {
  const c = contract(), a = art(), months = (answer) => nativeCalendarImages(answer, c, a.images).filter((i) => i.src === CAL && i.child === 1);
  assert.deepEqual(months([0, 1, 2, 3]).map(({ sx, x, y, w, h }) => [sx, x, y, w, h]), [[12, 109, 136, 12, 18]]);
  assert.deepEqual(months([1, 0, 2, 3]).map(({ sx, x }) => [sx, x]), [[12, 97], [0, 109]]);
  assert.deepEqual(months([1, 2, 0, 3]).map(({ sx, x }) => [sx, x]), [[12, 97], [24, 109]]);
});

test('Calendar day offset is one-based and the selected GUI call is last', fixture, () => {
  const c = contract(), a = art();
  for (const [code, xy] of [[[0, 1, 2, 3], [61, 275]], [[1, 2, 0, 3], [84, 203]]]) {
    const out = nativeCalendarImages(code, c, a.images); assert.deepEqual([out.at(-2).x, out.at(-2).y], xy);
    assert.deepEqual(out.at(-1), nativeExitImage(a.images));
  }
});

test('Rule anchor0x12 centers odd-width art while GUI0x24 anchors Back to the lower right', fixture, () => {
  const a = art(), out = nativeRuleImages(a.images);
  assert.deepEqual(out.map(({ src, child, x, y }) => [src, child, x, y]), [[RULE, 0, 62, 119], [GUI, 5, 198, 382]]);
  assert.deepEqual(nativeExitImage(a.images, true), { ...out[1], child: 28 });
  assert.throws(() => nativeExitImage(a.images, 1));
});

test('Puzzle draws Back first followed by eight grid tiles, skips99 and adds no synthetic panel', fixture, () => {
  const a = art(), board = [99, 0, 1, 2, 3, 4, 5, 6, 7], out = nativePuzzleImages(board, a.images);
  assert.equal(out.length, 9); assert.deepEqual(out[0], nativeExitImage(a.images));
  assert.deepEqual(out.slice(1).map(({ child, x, y }) => [child, x, y]), [
    [0, 97, 119], [1, 142, 119], [2, 52, 164], [3, 97, 164], [4, 142, 164], [5, 52, 209], [6, 97, 209], [7, 142, 209],
  ]);
  assert.ok(out.slice(1).every((i) => i.src === PUZZLE && i.w === 45 && i.h === 45));
});

test('Light child0 uses top-center anchor and all16 bulbs use the true separate X/Y tables', fixture, () => {
  const c = contract(), a = art(), out = nativeLightImages(lightState({ mask: 65535 }), c, a.images);
  assert.deepEqual(out[0], { src: LIGHT, child: 0, sx: 0, sy: 0, w: 120, h: 124, x: 60, y: 129 });
  const bulbs = out.filter((i) => i.src === LIGHT && i.child === 1); assert.equal(bulbs.length, 16);
  assert.deepEqual(bulbs.map((i) => [i.x, i.y]), [135, 163, 190, 218].flatMap((y) => [60, 89, 120, 147].map((x) => [x, y])));
});

test('Light previews select all96 three-pixel children from the actual six stamp indices for each variant', fixture, () => {
  const c = contract(), a = art();
  for (let variant = 0; variant < 4; variant += 1) {
    const out = nativeLightImages(lightState({ variant }), c, a.images).filter((i) => i.src === LIGHT && i.child >= 2);
    assert.equal(out.length, 96);
    for (const [i, p] of out.entries()) {
      const unit = Math.floor(i / 16), bit = i % 16;
      assert.deepEqual([p.child, p.x, p.y, p.w, p.h], [2 + c.stamps[c.units[variant][unit]][bit], 56 + 23 * unit + 4 * (bit % 4), 270 + 4 * Math.floor(bit / 4), 3, 3]);
    }
  }
});

test('Light counter divides99px strip by11, retains leading zero and colors five inner bars for0..5 attempts', fixture, () => {
  const c = contract(), a = art();
  for (let attempts = 0; attempts <= 5; attempts += 1) {
    const digits = nativeLightImages(lightState({ attempts }), c, a.images).filter((i) => i.src === TIMER);
    assert.deepEqual(digits.map(({ sx, sy, w, h, x, y }) => [sx, sy, w, h, x, y]), [[0, 0, 9, 14, 38, 95], [attempts * 9, 0, 9, 14, 47, 95]]);
    const bars = nativeLightCounterFills(attempts, c); assert.equal(bars.length, 5);
    assert.equal(bars.filter((b) => b.color === '#b7823a').length, attempts);
    assert.deepEqual(bars.map(({ x, y, w, h }) => [x, y, w, h]), [38, 50, 62, 74, 86].map((x) => [x, 112, 11, 2]));
  }
});

test('Light four arrows have26 original row fills and translate23px for every combo selection', fixture, () => {
  const c = contract(), first = nativeLightArrows(0, c); assert.equal(first.length, 26);
  assert.deepEqual(first.slice(0, 7).map(({ x, y, w }) => [x, y, w]), [[52, 274, 1], [51, 275, 2], [50, 276, 3], [49, 277, 4], [50, 278, 3], [51, 279, 2], [52, 280, 1]]);
  assert.deepEqual(first.slice(7, 14).map((p) => p.x), Array(7).fill(74));
  assert.deepEqual(first.slice(14, 20).map((p) => p.w), [11, 9, 7, 5, 3, 1]);
  assert.deepEqual(first.slice(20).map((p) => p.w), [1, 3, 5, 7, 9, 11]);
  assert.deepEqual([first[14].x, first[14].y, first[20].x, first[20].y], [58, 259, 63, 290]);
  assert.ok(first.every((p, i) => p.h === 1 && p.color === (i < 14 ? '#ffffff' : '#737373')));
  for (let combo = 0; combo < 6; combo += 1) assert.deepEqual(nativeLightArrows(combo, c), first.map((p) => ({ ...p, x: p.x + combo * 23 })));
});

test('Light BFS closes all reachable key edges, preserves parents and yields ordinary success and failure routes', fixture, () => {
  const c = contract(), graphs = [0, 1, 2, 3].map((v) => lightReachableGraph(c, v));
  assert.deepEqual(graphs.map((g) => [g.nodes.length, g.edges]), [[663, 1422], [407, 918], [658, 1422], [655, 1404]]);
  for (const g of graphs) {
    const seen = new Set(g.nodes.map((n) => JSON.stringify(n.state))); assert.equal(seen.size, g.nodes.length);
    for (const n of g.nodes) {
      if (n.parent !== -1) assert.deepEqual(nativeLightStep(g.nodes[n.parent].state, n.key, c), n.state);
      if (n.state.popup === 'play') for (const key of [-3, -4, -5]) assert.ok(seen.has(JSON.stringify(nativeLightStep(n.state, key, c))));
    }
    for (const [outcome, keys] of Object.entries(g.routes)) {
      let s = g.nodes[0].state; for (const key of keys) s = nativeLightStep(s, key, c); assert.equal(s.popup, outcome);
    }
  }
  const stamp = c.stamps[c.units[0][0]].reduce((n, b, i) => n | b << i, 0);
  const initial = Object.freeze(lightState({ attempts: 1, mask: 65535 ^ stamp }));
  const won = nativeLightStep(initial, -5, c); assert.equal(won.attempts, 0); assert.equal(won.popup, 'success'); assert.equal(initial.attempts, 1);
});

test('All six original puzzle starts solve with legal numeric keys and do not mutate input boards', fixture, () => {
  const c = contract(), starts = c.starts.map((a) => Object.freeze([...a])), routes = solvePuzzleStarts(starts);
  assert.deepEqual(routes.map((r) => r.length), [24, 20, 26, 20, 24, 24]);
  for (const [n, route] of routes.entries()) {
    const board = [...starts[n]];
    for (const key of route) {
      assert.match(key, /^[1-9]$/); const i = Number(key) - 1, blank = board.indexOf(99);
      assert.ok(Math.abs(i - blank) === 3 || (Math.abs(i - blank) === 1 && Math.floor(i / 3) === Math.floor(blank / 3)));
      [board[i], board[blank]] = [board[blank], board[i]];
    }
    assert.deepEqual(board, [0, 1, 2, 3, 4, 5, 6, 7, 99]); assert.deepEqual(starts[n], c.starts[n]);
  }
  assert.deepEqual(solvePuzzleStarts([[0, 1, 2, 3, 4, 5, 6, 7, 99]]), [[]]);
});

test('Static oracles reject malformed states and clips rather than silently normalize out-of-domain inputs', fixture, () => {
  const c = contract(), a = art();
  assert.throws(() => nativeCalendarImages([2, 1, 0, 3], c, a.images), /calendar answer/);
  assert.throws(() => nativePuzzleImages(Array(9).fill(0), a.images), /puzzle permutation/);
  assert.throws(() => solvePuzzleStarts([[0, 1]]), /puzzle permutation/);
  for (const extra of [{ variant: 4 }, { mask: -1 }, { mask: 65536 }, { combo: 6 }, { attempts: 6 }, { popup: 'unknown' }]) {
    assert.throws(() => nativeLightImages(lightState(extra), c, a.images), /Light domain/);
  }
  assert.throws(() => nativeLightStep(lightState(), 53, c), /LEFT\/RIGHT\/OK/);
  assert.throws(() => nativeLightStep(lightState({ popup: 'success' }), -5, c));
  assert.throws(() => nativeLightCounterFills(-1, c), /attempt range/); assert.throws(() => nativeLightArrows(6, c), /combo range/);
  assert.throws(() => imageBox(a.images, CAL, 1, 0, 0, 9, [119, 0, 12, 18]));
});

test('Painter projection can match corrected native images and fills without requiring existing game defects', fixture, () => {
  const c = contract(), a = art(), s = lightState({ mask: 33, attempts: 3, combo: 2 });
  const expected = nativeLightImages(s, c, a.images), fills = [...nativeLightCounterFills(s.attempts, c), ...nativeLightArrows(s.combo, c)];
  const painter = painterFor((ctx) => {
    for (const p of expected) ctx.drawImage(a.images[p.src][p.child], p.sx, p.sy, p.w, p.h, p.x, p.y, p.w, p.h);
    for (const p of fills) { ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.w, p.h); }
  });
  assert.deepEqual(webStaticContent(painter, s, a), { images: expected, fills, other: [] });
});

test('Painter projection fails closed for unreviewed image/fill alpha, blending, scale, filter or state balance', fixture, () => {
  const a = art(), im = a.images[CAL][0], project = (paint) => webStaticContent(painterFor(paint), {}, a);
  for (const draw of [(ctx) => ctx.drawImage(im, 0, 0), (ctx) => ctx.fillRect(0, 0, 1, 1)]) {
    assert.throws(() => project((ctx) => { ctx.globalAlpha = 0.5; draw(ctx); }));
    assert.throws(() => project((ctx) => { ctx.globalCompositeOperation = 'lighter'; draw(ctx); }));
  }
  assert.throws(() => project((ctx) => ctx.drawImage({ ...im }, 0, 0)), /Selected original art/);
  assert.throws(() => project((ctx) => ctx.drawImage(im, 0, 0, 1, 1, 0, 0, 2, 2)), /unscaled clips/);
  assert.throws(() => project((ctx) => { ctx.filter = 'brightness(50%)'; }), /pixel filter/);
  assert.throws(() => project((ctx) => ctx.save()));
});

test('Asset loader inspector records changed GUI loading without pinning its present absence', () => {
  const source = 'async function ensureRoP3MiniArt(){await loadRecord("i/MGR_TIMER");}';
  const before = inspectMiniArtLoader(source), after = inspectMiniArtLoader(source.replace('}', 'await loadRecord("i/MGR_GUI");}'));
  assert.deepEqual(before.literal_records, [TIMER]); assert.deepEqual(after.literal_records, [TIMER, GUI]);
  assert.notEqual(before.sha256, after.sha256); assert.match(after.scope, /not executed/);
  assert.throws(() => inspectMiniArtLoader('function renamed(){}'));
});

test('Static audit covers declared finite domains and actual host routes but never certifies unsealed or whole-game parity', fixture, async () => {
  const r = await runStaticRenderAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.deepEqual(r.checks.slice(0, 16).map((c) => c.cases), [17, 118, 118, 6, 1, 550, 362880, 362880, 4, 2383, 2383, 4, 24, 24, 24, 5166]);
  const frames = r.host_traces.reduce((n, t) => n + t.frames.length, 0); assert.equal(frames, 209); assert.equal(r.host_traces.length, 18);
  assert.deepEqual(r.checks.slice(16).map((c) => c.cases), [frames, frames]); assert.equal(r.cases, 736582 + frames * 2);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.script_sites.chunks, 3774); assert.equal(r.script_sites.sites.length, 9); assert.equal(Object.keys(r.host_sha256).length, 14); // includes text/env seams, both real v6 delivery helpers and the keydown/keyup owners
  assert.equal(r.original_art.length, 6); assert.equal(r.reachability.calendar_codes, 118); assert.match(r.not_checked.join(' '), /unreachable parity class/);
  // No assertion freezes a current game mismatch count, omitted graphic or wrong coordinate.
  await assert.rejects(runStaticRenderAudit(ROOT), /fresh process/);
});

test('Static CLI rejects unknown flags and never overwrites an existing result file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-static-render-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-static-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-static-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop3.test.js ---
await __suiteDescribe("rop-audit-fast-rop3", async () => {
const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');

test('Pack 3 gauge width reproduces signed-multiply division, not rounding', () => {
  for (let value = 0; value <= 100; value += 1) assert.equal(nativeGaugeWidth(value), Math.floor(value * 157 / 100));
  assert.equal(nativeGaugeWidth(12), 18);
  for (const invalid of [-1, 101, 1.5, NaN]) assert.throws(() => nativeGaugeWidth(invalid), /0\.\.100/);
});

test('ARM jump table uses PC+8 and sign-extends backward branches', () => {
  const bytes = Buffer.alloc(8);
  bytes.writeUInt32LE(0xea000001, 0);
  bytes.writeUInt32LE(0xeafffffc, 4);
  assert.deepEqual(decodeBranchTable(bytes, 0x1000), [0x100c, 0xffc]);
  assert.throws(() => decodeBranchTable(Buffer.alloc(4), 0x1000), /unconditional ARM B/);
  assert.throws(() => decodeBranchTable(Buffer.alloc(3), 0x1000), /whole ARM/);
});

test('Pack 3 oracle refuses any binary not directly reviewed', () => {
  assert.throws(() => readReviewedRop3Native(Buffer.alloc(1024)), /Unreviewed native binary/);
});

test('gauge extractor accepts overlay or native segment plans, without pinning the current game bug', () => {
  const rect = (x, w, h = 14) => ({ x, y: 187, w, h });
  assert.deepEqual(gaugeGeometry([rect(42, 157, 7), rect(42, 19, 7)], 12), { filled_width: 19, height_matches: false });
  assert.deepEqual(gaugeGeometry([rect(42, 18), rect(60, 139)], 12), { filled_width: 18, height_matches: true });
  assert.deepEqual(gaugeGeometry([rect(42, 157), rect(42, 18)], 12), { filled_width: 18, height_matches: true });
  assert.deepEqual(gaugeGeometry([rect(42, 157)], 100), { filled_width: 157, height_matches: true });
  assert.deepEqual(gaugeGeometry([rect(42, 157)], 0), { filled_width: 0, height_matches: true });
  assert.throws(() => gaugeGeometry([], 12), /structure changed/);
  assert.throws(() => gaugeGeometry([rect(42, 157)], 12), /structure changed/);
  assert.throws(() => gaugeGeometry([rect(42, 18), rect(61, 139)], 12), /structure changed/);
});

test('Pack 3 finite rule and actual painter coverage remains explicitly partial', {
  skip: !existsSync(resolve(ROOT, '.analysis/rop3/native/guest3.arm32')) && 'local reviewed ARM binary is not available',
}, async () => {
  const result = await runFastAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true);
  const rows = Object.fromEntries(result.checks.map((row) => [row.id, row]));
  assert.equal(rows['light-variant-table'].cases, 4);
  assert.equal(rows['light-press'].cases, 9437184);
  assert.equal(rows['light-key'].cases, 6600);
  assert.equal(rows['gauge-draw-geometry'].cases, 404);
  assert.equal(result.cases, 9444192);
  assert.equal(result.mismatches, result.checks.reduce((sum, row) => sum + row.mismatches, 0));
  assert.equal(result.gauge_example.gauge, 12);
  assert.equal(result.gauge_example.native_calls_relative[0].h, 14);
  assert.ok(result.not_checked.length > 0);
  // Do not pin known game bugs as permanent requirements: a game fix may
  // legitimately change the mismatch totals while preserving coverage.
  await assert.rejects(runFastAudit(ROOT, { measureSource: false }), /fresh process/);
});
});
