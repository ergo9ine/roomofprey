import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { readReviewedRop2Native } from '../tools/rop-audit/rop2-minigame-fast-audit.mjs';
import { nativeBlendEntry, nativeCursorRects, nativeDigiClips, nativeHeldRect, readPrimitiveContract, recordingContext, runPrimitiveAudit } from '../tools/rop-audit/rop2-primitive-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(NATIVE) && 'reviewed original ELF unavailable' };
const native = () => readReviewedRop2Native(readFileSync(NATIVE));
const contract = () => readPrimitiveContract(native());

test('Primitive ABI pins separate width, height and blend slots, including Digi width register', fixture, () => {
  const c = contract();
  assert.deepEqual([c.cellSize, c.heldSize, c.heldBlend, c.heldColor], [34, 34, 3, 0x717171]);
  assert.deepEqual([c.digiWidth, c.digiHeight], [12, 16]);
  assert.deepEqual(c.cursorColors, [0x848484, 0x3d3d3d]);
  assert.equal(c.cursorBlend, 4);
  assert.equal(c.blendIndexAddress, 0x85e8c);
  assert.deepEqual(c.blendIndices, Array.from({ length: 18 }, (_, i) => i));
});

test('Primitive contract refuses an altered caller stack store', fixture, () => {
  const n = native();
  assert.throws(() => readPrimitiveContract({ read(va, size) {
    const bytes = Buffer.from(n.read(va, size)); if (va === 0x668d4) bytes[0] ^= 1; return bytes;
  } }), /Reviewed instruction/);
});

test('Native cursor has eight exact rectangles and the fourth keeps the first color', fixture, () => {
  const c = contract(), r = nativeCursorRects(c, 0);
  assert.deepEqual(r.map((d) => [d.x, d.y, d.w, d.h]), [
    [52, 117, 34, 1], [52, 118, 1, 33], [85, 118, 1, 33], [53, 150, 32, 1],
    [53, 117, 32, 1], [53, 119, 1, 31], [84, 119, 1, 31], [54, 149, 30, 1],
  ]);
  assert.deepEqual(r.map((d) => d.color), [...Array(4).fill(0x848484), ...Array(4).fill(0x3d3d3d)]);
  assert.ok(r.every((d) => d.blendMode === 4));
});

test('All cursor cells translate the same native contour without changing dimensions', fixture, () => {
  const c = contract(), base = nativeCursorRects(c, 0);
  for (let at = 0; at < 16; at += 1) assert.deepEqual(nativeCursorRects(c, at), base.map((d) => ({ ...d, x: d.x + 34 * (at % 4), y: d.y + 34 * Math.floor(at / 4) })));
  assert.throws(() => nativeCursorRects(c, 16), /cell index/);
  assert.throws(() => nativeCursorRects(c, -1), /cell index/);
});

test('Held fill covers the entire 34 by 34 cell, or none when unheld', fixture, () => {
  const c = contract(); assert.deepEqual(nativeHeldRect(c, -1), []);
  assert.deepEqual(nativeHeldRect(c, 15), [{ kind: 'blendFill', x: 154, y: 219, w: 34, h: 34, color: 0x717171, blendMode: 3 }]);
  assert.throws(() => nativeHeldRect(c, -2), /cell index/);
});

test('Digi one and three entered digits use 12 by 16 clips and right-aligned pitch13', fixture, () => {
  const c = contract(); assert.deepEqual(nativeDigiClips(c, []), []);
  assert.deepEqual(nativeDigiClips(c, [9])[0].args, [96, 0, 12, 16, 146, 152, 12, 16]);
  assert.deepEqual(nativeDigiClips(c, [1, 5, 9]).map((d) => d.args), [
    [0, 0, 12, 16, 120, 152, 12, 16], [48, 0, 12, 16, 133, 152, 12, 16], [96, 0, 12, 16, 146, 152, 12, 16],
  ]);
  assert.deepEqual(nativeDigiClips(c, [2, 2]).map((d) => d.args[0]), [12, 12]);
});

