#!/usr/bin/env node

// Personally reviewed ARM branches, raw-map census and actual GameSession.
// No browser, proxy, native CPU emulation, final pixels or route certification.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRop1AuditContext, extractHostFunctions, loadRop1AuditHostModules, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { verifyMapRecord, NPC_CORPUS_SHA, NPC_MAP_IDS } from './rop1-npc-fast-audit.mjs';
import { nativeViewport, nativeCenter } from './rop1-cursor-fast-audit.mjs';
import { APPROVED_CORRECTED_INSTRUCTION_SITES } from '../../src/packs/rop1/application/vm.js';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = x => createHash('sha256').update(x).digest('hex');
const plain = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tally = () => ({ comparisons: 0, differences: 0, examples: [] });
function compare(t, input, expected, actual) {
  t.comparisons++; if (!same(expected, actual)) { t.differences++; if (t.examples.length < 8) t.examples.push({ input, expected, actual }); }
}
export const CANDIDATE_IDS = Object.freeze([
  'skip-camera-cursor-focus-snap', 'skip-one-block-per-frame-pacing', 'op41-45-48-skip-writes-state',
  'func-stream-0xff-marker', 'port-only-halts-53-54-56-47', 'op8-center-ignores-camera',
  'op42-43-wait-ignores-effon', 'op15-21-mode-ge2-skip', 'op48-mode-kept', 'op40-checkcolorprv-talkwait',
  'cond5-negative-row-throws', 'cond0-edge-slot-oob-write-skipped', 'condition-stream-eager-decode-guards',
]);

export function readVmBoundaryContract(bytes) {
  const native = readReviewedNative(bytes), word = at => native.read(at, 4).readUInt32LE();
  const branch = (at, expected) => { const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, expected, `Branch @${at.toString(16)}`); };
  for (const pair of [[0x38378, 0x4e97c], [0x38288, 0x382c0], [0x389b4, 0x3802c],
    [0x4f2ac, 0x4f2cc], [0x4f360, 0x4f394], [0x4f1dc, 0x4f20c], [0x4f0f0, 0x4f134],
    [0x31388, 0x31394], [0x314fc, 0x315a8], [0x50e38, 0x510ec], [0x50f90, 0x50fc0],
    [0x37c08, 0x50cd4], [0x37ba0, 0x3149c], [0x3957c, 0x37c28], [0x3960c, 0x39380], [0x393a4, 0x39424],
    [0x38b4c, 0x36a7c], [0x39078, 0x5e310], [0x39080, 0x5e310], [0x39088, 0x3905c],
    [0x39124, 0x390d0], [0x38e6c, 0x3b684], [0x3b69c, 0x3b5f8], [0x35600, 0x6a30c],
    [0x6a314, 0x6a3d8], [0x6a3dc, 0x6a400], [0x37e80, 0x50cd4], [0x375b8, 0x37664],
    [0x311b8, 0x31324], [0x31334, 0x4ea68], [0x30edc, 0x31048], [0x31058, 0x4ea68]]) branch(...pair);
  assert.equal(word(0x4e9dc), 0xe3a00001); // Map_InitFirstState: option 1, not ordinary immediate follow.
  const got = 0x766b0;
  for (const at of [0x4f24c, 0x4f300, 0x4f3c8, 0x4e6b8, 0x31498, 0x31624, 0x51114]) {
    assert.equal(word(at), 0x92c); assert.equal(word(got + word(at)), 0x8bbd8);
  }
  assert.equal(word(0x384a0), 0x51eb851f); // UMULL / LSR quotient stays in r1
  assert.equal(word(0x4e994), 0xe1a06001); // mov r6,r1
  assert.equal(word(0x4e9bc), 0xe5c36044); // strb r6,[r3,#0x44]
  assert.equal(word(0x6a400), 0xe12fff1e); // idiv0 returns, then divsi3 returns zero
  assert.equal(word(0x6a3e0), 0xe3a00000);
  assert.equal(word(0x377ac), 0x8bc); assert.equal(word(got + 0x8bc), 0x829d1);
  assert.equal(word(0x39008), 0x5d4); assert.equal(word(got + 0x5d4), 0x8ba5c);
  const spans = [
    ['dispatch table/tails', 0x388a0, 968], ['movement dispatch', 0x3802c, 208],
    ['screen setter gate and flash args', 0x38264, 580], ['flash setter', 0x4e97c, 92],
    ['effect sprite/image setter', 0x36a7c, 288], ['movie skip', 0x37a5c, 460],
    ['movie wait dispatch', 0x37c28, 792], ['interpreter queue tick', 0x39380, 184], ['event tick', 0x39510, 372], ['frame process', 0x3dd60, 132],
    ['function interpreter', 0x39024, 144], ['condition interpreter/subwindows', 0x390b4, 500],
    ['condition edge store', 0x38cc8, 180], ['condition char/ cursor predicates', 0x38e50, 100],
    ['packed bank read/write and char read', 0x3b5f8, 188], ['screen fade', 0x355bc, 132],
    ['switch dispatch', 0x380fc, 360], ['ending bank', 0x3c020, 80], ['signed divide', 0x6a30c, 248],
    ['focus cancel', 0x4e64c, 116], ['direct/smooth focus/camera setters', 0x4f08c, 832],
    ['object focus', 0x4f3cc, 404], ['cursor set/process', 0x31350, 732],
    ['camera gap and process', 0x50c44, 1236], ['text script/flag', 0x37584, 552],
    ['H3 previous-color prefix', 0x47b9c, 160], ['H2 flag consumer', 0x485f0, 36],
  ];
  return { native, flashMultiplier: word(0x384a0), edgeBase: word(got + 0x5d4),
    reviewed: spans.map(([label, address, size]) => ({ label, address, size, sha256: sha(native.read(address, size)) })) };
}

