#!/usr/bin/env node

// Original R-clock route, not a New Game replay or native CPU/device clock.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clockSnapshot, createClockRouteHost, extractClockRouteHost, readClockRouteContract } from './rop3-clock-route-fast-audit.mjs';
import { CLOCK_RECORDS, clockState, clockView, nativeClockPoll, nativeROffNoScore, setupClockScene } from './rop3-gameclock-fast-audit.mjs';
import { dimensionRenderer, loadRop3HostLanes, readRop3HostLaneSources, readReturnRecord } from './rop3-return-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = (b) => createHash('sha256').update(b).digest('hex');
export const R_ROUTE_RECORDS = Object.freeze([
  CLOCK_RECORDS[2],
  { scene: 82, file: '0796-6c7ac131.bin', size: 5932, sha256: 'ab24d0b2c8012e8aa0e5ac4cbc7f9f0537a36bcaf43ffccf90d418a2a3e9bc6f' },
  { scene: 103, file: '0607-fbd2c97b.bin', size: 4684, sha256: '720eff1977c940ecb99480e2f17d4a484e9b6e715de005492ef1bedd77a9c547' },
  { scene: 104, file: '0608-fbd2c97c.bin', size: 1584, sha256: '99d50b95be772ba83fbdaa297c5bdb9cf142edb4dcc5b78bb4ab90810b071bfa' },
]);
export const R_ROUTE_ROOMS = Object.freeze([
  { room: 5, file: '0548-cc0fe677.bin', size: 114, sha256: '8c2a4533fd1b58ef9f398d63742b1e0aefa353ff510ff7d8d6ab3089f5c35dd3' },
  { room: 115, file: '0570-4e0cb949.bin', size: 142, sha256: 'd99b5d870ab80b1c7feae1777534909b5080f51fd3bdf1ec8ecc38e67ab17fc4' },
  { room: 3, file: '0546-cc0fe675.bin', size: 144, sha256: 'd00e4717f5a3092739ae79e7c51a7f8bcfabbb14d29c4dd6e38b1b5cb203bdb3' },
  { room: 108, file: '0562-4e0cb92b.bin', size: 85, sha256: 'b02c53f17660ecd20ca231b9d75c1b649465face4c3d72139baa4a3996151450' },
]);

export function readRRouteContract(bytes) {
  const c = readClockRouteContract(bytes), word = (at) => c.native.read(at, 4).readUInt32LE();
  const branch = (at, target, condition) => {
    const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target);
    assert.equal(w >>> 28, condition);
  };
  // Actual op33 entry is shared setParam1, NOT op34's alarm entry0x4b064.
  // Signed16 zero selects RTimerOff(0); positive values select RTimerOn.
  for (const args of [[0x4ad0c, 0x4b3d8, 14], [0x4b3dc, 0x45b18, 14],
    [0x45b34, 0x45bc0, 0], [0x45bf8, 0x45c60, 13], [0x45c0c, 0x4fe5c, 14], [0x45c6c, 0x4ff78, 14]]) branch(...args);
  for (const [at, expected] of [[0x4b3d8, 0xe20000ff], [0x4b3e0, 0xe3a05001], [0x45b30, 0xe3500021],
    [0x45bf0, 0xe3530000], [0x45c60, 0x03a00000], [0x45c64, 0x13a00001]]) {
    assert.equal(word(at), expected, `Reviewed R opcode instruction @${at.toString(16)}`);
  }
  // The argument/decode/Off/Init tails already belong to the25 clock spans.
  const extra = [[0x4ad0c, 4], [0x4b3d8, 16], [0x45b18, 32]];
  return { native: c.native, reviewed: [...c.reviewed, ...extra.map(([address, size]) => ({ address, size, sha256: sha(c.native.read(address, size)) }))] };
}

/** Raw-to-staging check of the existing room wire grammar, not a new claim
 * of native collision/pixel parity. Offsets and complete EOF are retained. */
