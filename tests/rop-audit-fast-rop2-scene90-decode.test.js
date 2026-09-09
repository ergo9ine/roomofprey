import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { TARGET_HEX, TARGET_RECORD_SHA, UnreviewedWidthError, compareTokens, decodeReviewed,
  readDecodeContract, readDecodeCorpus, runDecodeAudit, tokenRows, verifySceneRecordName } from '../tools/rop-audit/rop2-scene90-decode-fast-audit.mjs';
import { verifyItemScene } from '../tools/rop-audit/rop2-inventory-save-fast-audit.mjs';
import { decodeFunctionChunk } from '../src/game/script.js';
import { ROP2_GEOMETRY } from '../src/game/rop2/opcode.js';
import { decodeRoP2Function } from '../src/game/rop2/scenario.js';

const ROOT = resolve(import.meta.dirname, '..');
const ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const RECORD = resolve(ROOT, '.analysis/rop2/analysis/records/0644-6c7ac150.bin');
const TOOL = resolve(ROOT, 'tools/rop-audit/rop2-scene90-decode-fast-audit.mjs');
const nativeFixture = { skip: !existsSync(ELF) && 'Original Pack2 ELF unavailable' };
const corpusFixture = { skip: (!existsSync(ELF) || !existsSync(RECORD)) && 'Original Pack2 corpus unavailable' };
const proof = () => readDecodeContract(readFileSync(ELF));
const target = () => Buffer.from(TARGET_HEX, 'hex');

test('Native decode proof binds15 widths, actual dispatch branches and both Token advances in31 spans', nativeFixture, () => {
  const p = proof(); assert.equal(p.reviewed.length, 31);
  assert.deepEqual(p.widths, { 10: 1, 15: 1, 24: 0, 33: 4, 37: 2, 42: 3, 43: 2, 49: 2, 53: 5, 54: 3, 55: 2, 59: 8, 60: 1, 66: 1, 67: 1 });
  for (const at of [0x3ae14, 0x3a6e0, 0x3a7b4, 0x56598, 0x56004, 0x3eac8, 0x6d2b4]) assert.ok(p.reviewed.some(s => s.address === at));
});

test('Modified native op33 width, op55 width, dispatch or Token advance cannot reuse the oracle', nativeFixture, () => {
  for (const at of [0x3ae48, 0x3a750, 0x3ea74, 0x565c8]) {
    const bytes = Buffer.from(readFileSync(ELF)); bytes[at] ^= 1;
    assert.throws(() => readDecodeContract(bytes), /Unreviewed native binary/);
  }
});

test('Independent parser consumes operands regardless of their apparent opcode values', () => {
  const bytes = Uint8Array.from([33, 3, 14, 1, 0, 10, 2, 43, 4, 134, 24]);
  const before = [...bytes], rows = tokenRows(decodeReviewed(bytes, { 33: 4, 10: 1, 43: 2, 24: 0 }));
  assert.deepEqual(rows, [
    { offset: 0, opcode: 33, operands: [3, 14, 1, 0] }, { offset: 5, opcode: 10, operands: [2] },
    { offset: 7, opcode: 43, operands: [4, 134] }, { offset: 10, opcode: 24, operands: [] },
  ]); assert.deepEqual([...bytes], before);
});

test('Unreviewed widths remain explicit coverage gaps, not zero-width successes or implicit geometry imports', () => {
  assert.throws(() => decodeReviewed(Uint8Array.from([10, 2, 14, 0]), { 10: 1 }), e => e instanceof UnreviewedWidthError && e.opcode === 14 && e.offset === 2);
  assert.throws(() => decodeReviewed(Uint8Array.from([255]), {}), UnreviewedWidthError);
  assert.deepEqual(decodeReviewed(new Uint8Array(), {}), []);
});