test('Digi geometry oracle rejects invalid prefixes instead of certifying corrupt saves', fixture, () => {
  const c = contract();
  for (const input of [null, [0], [10], [1.5], [1, 2, 3, 4]]) assert.throws(() => nativeDigiClips(c, input), /entered prefix/);
});

test('Native signed-multiply division reproduces multiply/screen for all five-bit pairs', fixture, () => {
  const c = contract();
  for (let s = 0; s < 32; s += 1) for (let d = 0; d < 32; d += 1) {
    assert.equal(nativeBlendEntry(c, 3, s, d), Math.floor(s * d / 31));
    assert.equal(nativeBlendEntry(c, 4, s, d), 31 - Math.floor((31 - s) * (31 - d) / 31));
  }
});

test('Native blend cannot silently expand to unreviewed modes or channels', fixture, () => {
  const c = contract();
  for (const [mode, s, d] of [[0, 1, 2], [3, -1, 0], [4, 0, 32], [4, NaN, 0]]) assert.throws(() => nativeBlendEntry(c, mode, s, d), /Reviewed modes/);
});

test('Recorder preserves stroke contours, alpha, colors and composite state', () => {
  const { ctx, calls, assertBalanced } = recordingContext();
  ctx.save(); ctx.globalAlpha = 0.5; ctx.globalCompositeOperation = 'screen'; ctx.strokeStyle = '#848484';
  ctx.beginPath(); ctx.moveTo(1, 6); ctx.lineTo(1, 1); ctx.lineTo(6, 1); ctx.stroke();
  ctx.beginPath(); ctx.restore(); assertBalanced();
  assert.deepEqual(calls, [{ kind: 'stroke', path: [['move', 1, 6], ['line', 1, 1], ['line', 6, 1]], color: '#848484', lineWidth: 1, alpha: 0.5, composite: 'screen' }]);
  assert.equal(ctx.globalAlpha, 1); assert.equal(ctx.globalCompositeOperation, 'source-over');
});

test('Recorder retains clip args and fill dimensions and refuses unbalanced restore', () => {
  const { ctx, calls } = recordingContext();
  ctx.globalAlpha = 0.5; ctx.fillStyle = '#717171'; ctx.fillRect(52, 117, 34, 34);
  ctx.drawImage({ name: 'atlas', child: 6 }, 12, 0, 12, 16, 146, 152, 12, 16);
  assert.deepEqual(calls[0], { kind: 'fill', x: 52, y: 117, w: 34, h: 34, color: '#717171', alpha: 0.5, composite: 'source-over' });
  assert.deepEqual(calls[1].args, [12, 0, 12, 16, 146, 152, 12, 16]);
  assert.throws(() => ctx.restore(), /Balanced canvas/);
});

test('Primitive audit keeps scoped coverage and never promotes unsealed or partial work', fixture, async () => {
  const result = await runPrimitiveAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.tools_unchanged, true);
  assert.equal(result.cases, 3976);
  assert.deepEqual(result.checks.map((r) => r.cases), [2048, 16, 272, 1640]);
  assert.equal(result.mismatches, result.checks.reduce((n, r) => n + r.mismatches, 0));
  assert.ok(result.checks.every((r) => r.samples.length <= 4 && r.mismatches <= r.cases));
  // Do NOT make today's game defects mandatory expected test results.
  await assert.rejects(runPrimitiveAudit(ROOT), /fresh process/);
});

test('Primitive CLI rejects unknown options', () => {
  const r = spawnSync(process.execPath, [resolve(ROOT, 'tools/rop-audit/rop2-primitive-fast-audit.mjs'), '--wat'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
});

test('Primitive CLI never overwrites earlier evidence', fixture, () => {
  const dir = mkdtempSync(join(tmpdir(), 'rop2-primitive-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [resolve(ROOT, 'tools/rop-audit/rop2-primitive-fast-audit.mjs'), '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-primitive-audit-`));
    rmSync(dir, { recursive: true, force: true });
  }
});
