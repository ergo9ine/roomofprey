#!/usr/bin/env node

// Independently reviewed ARM call arguments vs actual family planner/painter.
// Primitive recording, not a native CPU, browser rasterizer or full-scene test.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodeArmImmediate, readReviewedRop2Native } from './rop2-minigame-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = (b) => createHash('sha256').update(b).digest('hex');

export function readPrimitiveContract(native) {
  const word = (va) => native.read(va, 4).readUInt32LE();
  const exact = (va, expected) => assert.equal(word(va), expected, `Reviewed instruction @${va.toString(16)}`);
  const immediate = (va, rd, opcode = 13) => {
    const w = word(va);
    assert.equal(w >>> 28, 14); assert.equal((w >>> 25) & 7, 1);
    assert.equal((w >>> 21) & 15, opcode); assert.equal((w >>> 12) & 15, rd);
    return decodeArmImmediate(w);
  };
  const call = (va, target) => {
    const w = word(va); assert.equal(w >>> 24, 0xeb, 'Reviewed unconditional BL');
    assert.equal((va + 8 + (((w & 0xffffff) << 8) >> 6)) >>> 0, target);
  };
  // DM frame = 9 saved words + 0x34 locals = 0x58. Width is r3,
  // incoming stack+0 HEIGHT, +4 BLEND MODE, +8 RGB (not width/height/alpha).
  exact(0x33a68, 0xe92d4ff0); exact(0x33a6c, 0xe24dd034);
  exact(0x33a94, 0xe1a04003); exact(0x33aec, 0xe59de058);
  exact(0x33aa0, 0xe5dda05c); exact(0x33a70, 0xe59dc060);
  for (const va of [0x65644, 0x65660, 0x65680, 0x656a8, 0x656c4, 0x656e4, 0x65700, 0x6571c, 0x668d8]) call(va, 0x33a68);
  exact(0x668d4, 0xe88d5008); // STM sp,{r3,ip,lr}: height=34, mode=3, RGB.
  // GM keeps r3=width and reads caller stack+0=height, including blend tail.
  exact(0x67664, 0xe58da000); exact(0x4bcc8, 0xe1a0a003);
  exact(0x4bccc, 0xe59d3040); exact(0x4be78, 0xe1a0300a);
  call(0x676d4, 0x4bcc0);
  exact(0x37e04, 0xe08f4004);
  const got = 0x37e04 + 8 + native.read(0x38014, 4).readInt32LE();
  const indexAddress = got + native.read(0x3802c, 4).readInt32LE();
  const indices = [...native.read(indexAddress, 18)];
  assert.deepEqual(indices, Array.from({ length: 18 }, (_, i) => i), 'Native blend slot order');
  return {
    ox: 120, oy: 200,
    xInset: immediate(0x655d0, 5, 2), yInset: immediate(0x655f4, 14, 2),
    cellSize: immediate(0x655bc, 3), line: immediate(0x65610, 6),
    outerSide: immediate(0x65634, 11), innerWidth: immediate(0x65698, 3),
    innerSide: immediate(0x656d4, 9), innerBottom: immediate(0x65710, 3),
    cursorBlend: immediate(0x65620, 5), cursorColors: [word(0x65734), word(0x65738)],
    heldSize: immediate(0x668c8, 3), heldBlend: immediate(0x668c4, 12), heldColor: word(0x66940),
    digiWidth: immediate(0x67688, 3), digiHeight: immediate(0x6761c, 10),
    blendIndexAddress: indexAddress, blendIndices: indices, divide31Magic: native.read(0x355dc, 4).readInt32LE(),
  };
}

function cell(c, index) {
  if (!Number.isInteger(index) || index < 0 || index > 15) throw new RangeError('Reviewed cell index 0..15');
  return [c.ox - c.xInset + c.cellSize * (index % 4), c.oy - c.yInset + c.cellSize * Math.floor(index / 4)];
}

export function nativeCursorRects(c, cursor) {
  const [x, y] = cell(c, cursor), [outer, inner] = c.cursorColors;
  // The fourth call stores OLD sl before loading the second color @6568c.
  return [
    [x, y, c.cellSize, c.line, outer],
    [x, y + 1, c.line, c.outerSide, outer],
    [x + c.outerSide, y + 1, c.line, c.outerSide, outer],
    [x + 1, y + c.outerSide, c.innerWidth, c.line, outer],
    [x + 1, y, c.innerWidth, c.line, inner],
    [x + 1, y + 2, c.line, c.innerSide, inner],
    [x + c.innerWidth, y + 2, c.line, c.innerSide, inner],
    [x + 2, y + c.innerWidth, c.innerBottom, c.line, inner],
  ].map(([left, top, w, h, color]) => ({ kind: 'blendFill', x: left, y: top, w, h, color, blendMode: c.cursorBlend }));
}