test('Truncated, invalid-width and non-byte-array inputs fail closed', () => {
  assert.throws(() => decodeReviewed([10, 1], { 10: 1 }));
  assert.throws(() => decodeReviewed(Uint8Array.from([33, 3]), { 33: 4 }), /Truncated native operands/);
  for (const width of [-1, NaN, 1.5]) assert.throws(() => decodeReviewed(Uint8Array.from([10]), { 10: width }));
});

test('Original121-byte target independently decodes to40 tokens including motion, missing dialogue/audio and ending19', nativeFixture, () => {
  const tokens = decodeReviewed(target(), proof().widths), rows = tokenRows(tokens);
  assert.equal(tokens.length, 40);
  assert.deepEqual(rows.filter(t => t.offset >= 34 && t.offset <= 53), [
    { offset: 34, opcode: 33, operands: [3, 14, 1, 0] }, { offset: 39, opcode: 10, operands: [2] },
    { offset: 41, opcode: 43, operands: [4, 134] }, { offset: 44, opcode: 66, operands: [6] },
    { offset: 46, opcode: 55, operands: [5, 1] }, { offset: 49, opcode: 67, operands: [21] },
    { offset: 51, opcode: 10, operands: [2] }, { offset: 53, opcode: 55, operands: [5, 1] },
  ]);
  assert.deepEqual(rows.slice(-2), [{ offset: 118, opcode: 15, operands: [19] }, { offset: 120, opcode: 24, operands: [] }]);
});

test('Synthetic obsolete op33 exception is rejected even though it reaches the same final byte', nativeFixture, () => {
  const widths = [...ROP2_GEOMETRY.functionWidths]; widths[33] = 1; widths[55] = 2;
  const actual = decodeFunctionChunk(target(), {}, { ...ROP2_GEOMETRY, functionWidths: widths });
  const expected = decodeReviewed(target(), proof().widths), diff = compareTokens(expected, actual);
  assert.equal(actual.at(-1).offset, expected.at(-1).offset); assert.equal(diff.equal, false);
  assert.deepEqual(diff.missing.map(t => t.offset), [39, 41, 44, 46, 49, 51]);
  assert.deepEqual(diff.extra.map(t => t.opcode), [14, 6, 1]); assert.equal(diff.changed.length, 1);
  assert.deepEqual(diff.changed[0].actual.operands, [3]);
});

test('Native widths accept the correct target independently of any current game exception', nativeFixture, () => {
  const widths = [...ROP2_GEOMETRY.functionWidths]; widths[33] = 4; widths[55] = 2;
  const expected = decodeReviewed(target(), proof().widths);
  assert.deepEqual(compareTokens(expected, decodeFunctionChunk(target(), {}, { ...ROP2_GEOMETRY, functionWidths: widths })),
    { equal: true, missing: [], extra: [], changed: [] });
});

test('Token comparison detects opcode, operand, offset and same-offset ordering differences', () => {
  const expected = [{ offset: 0, opcode: 10, operands: [2] }, { offset: 2, opcode: 24, operands: [] }];
  assert.equal(compareTokens(expected, expected).equal, true);
  for (const patch of [{ opcode: 15 }, { operands: [3] }, { offset: 1 }]) {
    assert.equal(compareTokens(expected, [{ ...expected[0], ...patch }, expected[1]]).equal, false);
  }
  assert.equal(compareTokens(expected, expected.toReversed()).equal, false);
});

test('All156 original records and2595 function chunks are byte-bound, including90:53 rather than excluding it', corpusFixture, () => {
  const c = readDecodeCorpus(ROOT); assert.equal(c.records.length, 156);
  assert.equal(c.json.scenes.reduce((n, s) => n + s.functions.chunks.length, 0), 2595);
  assert.equal(c.json.scenes.find(s => s.id === 90).functions.chunks[53].hex, TARGET_HEX);
});

