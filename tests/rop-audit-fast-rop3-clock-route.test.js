import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { classifyPollErrors, clockSnapshot, createClockRouteHost, extractClockRouteHost, readClockRouteContract,
  readClockRouteRecord, runClockRouteAudit, setupTimedPressRoute } from '../tools/rop-audit/rop3-clock-route-fast-audit.mjs';
import { CLOCK_RECORDS } from '../tools/rop-audit/rop3-gameclock-fast-audit.mjs';
import { dimensionRenderer } from '../tools/rop-audit/rop3-return-fast-audit.mjs';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import * as rules from '../src/game/rop3/minigames/index.js';
import * as contract from '../src/game/rop3/minigames/contract.js';
import * as touch from '../src/game/rop3/minigames/touch.js';
import * as layouts from '../src/resources/rop3/touch-layout.js';
import * as sprite from '../src/render/rop3/sprite.js';
import * as state from '../src/game/rop3/state3.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const RECORD = resolve(ROOT, '.analysis/rop3/analysis/records', CLOCK_RECORDS[0].file);
const app = () => readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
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
  const source = app();
  assert.throws(() => extractClockRouteHost(source.replace('async function rop3GameSlice(', 'async function unreviewedSlice(')), /Missing clock route seam/);
  assert.throws(() => extractClockRouteHost(source.replaceAll('minigameAdvanceClock(deltaMs)', 'unreviewedClock(deltaMs)')), /Missing clock route adapter/);
  assert.throws(() => extractClockRouteHost(`${source}\nfunction differentScope(){function rop3GameSlice(){}}`), /Duplicate clock route seam/);
});

test('Clock route source hashes normalize only CRLF, not logic changes', () => {
  const source = app().replace(/\r\n/g, '\n'), h = extractClockRouteHost(source);
  assert.deepEqual(h.hashes, extractClockRouteHost(source.replace(/\n/g, '\r\n')).hashes);
  assert.notEqual(h.hashes.rop3GameSlice, extractClockRouteHost(source.replace('async function rop3GameSlice() {', 'async function rop3GameSlice() { void 1;')).hashes.rop3GameSlice);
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