export function nativeHeldRect(c, held) {
  if (held === -1) return [];
  const [x, y] = cell(c, held);
  return [{ kind: 'blendFill', x, y, w: c.heldSize, h: c.heldSize, color: c.heldColor, blendMode: c.heldBlend }];
}

export function nativeDigiClips(c, digits) {
  if (!Array.isArray(digits) || digits.length > 3 || digits.some((d) => !Number.isInteger(d) || d < 1 || d > 9)) throw new RangeError('Reviewed entered prefix');
  // Geometry only: the separate native blend4 path is NOT certified by this.
  return digits.map((d, i) => ({ kind: 'image', src: 'i/IMG_MINI_02', child: 6,
    args: [c.digiWidth * (d - 1), 0, c.digiWidth, c.digiHeight, c.ox + 13 * (3 - digits.length + i), c.oy - 48, c.digiWidth, c.digiHeight] }));
}

export function nativeBlendEntry(c, mode, source, destination) {
  if (![3, 4].includes(mode) || [source, destination].some((v) => !Number.isInteger(v) || v < 0 || v > 31)) throw new RangeError('Reviewed modes3/4 and five-bit channels only');
  // SMULL + ADD + ASR @35160..351a8. sb=s*d; fp=(31-s)*(31-d).
  // Keep the signed ARM multiply-high, independently of the port's division.
  const product = mode === 3 ? source * destination : (31 - source) * (31 - destination);
  const high = Number(BigInt.asIntN(64, BigInt(c.divide31Magic) * BigInt(product)) >> 32n);
  const quotient = (high + product) >> 4;
  return mode === 3 ? quotient : 31 - quotient;
}

export function recordingContext() {
  const calls = [], stack = [];
  let path = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1,
    fillStyle: '#000000', strokeStyle: '#000000',
    save() { stack.push([this.globalAlpha, this.globalCompositeOperation, this.lineWidth, this.fillStyle, this.strokeStyle]); },
    restore() { assert.ok(stack.length, 'Balanced canvas state'); [this.globalAlpha, this.globalCompositeOperation, this.lineWidth, this.fillStyle, this.strokeStyle] = stack.pop(); },
    beginPath() { path = []; },
    moveTo(x, y) { path.push(['move', x, y]); },
    lineTo(x, y) { path.push(['line', x, y]); },
    stroke() { calls.push({ kind: 'stroke', path: path.map((p) => [...p]), color: this.strokeStyle, lineWidth: this.lineWidth, alpha: this.globalAlpha, composite: this.globalCompositeOperation }); },
    fillRect(x, y, w, h) { calls.push({ kind: 'fill', x, y, w, h, color: this.fillStyle, alpha: this.globalAlpha, composite: this.globalCompositeOperation }); },
    drawImage(img, ...args) { calls.push({ kind: 'image', src: img.name, child: img.child, args }); },
  };
  return { ctx, calls, assertBalanced: () => assert.equal(stack.length, 0) };
}

function paintSelected(painter, plan, predicate, art) {
  const selected = { ...plan, draws: plan.draws.filter(predicate) }, recorder = recordingContext();
  painter.paintRoP2Minigame(recorder.ctx, selected, art);
  recorder.assertBalanced();
  return recorder.calls;
}