export function nativeFlashArgs(packed, multiplier = 0x51eb851f) {
  assert.ok(Number.isInteger(packed) && packed >= 0 && packed <= 255);
  assert.equal(multiplier, 0x51eb851f);
  const mode = Number((BigInt(packed) * BigInt(multiplier)) >> 37n);
  return { mode, count: packed - mode * 100 };
}
// Only the reviewed, in-bank negative aliases (-1..-3) are modeled.
// Lower IDs address preceding memory; they are explicitly NOT assigned a value.
export function nativeNegativeChar(row, firstByte) {
  assert.ok(Number.isInteger(row) && row >= -3 && row <= -1);
  assert.ok(Number.isInteger(firstByte) && firstByte >= 0 && firstByte <= 255);
  const offset = (row + 3) >> 2, remainder = ((row + 3) & 3) - 3;
  assert.equal(offset, 0); return (firstByte >> ((3 - remainder) * 2)) & 3;
}
export function nativeEdgeStore(slot, value, base = 0x8ba5c) {
  for (const n of [slot, value]) assert.ok(Number.isInteger(n) && n >= 0 && n <= 255);
  assert.equal(base, 0x8ba5c);
  return { address: base + slot, value, within_four_byte_bank: slot < 4 };
}
export function nativeMarkerTrace(bytes) {
  // Deliberately only FF, opcode9 and opcode55. No invented full native decoder.
  const out = []; let p = 0;
  const get = () => { assert.ok(p < bytes.length, 'Truncated reviewed stream'); return bytes[p++]; };
  while (p < bytes.length) {
    const offset = p, opcode = get();
    if (opcode === 255) { const a = get(), b = get(); out.push({ offset, opcode, marker: [a, b], dispatched: b === 0 }); }
    else { assert.ok(opcode === 9 || opcode === 55, 'Outside reviewed marker fixture');
      out.push({ offset, opcode, operands: opcode === 55 ? [get(), get()] : [] }); }
  }
  return out;
}

export async function loadVmBoundaryModules(root) {
  const m = Object.fromEntries(await Promise.all(Object.entries({ core: 'src/packs/rop1/application/vm.js', script: 'src/platform/classic/script.js', state: 'src/platform/classic/state.js' })
    .map(async ([key, name]) => [key, await import(pathToFileURL(resolve(root, name)).href)])));
  m.spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
  m.hostModules = await loadRop1AuditHostModules(root);
  return m;
}
export function vmFixture(m, w = 1024, h = 1024) {
  const map = { id: 900, musicId: 0, imageId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } };
  const s = new m.core.GameSession({ mapsJson: { maps: [map] }, spritesJson: m.spritesJson, imageDimensions: { 0: { w, h } } });
  s.loadMap(900); s.camera = { x: Math.min(300, s.viewport.maxscroll.x), y: Math.min(300, s.viewport.maxscroll.y) };
  s.game.cursor = { x: s.camera.x + 100, y: s.camera.y + 100 }; s.drainEffects(); return s;
}
export function executeOne(s, opcode, operands = []) { return s.execute({ id: 0, pc: 0 }, { opcode, offset: 0, operands: Uint8Array.from(operands) }); }
function xyBytes(x, y) { return [x & 255, (x >> 8) & 255, y & 255, (y >> 8) & 255]; }
function queue(s, m, bytes) { s.funcQueue = [{ id: 0, pc: 0, instructions: m.script.decodeFunctionChunk(Uint8Array.from(bytes)) }]; }

