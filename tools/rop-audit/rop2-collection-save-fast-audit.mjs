#!/usr/bin/env node

// Reviewed ARM reference + real modular host lanes, extracted app methods and save/gameover adapters.
// No native CPU, browser storage, paint, real-time clock or full story certificate.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { createRop2SessionSeam } from '../../src/packs/rop2/adapters/session-bridge.js';
import { createRop2HostState } from '../../src/packs/rop2/adapters/state.js';
import { readReviewedRop2Native } from './rop2-minigame-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = value => createHash('sha256').update(value).digest('hex');
export const END_SAVE_BANKS = Object.freeze([
  { name: 'keywordBytes', offset: 0x11, size: 42 },
  { name: 'profileSwitchBytes', offset: 0x3b, size: 23 },
  { name: 'listUpCharBytes', offset: 0x1dd, size: 3 },
].map(Object.freeze));
export const END_SAVE_HOST_NAMES = Object.freeze(['saveGameState', 'saveRunRecord', 'saveItemState',
  'saveProfileState', 'installRunSave', 'gameoverId', 'gameoverFlushEndings']);
export const PLAYTIME_CAP = 359999000;
// Native ARM32 oracle for the gameover-modal fixture, from independent native
// execution of EventMgr_Render / QuikSave_Render / SysMenu_ProcessSave (not
// the port): 50 ms fixed frames, authored last sprite frame 7; renders 15/26
// step to state 1/2 and render 57 opens QuikSave @0x43c48, pausing playtime
// @0x45b48; render 58 resumes @0x3fcd0 with no charge; render 59 commits at
// SysMenu_ProcessSave @0x46560 after exactly 57 charged frames. The
// setSwitchEndOn tail @0x40cc4 sets clear count 1 when the ending id is 25.
const NATIVE_GAMEOVER_FRAME_MS = 50;
const NATIVE_GAMEOVER_CHARGED_FRAMES = 57;
const NATIVE_GAMEOVER_PERSIST_FRAME = 59;
const NATIVE_GAMEOVER_CLEAR_COUNT_ENDING = 25;
const NATIVE_GAMEOVER_CLEAR_COUNT_VALUE = 1;
// Fresh-session fixture words: zero-initialised clear/rank, and the fixture
// ticks accrue playtime only, leaving the rank word at its fresh value.
const MODAL_FIXTURE_FRESH_CLEAR_COUNT = 0;
const MODAL_FIXTURE_FRESH_RANK_TIME_MS = 0;
// setSwitchEndOn @0x40c80 applied to the fresh zero ending bank.
function nativeEndingsAfterGameover(endingId) {
  const endings = [0, 0, 0, 0]; endings[endingId >> 3] |= 1 << (endingId & 7); return endings;
}