test('A scene metadata ID swap cannot relabel original records even when their bytes and SHA remain intact', () => {
  for (const id of [0, 9, 90, 155]) verifySceneRecordName({ id, path: `ms/SCR_M_${String(id).padStart(2, '0')}` });
  for (const id of [-1, 156, NaN, 1.5]) assert.throws(() => verifySceneRecordName({ id, path: 'ms/SCR_M_90' }));
  assert.throws(() => verifySceneRecordName({ id: 89, path: 'ms/SCR_M_90' }), /Scene ID must match/);
});

test('Record corruption or a staged target byte/length change cannot pass the raw corpus proof', corpusFixture, () => {
  const scene = JSON.parse(readFileSync(resolve(ROOT, 'public/assets2/maps.json'), 'utf8')).scenes.find(s => s.id === 90);
  const bytes = readFileSync(RECORD); assert.deepEqual(verifyItemScene(bytes, scene, TARGET_RECORD_SHA, () => []), []);
  const corrupt = Buffer.from(bytes); corrupt[20] ^= 1;
  assert.throws(() => verifyItemScene(corrupt, scene, TARGET_RECORD_SHA, () => []), /Original item-route record SHA/);
  for (const key of ['hex', 'length', 'position']) {
    const changed = structuredClone(scene), chunk = changed.functions.chunks[53];
    if (key === 'hex') chunk.hex = '00' + chunk.hex.slice(2); else chunk[key]++;
    assert.throws(() => verifyItemScene(bytes, changed, TARGET_RECORD_SHA, () => []));
  }
});

test('Actual VM caller-boundary differential keeps gaps and terminal evidence, without requiring the game bug to persist', corpusFixture, async () => {
  const r = await runDecodeAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.native_width_comparisons.chunks, 335); assert.equal(r.native_width_comparisons.comparisons, 670);
  assert.equal(r.native_width_not_covered.length, 2260);
  assert.equal(r.native_width_comparisons.chunks + r.native_width_not_covered.length, r.function_chunks);
  const expected = decodeReviewed(target(), proof().widths), current = decodeRoP2Function(TARGET_HEX, { mapId: 90, chunkId: 53 });
  const targetDiffs = r.native_width_comparisons.differences.filter(d => d.mapId === 90 && d.chunkId === 53 && d.decoder === 'scenario');
  assert.equal(targetDiffs.length, compareTokens(expected, current).equal ? 0 : 1);
  assert.deepEqual(r.runtime.map(r => r.condition), [3, 4, 6, 7]);
  for (const row of r.runtime) {
    assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
    assert.deepEqual(row.expected.terminal, { wait: 'gameover', request: { type: 'gameover', id: 19 } });
    assert.ok(row.expected.dialogue.some(d => d.offset === 41 && d.textId === 134));
    assert.ok(row.expected.effects.some(e => e.offset === 44 && e.opcode === 66 && e.value === 6));
    assert.equal(row.expected.sprite_motions[14], 1);
    assert.deepEqual(row.expected.event_sprites, [null, null]);
    assert.equal(row.expected.trace.some(t => t.opcode === 24), false, 'Post-gameover op24 is decoded, not yet executed');
  }
  assert.equal(r.runtime_mismatches, r.runtime.filter(r => !r.equal).length);
  assert.equal(r.eof_controls.find(c => c.op33 === 4 && c.op55 === 2).native_tokens_match, true);
  assert.ok(r.not_checked.some(s => s.includes('not original CPU')));
  await assert.rejects(() => runDecodeAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI rejects unknown/duplicate/missing flags before a long audit', () => {
  for (const args of [['--pack', '2'], ['--root'], ['--root', ROOT, '--root', ROOT], ['--output', '--root']]) {
    const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
});

test('CLI does not overwrite existing evidence even with an invalid source root', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rop2-decode-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'preserved');
    const r = spawnSync(process.execPath, [TOOL, '--root', join(dir, 'missing'), '--output', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserved');
  } finally {
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.match(dir.split(sep).at(-1), /^rop2-decode-audit-/);
    rmSync(dir, { recursive: true, force: true });
  }
});