/**
 * Provenance set for executed function instructions: every shipped site, plus
 * each Approved corrected site only in place of the shipped instruction it
 * replaces (same map/chunk/offset/opcode and the exact originalOperands in the
 * corpus). An Approved insertion (insert: true) is accepted only at its exact
 * shipped position: the corpus must hold the shipped instruction it precedes
 * (same map/chunk/offset/opcode and beforeOperands). An Approved write
 * suppression (suppressWrite: true, ROP1-B275 + S12-01) produces no corrected
 * record: the shipped site stays valid and executes with its frame yield in
 * both cycles; only the keyword store is skipped in the first cycle. A
 * fabricated operand or an unknown site stays invalid.
 */
export function instructionProvenanceSites(corpusSites) {
  const valid = new Set(corpusSites.map((site) => JSON.stringify(site)));
  for (const site of APPROVED_CORRECTED_INSTRUCTION_SITES) {
    if (site.synthetic === true) {
      valid.add(JSON.stringify({ map: site.map, chunk: site.chunk, offset: site.offset,
        opcode: site.opcode, operands: [...site.correctedOperands] }));
      continue;
    }
    // Approved ROP1-B275 (S12-V01, S12-01): a write suppression declares no
    // corrected record; the shipped boundary must be in the corpus and stays
    // valid as-is.
    if (site.suppressWrite === true) {
      const boundary = corpusSites.some((entry) => entry.map === site.map && entry.chunk === site.chunk
        && entry.offset === site.offset && entry.opcode === site.opcode
        && entry.operands.length === site.originalOperands.length
        && site.originalOperands.every((value, index) => entry.operands[index] === value));
      if (!boundary) continue;
      continue;
    }
    if (site.insert === true) {
      const boundary = corpusSites.some((entry) => entry.map === site.map && entry.chunk === site.chunk
        && entry.offset === site.offset && entry.opcode === site.beforeOpcode
        && entry.operands.length === site.beforeOperands.length
        && site.beforeOperands.every((value, index) => entry.operands[index] === value));
      if (!boundary) continue;
      valid.add(JSON.stringify({ map: site.map, chunk: site.chunk, offset: site.offset,
        opcode: site.opcode, operands: [...site.correctedOperands] }));
      continue;
    }
    const original = JSON.stringify({ map: site.map, chunk: site.chunk, offset: site.offset,
      opcode: site.opcode, operands: [...site.originalOperands] });
    if (!valid.has(original)) continue;
    valid.add(JSON.stringify({ map: site.map, chunk: site.chunk, offset: site.offset,
      opcode: site.opcode, operands: [...site.correctedOperands] }));
  }
  return valid;
}

export function readVmCorpus(root, m) {
  const maps = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8')).maps;
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
  assert.deepEqual(maps.map(x => x.id), NPC_MAP_IDS);
  const records = [], sites = [], conditions = []; let functionChunks = 0, instructions = 0, conditionChunks = 0, nodes = 0, maxDepth = 0, maxNodes = 0;
  for (const map of maps) {
    const matches = manifest.records.filter(r => r.name === map.path); assert.equal(matches.length, 1);
    const raw = readFileSync(resolve(root, '.analysis/rop1/analysis/records', map.path.replace('/', '_') + '.bin'));
    verifyMapRecord(raw, map, matches[0].sha256, m.script); records.push(`${map.path}:${sha(raw)}`);
    for (const c of map.functions.chunks) { functionChunks++;
      for (const i of m.script.decodeFunctionChunk(Buffer.from(c.hex, 'hex'))) { instructions++;
        sites.push({ map: map.id, chunk: c.id, offset: i.offset, opcode: i.opcode, operands: [...i.operands] }); }
    }
    for (const c of map.conditions.chunks) { conditionChunks++; let count = 0;
      const walk = (list, depth) => { maxDepth = Math.max(maxDepth, depth); for (const n of list) { count++;
        if (n.kind === 'branch') for (const b of n.branches) walk(b, depth + 1);
        if (n.kind === 'cond') conditions.push({ map: map.id, chunk: c.id, offset: n.offset, code: n.code, operands: [...n.operands] });
      } };
      walk(m.script.parseConditionChunk(Buffer.from(c.hex, 'hex'), map.functions.chunks.length), 0);
      nodes += count; maxNodes = Math.max(maxNodes, count);
    }
  }
  const digest = sha(records.join('\n')); assert.equal(digest, NPC_CORPUS_SHA);
  const byOpcode = Object.fromEntries(Array.from({ length: 256 }, (_, op) => [op, sites.filter(s => s.opcode === op).length]));
  return { maps: maps.length, function_chunks: functionChunks, instructions, condition_chunks: conditionChunks,
    condition_nodes: nodes, max_condition_depth: maxDepth, max_condition_nodes_per_chunk: maxNodes, raw_map_digest: digest,
    by_opcode: byOpcode, condition_code5_sites: conditions.filter(s => s.code === 5).length,
    unsafe_edge_sites: conditions.filter(s => s.code === 0 && s.operands[0] > 3).length,
    unsafe_guard_sites: sites.filter(s => [53, 56].includes(s.opcode) && s.operands[0] >= 128
      || s.opcode === 54 && s.operands[0] > 23 || s.opcode === 47 && s.operands[1] === 0).length,
    sprite_mode_ge2_sites: sites.filter(s => [15, 21].includes(s.opcode) && s.operands[1] >= 2).length,
    sites, conditions };
}

