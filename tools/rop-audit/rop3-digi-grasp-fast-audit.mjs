#!/usr/bin/env node

// Main-reviewed ARM references, finite rule domains, actual extracted host.
// This does not execute the original CPU or certify whole-game/pixel parity.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodeBranchTable, readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';
import { createRop3MiniHost, extractGaugeHost, loadRop3AuditHostModules, readRop3HostSources } from './rop3-gauge-clock-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = (b) => createHash('sha256').update(b).digest('hex');
const KEY_DOMAIN = [...Array.from({ length: 272 }, (_, i) => i - 16), -9999, -2147483648, 2147483647];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const identity = () => Array.from({ length: 16 }, (_, i) => i);
const digit = (v) => Number.isInteger(v) && v >= 0 && v <= 11;
const keyGuard = (k) => { if (!Number.isInteger(k) || k < -2147483648 || k > 2147483647) throw new RangeError('Reviewed signed32 integer key'); };

export function readDigiGraspContract(bytes) {
  const native = readReviewedRop3Native(bytes);
  const pins = [
    [0x7a3a4, 0xaa00001e], [0x7a3ec, 0xeb0054a9], [0x7a45c, 0xe15620d1], [0x7a46c, 0x1afffff4],
    [0x7a478, 0xeb005486], [0x7a42c, 0xe3530000], [0x7a430, 0x1afffff3], [0x7a4b8, 0xe5c21003],
    [0x7a4c8, 0xe3a0c00b], [0x7a514, 0xe5d3c012], [0x7a540, 0xe3550004], [0x7a544, 0x03a04003],
    [0x7a548, 0x13a04005], [0x8f6ac, 0xe0641005], [0x8f6b0, 0xe2811001],
    [0x7e434, 0xe5c01012], [0x7e438, 0xe5c01000], [0x7c21c, 0x908ff103],
    [0x7c50c, 0xe1510c40], [0x7c510, 0xd2822001], [0x7c514, 0xe5c53002], [0x7c518, 0xd5c52000],
    [0x7c530, 0xe3510403], [0x7c538, 0xdaffffe3], [0x7c7e8, 0xba000000], [0x7c7ec, 0xebfffac0],
    [0x7c7f8, 0xeaffff20], [0x7b4f4, 0xcaffffc9], [0x7d844, 0xba00001a],
    [0x7d920, 0xe352003c], [0x7ceec, 0xe3520002], [0x7cef4, 0xe2433001], [0x7cefc, 0xe3e03000],
    [0x7cf00, 0xe5c53010], [0x7d034, 0xebfffec2], [0x7d03c, 0xeaffffac], [0x7cb6c, 0xebfff9e0],
  ];
  for (const [address, word] of pins) assert.equal(native.read(address, 4).readUInt32LE(), word, `Reviewed Digi/Grasp instruction @${address.toString(16)}`);
  // CheckSucFail's GOT entry, independently followed from ADD PC + slot literal.
  assert.equal(native.read(0xa6dcc, 4).readUInt32LE(), 0xa050c);
  const graspKeyTargets = decodeBranchTable(native.read(0x7d92c, 61 * 4), 0x7d92c);
  assert.deepEqual([...new Set(graspKeyTargets)].sort(), [0x7db8c, 0x7db54, 0x7db30, 0x7dad4, 0x7daf4].sort());
  return { native, graspTarget: [...native.read(0xa050c, 16)], graspKeyTargets,
    digiBase: { 4: native.read(0x7a544, 4).readUInt32LE() & 255, 5: native.read(0x7a548, 4).readUInt32LE() & 255 } };
}

export function nativeDigiCommand(rng, len) {
  if (typeof rng !== 'function' || !Number.isInteger(len) || len < 3 || len > 7) throw new RangeError('Reviewed Digi command length3..7 and RNG');
  let calls = 0;
  const draw = () => {
    if (++calls > 1000) throw new Error('RNG rejection budget exhausted; not a completed audit');
    const value = rng(0, 11); if (!digit(value)) throw new RangeError('RNG must return an inclusive0..11 integer'); return value;
  };
  const cmd = [draw()];
  for (let i = 1; i < len; i += 1) {
    cmd.push(draw());
    // 7a434..484: scan ALL predecessors in reverse, continuing after a
    // reroll; rescan from the nearest predecessor if any collision occurred.
    let clean;
    do {
      clean = true;
      for (let j = i - 1; j >= 0; j -= 1) if (cmd[i] === cmd[j]) { cmd[i] = draw(); clean = false; }
    } while (!clean);
  }
  return cmd;
}

