#!/usr/bin/env node

// Main-reviewed ARM rule and draw-call oracles, NOT native CPU/pixel execution.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TOOL_ROOT = dirname(fileURLToPath(import.meta.url));
const NATIVE_PATH = '.analysis/rop3/native/guest3.arm32';
const NATIVE_SHA = '292825e159251b23598ae2b76326b798a9760453956a7f69600c3e6eb8323eb3';
const AUDITED_ROOTS = new Set();
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function readReviewedRop3Native(bytes) {
  const sha256 = sha(bytes);
  if (sha256 !== NATIVE_SHA) throw new Error(`Unreviewed native binary ${sha256}; review the oracle again`);
  // The hash pins the entire reviewed ELF32, including its program headers.
  const segments = [];
  const base = bytes.readUInt32LE(28), stride = bytes.readUInt16LE(42);
  for (let i = 0; i < bytes.readUInt16LE(44); i += 1) {
    const entry = base + i * stride;
    if (bytes.readUInt32LE(entry) === 1) segments.push({
      offset: bytes.readUInt32LE(entry + 4), va: bytes.readUInt32LE(entry + 8), size: bytes.readUInt32LE(entry + 16),
    });
  }
  return { sha256, read(va, length) {
    if (!Number.isSafeInteger(va) || !Number.isSafeInteger(length) || length < 0) throw new RangeError('Invalid native range');
    const s = segments.find((segment) => va >= segment.va && va + length <= segment.va + segment.size);
    if (!s) throw new RangeError('Native range is not file-backed');
    const offset = s.offset + va - s.va;
    return bytes.subarray(offset, offset + length);
  } };
}

export function decodeBranchTable(bytes, va) {
  if (bytes.length === 0 || bytes.length % 4) throw new Error('Expected whole ARM branch words');
  return Array.from({ length: bytes.length / 4 }, (_, i) => {
    const word = bytes.readUInt32LE(i * 4);
    if (word >>> 24 !== 0xea) throw new Error('Expected an unconditional ARM B instruction');
    return va + i * 4 + 8 + ((word << 8) >> 8) * 4;
  });
}

export function nativeGaugeWidth(gauge) {
  if (!Number.isInteger(gauge) || gauge < 0 || gauge > 100) throw new RangeError('Reviewed gauge domain is 0..100');
  // 0x7b920 loads 0x51eb851f from 0x7bc8c; SMULL and ASR #5
  // at 0x7b9c4..0x7b9d0 implement signed /100. In this nonnegative
  // domain the sign correction is zero, so high32 >> 5 is exact.
  return Number((BigInt(gauge * 157) * 0x51eb851fn) >> 37n);
}

export function gaugeGeometry(calls, gauge) {
  nativeGaugeWidth(gauge); // reject unreviewed domains
  if (calls.length === 1 && [0, 100].includes(gauge) && calls[0].w === 157) {
    return { filled_width: gauge === 100 ? 157 : 0, height_matches: calls[0].h === 14 };
  }
  if (calls.length !== 2) throw new Error('Gauge draw structure changed; review the draw-call extractor');
  const [first, second] = calls;
  const heightMatches = calls.every((call) => call.w === 0 || call.h === 14);
  if (first.w === 157 && second.x === first.x && second.y === first.y) {
    return { filled_width: second.w, height_matches: heightMatches }; // base + filled overlay
  }
  if (second.x === first.x + first.w && second.y === first.y && first.w + second.w === 157) {
    return { filled_width: first.w, height_matches: heightMatches }; // filled + remaining segments
  }
  throw new Error('Gauge draw structure changed; review the draw-call extractor');
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(TOOL_ROOT, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  }));
}

