import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { RETURN_RECORDS, createReturnHost, dimensionRenderer, extractReturnHost, readReturnContract, readReturnRecord,
  runReturnAudit, setupOriginalPressRoute } from '../tools/rop-audit/rop3-return-fast-audit.mjs';
import * as rules from '../src/game/rop3/minigames/index.js';
import * as state from '../src/game/rop3/state3.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const recordPath = (pin) => resolve(ROOT, '.analysis/rop3/analysis/records', pin.file);
const fixture = { skip: ![ELF, ...RETURN_RECORDS.map(recordPath), resolve(ROOT, 'public/assets3/maps.json')].every(existsSync) && 'Original Pack3 return fixtures unavailable' };
const app = () => readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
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
  const source = app(), first = extractReturnHost(source), second = extractReturnHost(source.replace('function resolveRoP3Minigame(s) {', 'function resolveRoP3Minigame(s) {\nvoid 0;'));
  assert.notEqual(first.hashes.resolveRoP3Minigame, second.hashes.resolveRoP3Minigame);
  assert.throws(() => extractReturnHost(`${source}\nfunction resolveRoP3Minigame(){}`), /Duplicate|already been declared/);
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
  host.key('Enter'); for (let i = 0; i < 26; i += 1) host.key('Enter');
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