export function readRRouteRoom(bytes, pin, staged) {
  assert.equal(sha(bytes), pin.sha256, 'Unreviewed original room'); assert.equal(bytes.length, pin.size);
  let at = 0;
  const take = (n) => { assert.ok(Number.isInteger(n) && n >= 0 && at + n <= bytes.length); const b = bytes.subarray(at, at + n); at += n; return b; };
  const u8 = () => take(1)[0], u16 = () => take(2).readUInt16LE(), text = () => new TextDecoder('euc-kr', { fatal: true }).decode(take(u8()));
  const list = (make) => Array.from({ length: u8() }, make);
  const objects = (door = false) => list(() => {
    const out = { offset: at, resourceIndex: u8(), x: u16(), y: u16() }; if (door) out.eventId = u8() & 127; return out;
  });
  const room = { musicId: u8(), imageId: u8(), floor: text(), name: text(), imageResources: [...take(u8())],
    objects: { default: objects(), top: objects(), bottom: objects() }, doors: objects(true), spriteResources: [...take(u8())] };
  room.sprites = list(() => { const offset = at, resourceId = u8(), rawX = u16(), y = u16();
    return { offset, resourceId, x: rawX & 0x7fff, y, eventId: rawX & 0x8000 ? u8() : null }; });
  assert.equal(at, bytes.length); room.byteLength = bytes.length; room.consumedBytes = at;
  assert.deepEqual(room, Object.fromEntries(Object.entries(staged).filter(([k]) => !['path', 'id'].includes(k))), 'Staged room must equal original');
  return room;
}

export function readRRouteScripts(root, maps) {
  const scripts = new Map(R_ROUTE_RECORDS.map((p) => [p.scene, readReturnRecord(readFileSync(resolve(root, '.analysis/rop3/analysis/records', p.file)), p, maps.scenes.find((s) => s.id === p.scene))]));
  const s = scripts.get(103);
  assert.equal(s.conditions[3].hex, 'ff03080801fc2802ffffffff06fcb200ffffffff0405');
  assert.ok(s.functions[6].hex.startsWith('2100005c115405')); // RTimerOff(0) before blocking effect, no rearm
  assert.ok(s.functions[27].hex.endsWith('1709ff'));
  assert.equal(s.functions[39].hex, '47010000000001d3009f00480000014a015c0754054a000d055c0c38ff3a38003b60410000');
  assert.equal(s.functions[40].hex, '47010000000001d3009f00480000015c07270306000038ff3c38003d310a023e3101063f3108064038004160400000600e02012b0407012b040600280100');
  return scripts;
}

/** Positive live target check at the facade boundary. No DOM, pointer delivery
 * or independent native hit-test proof is implied by this helper. */
export function liveRRouteTarget(boot, eventId, { spriteName, parseSpriteRecord3, spriteCollisionRectRoP3 }) {
  const s = boot.session, g = s.game;
  const door = g.doors.find((d) => d.eventId === eventId && d.exist !== false && (d.imageIndex === -1 || d.state !== 0) && d.w > 0 && d.h > 0);
  if (door) return { kind: 'door', eventId, x: door.x, y: door.y, w: door.w, h: door.h };
  const zone = g.zones.find((z) => z.eventId === eventId && z.enabled !== false && z.w > 0 && z.h > 0);
  if (zone) return { kind: 'zone', ...zone };
  for (const [i, placed] of boot.pack3.scenario.byScene.get(s.mapId).sprites.entries()) {
    if (placed.eventId !== eventId || g.objShow?.[`3:${i}`] === false) continue;
    const raw = boot.pack3.spritesJson.sprites.find((r) => r.name === spriteName(placed.resourceId)); assert.ok(raw?.payloadHex);
    const rec = parseSpriteRecord3(Uint8Array.from(Buffer.from(raw.payloadHex, 'hex')), raw.name);
    const rect = spriteCollisionRectRoP3(rec.collision, s.spriteMotion(i));
    const moved = g.objPos?.[`3:${i}`];
    if (rect.w > 0 && rect.h > 0) return { kind: 'object', eventId, index: i,
      x: Number.isInteger(moved?.x) ? moved.x : placed.x, y: Number.isInteger(moved?.y) ? moved.y : placed.y,
      rect, action: s.spriteMotion(i) };
  }
  throw new Error(`No live original route target ${s.mapId}:${eventId}`);
}