export function replayFlash(m, multiplier) {
  const t = tally();
  for (let packed = 0; packed <= 255; packed++) { const s = vmFixture(m); executeOne(s, 48, [packed]);
    compare(t, packed, nativeFlashArgs(packed, multiplier), { mode: s.mapFx.mode, count: s.mapFx.type }); }
  return t;
}
export function replaySkipMovement(m) {
  const t = tally(), center = tally();
  for (const [w, h] of [[240, 296], [512, 512], [1024, 1024]]) for (const [x, y] of [[-10, -20], [120, 148], [500, 600], [1100, 1100]]) {
    const view = nativeViewport(w, h), target = { x: Math.max(0, Math.min(view.maxscroll.x, x - (view.displayed.w >> 1))),
      y: Math.max(0, Math.min(view.maxscroll.y, y - (view.displayed.h >> 1))) };
    for (const [opcode, operands] of [[1, xyBytes(x, y)], [2, xyBytes(x, y)], [3, [0, ...xyBytes(x, y)]], [3, [1, ...xyBytes(x, y)]]]) {
      for (const timing of ['before', 'during']) { const s = vmFixture(m, w, h);
        if (timing === 'before') s.skipping = true;
        executeOne(s, opcode, operands);
        if (timing === 'during') { s.skipping = true; s.tick(); }
        compare(t, { w, h, x, y, opcode, direct: operands[0], timing }, target, s.camera);
      }
    }
    for (const opcode of [6, 7]) for (const timing of ['before', 'during']) {
      const s = vmFixture(m, w, h), before = { cursor: { ...s.game.cursor }, camera: { ...s.camera } };
      const tx = Math.max(4, Math.min(w - 10, x)), ty = Math.max(4, Math.min(h - 10, y));
      // Cursor_moveX/Y option 1 calls setSmoothCameraPixel. Even skip's
      // cursor snap changes the reservation, not the current camera;
      // procCamera belongs to a later room-owner tick (separate CPU audit).
      const expected = { cursor: { x: tx, y: ty }, camera: before.camera };
      if (timing === 'before') s.skipping = true; executeOne(s, opcode, xyBytes(x, y));
      if (timing === 'during') { s.skipping = true; s.tick(); }
      compare(t, { w, h, x, y, opcode, timing }, expected, { cursor: s.game.cursor, camera: s.camera });
    }
    if (x === -10) { const s = vmFixture(m, w, h), expected = nativeCenter(s.game.cursor, s.camera, view, true);
      executeOne(s, 8); compare(center, { w, h }, expected, s.game.cursor); }
  }
  for (const timing of ['before', 'during']) { const s = vmFixture(m);
    if (timing === 'before') s.skipping = true; executeOne(s, 0, [85, 66]);
    if (timing === 'during') { s.skipping = true; s.tick(); }
    compare(t, { opcode: 0, operands: [85, 66], timing }, { x: 0, y: 0 }, s.camera);
  }
  const cancel = tally();
  for (const timing of ['before', 'during']) { const s = vmFixture(m); s.game.focus = { phase: 'spot' };
    if (timing === 'before') s.skipping = true; executeOne(s, 4);
    if (timing === 'during') { s.skipping = true; s.tick(); }
    compare(cancel, timing, null, s.game.focus);
  }
  return { positions: t, focus_cancel: cancel, opcode8_duplicate: center };
}