export function nativeDigiCreate(slot, contract) {
  if (![4, 5].includes(slot)) throw new RangeError('Reviewed Digi slot4/5');
  const len = contract.digiBase[slot];
  return { slot, phase: -1, tick: 0, playIdx: 0, pos: 0, round: -1, len, cmd: [], input: Array(len).fill(-1), last: -9999, popup: 'intro' };
}
export function nativeDigiStart(state, rng, contract) {
  if (![4, 5].includes(state.slot) || !Number.isInteger(state.round) || state.round < -1 || state.round > 1) throw new RangeError('Reviewed Digi round start');
  const round = state.round + 1, len = contract.digiBase[state.slot] + round;
  return { ...state, round, len, phase: 0, tick: 0, playIdx: 0, pos: 0, last: -9999,
    cmd: nativeDigiCommand(rng, len), input: [...state.input], popup: 'play' };
}
function validateDigi(s) {
  const len = (s.slot === 4 ? 3 : 5) + s.round;
  if (![4, 5].includes(s.slot) || !Number.isInteger(s.round) || s.round < 0 || s.round > 2 || s.len !== len
    || ![0, 1, 2, 3].includes(s.phase) || !Number.isInteger(s.tick) || s.tick < 0 || s.tick > (s.phase === 2 ? 4 : 3)
    || !Array.isArray(s.cmd) || s.cmd.length !== len || !s.cmd.every(digit) || !Array.isArray(s.input)
    || !Number.isInteger(s.pos) || s.pos < 0 || s.pos > len || !s.input.slice(0, s.pos).every(digit) || s.input.length < s.pos
    || (s.phase < 3 && s.pos !== 0) || (s.phase === 2 && (!Number.isInteger(s.playIdx) || s.playIdx < 0 || s.playIdx >= len))
    || s.popup !== 'play') throw new RangeError('Unreviewed Digi play state');
}
export function nativeDigiKey(state, key) {
  validateDigi(state); keyGuard(key);
  const s = { ...state, input: [...state.input] };
  // Native accepts pos==len too, but that requires a separate pending-key /
  // renderer analysis. Only ordinary unfilled input positions are certified.
  if (s.phase === 3 && s.pos === s.len) throw new RangeError('Full Digi input key boundary is not reviewed');
  const value = key >= 49 && key <= 57 ? key - 49 : key === 42 ? 9 : key === 48 ? 10 : key === 35 ? 11 : null;
  if (s.phase === 3 && value !== null) { s.input[s.pos++] = value; s.last = value; }
  return s;
}
export function nativeDigiFrame(state, rng, contract) {
  validateDigi(state);
  let s = { ...state, input: [...state.input] };
  if (s.phase === 3 && s.pos >= s.len) {
    if (!digit(s.last)) throw new RangeError('Full Digi input requires its reviewed last-digit latch');
    if (!s.cmd.every((v, i) => v === s.input[i])) s.popup = 'failure';
    else if (s.round > 1) s.popup = 'success';
    else s = nativeDigiStart(s, rng, contract);
  }
  // The verdict tail reloads phase and jumps back to the update switch, so
  // a successful nonfinal round consumes new phase0 tick1 in this same frame.
  if (s.phase === 0 || s.phase === 1) {
    if (++s.tick > 3) { s.phase += 1; s.tick = 0; }
  } else if (s.phase === 2 && ++s.tick > 4) {
    s.tick = 0; s.playIdx += 1; if (s.playIdx >= s.len) s.phase = 3;
  }
  return s;
}
export function digiView(s) {
  // phase3 playback index and untyped/stale backing bytes are not visible.
  return { phase: s.phase, tick: s.phase < 3 ? s.tick : null, playIdx: s.phase === 2 ? s.playIdx : null,
    pos: s.pos, round: s.round, len: s.len, typed: s.input.slice(0, s.pos), popup: s.popup };
}

