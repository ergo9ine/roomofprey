import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { decodeBranchTable, gaugeGeometry, nativeGaugeWidth, readReviewedRop3Native, runFastAudit } from '../tools/rop-audit/rop3-minigame-fast-audit.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('Pack 3 gauge width reproduces signed-multiply division, not rounding', () => {
  for (let value = 0; value <= 100; value += 1) assert.equal(nativeGaugeWidth(value), Math.floor(value * 157 / 100));
  assert.equal(nativeGaugeWidth(12), 18);
  for (const invalid of [-1, 101, 1.5, NaN]) assert.throws(() => nativeGaugeWidth(invalid), /0\.\.100/);
});

test('ARM jump table uses PC+8 and sign-extends backward branches', () => {
  const bytes = Buffer.alloc(8);
  bytes.writeUInt32LE(0xea000001, 0);
  bytes.writeUInt32LE(0xeafffffc, 4);
  assert.deepEqual(decodeBranchTable(bytes, 0x1000), [0x100c, 0xffc]);
  assert.throws(() => decodeBranchTable(Buffer.alloc(4), 0x1000), /unconditional ARM B/);
  assert.throws(() => decodeBranchTable(Buffer.alloc(3), 0x1000), /whole ARM/);
});

test('Pack 3 oracle refuses any binary not directly reviewed', () => {
  assert.throws(() => readReviewedRop3Native(Buffer.alloc(1024)), /Unreviewed native binary/);
});

test('gauge extractor accepts overlay or native segment plans, without pinning the current game bug', () => {
  const rect = (x, w, h = 14) => ({ x, y: 187, w, h });
  assert.deepEqual(gaugeGeometry([rect(42, 157, 7), rect(42, 19, 7)], 12), { filled_width: 19, height_matches: false });
  assert.deepEqual(gaugeGeometry([rect(42, 18), rect(60, 139)], 12), { filled_width: 18, height_matches: true });
  assert.deepEqual(gaugeGeometry([rect(42, 157), rect(42, 18)], 12), { filled_width: 18, height_matches: true });
  assert.deepEqual(gaugeGeometry([rect(42, 157)], 100), { filled_width: 157, height_matches: true });
  assert.deepEqual(gaugeGeometry([rect(42, 157)], 0), { filled_width: 0, height_matches: true });
  assert.throws(() => gaugeGeometry([], 12), /structure changed/);
  assert.throws(() => gaugeGeometry([rect(42, 157)], 12), /structure changed/);
  assert.throws(() => gaugeGeometry([rect(42, 18), rect(61, 139)], 12), /structure changed/);
});

test('Pack 3 finite rule and actual painter coverage remains explicitly partial', {
  skip: !existsSync(resolve(ROOT, '.analysis/rop3/native/guest3.arm32')) && 'local reviewed ARM binary is not available',
}, async () => {
  const result = await runFastAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true);
  const rows = Object.fromEntries(result.checks.map((row) => [row.id, row]));
  assert.equal(rows['light-variant-table'].cases, 4);
  assert.equal(rows['light-press'].cases, 9437184);
  assert.equal(rows['light-key'].cases, 6600);
  assert.equal(rows['gauge-draw-geometry'].cases, 404);
  assert.equal(result.cases, 9444192);
  assert.equal(result.mismatches, result.checks.reduce((sum, row) => sum + row.mismatches, 0));
  assert.equal(result.gauge_example.gauge, 12);
  assert.equal(result.gauge_example.native_calls_relative[0].h, 14);
  assert.ok(result.not_checked.length > 0);
  // Do not pin known game bugs as permanent requirements: a game fix may
  // legitimately change the mismatch totals while preserving coverage.
  await assert.rejects(runFastAudit(ROOT, { measureSource: false }), /fresh process/);
});