// Real modular Pack-1 gameStep, one real VM tick. Rendering, timers and I/O are recorders.
export function vmStepHost(host, s) {
  let tickCalls = 0; const tick = s.tick.bind(s); s.tick = () => { tickCalls++; return tick(); };
  const effects = [], empty = () => {};
  const c = createRop1AuditContext({
    session: s, mg: null, paused: false, timerRun: { running: false, remainingMs: 0 },
    gate: { issue: () => 1, isCurrent: () => true }, lastSnap: s.snapshot(),
    lastDialogueKey: null, lastMapId: s.mapId, gameFrame: 0, pageIndex: 0, revealShown: 0,
    INSPECT: false, request: 1, screen: 'game', halt: null, secondary: null, miniLoaderOwner: null, choiceOwner: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    dom: {},
    ports: { portraits: { reset: empty }, paintOwner: { busy: () => false },
      minimapController: { isOpen: () => false }, nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false, choiceRef: false }) } },
    api: {
      // Process-owner gates that gameStep reads before its VM tick. They are
      // inert here: nothing is admitted, no overlay/choice owns input, no timer
      // resumes. serviceNativeMapBgm only drives the audio owner (26d8ddcc)
      // and consumeNativeChoicePoint only services an active select popup.
      processEffects: xs => effects.push(...xs), isRoomIdle: () => false, dialogueKeyOf: () => null,
      syncPlacedBank: empty, mapTitleText: () => null, notify: empty, ensureTrack: empty, trackKeyFor: () => null,
      renderGame: empty, mountMinigame: empty, pauseWithBoundary: e => { throw e; }, wrapHalt: e => new Error(e.message),
      quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, pendingQuickSaveIsCurrent: () => false,
      serviceNativeMapBgm: empty, consumeNativeChoicePoint: empty,
    },
  }, host.hostModules ?? null);
  return { step: () => c.api.gameStep(1), effects, ctx: c, tickCalls: () => tickCalls };
}
export function replaySkipBarriers(m, host, corpus) {
  const rows = [];
  for (const site of corpus.sites.filter(s => s.opcode === 17 || [15, 21].includes(s.opcode) && s.operands[1] === 0)) {
    const s = vmFixture(m); if (site.opcode === 21) { executeOne(s, 15, [1, 1]); s.wait = null; }
    queue(s, m, [site.opcode, ...site.operands, 55, 7, 1]); s.wait = 'delay'; s.delayTicks = 10; s.skipping = true;
    const h = vmStepHost(host, s); h.step();
    const actual = m.state.getSwitchEvent(s.game, 7);
    assert.equal(h.tickCalls(), 1);
    rows.push({ site, native_after_one_event_tick: 0, web_after_one_game_step: actual, web_vm_ticks: h.tickCalls(), different: actual !== 0 });
  }
  // No blocker is the paired control; both native interpreter and web continue.
  const s = vmFixture(m); queue(s, m, [55, 7, 1]); s.wait = 'delay'; s.skipping = true;
  vmStepHost(host, s).step();
  return { cases: rows.length, differences: rows.filter(x => x.different).length, immediate_control: m.state.getSwitchEvent(s.game, 7), rows };
}
export function replaySkipWrites(m, corpus) {
  const t = tally(), coveredOnly = tally();
  for (const site of corpus.sites.filter(s => [41, 45, 48].includes(s.opcode))) for (const covered of [false, true]) {
    const s = vmFixture(m); s.game.covered = covered; s.skipping = true;
    const pick = () => plain({ covered: s.game.covered, blind: s.game.blind, cover: s.game.cover, flash: s.game.flash });
    const before = pick(); executeOne(s, site.opcode, site.operands); compare(t, { site, covered }, before, pick());
    compare(coveredOnly, { site, covered }, before.covered, s.game.covered);
  }
  return { ...t, covered_only: coveredOnly };
}
export function replayBoundaries(m) {
  const markers = [0, 9].map(b => { const bytes = Uint8Array.from([255, 9, b, 55, 7, 1]);
    let web; try { web = m.script.decodeFunctionChunk(bytes).map(i => ({ opcode: i.opcode, offset: i.offset, operands: [...i.operands] })); }
    catch (e) { web = { error: e.name }; }
    return { bytes: [...bytes], native: nativeMarkerTrace(bytes), web }; });
  const negative = [];
  for (let row = -3; row <= -1; row++) for (const firstByte of [0, 85, 170, 255]) {
    const s = vmFixture(m); let error = null;
    for (let i = 0; i < 4; i++) m.state.setSwitchChar(s.game, i, (firstByte >> (6 - 2 * i)) & 3);
    try { s.evaluateAndQueue({ id: 900, functions: { chunks: [] } }, { hex: Buffer.from([249, row & 255, 0]).toString('hex') }, 0); }
    catch (e) { error = e.name; }
    negative.push({ row, firstByte, native_value: nativeNegativeChar(row, firstByte), web_error: error, session_blocked: s.wait === 'blocked' });
  }
  const edgeValid = tally(), edgeInvalid = [];
  for (let slot = 0; slot < 256; slot++) for (const value of [0, 127, 255]) {
    const s = vmFixture(m), before = [...s.game.edgeMap];
    s.evaluateCondition({ code: 0, operands: [slot, value], offset: 0 }, 0);
    if (slot < 4) { const expected = [...before]; expected[slot] = value; compare(edgeValid, { slot, value }, expected, [...s.game.edgeMap]); }
    else edgeInvalid.push({ slot, value, native_store: nativeEdgeStore(slot, value), web_bank_unchanged: same(before, [...s.game.edgeMap]) });
  }
  const guards = [[53, [255, 0]], [56, [255, 0]], [54, [255]], [47, [0, 0]]].map(([opcode, operands]) => {
    const s = vmFixture(m); let error = null; try { executeOne(s, opcode, operands); } catch (e) { error = e.name; }
    return { opcode, operands, error, blocked: s.wait === 'blocked', native_zero_divide_result: opcode === 47 ? 0 : null };
  });
  const malformed = [[248, 1, 254], [248, 1, 255, 1, 5, 9]].map(bytes => {
    const s = vmFixture(m); let error = null;
    try { s.evaluateAndQueue({ id: 900, functions: { chunks: [] } }, { hex: Buffer.from(bytes).toString('hex') }, 0); } catch (e) { error = e.name; }
    return { bytes, native_first_predicate: false, native_reads_tail: false, web_error: error, web_blocked: s.wait === 'blocked' };
  });
  // A depth cap is also a format boundary, not just truncated-input handling.
  // All33 nested u8 windows fit and the whole chunk fits one u8 length. We
  // prove window arithmetic, NOT original-stack availability or CPU outcome.
  let nested = [248, 0];
  for (let i = 0; i < 33; i++) { assert.ok(nested.length <= 255); nested = [255, 1, nested.length, ...nested]; }
  let start = 0, end = nested.length, depth = 0;
  while (nested[start] === 255) { assert.equal(nested[start + 1], 1); assert.equal(start + 3 + nested[start + 2], end); start += 3; depth++; }
  assert.deepEqual(nested.slice(start, end), [248, 0]); assert.ok(nested.length <= 255);
  const deep = vmFixture(m); let deepError = null;
  try { deep.evaluateAndQueue({ id: 900, functions: { chunks: [] } }, { hex: Buffer.from(nested).toString('hex') }, 0); } catch (e) { deepError = e.name; }
  const depthBoundary = { depth, byte_length: nested.length, all_windows_fit: true, web_error: deepError, web_blocked: deep.wait === 'blocked', native_stack_outcome: 'NOT_TESTED' };
  const effectWait = [42, 43].map(opcode => {
    const s = vmFixture(m); s.camera = { x: 100, y: 100 }; s.cameraTarget = { x: 200, y: 200 }; s.cameraKind = 'smooth'; s.cameraEffOn = true;
    queue(s, m, [opcode, 55, 7, 1]); s.pump(); s.tick();
    return { opcode, native_after_movie_tick: { camera: { x: 105, y: 105 }, event_bit: 0 },
      web: { camera: { ...s.camera }, event_bit: m.state.getSwitchEvent(s.game, 7) } };
  });
  const spriteModes = [];
  for (const opcode of [15, 21]) for (const mode of [0, 1, 2, 3, 127, 128, 255]) {
    const s = vmFixture(m); if (opcode === 21) executeOne(s, 15, [1, 1]);
    s.skipping = true; const result = executeOne(s, opcode, [opcode === 15 ? 0 : 1, mode]);
    spriteModes.push({ opcode, mode, native_dispatch_continue: mode === 1, web_dispatch_continue: result === 1,
      native_skip_fastfinish: mode === 0, web_counter: s.effectSprite?.counter ?? null, web_wait: s.wait });
  }
  const text40 = [false, true].map(skipping => { const s = vmFixture(m); s.skipping = skipping; executeOne(s, 40);
    return { skipping, native_checkColorPrv_write: skipping ? null : 1, web_wait: s.wait, web_effects: s.drainEffects() }; });
  return { markers, negative_chars: negative, valid_edges: edgeValid,
    invalid_edges: { cases: edgeInvalid.length, web_ignored: edgeInvalid.filter(x => x.web_bank_unchanged).length, examples: edgeInvalid.slice(0, 3) },
    guards, malformed_dead_tails: malformed, valid_nested_depth_boundary: depthBoundary, effect_wait: effectWait, sprite_modes: spriteModes, text40 };
}