// A native blendFill in recorder vocabulary. The painter's recorder-only
// fallback (minigame.js fillRectBlend) encodes mode 3/4 as multiply/screen
// at alpha 1; wrong modes/colors/dimensions in genuine calls still differ.
function recorderBlendFill(rect) {
  return { kind: 'fill', x: rect.x, y: rect.y, w: rect.w, h: rect.h,
    color: `#${(rect.color & 0xffffff).toString(16).padStart(6, '0')}`, alpha: 1,
    composite: rect.blendMode === 3 ? 'multiply' : rect.blendMode === 4 ? 'screen' : 'source-over' };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

export async function runPrimitiveAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM modules are cached');
  ROOTS.add(root);
  const start = performance.now(), before = measureSource ? fingerprint(root) : null;
  const tools = [fileURLToPath(import.meta.url), resolve(HERE, 'rop2-minigame-fast-audit.mjs'), resolve(HERE, 'source-fingerprint.mjs')];
  const hashes = tools.map((f) => sha(readFileSync(f)));
  const native = readReviewedRop2Native(readFileSync(resolve(root, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'))), c = readPrimitiveContract(native);
  const load = (p) => import(pathToFileURL(resolve(root, p)).href);
  const [rules, painter, effects] = await Promise.all([load('src/packs/rop2/application/minigames/index.js'), load('src/packs/rop2/presentation/render/minigame.js'), load('src/packs/rop2/presentation/render/effects.js')]);
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets2/manifest.json'), 'utf8'));
  const record = manifest.records.find((r) => r.name === 'i/IMG_MINI_02'); assert.ok(record);
  const byId = new Map(manifest.images.map((i) => [i.id, i]));
  const art = { images: { 'i/IMG_MINI_02': record.imageIds.map((id, child) => {
    const i = byId.get(id); assert.ok(i); return { name: record.name, child, width: i.width, height: i.height };
  }) } };
  assert.deepEqual([art.images[record.name][6].width, art.images[record.name][6].height], [108, 16]);
  const checks = [];
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(row);
    return (input, expected, actual) => { row.cases += 1; if (JSON.stringify(expected) === JSON.stringify(actual)) return;
      row.mismatches += 1; if (row.samples.length < 4) row.samples.push({ input, expected, actual }); };
  };
  const blend = check('shared-blend-table-control', 'Modes3/4 x32 source x32 destination channels; library-only negative control, NOT minigame painter use');
  for (const mode of [3, 4]) for (let s = 0; s < 32; s += 1) for (let d = 0; d < 32; d += 1) blend({ mode, s, d }, nativeBlendEntry(c, mode, s, d), effects.effectBlendTableValue(mode, s, d));
  const base = rules.stepMiniGame(rules.createMiniGame(7), -5).state;
  // Puzzle frame roles (puzzle.js cursorOps/frame): cursor = the mode-4
  // fillBlend ops, held = the mode-3 fillBlend op. Select by op tag + role
  // blend mode from the native contract only — never by expected rects.
  const cursor = check('puzzle-cursor-primitives', '16 PLAY cursor cells at held=-1/cmd0/default origin; mode-4 fillBlend geometry/style calls, not pixel equivalence or tile overlap/order');
  for (let at = 0; at < 16; at += 1) {
    const plan = painter.describeRoP2MinigameDraw({ ...base, cursor: at });
    cursor({ cursor: at }, nativeCursorRects(c, at).map(recorderBlendFill), paintSelected(painter, plan, (d) => d.op === 'fillBlend' && d.mode === c.cursorBlend, art));
  }
  const held = check('puzzle-held-fill-primitives', '16 cursor x17 held states at PLAY/cmd0/default origin; selected mode-3 held fillBlend primitive only, surrounding art not rasterized');
  for (let at = 0; at < 16; at += 1) for (let picked = -1; picked < 16; picked += 1) {
    const plan = painter.describeRoP2MinigameDraw({ ...base, cursor: at, held: picked });
    held({ cursor: at, held: picked }, nativeHeldRect(c, picked).map(recorderBlendFill), paintSelected(painter, plan, (d) => d.op === 'fillBlend' && d.mode === c.heldBlend, art));
  }
  const digi = check('digi-all-prefix-clip-geometry', 'All820 prefixes incl repeats x2 slots; actual drawImage source/destination boxes ONLY, not blend/alpha/pixels');
  for (const slot of [2, 3]) {
    const initial = rules.stepMiniGame(rules.createMiniGame(slot, { answer: [9, 6, 1] }), -5).state;
    for (let count = 0; count <= 3; count += 1) for (let value = 0; value < 9 ** count; value += 1) {
      let rest = value; const entered = [];
      for (let i = 0; i < count; i += 1) { entered.push(rest % 9 + 1); rest = Math.floor(rest / 9); }
      const state = { ...initial, count, digits: [...entered, ...Array(3 - count).fill(-1)] };
      const plan = painter.describeRoP2MinigameDraw(state);
      digi({ slot, entered }, nativeDigiClips(c, entered), paintSelected(painter, plan, (d) => d.op === 'imageClip' && d.src === record.name, art));
    }
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = JSON.stringify(hashes) === JSON.stringify(tools.map((f) => sha(readFileSync(f))));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 2, audit_kind: 'native-derived-puzzle-primitives-and-digi-clip-geometry',
    status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_minigame_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, native_sha256: native.sha256, native_contract: c, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(tools.map((f, i) => [f, hashes[i]])),
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), checks,
    duration_ms: Math.round(performance.now() - start), not_checked: [
      'Original CPU/device, full route or host input/tick/paint ordering; prior family audit is a separate pass',
      'Original image pixels, browser antialiasing, blending of full scenes, cursor occlusion by tiles; recorder has dimension-only images',
      'Primitive call equivalence is not pixel equivalence: equivalent alternate drawing implementations require fresh review, not automatic defect labels',
      'Only selected current planner ops (mode-4 cursor fillBlend, mode-3 held fillBlend, Digi imageClip) are replayed through actual painter; other frame operations are excluded explicitly',
      'Digi blend4 rendering, transparency/mirror/alpha, finger/press overlays and other minigame art; correct clip boxes do not certify them',
      'Origins other than120,200, non-PLAY or pending-swap phases; seeded held/cursor contexts are not full-route reachability proof',
    ] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-primitive-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++]; if (option === '--root') root = resolve(args[i]); else output = resolve(args[i]);
  }
  const result = await runPrimitiveAudit(root), json = `${JSON.stringify(result, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((error) => { console.error(error.stack); process.exitCode = 2; });
