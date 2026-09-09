import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { R_ROUTE_RECORDS, R_ROUTE_ROOMS, liveRRouteTarget, readRRouteContract, readRRouteRoom,
  readRRouteScripts, runRClockRouteAudit, setupRReleaseRoute } from '../tools/rop-audit/rop3-rclock-route-fast-audit.mjs';
import { dimensionRenderer } from '../tools/rop-audit/rop3-return-fast-audit.mjs';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import * as sprite from '../src/render/rop3/sprite.js';
import * as scenario from '../src/game/rop3/scenario.js';
import * as cursor from '../src/game/rop3/cursor3.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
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