export function nativeGraspCreate() {
  return { slot: 10, tiles: identity(), held: -1, cursor: 0, swapStage: 0, popup: 'play', done: false, success: false };
}
function validateGrasp(s) {
  if (s.slot !== 10 || !Array.isArray(s.tiles) || s.tiles.length !== 16 || new Set(s.tiles).size !== 16
    || !s.tiles.every((v) => Number.isInteger(v) && v >= 0 && v < 16)
    || !Number.isInteger(s.cursor) || s.cursor < 0 || s.cursor > 15 || !Number.isInteger(s.held) || s.held < -1 || s.held > 15
    || ![0, 1, 2].includes(s.swapStage) || (s.swapStage === 2 && s.held < 0) || s.popup !== 'play'
    || typeof s.done !== 'boolean' || typeof s.success !== 'boolean') throw new RangeError('Unreviewed Grasp play state');
}
export function nativeGraspKey(state, key, contract) {
  validateGrasp(state); keyGuard(key);
  const s = { ...state, tiles: [...state.tiles] }; if (s.done) return s;
  const at = (key + 4) >>> 0, target = at < 61 ? contract.graspKeyTargets[at] : 0x7daf4;
  if (target === 0x7dad4 && s.cursor > 3) s.cursor -= 4;
  if (target === 0x7db30 && s.cursor <= 11) s.cursor += 4;
  if (target === 0x7db54 && s.cursor % 4 > 0) s.cursor -= 1;
  if (target === 0x7db8c && s.cursor % 4 < 3) s.cursor += 1;
  if (key === -5 || key === 53) { if (s.held === -1) s.held = s.cursor; else s.swapStage = 2; }
  else if (key === -16) { s.done = true; s.success = false; }
  return s;
}
export function nativeGraspFrame(state, contract) {
  validateGrasp(state);
  const s = { ...state, tiles: [...state.tiles] }; if (s.done) return s;
  if (s.swapStage > 0) {
    if (s.swapStage === 2) {
      [s.tiles[s.held], s.tiles[s.cursor]] = [s.tiles[s.cursor], s.tiles[s.held]];
      if (same(s.tiles, contract.graspTarget)) s.popup = 'success';
    }
    s.swapStage -= 1; s.held = -1; // also clears a NEW selection during recovery stage1
  }
  return s;
}
export const graspView = (s) => ({ tiles: [...s.tiles], held: s.held, cursor: s.cursor, popup: s.popup, done: s.done, success: s.success });

function stream(prefix = [], rotation = 0) {
  let calls = 0;
  const rng = (lo, hi) => {
    assert.equal(lo, 0); assert.equal(hi, 11);
    if (calls >= 1000) throw new Error('Controlled RNG budget exhausted');
    const at = calls++; return at < prefix.length ? prefix[at] : (at - prefix.length + rotation) % 12;
  };
  return { rng, calls: () => calls };
}
function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
async function census(root, load) {
  const [{ loadRoP3Scenario }, { decodeRoP3FunctionChunk }] = await Promise.all([load('src/packs/rop3/domain/scenario.js'), load('src/packs/rop3/domain/opcode.js')]);
  const sceneData = loadRoP3Scenario(JSON.parse(readFileSync(resolve(root, 'public/assets3/maps.json'), 'utf8')));
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets3/manifest.json'), 'utf8'));
  const sites = []; let chunks = 0;
  for (const [scene, room] of sceneData.byScene) for (const chunk of room.functions.chunks) {
    chunks += 1;
    for (const op of decodeRoP3FunctionChunk(chunk.hex)) {
      if (op.opcode !== 23 || ![4, 5, 10].includes(op.operands[0])) continue;
      const name = `ms/SCR_M_${String(scene).padStart(2, '0')}`, rec = manifest.records.find((r) => r.name === name);
      assert.ok(rec, `Missing original record ${name}`);
      const raw = readFileSync(resolve(root, `.analysis/rop3/analysis/records/${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`));
      assert.equal(sha(raw), rec.sha256); assert.equal(raw.length, rec.size);
      const bytes = Buffer.from(chunk.hex, 'hex'), at = raw.indexOf(bytes);
      assert.ok(at >= 0 && raw.indexOf(bytes, at + 1) === -1, `Ambiguous original function ${scene}:${chunk.id}`);
      sites.push({ scene, room: room.roomId, chunk: chunk.id, offset: op.offset, record_offset: at + op.offset,
        slot: op.operands[0], backdrop: op.operands[1] === 255 ? -1 : op.operands[1], record: name, record_sha256: rec.sha256 });
    }
  }
  return { chunks, sites, scope: 'Static decoded original-record sites, not runtime route reachability' };
}

