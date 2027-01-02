#!/usr/bin/env node

// Main-reviewed ARM oracle; registry and extracted real host clock execution.
// No original CPU, browser, real-time scheduling, or full-route certification.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';

const TOOL_ROOT = dirname(fileURLToPath(import.meta.url));
const NATIVE_PATH = '.analysis/rop2/native/assets/guest/libroomofprey2.arm32';
const NATIVE_SHA = 'ef9c99194bf8ca11e380acf2aa534f0bdf428d4f8ac965caeeec36ed4f8b1a33';
const AUDITED_ROOTS = new Set();
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const BOUNDS = { 6: { start: 30, width: 54 }, 9: { start: 40, width: 34 } };

export function readReviewedRop2Native(bytes) {
  const sha256 = sha(bytes);
  if (sha256 !== NATIVE_SHA) throw new Error(`Unreviewed native binary ${sha256}; review the oracle again`);
  const segments = [];
  const base = bytes.readUInt32LE(28), stride = bytes.readUInt16LE(42);
  for (let i = 0; i < bytes.readUInt16LE(44); i += 1) {
    const entry = base + i * stride;
    if (bytes.readUInt32LE(entry) === 1) segments.push({ offset: bytes.readUInt32LE(entry + 4), va: bytes.readUInt32LE(entry + 8), size: bytes.readUInt32LE(entry + 16) });
  }
  return { sha256, read(va, length) {
    if (!Number.isSafeInteger(va) || !Number.isSafeInteger(length) || length < 0) throw new RangeError('Invalid native range');
    const s = segments.find((segment) => va >= segment.va && va + length <= segment.va + segment.size);
    if (!s) throw new RangeError('Native range is not file-backed');
    return bytes.subarray(s.offset + va - s.va, s.offset + va - s.va + length);
  } };
}

export function nativeSecondsZero(remainingMs) {
  // Durations reviewed here are 10/20/25/40s, all <1 minute. The actual
  // renderer uses the displayed seconds component, NOT remainingMs <= 0.
  if (!Number.isFinite(remainingMs) || remainingMs >= 60000) throw new RangeError('Reviewed timer domain is finite and below 60000ms');
  return remainingMs < 1000;
}

export function decodeArmImmediate(word) {
  const rotate = ((word >>> 8) & 15) * 2, imm = word & 255;
  return rotate === 0 ? imm : ((imm >>> rotate) | (imm << (32 - rotate))) >>> 0;
}

export function readNativeTimingVariants(native) {
  const word = (va) => native.read(va, 4).readUInt32LE();
  const immediate = (va, opcode, register) => {
    const ins = word(va);
    assert.equal(ins >>> 28, 14, `unconditional instruction @${va.toString(16)}`);
    assert.equal((ins >>> 25) & 7, 1, 'ARM data-processing immediate');
    assert.equal((ins >>> 21) & 15, opcode, 'reviewed opcode');
    assert.equal((ins >>> (opcode === 10 ? 16 : 12)) & 15, register, 'reviewed register');
    if (opcode === 4) assert.equal((ins >>> 16) & 15, register, 'ADD updates the same register');
    return decodeArmImmediate(ins);
  };
  const target = (va, condition) => {
    const ins = word(va);
    assert.equal(ins >>> 28, condition);
    assert.equal((ins >>> 24) & 15, 10, 'ARM B, not BL or an unrelated word');
    return (va + 8 + (((ins & 0xffffff) << 8) >> 6)) >>> 0;
  };
  assert.equal(target(0x67a74, 14), 0x67bd0); // switch case 4
  assert.equal(target(0x67a84, 14), 0x67bd0); // switch case 8
  assert.equal(immediate(0x67bd0, 10, 2), 4 << 24); // original slot byte <<24
  assert.equal(target(0x67bd4, 0), 0x67c40); // EQ is SHORT, not long
  const hp = immediate(0x67c1c, 13, 1);
  return {
    4: { durationMs: immediate(0x67c48, 13, 0) + immediate(0x67c50, 4, 0), seqLen: immediate(0x67c44, 13, 2), rounds: immediate(0x67c68, 13, 2), penalty: immediate(0x67c70, 13, 2), hp },
    8: { durationMs: immediate(0x67be0, 13, 0) + immediate(0x67be8, 4, 0), seqLen: immediate(0x67bdc, 13, 2), rounds: immediate(0x67c00, 13, 2), penalty: immediate(0x67c08, 13, 2), hp },
  };
}