export function readEndSaveContract(bytes) {
  const native = readReviewedRop2Native(bytes), word = at => native.read(at, 4).readUInt32LE();
  const branch = (at, target, condition = 14) => { const w = word(at);
    assert.equal(w >>> 28, condition); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target); };
  const literal = at => { const w = word(at); assert.equal((w >>> 16) & 15, 15); assert.ok(w & 0x800000); return word(at + 8 + (w & 0xfff)); };
  for (const [at, expected] of [[0x41578, 0xe5cd300c], [0x4159c, 0xe5cd300d],
    [0x41588, 0xe3a0202a], [0x415a8, 0xe3a02017], [0x415e0, 0xe1c700d0],
    [0x41600, 0xe1c700f0], [0x41610, 0xe3500401], [0x4168c, 0xe1c300f0],
    [0x41698, 0xe3a01000], [0x4169c, 0xe3a02f7f], [0x419b0, 0xe1c600f0],
    [0x41a5c, 0xe1c300f0], [0x42b08, PLAYTIME_CAP], [0x74290, 0xe5f36cb1],
    [0x401ec, 0xe35208a5], [0x40274, 0xe352041e], [0x40308, 0xe352045a]]) assert.equal(word(at), expected, `Reviewed instruction @${at.toString(16)}`);
  for (const p of [[0x41558, 0x41694, 11], [0x416a4, 0x41568], [0x415f0, 0x42ad0],
    [0x41604, 0x75d5c], [0x41614, 0x41680, 0], [0x41630, 0x75d5c], [0x4164c, 0x2baf4],
    [0x41650, 0x40d64], [0x41654, 0x40cfc], [0x46560, 0x414d4], [0x4659c, 0x41750],
    [0x4157c, 0x740ec], [0x740f4, 0x40234], [0x740fc, 0x402c0], [0x74104, 0x4019c],
    [0x3ede8, 0x40c80], [0x3edec, 0x43c98]]) branch(...p);
  const got = 0x414ec + literal(0x414d8); assert.equal(got, 0x8bd58);
  const bindings = [[0x41510, 0xa1464], [0x41568, 0x97fa6], [0x41580, 0x97fce],
    [0x41584, 0xa15dc], [0x415a4, 0xa15c4], [0x415b8, 0xa145c],
    [0x415c8, 0x97fa8], [0x41618, 0x8d2e0], [0x41680, 0x8d2e0],
    [0x41994, 0x97fa8], [0x419c8, 0x8d2e0]].map(([at, global]) => {
    const slot = got + literal(at); assert.equal(word(slot), global); return { at, slot, global };
  });
  const spans = [[0x414d4, 636], [0x42ad0, 60], [0x75d5c, 68], [0x46514, 208],
    [0x41994, 208], [0x41ac0, 8], [0x40d64, 144], [0x4019c, 108], [0x40234, 92],
    [0x402c0, 100], [0x740ec, 460], [0x3ed9c, 88], ...bindings.map(b => [b.slot, 4])];
  return { native, bindings, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

function u8(value) { assert.ok(Number.isInteger(value) && value >= 0 && value <= 255, 'Expected u8'); return value; }
function bank(value, size) {
  // Sparse JS banks represent zero-initialized native RAM, not shorter files.
  assert.ok(Array.isArray(value) && value.length <= size, `Expected at most ${size}-byte bank`);
  return Array.from({ length: size }, (_, i) => value[i] === undefined ? 0 : u8(value[i]));
}
function clock(value) { assert.ok(Number.isSafeInteger(value) && value >= 0, 'Expected nonnegative safe clock'); return value; }
export function nativeClockPair(game) {
  const play = Math.min(clock(game.playTimeMs), PLAYTIME_CAP), rank = u8(game.clearCount) === 1 ? play : clock(game.rankTimeMs);
  return { playTimeMs: play, rankTimeMs: rank };
}
export function nativeCollectionPercent(game, endings) {
  bank(endings, 4); bank(game.keywordBytes, 42); bank(game.profileSwitchBytes, 23);
  let count = 0;
  for (let i = 0; i < 30; i++) count += (endings[i >> 3] >> (i & 7)) & 1;
  for (const [bytes, total] of [[game.keywordBytes, 165], [game.profileSwitchBytes, 90]]) {
    for (let i = 0; i < total; i++) if ((bytes[i >> 2] >> ((3 - (i & 3)) * 2)) & 3) count++;
  }
  // Signed SMULL high half, add numerator, ASR8 @74134..74158. Domain 0..285.
  const numerator = BigInt(count * 100), magic = BigInt.asIntN(32, 0xe5f36cb1n);
  return Number((((numerator * magic) >> 32n) + numerator) >> 8n);
}
export function nativeEndSaveRecord(stored, game, endings) {
  assert.ok(stored === null || (stored instanceof Uint8Array && stored.length === 508), 'Expected null or 508-byte at');
  const record = stored === null ? Buffer.alloc(508) : Buffer.from(stored), clocks = nativeClockPair(game);
  record[0xc] = u8(game.clearCount); record[0xd] = nativeCollectionPercent(game, endings);
  for (const b of END_SAVE_BANKS) record.set(bank(game[b.name], b.size), b.offset);
  record.writeBigInt64LE(BigInt(clocks.playTimeMs), 0x1ea); record.writeBigInt64LE(BigInt(clocks.rankTimeMs), 0x1f2);
  return record;
}
function objectMethodsOwner(source, key) {
  const owners = [];
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'ObjectExpression' && node.properties.some(p => p.key?.name === key)) owners.push(node);
    for (const [k, value] of Object.entries(node)) if (k !== 'range') {
      if (Array.isArray(value)) value.forEach(walk); else if (value?.type) walk(value);
    }
  };
  walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  return owners;
}
export function extractEndSaveHost(source) {
  const texts = Array.isArray(source) ? source : [source], owners = new Map(), runOwners = [], overOwners = [];
  for (const text of texts) {
    for (const key of ['saveRunRecord', 'gameoverId']) {
      for (const node of objectMethodsOwner(text, key)) {
        owners.set(node, { text, node });
        (key === 'saveRunRecord' ? runOwners : overOwners).push(node);
      }
    }
  }
  assert.equal(runOwners.length, 1, 'Expected unique app saveRunRecord owner; review changed seam');
  assert.equal(overOwners.length, 1, 'Expected unique app gameoverId owner; review changed seam');
  const methods = END_SAVE_HOST_NAMES.map(name => {
    const matches = [...owners.values()].flatMap(owner => owner.node.properties
      .filter(p => p.key?.name === name).map(p => [owner.text, p]));
    assert.equal(matches.length, 1, `Missing/duplicate app method ${name}`);
    assert.ok(matches[0][1].method && !matches[0][1].computed, `Expected method ${name}`);
    return [name, matches[0][0].slice(...matches[0][1].range)];
  });
  return { source: `({${methods.map(([, body]) => body).join(',\n')}})`,
    hashes_lf: Object.fromEntries(methods.map(([name, body]) => [name, sha(body.replace(/\r\n/g, '\n'))])) };
}
export function endSaveMemory() {
  const data = new Map(), writes = [];
  return { writes, getItem: key => data.get(key) ?? null,
    setItem(key, value) { data.set(key, String(value)); writes.push({ key, value: String(value) }); },
    removeItem: key => data.delete(key) };
}
export function createEndSaveHost(extracted, modules) {
  const hostState = modules?.hostState ?? { createRop2HostState };
  const sessionBridge = modules?.sessionBridge ?? { createRop2SessionSeam };
  const session = new modules.core.RoP2GameSession({ mapsJson: { maps: [] }, spritesJson: { sprites: [] }, gamePack: modules.registry.ROP2_PACK });
  const storage = endSaveMemory(), events = [], rop2Host = {};
  const c = {
    canvas: { dataset: {} },
    patchPolicy: null,
    rop2: { session },
    state: hostState.createRop2HostState(),
    persistRoP2Profile() { throw new Error('Unexpected profile-only fallback'); },
    applyRop2RunLanding(decoded, options) { events.push({ type: 'load-handoff-only', decoded, options }); },
  };
  c.state.session.host = rop2Host;
  const baseSeams = sessionBridge.createRop2SessionSeam(c);
  const overrideSeams = extracted?.overrideSeams ?? modules?.overrideSeams;
  const seams = typeof overrideSeams === 'function'
    ? overrideSeams(baseSeams, { c, session, rop2Host, events, storage })
    : baseSeams;
  c.state.session.sessionObj = seams;
  const ctx = { storage, session: seams, tickMs: 50,
    publish(key, value) { if (key.endsWith('Error') && value) throw new Error(`${key}: ${value}`); events.push({ key, value }); } };
  const saves = modules.saves.createRoP2SavesAdapter(ctx); rop2Host.saves = saves;
  const over = modules.gameover.createRoP2GameOverAdapter(ctx), keys = saves.status().keys;
  const readRun = () => { const raw = storage.getItem(keys.runKey); return raw ? JSON.parse(raw) : null; };
  return { c, session, storage, saves, over, keys, events, readRun,
    readAt: () => { const env = readRun(); return env ? Buffer.from(env.at, 'hex') : null; },
    beginGameover(endingId) {
      assert.ok(Number.isInteger(endingId) && endingId >= 0 && endingId < 30);
      session.execute({ id: 0, pc: 0 }, { opcode: 15, offset: 0, operands: [endingId] });
      assert.equal(over.mount(), true); assert.equal(over.handleKey(), 'inert');
    },
    persistGameover() {
      const start = storage.writes.length;
      for (let i = 0; i < 512; i++) {
        over.tick(50);
        if (over.status().lastEvents.includes('ending-bank-persist')) return { frame: over.status().frame, writes: storage.writes.length - start };
        assert.equal(storage.writes.length, start, 'Unexpected pre-modal storage write');
      }
      throw new Error('Gameover did not reach ending-bank-persist');
    } };
}
function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
const clocksOf = bytes => bytes === null ? null : ({ playTimeMs: Number(bytes.readBigInt64LE(0x1ea)), rankTimeMs: Number(bytes.readBigInt64LE(0x1f2)) });
export function recordDifference(expected, actual) {
  if (actual === null) return { missing: true };
  assert.equal(actual.length, expected.length);
  return [...expected.keys()].filter(i => expected[i] !== actual[i]).map(offset => ({ offset, expected: expected[offset], actual: actual[offset] }));
}