export async function runDigiGraspAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM modules are cached');
  ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), resolve(HERE, 'rop3-minigame-fast-audit.mjs'), resolve(HERE, 'rop3-gauge-clock-fast-audit.mjs'), resolve(HERE, 'source-fingerprint.mjs')];
  const hashes = files.map((file) => sha(readFileSync(file)));
  const contract = readDigiGraspContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')));
  const load = (file) => import(pathToFileURL(resolve(root, file)).href);
  const [rules, nativeMg, painter, artContract] = await Promise.all(['src/packs/rop3/domain/minigames/index.js', 'src/packs/rop3/domain/minigames/native.js', 'src/packs/rop3/presentation/render/minigame.js', 'src/packs/rop3/domain/minigames/contract.js'].map(load));
  const createDigiCommand = (rng, len) => {
    const s = { slot: 4, rng, cmd: new Array(Math.max(7, len)).fill(-1) };
    nativeMg.nativeArms.createRanNum(s, 0, len, 0, 11);
    return s.cmd.slice(0, len);
  };
  const hostModules = await loadRop3AuditHostModules(load);
  const host = extractGaugeHost(readRop3HostSources(root)), live = createRop3MiniHost(host, rules, painter, artContract, hostModules);
  const checks = [], traces = [], diagnostics = { random_command_differences: 0, random_call_count_differences: 0,
    grasp_stage_differences: 0, grasp_stage_only_differences: 0, grasp_unreachable_recovery_contexts_excluded: 0 };
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, fields: {}, samples: [] }; checks.push(row);
    return (input, expected, actual) => {
      row.cases += 1; if (same(expected, actual)) return;
      row.mismatches += 1;
      for (const key of Object.keys(expected)) if (!same(expected[key], actual[key])) row.fields[key] = (row.fields[key] ?? 0) + 1;
      if (row.samples.length < 6) row.samples.push({ input, expected, actual });
    };
  };
  const random = check('digi-all-unique', 'All12^3 controlled RNG prefixes x lengths3..7; cycle0..11 fallback. Compare uniqueness constraint, not identical PRNG sequence');
  for (let len = 3; len <= 7; len += 1) for (let a = 0; a < 12; a += 1) for (let b = 0; b < 12; b += 1) for (let c = 0; c < 12; c += 1) {
    const ns = stream([a, b, c]), ws = stream([a, b, c]), expected = nativeDigiCommand(ns.rng, len), actual = createDigiCommand(ws.rng, len);
    assert.equal(new Set(expected).size, len);
    diagnostics.random_command_differences += +!same(expected, actual); diagnostics.random_call_count_differences += +(ns.calls() !== ws.calls());
    random({ len, prefix: [a, b, c], nativeCommand: expected, webCommand: actual }, { length: len, all_unique: true }, { length: actual.length, all_unique: new Set(actual).size === len });
  }
  const digiKeys = check('digi-key-controls', '6 slot/round contexts x ordinary play-phase/input positions x275 integer keys; excludes pos==len pending boundary');
  const digiFrames = check('digi-frame-phases', '12 command rotations x6 rounds: phase0/1 ticks, every lamp/tick, correct prefixes and every one-digit wrong completed answer; seeded states');
  const baseDigi = (slot, round, rotation = 0) => {
    const len = contract.digiBase[slot] + round;
    return { ...rules.createMiniGame(slot, { rng: stream().rng }), popup: 'play', round, len, phase: 0, tick: 0, pos: 0, playIdx: 0,
      cmd: Array.from({ length: len }, (_, i) => (rotation + i) % 12), input: Array(len).fill(-1), last: -9999, lastKey: -9999 }; // lastKey = the port's gState+0xc word
  };
  for (const slot of [4, 5]) for (let round = 0; round <= 2; round += 1) {
    const base = baseDigi(slot, round);
    for (const phase of [0, 1, 2, 3]) for (let pos = 0; pos < (phase === 3 ? base.len : 1); pos += 1) for (const key of KEY_DOMAIN) {
      const s = { ...base, phase, pos, input: base.cmd.slice(0, pos), last: pos ? base.cmd[pos - 1] : -9999, lastKey: pos ? base.cmd[pos - 1] : -9999 };
      digiKeys({ slot, round, phase, pos, key }, digiView(nativeDigiKey(s, key)), digiView(rules.stepMiniGame(s, key).state));
    }
    for (let rotation = 0; rotation < 12; rotation += 1) {
      const s = baseDigi(slot, round, rotation), states = [];
      for (const phase of [0, 1]) for (let tick = 0; tick < 4; tick += 1) states.push({ ...s, phase, tick });
      for (let playIdx = 0; playIdx < s.len; playIdx += 1) for (let tick = 0; tick < 5; tick += 1) states.push({ ...s, phase: 2, playIdx, tick });
      for (let pos = 0; pos <= s.len; pos += 1) states.push({ ...s, phase: 3, pos, input: s.cmd.slice(0, pos), last: pos ? s.cmd[pos - 1] : -9999, lastKey: pos ? s.cmd[pos - 1] : -9999 });
      for (let pos = 0; pos < s.len; pos += 1) for (let value = 0; value < 12; value += 1) if (value !== s.cmd[pos]) {
        const input = [...s.cmd]; input[pos] = value;
        states.push({ ...s, phase: 3, pos: s.len, input, last: input.at(-1), lastKey: input.at(-1) });
      }
      for (const state of states) {
        const expected = nativeDigiFrame(state, stream([], rotation).rng, contract);
        const actual = rules.stepMiniGame({ ...state, rng: stream([], rotation).rng }, { nowMs: 50, frames: 1 }).state;
        digiFrames({ slot, round, rotation, phase: state.phase, tick: state.tick, playIdx: state.playIdx, pos: state.pos, input: state.input }, digiView(expected), digiView(actual));
      }
    }
  }
  const graspInit = check('grasp-initialization-target', 'Identity start, selected/cursor/stage and full original target array');
  graspInit({}, { ...graspView(nativeGraspCreate()), swapStage: 0, target: contract.graspTarget }, { ...graspView(rules.createMiniGame(10)), swapStage: rules.createMiniGame(10).swapStage, target: [...artContract.GRASP_ARRAY] });
  const graspKeys = check('grasp-key-controls', '16 cursors x(17 held x stages0/1,16 held x stage2) x275 integer keys; identity board, seeded states');
  const graspFrames = check('grasp-key-then-frame', '149600 seeded key+frame contexts; stage1 entry requires held=-1 by original previous-render invariant; exclude stage-only differences');
  const compareGraspFrame = (input, expected, actual, record) => {
    if (expected.swapStage !== actual.swapStage) {
      diagnostics.grasp_stage_differences += 1;
      if (same(graspView(expected), graspView(actual))) diagnostics.grasp_stage_only_differences += 1;
    }
    record(input, graspView(expected), graspView(actual));
  };
  for (let cursor = 0; cursor < 16; cursor += 1) for (const swapStage of [0, 1, 2]) for (let held = swapStage === 2 ? 0 : -1; held < 16; held += 1) for (const key of KEY_DOMAIN) {
    const s = { ...rules.createMiniGame(10), cursor, held, swapStage }, input = { cursor, held, swapStage, key };
    const expected = nativeGraspKey(s, key, contract), actual = rules.stepMiniGame(s, key).state;
    graspKeys(input, { ...graspView(expected), swapStage: expected.swapStage }, { ...graspView(actual), swapStage: actual.swapStage });
    // Every native stage2 render has already cleared held when leaving stage1.
    // Do not inflate behavioral differences with impossible stage1 selections
    // at the NEXT frame's key-entry boundary. Keep them only in the key-rule
    // control above, not in the key+render mismatch count.
    if (swapStage === 1 && held !== -1) { diagnostics.grasp_unreachable_recovery_contexts_excluded += 1; continue; }
    compareGraspFrame(input, nativeGraspFrame(expected, contract), rules.stepMiniGame(actual, { nowMs: 50 }).state, graspFrames);
  }
  const swaps = check('grasp-swap-verdict', 'Identity,target,all120 single transpositions of target x every16x16 selected pair; not16! whole-state enumeration');
  const boards = [identity(), [...contract.graspTarget]];
  for (let a = 0; a < 16; a += 1) for (let b = a + 1; b < 16; b += 1) {
    const board = [...contract.graspTarget]; [board[a], board[b]] = [board[b], board[a]]; boards.push(board);
  }
  for (const [board, tiles] of boards.entries()) for (let held = 0; held < 16; held += 1) for (let cursor = 0; cursor < 16; cursor += 1) {
    const s = { ...rules.createMiniGame(10), tiles, held, cursor, swapStage: 2 };
    compareGraspFrame({ board, held, cursor }, nativeGraspFrame(s, contract), rules.stepMiniGame(s, { nowMs: 50 }).state, swaps);
  }
  const intro = check('actual-host-digi-intro', 'Fresh slot4/5 via actual paint host and painter, before intro close; count pad rectangles/cell images, not composited popup pixels');
  const opening = check('actual-host-digi-input-opening', 'Fresh intro close +one50ms callback per frame; first digit at native opening, no injected phase or command');
  const nextRound = check('actual-host-digi-next-round', 'Wait until both input windows open, enter fresh command one key per50ms frame; compare next round tick');
  for (const slot of [4, 5]) {
    live.start(slot, { ctx: { rng: stream().rng }, closeIntro: false }); live.paint();
    const nativeIntro = nativeDigiCreate(slot, contract);
    const expectedIntro = { phase: nativeIntro.phase, padRects: 0, cellImages: 0 };
    const actualIntro = { phase: live.state().phase, padRects: live.fills().filter((c) => c.color === '#434343' && c.w === 19 && c.h === 17).length,
      cellImages: live.images().filter((d) => d.src === 'i/MGR_MINI_04' && d.child === 0).length };
    intro({ slot }, expectedIntro, actualIntro); traces.push({ kind: 'digi-intro', slot, expected: expectedIntro, actual: actualIntro });
    const len = contract.digiBase[slot], readyFrame = 8 + 5 * len;
    for (const mode of ['input-opening', 'next-round']) {
      const ns = stream(); let native = nativeDigiStart(nativeIntro, ns.rng, contract), frame = 0;
      live.start(slot, { ctx: { rng: stream().rng } });
      const advance = async () => { frame += 1; native = nativeDigiFrame(native, ns.rng, contract); await live.pump(100 + 50 * frame); };
      for (let i = 0; i < readyFrame + (mode === 'next-round' ? 5 : 0); i += 1) await advance();
      const frames = [{ frame, expected: digiView(native), actual: digiView(live.state()) }];
      const keys = mode === 'next-round' ? [...native.cmd] : [native.cmd[0]];
      for (const value of keys) {
        const key = '123456789*0#'[value]; native = nativeDigiKey(native, key.charCodeAt(0)); live.key(key); await advance();
        frames.push({ frame, key, expected: digiView(native), actual: digiView(live.state()) });
      }
      (mode === 'next-round' ? nextRound : opening)({ slot, readyFrame, keyFrames: keys.length }, digiView(native), digiView(live.state()));
      traces.push({ kind: `digi-${mode}`, slot, readyFrame, frames });
    }
  }
  const recovery = check('actual-host-grasp-recovery', 'Fresh no-intro slot10, Enter/right/Enter/Enter/right/Enter, one event per50ms callback; observe later tile consequence, no state injection');
  live.start(10); let native = nativeGraspCreate(); const frames = [];
  for (const [i, [key, code]] of [['Enter', -5], ['ArrowRight', -4], ['Enter', -5], ['Enter', -5], ['ArrowRight', -4], ['Enter', -5]].entries()) {
    native = nativeGraspFrame(nativeGraspKey(native, code, contract), contract); live.key(key); await live.pump(150 + 50 * i);
    frames.push({ frame: i + 1, key, expected: graspView(native), actual: graspView(live.state()), nativeStage: native.swapStage, webStage: live.state().swapStage });
  }
  recovery({ keys: frames.map((f) => f.key) }, graspView(native), graspView(live.state())); traces.push({ kind: 'grasp-recovery', frames });
  const sites = await census(root, load), after = measureSource ? fingerprint(root) : null;
  const unchanged = same(hashes, files.map((file) => sha(readFileSync(file)))), sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'digi-random-phases-and-grasp-recovery',
    status: !sealed ? 'INCOMPLETE' : checks.some((row) => row.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_minigame_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, native_sha256: contract.native.sha256,
    tool_sha256: Object.fromEntries(files.map((file, i) => [file, hashes[i]])), tools_unchanged: unchanged, host_sha256: host.hashes,
    cases: checks.reduce((n, row) => n + row.cases, 0), mismatches: checks.reduce((n, row) => n + row.mismatches, 0), checks, diagnostics, host_traces: traces, script_census: sites,
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Original CPU/device/browser, full room-to-ending routes or VM return; static script sites do not prove runtime reachability',
      'RNG is controlled inclusive0..11 output, not native srand/rand state, probabilities or exhaustive infinite random streams',
      'Finite seeded rule contexts are not all normally reachable; native key latch, pos==len input boundary, touch and hidden lifecycle remain unreviewed',
      'Digi active-frame draw ordering/blink/imb/blending, Grasp HSB/cursor animation and full16! permutations remain unreviewed',
      'Dimensions-only host art and no-op canvas image drawing check real painter flow, not original/composited pixels, font or sound',
    ] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-digi-grasp-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++], value = resolve(args[i]); if (option === '--root') root = value; else output = value;
  }
  const result = await runDigiGraspAudit(root), json = `${JSON.stringify(result, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' }); process.stdout.write(json); process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((error) => { console.error(error.stack); process.exitCode = 2; });