export function nativeBalanceKey(state, key, slot) {
  const { width } = BOUNDS[slot] ?? {};
  if (!width) throw new RangeError('Balance slot must be 6 or 9');
  let { mode, pos } = state;
  if ((key === -3 || key === 0x34) && mode > 0) mode = pos >= width / 2 ? -1 : -9;
  if ((key === -4 || key === 0x36) && mode < 0) mode = pos <= -width / 2 ? 1 : 9;
  return { mode, pos };
}

export function nativeBalanceFrame(state, remainingMs, slot) {
  const bounds = BOUNDS[slot];
  if (!bounds) throw new RangeError('Balance slot must be 6 or 9');
  let { mode, pos } = state;
  // 0x66cb0 reads displayed seconds. Zero -> 0x66e58..0x66f20 verdict,
  // bypassing the entire motion block @0x66f78.
  if (nativeSecondsZero(remainingMs)) {
    const left = -58 + bounds.start;
    return { mode, pos, popup: pos >= left && pos <= left + bounds.width ? 'success' : 'failure' };
  }
  // Signed-byte increment/decrement. The reachable-state audit stays well
  // away from int8 overflow, and records its exact finite state set/depth.
  const signedByte = (n) => (n << 24) >> 24;
  const step = (n) => n < 5 ? 1 : n < 9 ? 2 : n < 15 ? 4 : 6;
  if (mode > 0) {
    mode = signedByte(mode + 1);
    pos += step(mode);
    // Positive branch returns via 0x67000: upper clamp ONLY.
    if (pos > 49) { pos = 50; mode = -1; }
  } else if (mode < 0) {
    mode = signedByte(mode - 1);
    pos += mode > -5 ? 1 : -step(-mode); // 0x670ac is ADD, not subtract
    // Negative branch returns via 0x670bc: lower clamp ONLY.
    if (pos < -59) { pos = -60; mode = 1; }
  }
  return { mode, pos, popup: 'play' };
}

export function reachableBalanceStates(slot) {
  const seen = new Map(), queue = [];
  const add = (state, depth) => {
    const key = `${state.mode},${state.pos}`;
    if (seen.has(key)) return;
    const node = { mode: state.mode, pos: state.pos, depth };
    seen.set(key, node); queue.push(node);
    if (queue.length > 100000) throw new Error('Balance reachability failed to close within its safety bound');
  };
  add({ mode: -1, pos: 0 }, 0); add({ mode: 1, pos: 0 }, 0);
  for (let i = 0; i < queue.length; i += 1) {
    const state = queue[i];
    for (const key of [null, -3, -4]) add(nativeBalanceFrame(nativeBalanceKey(state, key, slot), 5000, slot), state.depth + 1);
  }
  return queue;
}

export function extractMiniHost(source, extraSources = []) {
  const texts = Array.isArray(source) ? source : [source, ...extraSources];
  const wanted = new Set(['rop2MiniStep', 'runRop2GameSlice']), found = new Map();
  for (const text of texts) {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
        if (found.has(node.id.name)) throw new Error(`Duplicate host function ${node.id.name}`);
        found.set(node.id.name, text.slice(...node.range));
      }
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) { for (const child of value) if (child?.type) visit(child); }
        else if (value?.type) visit(value);
      }
    };
    visit(parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  }
  for (const name of wanted) if (!found.has(name)) throw new Error(`Missing host seam ${name}`);
  return { source: [...found.values()].join('\n'), hashes: Object.fromEntries([...found].map(([name, text]) => [name, sha(text.replace(/\r\n/g, '\n'))])) };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(TOOL_ROOT, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  }));
}