export async function setupRReleaseRoute(boot, targetModules, remainingMs = 3000) {
  assert.ok([1500, 3000].includes(remainingMs), 'Reviewed launch times only');
  const s = boot.session, inputs = [], targets = [], transitions = [], checkpoints = []; let ticks = 0;
  const enter = s.enterMap; s.enterMap = function (...args) { const from = this.mapId, out = enter.apply(this, args); transitions.push({ from, to: this.mapId }); return out; };
  const entry = await setupClockScene(boot, 74);
  assert.ok(!s.game.itemSlots.includes(43), 'Retry item must not pre-exist');
  const input = (method, ...args) => { inputs.push({ method, args, map: s.mapId, wait: s.wait, text: s.dialogue?.textId ?? null }); return s[method](...args); };
  const one = () => {
    if (s.error) throw s.error;
    // counted box ([em+0x80] dwell > 0): OK is ignored natively; it closes on frames
    if (s.wait === 'dialogue' && !(Number.isInteger(s.dialogue?.dwell) && s.dialogue.dwell > 0)) input('advanceDialogue'); else if (s.wait === 'popup') input('dismissPopup');
    else { assert.ok(!['select', 'minigame', 'gameover', 'credits'].includes(s.wait), 'Unreviewed R route wait'); if (s.wait === 'dialogue') boot.tickDialogueReveal(); /* one tickTextBox @0x48384 frame: the counted dwell drains only once the whole string is typed */ s.tick(50); ticks += 1; }
  };
  const settle = () => {
    for (let i = 0; i < 3000; i += 1) {
      if ((s.wait === null && s.funcQueue.length === 0) || ['select', 'minigame', 'gameover', 'credits'].includes(s.wait)) return;
      one();
    }
    throw new Error('R route preparation did not settle');
  };
  for (let i = 0; i < 20000 && s.wait !== 'gameover'; i += 1) one();
  assert.equal(s.wait, 'gameover'); assert.equal(s.pendingRequest.id, 17);
  checkpoints.push({ point: 'original-gameover', items: [...s.game.itemSlots], r: { ...s.game.rTimer } });
  input('resolveGameOver'); settle(); assert.equal(s.wait, null); assert.equal(s.mapId, 74);
  assert.ok(s.game.itemSlots.includes(43)); assert.equal(s.game.rTimer.limitMs, 600000);
  checkpoints.push({ point: 'retry', items: [...s.game.itemSlots], r: { ...s.game.rTimer } });
  const inspect = (id) => { const target = liveRRouteTarget(boot, id, targetModules); targets.push({ inputIndex: inputs.length, map: s.mapId, target }); input('inspect', id); settle(); };
  input('confirmItemUseSlot', s.game.itemSlots.indexOf(43)); inspect(12);
  assert.equal(s.wait, 'select'); assert.equal(s.select.bodyTextId, 37); assert.equal(s.select.options[1].labelTextId, 39);
  input('respondSelect', 1); settle(); assert.equal(s.mapId, 74); assert.equal(s.wait, null);
  // Base facade uses 1-based edge2; this is original slot1 (DOWN), whose
  // actual positive event is1. The physical cursor path is not exercised.
  assert.equal(s.game.edgeMap[1], 1); input('moveEdge', 2); settle(); assert.equal(s.mapId, 104);
  inspect(12); assert.equal(s.mapId, 103); assert.equal(s.wait, null);
  for (let i = 0; i < 20000 && s.game.rTimer.limitMs - s.game.rTimer.elapsedMs > remainingMs; i += 1) { one(); settle(); }
  assert.equal(s.game.rTimer.limitMs - s.game.rTimer.elapsedMs, remainingMs); assert.equal(s.game.tickTimeS, 1);
  inspect(6); assert.equal(s.wait, 'minigame'); assert.equal(s.pendingRequest.slot, 9);
  assert.equal(s.game.rTimerOn, true); assert.equal(s.game.timer2.limitMs, 0);
  // The observer can see later return transitions, but setup evidence must not
  // acquire those retrospectively. Target proofs are not counted as inputs.
  return { entry, inputs, targets, transitions: transitions.map((t) => ({ ...t })), checkpoints, ticks, remainingMs,
    request: { ...s.pendingRequest }, r: { ...s.game.rTimer } };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
function actualClockView(s, calls, getBit) {
  return { chapterLimit: s.game.timer2.limitMs, activeRLimit: s.game.rTimerOn ? s.game.rTimer.limitMs : 0,
    rOn: s.game.rTimerOn, alarm: [s.game.tickTimeS, s.game.tickEvtNum], timeout: Boolean(getBit(s.game, 44)), calls };
}

export async function runRClockRouteAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop3-clock-route-fast-audit.mjs', 'rop3-gameclock-fast-audit.mjs', 'rop3-return-fast-audit.mjs', 'rop3-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map((p) => resolve(HERE, p))];
  const hashes = files.map((p) => sha(readFileSync(p))), c = readRRouteContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')));
  const load = (p) => import(pathToFileURL(resolve(root, p)).href), read = (p) => JSON.parse(readFileSync(resolve(root, 'public/assets3', p)));
  const [{ createRoP3Boot }, ...mods] = await Promise.all(['src/packs/rop3/adapters/boot.js', 'src/packs/rop3/domain/minigames/index.js',
    'src/packs/rop3/domain/minigames/contract.js', 'src/packs/rop3/application/minigames/touch.js', 'src/packs/rop3/domain/data/touch-layout.js', 'src/packs/rop3/presentation/render/sprite.js',
    'src/packs/rop3/domain/state.js', 'src/packs/rop3/domain/scenario.js', 'src/packs/rop3/domain/cursor.js'].map(load));
  const modules = mods.slice(0, 6), getBit = mods[5].getSwitchEventRop3, targetModules = { ...mods[4], ...mods[6], ...mods[7] };
  const maps = read('maps.json'), manifest = read('manifest.json'), scripts = readRRouteScripts(root, maps), s103 = scripts.get(103);
  const lanes = await loadRop3HostLanes(load), linkedText = read('linked-text.json');
  for (const p of R_ROUTE_ROOMS) readRRouteRoom(readFileSync(resolve(root, '.analysis/rop3/analysis/records', p.file)), p, maps.maps.find((m) => m.id === p.room));
  const host = extractClockRouteHost(readRop3HostLaneSources(root)), touchLayouts = mods[3].loadTouchLayouts(read('shell-records.json'));
  const checks = [], routes = [], check = (id, scope) => { const row = { id, scope, cases: 0, mismatches: 0 }; checks.push(row);
    return (expected, actual) => { row.cases += 1; if (JSON.stringify(expected) !== JSON.stringify(actual)) row.mismatches += 1; }; };
  const suppression = check('r-mini-holds-and-play-control', '8 mounted slot9 paths: intro/result200ms holds, earned outcomes and no mini timer event');
  const answers = check('r-return-uncommanded-answers', '8 result observations:4 shipping hosts and4 labelled suppressed-return-drain controls');
  const poll = check('r-first-room-alarm-control', 'Recorded pre-poll R state+50ms; original fn6 executes RTimerOff(0) before effect; no native CPU cadence claim');
  const timeoutWait = check('r-timeout-first-dialogue-control', 'Only alarm-fired paths to first original fn6 text0 and200ms held dialogue; not the complete ending');
  for (const remainingMs of [3000, 1500]) for (const stopReturnDrain of [false, true]) for (const outcome of ['success', 'failure']) {
    const renderer = dimensionRenderer(manifest), boot = await createRoP3Boot({ renderer, fetchJson: async (p) => read(p), href: 'http://audit.invalid/' });
    const setup = await setupRReleaseRoute(boot, targetModules, remainingMs), s = boot.session;
    const h = createClockRouteHost(host, boot, renderer, modules, async (p) => read(p), touchLayouts, { stopReturnDrain, lanes, linkedText });
    await h.mount(); const introBefore = clockSnapshot(s, getBit); h.setPhase('intro-hold'); for (let i = 0; i < 4; i += 1) await h.slice();
    const introAfter = clockSnapshot(s, getBit); h.key('Enter'); h.setPhase('play');
    // MiniGame_KeyPressed @0x78d0c latches only while _iKeyCode is NOKEY: the
    // intro OK is consumed by the next frame's KeyProc before a second OK can
    // latch (move back means: two OKs inside one frame both register).
    await h.slice(); if (outcome === 'success') h.key('Enter');
    let slices = 0; const frames = [];
    while (h.state().popup === 'play' && slices < 180) { await h.slice(); slices += 1; frames.push({ slices, gauge: h.state().gauge, popup: h.state().popup, r: { ...s.game.rTimer } }); }
    assert.equal(h.state().popup, outcome, 'Reducer must earn the result');
    const resultBefore = clockSnapshot(s, getBit); h.setPhase('result-hold'); for (let i = 0; i < 4; i += 1) await h.slice();
    const resultAfter = clockSnapshot(s, getBit);
    suppression({ introUnchanged: true, resultUnchanged: true, dispatches: 0 }, { introUnchanged: JSON.stringify(introBefore) === JSON.stringify(introAfter),
      resultUnchanged: JSON.stringify(resultBefore) === JSON.stringify(resultAfter), dispatches: h.observations.filter((o) => o.method === 'dispatchEvent').length });
    await h.finish(); const returnEnd = clockSnapshot(s, getBit), uncommanded = h.observations.filter((o) => o.phase === 'return' && ['advanceDialogue', 'respondSelect', 'dismissPopup'].includes(o.method)); answers(0, uncommanded.length);
    h.setPhase('explicit-return'); const explicit = [];
    for (let i = 0; (s.wait !== null || s.funcQueue.length > 0) && i < 2000; i += 1) {
      if (s.wait === 'dialogue' && !(Number.isInteger(s.dialogue?.dwell) && s.dialogue.dwell > 0)) { explicit.push({ method: 'advanceDialogue', text: s.dialogue?.textId }); s.advanceDialogue(); }
      else if (s.wait === 'popup') { explicit.push({ method: 'dismissPopup' }); s.dismissPopup(); }
      else { assert.ok(!['select', 'minigame', 'gameover', 'credits'].includes(s.wait), 'Unreviewed R return wait'); await h.slice(); }
    }
    assert.equal(s.wait, null); assert.equal(s.funcQueue.length, 0); assert.equal(s.mapId, 103); assert.equal(s.skipping, false);
    assert.equal(s.game.rTimerOn, true); assert.equal(s.game.timer2.limitMs, 0); assert.equal(getBit(s.game, 552), 1);
    const beforePoll = clockSnapshot(s, getBit), native = clockState({ r: beforePoll.r.limitMs, rElapsed: beforePoll.r.elapsedMs + 50, alarm: beforePoll.alarm[0], event: beforePoll.alarm[1] });
    native.timeout = beforePoll.bit44; nativeClockPoll(native, { callback: (g) => { nativeROffNoScore(g); return true; } });
    h.setPhase('first-room-poll'); const mark = h.observations.length; await h.slice();
    const expected = clockView(native), actual = actualClockView(s, h.observations.slice(mark).filter((o) => o.method === 'dispatchEvent').map((o) => o.args), getBit); poll(expected, actual);
    const afterPoll = clockSnapshot(s, getBit), storedRClock = { native: { ...native.r }, web: { ...s.game.rTimer } }; let prefix = null;
    if (native.calls.length) {
      h.setPhase('timeout-prefix'); const prefixMark = h.observations.length; let ticks = 0;
      while (s.wait !== 'dialogue' && ticks < 500) { assert.ok(!['select', 'minigame', 'gameover', 'credits'].includes(s.wait)); await h.slice(); ticks += 1; }
      const first = { map: s.mapId, wait: s.wait, textId: s.dialogue?.textId ?? null }, held = clockSnapshot(s, getBit);
      h.setPhase('timeout-dialogue-hold'); for (let i = 0; i < 4; i += 1) await h.slice();
      timeoutWait({ map: 103, wait: 'dialogue', textId: 0, heldUnchanged: true, uncommanded: 0 }, { ...first,
        heldUnchanged: JSON.stringify(held) === JSON.stringify(clockSnapshot(s, getBit)), uncommanded: h.observations.slice(prefixMark).filter((o) => o.method === 'advanceDialogue').length });
      prefix = { ticks, firstWait: first, heldBefore: held, heldAfter: clockSnapshot(s, getBit) };
    }
    const fn = outcome === 'success' ? 40 : 39, offset = outcome === 'success' ? 22 : 27, textId = outcome === 'success' ? 60 : 58;
    assert.equal(s103.functions[fn].hex.slice(offset * 2, offset * 2 + 6), `38ff${textId.toString(16)}`);
    routes.push({ remainingMs, outcome, mode: stopReturnDrain ? 'suppressed-return-drain-control' : 'shipping-host', setup, slices, frames,
      introBefore, introAfter, resultBefore, resultAfter, returnEnd, expected_first_player_wait: { map: 103, function: fn, opcode: 56, offset, recordOffset: s103.functions[fn].offset + offset, textId },
      uncommanded, explicit, beforePoll, expectedPoll: expected, actualPoll: actual, afterPoll, storedRClock, timeoutPrefix: prefix,
      observations: h.observations, dataset: { ...h.dataset }, events: h.events, loaded_images: renderer.loads });
  }
  for (const remainingMs of [3000, 1500]) for (const outcome of ['success', 'failure']) {
    const pair = routes.filter((r) => r.remainingMs === remainingMs && r.outcome === outcome);
    assert.equal(pair.length, 2);
    assert.deepEqual(pair[0].beforePoll, pair[1].beforePoll, 'Return-drain control must retain the full pre-poll clock/wait/queue state');
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((p, i) => hashes[i] === sha(readFileSync(p)));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'original-r-clock-route-and-mounted-release-return', status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged, native_sha256: c.native.sha256,
    reviewed_native: c.reviewed, original_records: [...R_ROUTE_RECORDS, ...R_ROUTE_ROOMS], host_sha256: host.hashes,
    tool_sha256: Object.fromEntries(files.map((p, i) => [p, hashes[i]])), checks, routes,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), duration_ms: Math.round(performance.now() - started),
    not_checked: ['Local scene74 timeout/retry and original scene82/104/103 route, not New Game or all prior story states',
      'Facade live-target and slot-direct edge proof, not full physical cursor/DOM/gameover/menu input or native collision execution',
      'Four shipping and four explicitly labelled drain-suppressed controls at two launch times; no inventory/switch/clock/verdict assignment',
      'Native reference takes recorded pre-poll state+50ms; inactive R stored values are diagnostics, not save/rank/score certification',
      'Dimension-only art and recorded HUD/dialogue/audio/nav requests, not decoded pixels, physical clock cadence, complete ending or all other minigames/lifecycle'] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-rclock-route-fast-audit.mjs [--root path] [--output new-file.json]');
    const flag = args[i++], value = resolve(args[i]); if (flag === '--root') root = value; else output = value;
  }
  const r = await runRClockRouteAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