export async function runEndSaveAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map(f => resolve(HERE, f))];
  const hashes = files.map(f => sha(readFileSync(f))), native = readEndSaveContract(readFileSync(resolve(root, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32')));
  const [core, registry, saves, gameover, codec, hostState, sessionBridge] = await Promise.all(['src/packs/rop2/application/vm.js', 'src/game/registry.js',
    'src/packs/rop2/adapters/ui/saves.js', 'src/packs/rop2/adapters/ui/game-over.js', 'src/packs/rop2/domain/saves.js',
    'src/packs/rop2/adapters/state.js', 'src/packs/rop2/adapters/session-bridge.js'].map(f => import(pathToFileURL(resolve(root, f)).href)));
  const extracted = extractEndSaveHost(readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'session-bridge.js'), 'utf8'));
  const modules = { core, registry, saves, gameover, codec, hostState, sessionBridge };
  const checks = [], routes = [], addCheck = (id, scope) => { const row = { id, scope, cases: 0, mismatches: 0, examples: [] }; checks.push(row);
    return (expected, actual, context) => { row.cases++; if (JSON.stringify(expected) !== JSON.stringify(actual)) { row.mismatches++;
      if (row.examples.length < 5) row.examples.push({ context, expected, actual }); } }; };
  const metadata = addCheck('collection-banks-and-untouched-at', '68 byte positions x256, clearCount byte x256 and ending bank4x256; independent whole508-byte patch');
  const h = createEndSaveHost(extracted, modules), g = h.session.game;
  assert.equal(h.saves.saveRun(), true);
  const seed = h.readRun(), old = Buffer.from(Array.from({ length: 508 }, (_, i) => (i * 37 + 19) & 255));
  old[12] = 0; old.fill(0, 0x1e2, 0x1fa); seed.at = old.toString('hex');
  g.clearCount = 2;
  const samplePatch = context => {
    h.storage.setItem(h.keys.runKey, JSON.stringify(seed));
    const expected = nativeEndSaveRecord(old, g, h.session.exportProfile().endings);
    assert.equal(h.saves.flushCollectionSave(), true);
    metadata([], recordDifference(expected, h.readAt()), context);
  };
  for (const b of END_SAVE_BANKS) for (let index = 0; index < b.size; index++) {
    for (let value = 0; value < 256; value++) { g[b.name][index] = value; samplePatch({ bank: b.name, index, value }); }
    g[b.name][index] = 0;
  }
  for (let value = 0; value < 256; value++) { g.clearCount = value; samplePatch({ clearCount: value }); }
  g.clearCount = 2;
  for (let index = 0; index < 4; index++) {
    for (let value = 0; value < 256; value++) { h.session.profile.endings[index] = value; samplePatch({ endingByte: index, value }); }
    h.session.profile.endings[index] = 0;
  }
  const saveClock = addCheck('normal-save-clock-record', 'Actual app projection + normal-save adapter; independent clock bytes');
  const saveRam = addCheck('normal-save-clock-ram', 'Native writeback side effects; high counters/clearCount supplied, not long-duration play');
  const endClock = addCheck('collection-save-clock-record', 'Existing at versus current live time/rank; all non-clock508 bytes independently checked');
  const endRam = addCheck('collection-save-clock-ram', 'Live RAM after SaveEndSwitch');
  const values = [0, 1, 1000, 60000, PLAYTIME_CAP - 1, PLAYTIME_CAP, PLAYTIME_CAP + 1, 2 ** 32, Number.MAX_SAFE_INTEGER];
  for (const clearCount of [0, 1, 2, 255]) for (const playTimeMs of values) for (const rankTimeMs of [0, 1234567]) {
    Object.assign(g, { clearCount, playTimeMs, rankTimeMs });
    const expectClocks = nativeClockPair(g), context = { clearCount, playTimeMs, rankTimeMs };
    assert.equal(h.saves.saveRun(), true); saveClock(expectClocks, clocksOf(h.readAt()), context);
    saveRam(expectClocks, { playTimeMs: g.playTimeMs, rankTimeMs: g.rankTimeMs }, context);
    h.storage.setItem(h.keys.runKey, JSON.stringify(seed)); Object.assign(g, context);
    const expected = nativeEndSaveRecord(old, g, h.session.exportProfile().endings);
    assert.equal(h.saves.flushCollectionSave(), true);
    endClock([], recordDifference(expected, h.readAt()), context);
    endRam(expectClocks, { playTimeMs: g.playTimeMs, rankTimeMs: g.rankTimeMs }, context);
  }
  const modal = addCheck('actual-gameover-save-and-load-clock', '30 ending IDs x2 supplied clear states: real VM tick/op15,7 real app methods, real58-frame adapter and record-load before handoff');
  const controls = addCheck('actual-gameover-preservation-controls', 'Untouched at bytes, saved ia, ending sob, save event once; no paint/native timing claim');
  for (const endingId of Array.from({ length: 30 }, (_, i) => i)) for (const clearCount of [0, 1]) {
    const r = createEndSaveHost(extracted, modules), live = r.session.game;
    r.session.tick(1000); live.itemSlots = [4, 7]; assert.equal(r.saves.saveRun(), true);
    const prior = r.readAt(), priorIa = r.readRun().ia;
    for (let i = 0; i < 20; i++) r.session.tick(NATIVE_GAMEOVER_FRAME_MS);
    live.clearCount = clearCount; live.itemSlots = [9]; r.beginGameover(endingId);
    const profile = r.session.exportProfile();
    // Expected snapshot, derived before driving the modal lane from the
    // authored fixture (1000 + 20 frames) plus the native charged frames.
    // Ending 25 forces clear count 1 (@0x40cc4); otherwise the supplied
    // count stands. Banks/endings are the fresh zero fixture banks with the
    // ending bit set — never post-beginGameover live outputs.
    const expectedGame = { clearCount: endingId === NATIVE_GAMEOVER_CLEAR_COUNT_ENDING ? NATIVE_GAMEOVER_CLEAR_COUNT_VALUE : clearCount,
      playTimeMs: 1000 + 20 * NATIVE_GAMEOVER_FRAME_MS + NATIVE_GAMEOVER_CHARGED_FRAMES * NATIVE_GAMEOVER_FRAME_MS,
      rankTimeMs: MODAL_FIXTURE_FRESH_RANK_TIME_MS,
      keywordBytes: new Array(42).fill(0), profileSwitchBytes: new Array(23).fill(0), listUpCharBytes: new Array(3).fill(0) };
    const expected = nativeEndSaveRecord(prior, expectedGame, nativeEndingsAfterGameover(endingId)), expectedClock = nativeClockPair(expectedGame);
    const atPersist = r.persistGameover();
    assert.equal(atPersist.frame, NATIVE_GAMEOVER_PERSIST_FRAME, `Native QuikSave persist frame for ending ${endingId} clearCount ${clearCount}`);
    const actual = r.readAt();
    modal(expectedClock, clocksOf(actual), { endingId, clearCount, phase: 'persist' });
    const body = b => [...b.subarray(0, 0x1ea), ...b.subarray(0x1fa)];
    controls(body(expected), body(actual), { endingId, clearCount, field: 'non-clock-at' });
    controls(priorIa, r.readRun().ia, { endingId, clearCount, field: 'stored-ia' });
    const sob = Buffer.from(JSON.parse(r.storage.getItem(r.keys.sobKey)).sob, 'hex');
    controls(profile.endings, [...sob.subarray(7, 11)], { endingId, clearCount, field: 'endings-sob' });
    const writeCount = r.storage.writes.length; r.over.tick(50); controls(writeCount, r.storage.writes.length, { endingId, clearCount, field: 'single-persist' });
    assert.ok(r.saves.loadRun({ full: true }));
    modal(expectedClock, { playTimeMs: live.playTimeMs, rankTimeMs: live.rankTimeMs }, { endingId, clearCount, phase: 'load-before-map-handoff' });
    routes.push({ endingId, clearCount, savedTime: 1000, liveTimeAtEnd: 2000, expected: expectedClock, actual: clocksOf(actual), atPersist });
  }
  const missing = addCheck('missing-run-record-branch', 'Absent at at a supplied gameover boundary; native zero-fill and continue-write, not normal story reachability');
  for (const endingId of [0, 3, 29]) {
    const r = createEndSaveHost(extracted, modules); r.session.tick(1000); r.beginGameover(endingId);
    const expectedGame = { clearCount: endingId === NATIVE_GAMEOVER_CLEAR_COUNT_ENDING ? NATIVE_GAMEOVER_CLEAR_COUNT_VALUE : MODAL_FIXTURE_FRESH_CLEAR_COUNT,
      playTimeMs: 1000 + NATIVE_GAMEOVER_CHARGED_FRAMES * NATIVE_GAMEOVER_FRAME_MS,
      rankTimeMs: MODAL_FIXTURE_FRESH_RANK_TIME_MS,
      keywordBytes: new Array(42).fill(0), profileSwitchBytes: new Array(23).fill(0), listUpCharBytes: new Array(3).fill(0) };
    const expected = nativeEndSaveRecord(null, expectedGame, nativeEndingsAfterGameover(endingId));
    const atPersist = r.persistGameover();
    assert.equal(atPersist.frame, NATIVE_GAMEOVER_PERSIST_FRAME, `Native QuikSave persist frame for missing-record ending ${endingId}`);
    missing({ exists: true, bytes: 508, clocks: clocksOf(expected) }, r.readAt() ? { exists: true, bytes: r.readAt().length, clocks: clocksOf(r.readAt()) } : { exists: false }, { endingId });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((f, i) => sha(readFileSync(f)) === hashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 2, audit_kind: 'collection-save-native-live-state',
    status: !sealed ? 'INCOMPLETE' : checks.some(c => c.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_save_profile_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, native_sha256: native.native.sha256,
    reviewed_native: native.reviewed, native_bindings: native.bindings, host_methods_lf: extracted.hashes_lf,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), checks, routes,
    cases: checks.reduce((n, c) => n + c.cases, 0), mismatches: checks.reduce((n, c) => n + c.mismatches, 0), duration_ms: Math.round(performance.now() - started),
    not_checked: ['No native CPU/DES, actual APK filesystem, real localStorage, browser pixels/audio or physical input',
      'Blank-map VM and isolated valid op15 operands; no normal story-to-ending reachability or long-duration play certificate',
      'Gameover adapter receives virtual frames, not a proof native wall-clock time/paint ownership matches',
      'Bytewise banks plus controlled seeds, not every joint state; native reward flags and in-memory item rollback excluded',
      'Load ends at recorded app map-handoff double; actual map landing and resume script not exercised',
      'Missing/corrupt storage lifecycle, sob options/SMS preservation, all save/load fields and other packs remain incomplete',
      'Rank field serialization is inspected, leaderboard/network UI is excluded'] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-collection-save-fast-audit.mjs [--root path] [--output new-file.json]');
    const flag = args[i++], value = resolve(args[i]); if (flag === '--root') root = value; else output = value;
  }
  const r = await runEndSaveAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(error => { console.error(error.stack); process.exitCode = 2; });