export async function runFastAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (AUDITED_ROOTS.has(root)) throw new Error('Use a fresh process for each audit of the same root; ESM modules are cached');
  const started = performance.now();
  const toolFiles = [fileURLToPath(import.meta.url), resolve(TOOL_ROOT, 'source-fingerprint.mjs')];
  const toolBefore = toolFiles.map((file) => sha(readFileSync(file)));
  const before = measureSource ? fingerprint(root) : null;
  const native = readReviewedRop3Native(readFileSync(resolve(root, NATIVE_PATH)));
  AUDITED_ROOTS.add(root);
  const [rules, nativeMg, painter, contract] = await Promise.all([
    'src/packs/rop3/domain/minigames/index.js', 'src/packs/rop3/domain/minigames/native.js',
    'src/packs/rop3/presentation/render/minigame.js', 'src/packs/rop3/domain/minigames/contract.js',
  ].map((file) => import(pathToFileURL(resolve(root, file)).href)));

  // Addresses were resolved with the corrected GOT reader and independently
  // checked in Light_pressSelect @0x7c960, CheckSucFail @0x7b3f4/+0x7b504.
  const units = native.read(0xa04b4, 24), stamps = native.read(0xa03a4, 272);
  assert.ok([...units].every((unit) => unit < 17));
  assert.ok([...stamps].every((bit) => bit === 0 || bit === 1));
  const masks = Array.from({ length: 17 }, (_, unit) => {
    let word = 0;
    for (let bit = 0; bit < 16; bit += 1) word |= stamps[unit * 16 + bit] << bit;
    return word;
  });
  const targets = decodeBranchTable(native.read(0x7ca28, 240), 0x7ca28);
  assert.ok(targets.every((target) => [0x7cb18, 0x7cb1c, 0x7cb30].includes(target)));
  assert.equal(native.read(0x7bc8c, 4).readUInt32LE(), 0x51eb851f);
  assert.equal(native.read(0x7b9fc, 4).readUInt32LE(), 0xe3a0600e); // MOV r6,#14 (height)
  assert.equal(native.read(0x7ba00, 4).readUInt32LE(), 0xe3a07003); // MOV r7,#3 (blend kind)
  const fillColor = native.read(0x7bc94, 4).readUInt32LE();
  const restColor = native.read(0x7bc98, 4).readUInt32LE();
  const checks = [];
  const makeCheck = (id, scope, nativeEvidence) => {
    const row = { id, scope, native_evidence: nativeEvidence, cases: 0, mismatches: 0, examples: [] };
    checks.push(row);
    return (matches, detail) => {
      row.cases += 1;
      if (!matches) {
        row.mismatches += 1;
        if (row.examples.length < 3) row.examples.push(detail());
      }
    };
  };
  const variantCheck = makeCheck('light-variant-table', 'All four variant rows, six unit IDs each', 'UNIT_GROUP @0xa04b4');
  const pressCheck = makeCheck('light-press', '4 variants x 6 selections x attempts 0..5 x all 65536 binary boards; attempts=0 includes unreachable direct-call states',
    'Light_pressSelect @0x7c960..0x7c9e0; CheckSucFail @0x7b3f4..0x7b42c and 0x7b504..0x7b530');
  const keyCheck = makeCheck('light-key', '4 variants x 6 cursors x 275 integer keys (-16..255, -9999, INT_MIN, INT_MAX); zero board and five attempts',
    'Light_KeyProc CMP @0x7ca1c, ADDLS+8 table @0x7ca28; shiftCurSel3 @0x772e8..0x7733c');
  const boardMask = (bulbs) => bulbs.reduce((word, bit, i) => word | (bit << i), 0);
  const loopStarted = performance.now();
  for (let variant = 0; variant < 4; variant += 1) {
    const s = rules.createMiniGame(variant < 2 ? 2 : 3, { rng: () => variant, nowMs: 0 });
    const expectedUnits = Array.from(units.subarray(variant * 6, variant * 6 + 6));
    variantCheck(JSON.stringify(s.units) === JSON.stringify(expectedUnits), () => ({ variant, expected: expectedUnits, actual: [...s.units] }));
    for (let combo = 0; combo < 6; combo += 1) {
      const stamp = masks[units[variant * 6 + combo]];
      for (let attempts = 0; attempts <= 5; attempts += 1) {
        for (let mask = 0; mask <= 0xffff; mask += 1) {
          s.popup = 'play'; s.sfx = null; s.attempts = attempts; s.combo = combo;
          for (let bit = 0; bit < 16; bit += 1) s.bulbs[bit] = (mask >>> bit) & 1;
          const expected = mask ^ stamp, left = attempts > 0 ? attempts - 1 : attempts;
          const popup = expected === 0xffff ? 'success' : left <= 0 ? 'failure' : 'play';
          nativeMg.nativeArms.keyProcLight(s, -5);
          pressCheck(boardMask(s.bulbs) === expected && s.attempts === left && s.popup === popup,
            () => ({ variant, combo, attempts, mask, expected: { mask: expected, attempts: left, popup }, actual: { mask: boardMask(s.bulbs), attempts: s.attempts, popup: s.popup } }));
        }
      }
      const keys = [...Array.from({ length: 272 }, (_, i) => i - 16), -9999, -2147483648, 2147483647];
      for (const key of keys) {
        s.popup = 'play'; s.sfx = null; s.attempts = 5; s.combo = combo; s.bulbs.fill(0);
        const index = (key + 5) >>> 0;
        const target = index < targets.length ? targets[index] : 0x7cb18;
        const cursor = target === 0x7cb1c ? (combo + (key === -4 || key === 0x36 ? 1 : 5)) % 6 : combo;
        const mask = target === 0x7cb30 ? stamp : 0, attempts = target === 0x7cb30 ? 4 : 5;
        const popup = mask === 0xffff ? 'success' : 'play';
        nativeMg.nativeArms.keyProcLight(s, key);
        keyCheck(s.combo === cursor && boardMask(s.bulbs) === mask && s.attempts === attempts && s.popup === popup,
          () => ({ variant, combo, key, target, expected: { cursor, mask, attempts, popup }, actual: { cursor: s.combo, mask: boardMask(s.bulbs), attempts: s.attempts, popup: s.popup } }));
      }
    }
  }

  // Use the actual registry -> draw-plan -> canvas-painter chain. Image objects
  // are dimension-only stubs: validation and draw calls, not raster/pixel proof.
  const assets = {
    images: Object.fromEntries(Object.entries(contract.ART_CHILD_SIZES).map(([name, sizes]) => [name, sizes.map(([width, height]) => ({ width, height }))])),
    sprites: { 's/SPR_MINI_06_1': { actions: [] } }, spriteImages: {},
  };
  const paint = (state) => {
    const calls = [];
    const ctx = { save() {}, restore() {}, drawImage() {}, fillRect(x, y, w, h) { calls.push({ x, y, w, h, color: this.fillStyle, alpha: this.globalAlpha }); } };
    const plan = painter.describeRoP3MinigameDraw(state);
    painter.validateRoP3MinigameArt(plan, assets);
    painter.paintRoP3Minigame(ctx, plan, assets);
    // The two known bar materials, excluding the black screen and top band.
    // DM_FillRectBlendingRGB stores 565 words: the bar materials arrive 565-quantised.
    const bars = calls.filter((call) => ['#66605b', '#c6c0b6', '#63615a', '#c6c3b5'].includes(call.color));
    return bars;
  };
  const gaugeCheck = makeCheck('gauge-draw-geometry', 'Slots 6..9 x all integer gauge values 0..100; logical draw calls, dimension-only art stubs',
    'Press_Release_draw @0x7b920, 0x7b9ac..0x7ba50; DM_FillRectBlendingRGB height loop @0x39178..0x39190');
  const gaugeFields = { height: 0, width: 0 };
  for (const slot of [6, 7, 8, 9]) {
    const s = rules.stepMiniGame(rules.createMiniGame(slot), -5).state;
    for (let gauge = 0; gauge <= 100; gauge += 1) {
      s.gauge = gauge;
      const calls = paint(s), width = nativeGaugeWidth(gauge);
      const geometry = gaugeGeometry(calls, gauge);
      const heightMatches = geometry.height_matches;
      const widthMatches = geometry.filled_width === width;
      if (!heightMatches) gaugeFields.height += 1;
      if (!widthMatches) gaugeFields.width += 1;
      gaugeCheck(heightMatches && widthMatches, () => ({ slot, gauge, expected: { height: 14, filled_width: width }, actual: calls }));
    }
  }
  // A reachable engine-level example, not a room-to-ending playthrough.
  let sample = rules.createMiniGame(6);
  for (const key of [-5, -5, -5]) sample = rules.stepMiniGame(sample, key).state;
  const gaugeExample = { input: 'slot 6: intro OK, OK, OK, no elapsed tick', gauge: sample.gauge, popup: sample.popup,
    native_calls_relative: [
      { primitive: 'DM_FillRectBlendingRGB', x: -78, y: -13, w: nativeGaugeWidth(sample.gauge), h: 14, blend_kind: 3, color: fillColor },
      { primitive: 'DM_FillRectBlendingRGB', x: -78 + nativeGaugeWidth(sample.gauge), y: -13, w: 157 - nativeGaugeWidth(sample.gauge), h: 14, blend_kind: 3, color: restColor },
    ], port_canvas_calls: paint(sample) };
  const loopMs = performance.now() - loopStarted;
  const after = measureSource ? fingerprint(root) : null;
  const toolAfter = toolFiles.map((file) => sha(readFileSync(file)));
  const certified = Boolean(before && after && before.fingerprint === after.fingerprint && JSON.stringify(toolBefore) === JSON.stringify(toolAfter));
  return {
    schema_version: 1, audit_kind: 'rop3-minigame-native-derived-finite-domains', pack: 3,
    status: !certified ? 'INCOMPLETE' : checks.some((row) => row.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after,
    native_binary: NATIVE_PATH, native_sha256: native.sha256,
    runner_sha256: toolBefore[0], fingerprint_tool_sha256: toolBefore[1], tools_unchanged: JSON.stringify(toolBefore) === JSON.stringify(toolAfter),
    oracle_kind: 'independently reviewed ARM control flow, data and draw parameters; not native CPU execution',
    duration_ms: Math.round(performance.now() - started), loop_ms: Math.round(loopMs),
    cases: checks.reduce((sum, row) => sum + row.cases, 0), mismatches: checks.reduce((sum, row) => sum + row.mismatches, 0), checks,
    gauge_field_mismatches: gaugeFields, gauge_example: gaugeExample,
    not_checked: [
      'Native CPU execution, actual images/pixels/font/audio, color blending lookup result, and complete native frame composition',
      'Other minigame slots, touch/host input routing, timer/frame scheduling and VM return paths',
      'Random variant distribution, full playable routes and malformed non-binary/out-of-domain states',
      'Gauge state transitions beyond the three-OK engine-level example; synthetic gauge samples are not 404 playable routes',
    ],
  };
}

async function main() {
  let root = process.cwd(), output;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-minigame-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++];
    if (option === '--root') root = resolve(args[i]);
    else output = resolve(args[i]);
  }
  const report = await runFastAudit(root);
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json);
  process.exitCode = report.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 2; });
}