export async function runFastAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (AUDITED_ROOTS.has(root)) throw new Error('Use a fresh process for each audit of the same root; ESM modules are cached');
  AUDITED_ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const toolFiles = [fileURLToPath(import.meta.url), resolve(TOOL_ROOT, 'source-fingerprint.mjs')];
  const toolHashes = toolFiles.map((file) => sha(readFileSync(file)));
  const native = readReviewedRop2Native(readFileSync(resolve(root, NATIVE_PATH)));
  const nativeTiming = readNativeTimingVariants(native);
  assert.deepEqual([...native.read(0x86444, 8)], [1, 2, 4, 6, 1, 5, 9, 15]);
  assert.deepEqual([...native.read(0x8644c, 8)], [40, 0, 34, 0, 30, 0, 54, 0]);
  const load = (path) => import(pathToFileURL(resolve(root, path)).href);
  const [rules, draw, scenario, latch, stateHost, minigamesHost, frameLoopHost] = await Promise.all([
    load('src/packs/rop2/application/minigames/index.js'), load('src/packs/rop2/presentation/render/minigame.js'), load('src/packs/rop2/domain/scenario.js'),
    load('src/packs/rop2/presentation/ui/key-latch.js'), load('src/packs/rop2/adapters/state.js'), load('src/packs/rop2/adapters/minigames.js'),
    load('src/packs/rop2/adapters/frame-loop.js'),
  ]);
  const host = extractMiniHost([
    readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'minigames.js'), 'utf8'),
    readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8'),
  ]);
  const ctx = (slot, roll = 1) => ({ answer: [2, 3].includes(slot) ? [1, 2, 3] : [1, 2, 3, 4], rng: (lo, hi) => Math.max(lo, Math.min(hi, roll)), nowMs: 0 });
  const start = (slot, roll = 1) => rules.stepMiniGame(rules.createMiniGame(slot, ctx(slot, roll)), -5).state;
  const checks = [];
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(row);
    return (input, expected, actual) => {
      row.cases += 1;
      if (JSON.stringify(expected) === JSON.stringify(actual)) return;
      row.mismatches += 1;
      if (row.samples.length < 12) row.samples.push({ input, expected, actual });
    };
  };
  const timingInit = check('timing-slot-initialization', 'Slot4/8 parameters decoded from original ARM branch/MOV/ADD instructions; rounds observed after createNum decrement');
  for (const slot of [4, 8]) {
    const s = rules.createMiniGame(slot, ctx(slot)), p = nativeTiming[slot];
    timingInit({ slot }, { durationMs: p.durationMs, seqLen: p.seqLen, roundsRemaining: p.rounds - 1, penalty: p.penalty, hp: p.hp },
      { durationMs: s.timer.durationMs, seqLen: s.seqLen, roundsRemaining: s.rounds, penalty: s.penalty, hp: s.hp });
  }
  const gates = check('all-slot-popup-gates', '10 slots x intro/success/failure x 275 integer keys; result phases explicitly seeded, no route claim');
  const keys = [...Array.from({ length: 272 }, (_, i) => i - 16), -9999, -2147483648, 2147483647];
  for (let slot = 0; slot < 10; slot += 1) for (const popup of ['intro', 'success', 'failure']) for (const key of keys) {
    const s = rules.createMiniGame(slot, ctx(slot)); s.popup = popup;
    const actual = rules.stepMiniGame(s, key).state, accept = [-5, 53, -16].includes(key);
    gates({ slot, popup, key }, { popup: popup === 'intro' && accept ? 'play' : popup, done: popup !== 'intro' && accept, success: popup === 'success' && accept },
      { popup: actual.popup, done: actual.done, success: actual.success });
  }
  const switches = check('all-slot-exit-tables', '10 slots x two outcomes; direct original bytes, no VM effect-consumer claim');
  for (let slot = 0; slot < 10; slot += 1) for (const success of [false, true]) {
    const bit = native.read(success ? 0x8642c : 0x86438, 10)[slot];
    switches({ slot, success }, { bit: bit === 255 ? null : bit, set: bit !== 255 }, rules.exitSwitch(slot, success));
  }
  const motion = check('balance-running-motion', 'One frame from every native-model reachable pos/mode; states seeded into real registry, time still running');
  const nudge = check('balance-key-controls', 'Every native-model reachable pos/mode x 275 integer keys; alias and no-op controls');
  const final = check('balance-final-position-verdict', 'Every native-model reachable pos/mode at remaining 0ms; compare old-position verdict with actual registry verdict');
  const reachability = [];
  for (const slot of [6, 9]) {
    const states = reachableBalanceStates(slot);
    reachability.push({ slot, states: states.length, max_minimum_depth: Math.max(...states.map((s) => s.depth)), states_sha256: sha(JSON.stringify(states)) });
    const base = start(slot);
    for (const point of states) {
      Object.assign(base, { mode: point.mode, pos: point.pos });
      let actual = rules.stepMiniGame(base, { nowMs: 50, frames: 1 }).state;
      const expected = nativeBalanceFrame(point, 5000, slot);
      motion({ slot, ...point }, expected, { mode: actual.mode, pos: actual.pos, popup: actual.popup });
      for (const key of keys) {
        actual = rules.stepMiniGame(base, key).state;
        nudge({ slot, ...point, key }, nativeBalanceKey(point, key, slot), { mode: actual.mode, pos: actual.pos });
      }
      const end = start(slot); Object.assign(end, { mode: point.mode, pos: point.pos });
      actual = rules.stepMiniGame(end, { nowMs: end.timer.durationMs, frames: 1 }).state;
      final({ slot, ...point }, nativeBalanceFrame(point, 0, slot).popup, actual.popup);
    }
  }
  const boundary = check('timed-slot-second-zero', 'Slots4/6/8/9, no animating glyphs, fresh state at seven remaining-ms boundaries; compare phase only');
  for (const slot of [4, 6, 8, 9]) for (const remaining of [1001, 1000, 999, 950, 1, 0, -1]) {
    const s = start(slot);
    const expected = nativeSecondsZero(remaining) ? [6, 9].includes(slot) ? 'success' : 'failure' : 'play';
    boundary({ slot, remainingMs: remaining }, expected, rules.stepMiniGame(s, { nowMs: s.timer.durationMs - remaining, frames: 1 }).state.popup);
  }

  // Execute the real host clock branch. Replace unrelated room/menu/audio/UI
  // I/O, not the clock increment, registry reducer, or mounted state assignment.
  const hostTraces = [], hostCheck = check('actual-host-no-input-timer', 'Real rop2GameSlice/rop2MiniStep, controlled 50ms clock, no keys after intro, real registry and draw planner');
  for (const slot of [4, 6, 8, 9]) for (const roll of [1, -1]) {
    const noop = () => {}, surface = { tick: noop, stepFrame: noop, status: () => ({ mounted: false }) };
    const c = {
      canvas: { dataset: {}, width: 240, height: 400 },
      gate: { isCurrent: () => true },
      token: 1,
      state: stateHost.createRop2HostState(),
    };
    c.state.session.gameStarted = true;
    c.rop2 = {
      session: { snapshot: () => ({ wait: 'minigame' }), minigameAdvanceClock: noop },
      content: null,
      appHidden: false,
      menuLoading: null,
    };
    c.state.session.sessionObj = { minigameAdvanceClock: noop };
    c.state.session.host = {
      audio: { handle: noop, suspend: noop, resume: noop },
      title: surface, select: surface, acquisition: surface, gameover: surface, credits: surface,
    };
    c.state.session.collectionHub = surface;
    c.state.world.nav = { view: {} };
    c.state.menu.active = { isOpen: () => false };
    c.state.qm.active = null;
    // The frame's input stage is the real product latch (src/ui/rop2/
    // keylatch.js — MiniGame_Process @0x68604 / KeyProc @0x67f98); no key
    // or touch is latched here, so every frame's KeyProc sees NOKEY.
    c.state.input.keyLatch = latch.createRoP2KeyLatch();
    c.state.mini.active = {
      state: rules.createMiniGame(slot, ctx(slot, roll)), clockMs: 0, sfxSent: false, firstRenderDone: true, slices: 1,
    };
    c.rop2EventTouchFrameHead = noop;
    c.rop2QmClosedTapFrameHead = noop;
    c.rop2VmFn = () => noop;
    c.rop2PublishWaitState = noop;
    c.rop2ConsumeMenuHandoff = noop;
    c.rop2WorldSaveAdvance = noop;
    c.rop2CollectionSaveAdvance = noop;
    c.rop2FinishWorldDispatchJournal = noop;
    c.syncRoP2SurfaceTransitions = noop;
    c.drainRop2Audio = noop;
    c.stepMiniGame = rules.stepMiniGame;
    c.nowMs = () => 0;
    minigamesHost.createRop2MinigamesHost(c);
    frameLoopHost.createRop2FrameLoopHost(c);
    c.rop2MiniStep(-5);
    let original = { mode: roll < 0 ? -1 : 1, pos: 0, popup: 'play' };
    const portDuration = c.state.mini.active.state.timer.durationMs;
    const nativeDuration = nativeTiming[slot]?.durationMs ?? (slot === 6 ? 10000 : 20000);
    let nativeEnd = null, portEnd = null;
    const trace = [];
    for (let frame = 1; frame <= Math.max(portDuration, nativeDuration) / 50 + 1; frame += 1) {
      const now = frame * 50;
      if (original.popup === 'play') original = [6, 9].includes(slot) ? nativeBalanceFrame(original, nativeDuration - now, slot)
        : { popup: nativeSecondsZero(nativeDuration - now) ? 'failure' : 'play' };
      if (original.popup !== 'play' && nativeEnd === null) nativeEnd = now;
      c.rop2GameSlice(50);
      // The modular minigame lane defers a timed family tick to its paint
      // owner; this audit has no paint owner, so complete the pending family
      // step exactly as `buildRop2MiniPlan.renderFamily` would.
      const mini = c.state.mini.active;
      const pending = mini?.renderPending;
      if (pending) {
        mini.renderPending = null;
        c.rop2MiniStep({ ...pending, draw: noop });
      }
      const actual = c.state.mini.active.state;
      if (actual.popup !== 'play' && portEnd === null) portEnd = now;
      if ([15, 16, 17, 18, 19, 20, 21].includes(frame) || now === nativeEnd || now === portEnd) {
        const cursor = draw.describeRoP2MinigameDraw(actual, {}).draws.find((op) => op.op === 'cursor');
        trace.push({ frame, nowMs: now, native: { ...original }, port: { mode: actual.mode, pos: actual.pos, popup: actual.popup, cursorPlanX: cursor?.x } });
      }
      if (portEnd !== null && nativeEnd !== null) break;
    }
    hostCheck({ slot, roll }, { endMs: nativeEnd, popup: original.popup }, { endMs: portEnd, popup: c.state.mini.active.state.popup });
    hostTraces.push({ slot, roll, native_duration_ms: nativeDuration, port_duration_ms: portDuration, native_end_ms: nativeEnd, port_end_ms: portEnd, trace });
  }
  const corpus = JSON.parse(readFileSync(resolve(root, 'public/assets2/maps.json'), 'utf8'));
  const census = { scenes: corpus.scenes.length, chunks: 0, launch_sites: [] };
  for (const scene of corpus.scenes) for (const chunk of scene.functions.chunks) {
    census.chunks += 1;
    for (const op of scenario.decodeRoP2Function(chunk.hex, { mapId: scene.id, chunkId: chunk.id })) {
      if (op.opcode === 20) census.launch_sites.push({ scene: scene.id, chunk: chunk.id, offset: op.byteOffset, operands: [...op.operands] });
    }
  }
  const after = measureSource ? fingerprint(root) : null;
  const toolsUnchanged = JSON.stringify(toolHashes) === JSON.stringify(toolFiles.map((file) => sha(readFileSync(file))));
  const certified = Boolean(before && after && before.fingerprint === after.fingerprint && toolsUnchanged);
  return {
    schema_version: 2, pack: 2, audit_kind: 'native-derived-minigame-balance-timers-gates',
    status: !certified ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after,
    native_binary: NATIVE_PATH, native_sha256: native.sha256, oracle_kind: 'Main-reviewed ARM, not original CPU execution',
    tool_sha256: Object.fromEntries(toolFiles.map((file, i) => [file, toolHashes[i]])), tools_unchanged: toolsUnchanged,
    extracted_host_lf_sha256: host.hashes, cases: checks.reduce((n, r) => n + r.cases, 0),
    mismatches: checks.reduce((n, r) => n + r.mismatches, 0), checks, native_timing_parameters: nativeTiming, reachability, host_traces: hostTraces, census,
    duration_ms: Math.round(performance.now() - started),
    not_checked: [
      'Original CPU/device, browser, exact original frame cadence and clock-call jitter, pixels and audio',
      'Full game routes: census is static; host harness starts at an initialized minigame and stubs unrelated UI/room services',
      'Native-model reachable states are reseeded for finite single-step comparisons, not end-to-end port replay',
      'All Ana/Digi/Clock/Puzzle play rules, touch maps, Timing glyph animation/round scheduling, layout and sprite data',
      'Reachability of seeded success/failure popups, native timers >=1 minute, signed-byte overflow outside reached balance states',
    ],
  };
}

async function main() {
  let root = process.cwd(), output;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-minigame-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++];
    if (option === '--root') root = resolve(args[i]); else output = resolve(args[i]);
  }
  const report = await runFastAudit(root), json = `${JSON.stringify(report, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json);
  process.exitCode = report.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((error) => { console.error(error.message); process.exitCode = 2; });