export function classifyVmCandidates(summary) {
  for (const key of ['movement_cases', 'movement_differences', 'focus_cancel_differences', 'flash_cases', 'flash_differences', 'barrier_cases', 'barrier_differences',
    'covered_differences', 'opcode8_differences', 'condition_chunks', 'unsafe_guard_sites', 'unsafe_edge_sites', 'condition_code5_sites',
    'absent_opcode_sites', 'sprite_mode_ge2_sites', 'negative_row_errors', 'guard_halts', 'dead_tail_halts', 'active_effect_differences', 'mode_ge2_differences', 'ignored_edge_cases']) {
    assert.ok(Number.isInteger(summary[key]) && summary[key] >= 0, `Missing evidence: ${key}`);
  }
  assert.ok(summary.movement_cases > 0 && summary.flash_cases === 256 && summary.barrier_cases > 0 && summary.condition_chunks > 0);
  const boundary = (condition, label) => condition ? label : 'REVIEW_REQUIRED';
  const verdicts = [summary.movement_differences || summary.focus_cancel_differences ? 'REVIEW_REQUIRED' : 'SNAP_CLAIM_REFUTED', summary.barrier_differences ? 'CONTROLLED_DIFFERENCE' : 'CHECKED_CASES_MATCH',
    summary.covered_differences ? 'DUPLICATE_SKIP_GATE_DIFFERENCE' : 'METADATA_ONLY_OR_MATCH', boundary(!summary.absent_opcode_sites, 'NON_CORPUS_FORMAT_BOUNDARY'),
    boundary(!summary.unsafe_guard_sites && summary.guard_halts === 4, 'NON_CORPUS_GUARD_POLICY'),
    boundary(!summary.absent_opcode_sites, summary.opcode8_differences ? 'DUPLICATE_NON_CORPUS_CURSOR_CASE' : 'CHECKED_CASES_MATCH'),
    boundary(!summary.absent_opcode_sites && summary.active_effect_differences === 2, 'NON_CORPUS_ACTIVE_EFFECT_DIFFERENCE'),
    boundary(!summary.sprite_mode_ge2_sites && (summary.mode_ge2_differences === 0 || summary.mode_ge2_differences === 10),
      summary.mode_ge2_differences ? 'NON_CORPUS_MODE_DIFFERENCE' : 'CHECKED_CASES_MATCH'),
    summary.flash_differences ? 'REVIEW_REQUIRED' : 'MODE_DISCARD_CLAIM_REFUTED', boundary(!summary.absent_opcode_sites, 'NON_CORPUS_FLAG_WITHOUT_VISIBLE_PROOF'),
    boundary(!summary.condition_code5_sites && summary.negative_row_errors === 12, 'NON_CORPUS_SIGNED_ROW_BOUNDARY'),
    boundary(!summary.unsafe_edge_sites && summary.ignored_edge_cases === 756, 'NON_CORPUS_OUT_OF_BANK_GUARD'),
    boundary(summary.dead_tail_halts === 2, 'NON_CORPUS_EAGER_VALIDATION_BOUNDARY')];
  return CANDIDATE_IDS.map((id, i) => ({ id, classification: verdicts[i] }));
}
function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runVmBoundaryAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), files = [fileURLToPath(import.meta.url), ...['source-fingerprint.mjs', 'rop1-audio-fast-audit.mjs',
    'rop1-minigame-fast-audit.mjs', 'rop1-npc-fast-audit.mjs', 'rop1-cursor-fast-audit.mjs'].map(p => resolve(HERE, p))];
  const hashes = files.map(p => sha(readFileSync(p))), before = measureSource ? fingerprint(root) : null;
  const proof = readVmBoundaryContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))), m = await loadVmBoundaryModules(root);
  const host = { ...extractHostFunctions(readRop1HostSources(root), ['gameStep']), hostModules: m.hostModules };
  const corpus = readVmCorpus(root, m), flash = replayFlash(m, proof.flashMultiplier), movement = replaySkipMovement(m);
  const barriers = replaySkipBarriers(m, host, corpus), skipWrites = replaySkipWrites(m, corpus), boundaries = replayBoundaries(m);
  const summary = { movement_cases: movement.positions.comparisons, movement_differences: movement.positions.differences,
    focus_cancel_differences: movement.focus_cancel.differences, opcode8_differences: movement.opcode8_duplicate.differences,
    flash_cases: flash.comparisons, flash_differences: flash.differences, barrier_cases: barriers.cases, barrier_differences: barriers.differences,
    skip_write_cases: skipWrites.comparisons, skip_write_differences: skipWrites.differences, condition_chunks: corpus.condition_chunks,
    covered_differences: skipWrites.covered_only.differences,
    unsafe_guard_sites: corpus.unsafe_guard_sites, unsafe_edge_sites: corpus.unsafe_edge_sites, condition_code5_sites: corpus.condition_code5_sites,
    absent_opcode_sites: [8, 40, 42, 43, 255].reduce((n, op) => n + corpus.by_opcode[op], 0), sprite_mode_ge2_sites: corpus.sprite_mode_ge2_sites,
    negative_row_errors: boundaries.negative_chars.filter(x => x.web_error === 'RangeError' && !x.session_blocked).length,
    guard_halts: boundaries.guards.filter(x => x.blocked).length, dead_tail_halts: boundaries.malformed_dead_tails.filter(x => x.web_blocked).length,
    active_effect_differences: boundaries.effect_wait.filter(x => !same(x.native_after_movie_tick, x.web)).length,
    mode_ge2_differences: boundaries.sprite_modes.filter(x => x.mode >= 2 && x.native_dispatch_continue !== x.web_dispatch_continue).length,
    ignored_edge_cases: boundaries.invalid_edges.web_ignored };
  const candidates = classifyVmCandidates(summary), after = measureSource ? fingerprint(root) : null;
  const unchanged = files.every((p, i) => sha(readFileSync(p)) === hashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 1, audit_kind: 'vm-functions-and-condition-boundaries', status: !sealed ? 'INCOMPLETE' :
    candidates.some(c => c.classification === 'REVIEW_REQUIRED') ? 'REVIEW_REQUIRED' : 'DIFFERENCES_FOUND', full_pack_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, tool_sha256: Object.fromEntries(files.map((p, i) => [p, hashes[i]])),
    native_sha256: proof.native.sha256, reviewed_native: proof.reviewed, host_function_lf_sha256: host.hashes_lf,
    summary, candidates, corpus, flash, movement, barriers, skip_writes: skipWrites, boundaries,
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'No original CPU/APK execution, final composited frames, audio or new-game-to-ending routes',
      'Native branch models only cover stated fields/domains, not a replacement native interpreter',
      'Movement comparison is final camera/cursor positions; focus phases, sentinels, CheckObject side effects and full frame equivalence are not certified',
      'Barrier commands retain corpus operands but run in an empty controlled map with a synthetic event-bit sentinel; not their entire original function',
      'Actual gameStep and GameSession run; paint, device I/O, timers, title, room geometry and effect consumers are doubles',
      'Condition/function corpus census uses the web decoder over independently bound raw bytes, not independently proven widths for all opcodes',
      'Signed rows below -3 and out-of-bank stores have no invented memory contents or predicted crash result',
      'Opcode40 flag consumer exists, but visible impact and overlapping live-talk reachability are not established',
      'Historical candidate counts are not an overall completion percentage; packs 1,2,3,4 remain incomplete',
    ] };
}
async function main() {
  let root = process.cwd(), output; const seen = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) { const key = args[i];
    if (!['--root', '--output'].includes(key) || seen.has(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json');
    seen.add(key); if (key === '--root') root = args[++i]; else output = args[++i];
  }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite existing evidence');
  const result = await runVmBoundaryAudit(root), json = JSON.stringify(result, null, 2);
  if (output) writeFileSync(output, `${json}\n`, { flag: 'wx' });
  console.log(output ? JSON.stringify({ output, status: result.status, summary: result.summary, duration_ms: result.duration_ms }, null, 2) : json);
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
