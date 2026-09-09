import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { boundaryPoints, extractInputHost, nativeDigiTimeline, nativeLatch, nativeTouch, readNativeInputTables, runInputAudit } from '../tools/rop-audit/rop2-input-fast-audit.mjs';
import { readReviewedRop2Native } from '../tools/rop-audit/rop2-minigame-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(NATIVE) && 'reviewed original ELF unavailable' };
const tables = { x: [-24, 1, 26], y: [-13, 13, 39] };
const s = (slot, cursor = null, popup = 'play') => ({ slot, cursor, popup });
const touch = (state, x, y, options) => nativeTouch(state, x, y, tables, options);

test('Input oracle reads signed native keypad tables and pins entire original', fixture, () => {
  const bytes = readFileSync(NATIVE), parsed = readNativeInputTables(readReviewedRop2Native(bytes));
  assert.deepEqual(parsed.x, tables.x); assert.deepEqual(parsed.y, tables.y);
  assert.equal(Object.keys(parsed.reviewed_ranges_sha256).length, 6);
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => readReviewedRop2Native(bytes), /Unreviewed native/);
});

test('Ana selected-row boundaries continue, and left/right overlap posts twice but latches once', () => {
  assert.deepEqual(touch(s(0, 0), 110, 193), { key: null, cursor: 1 });
  assert.deepEqual(touch(s(1, 1), 110, 193), { key: null, cursor: 0 });
  assert.deepEqual(touch(s(1, 3), 20, 180), { key: null, cursor: 0 });
  const attempts = [];
  assert.deepEqual(touch(s(1, 0), 117, 185, { attempts }), { key: -3, cursor: 0 });
  assert.deepEqual(attempts, [-3, -4]);
  assert.deepEqual(touch(s(1, 0), 117, 185, { pending: 57 }), { key: 57, cursor: 0 });
  assert.deepEqual(touch(s(1, 0), 88, 259), { key: -5, cursor: 0 });
  assert.deepEqual(touch(s(1, 0), 131, 274), { key: -5, cursor: 0 });
});

test('Puzzle shared edges choose first row-major cell and exit is below grid', () => {
  assert.deepEqual(touch(s(7, 15), 86, 151), { key: -5, cursor: 0 });
  assert.deepEqual(touch(s(7, 15), 87, 151), { key: -5, cursor: 1 });
  assert.deepEqual(touch(s(7, 15), 87, 152), { key: -5, cursor: 5 });
  assert.deepEqual(touch(s(7, 3), 188, 253), { key: -5, cursor: 15 });
  assert.deepEqual(touch(s(7, 3), 189, 253), { key: null, cursor: 3 });
  assert.deepEqual(touch(s(7, 3), 145, 298), { key: -16, cursor: 3 });
});

test('Digi original nine-cell table, inclusive edges and CLR/OK zones', () => {
  for (const slot of [2, 3]) for (let i = 0; i < 9; i += 1) {
    assert.equal(touch(s(slot), 120 + tables.x[i % 3], 200 + tables.y[Math.floor(i / 3)]).key, 49 + i);
  }
  assert.equal(touch(s(2), 108, 187).key, 49);
  assert.equal(touch(s(2), 109, 187).key, 50);
  assert.equal(touch(s(2), 96, 199).key, 49);
  assert.equal(touch(s(2), 96, 200).key, null);
  assert.equal(touch(s(2), 96, 201).key, 52);
  assert.equal(touch(s(2), 127, 267).key, -16);
  assert.equal(touch(s(2), 155, 268).key, -5);
});

test('Timing 12 keys, balance left/right boundaries and Clock any-point path', () => {
  const keys = [49, 50, 51, 52, 53, 54, 55, 56, 57, 42, 48, 35];
  for (const slot of [4, 8]) for (let i = 0; i < 12; i += 1) assert.equal(touch(s(slot), 75 + 31 * (i % 3), 133 + 29 * Math.floor(i / 3)).key, keys[i]);
  assert.equal(touch(s(4), 104, 160).key, 49);
  assert.equal(touch(s(4), 105, 160).key, null);
  for (const slot of [6, 9]) {
    assert.equal(touch(s(slot), 102, 300).key, -3);
    assert.equal(touch(s(slot), 103, 300).key, null);
    assert.equal(touch(s(slot), 136, 276).key, -4);
    assert.equal(touch(s(slot), 176, 300).key, -4);
  }
  assert.equal(touch(s(5), -1, -1).key, -5); // direct helper, not physical touch
});

test('Popup gate owns every slot without hit-test; unreviewed domains fail closed', () => {
  for (let slot = 0; slot < 10; slot += 1) for (const popup of ['intro', 'success', 'failure']) {
    assert.equal(touch(s(slot, 0, popup), 239, 399).key, -5);
    assert.equal(touch(s(slot, 0, popup), -1, -1).key, -5);
  }
  for (const state of [s(-1), s(10), s(0, 4), s(7, 16), s(2, null, 'unknown')]) assert.throws(() => touch(state, 0, 0), /Unreviewed/);
  for (const x of [NaN, 1.5, 32768]) assert.throws(() => touch(s(2), x, 0), /Unreviewed/);
});

test('Native key latch and independent digit handler consume only first key before frame', () => {
  assert.equal(nativeLatch(-9999, 57), 57);
  assert.equal(nativeLatch(57, 54), 57);
  assert.throws(() => nativeLatch(NaN, 57), /int32/);
  const a = { type: 'down', key: '9' }, b = { type: 'down', key: '6' }, frame = { type: 'frame' };
  assert.deepEqual(nativeDigiTimeline([a, b, frame]).digits, [9, -1, -1]);
  assert.deepEqual(nativeDigiTimeline([a, frame, b, frame]).digits, [9, 6, -1]);
  assert.deepEqual(nativeDigiTimeline([a, { type: 'up' }, frame]).digits, [-1, -1, -1]);
  assert.deepEqual(nativeDigiTimeline([a, frame, b, frame, a, frame, b, frame]).digits, [9, 6, 9]);
  assert.throws(() => nativeDigiTimeline([{ type: 'down', key: '0' }]), /1..9/);
  assert.throws(() => nativeDigiTimeline([{ type: 'pointer' }]), /Unreviewed/);
});

test('Input extraction includes actual listener and busy wrapper, rejecting ambiguity', () => {
  const source = ['rop2MiniStep', 'rop2GameSlice', 'rop2MiniKeyForEvent', 'runRoP2SoftkeyTap', 'handleRoP2SoftkeyTap',
    'routeRoP2LogicalTap', 'clampTouchToFrame', 'isPrimaryPointerButton',
    'hostKeyDeliveryAllowed', 'eventLogicalPoint'].map((name) => `function ${name}(){}`).join('\n')
    + '\nconst rop2InputLive = () => true;'
    + '\ndocument.addEventListener("keydown", (e) => rop2MiniKeyForEvent(e));';
  const extracted = extractInputHost(source);
  assert.equal(Object.keys(extracted.hashes).length, 12);
  for (const helper of ['hostKeyDeliveryAllowed', 'eventLogicalPoint', 'rop2InputLive']) assert.ok(extracted.hashes[helper]);
  assert.match(extracted.source, /const actualKeydown/);
  assert.throws(() => extractInputHost(source.replace('function runRoP2SoftkeyTap', 'function other')), /Missing/);
  assert.throws(() => extractInputHost(source + '\nfunction extra(){function rop2MiniStep(){}}'), /Duplicate/);
  assert.throws(() => extractInputHost(source + '\ndocument.addEventListener("keydown", (e) => rop2MiniKeyForEvent(e));'), /found 2/);
  assert.throws(() => extractInputHost(source.replace('"keydown"', '"keyup"')), /found 0/);
});

test('Input audit declares exact coverage, protects source certification and keeps full parity unproven', fixture, async () => {
  const result = await runInputAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.tools_unchanged, true);
  assert.equal(result.contexts.length, 61);
  const rows = Object.fromEntries(result.checks.map((row) => [row.id, row]));
  assert.equal(rows['all-slot-touch-logical-grid'].cases, 5856000);
  assert.equal(rows['one-pixel-outer-ring'].cases, 78324);
  assert.equal(rows['actual-pointer-wrapper-boundaries'].cases, result.contexts.reduce((n, c) => n + boundaryPoints(c.slot, tables).length, 0));
  assert.equal(rows['actual-pointer-busy-primary-controls'].cases, 4);
  assert.equal(rows['actual-keydown-single-digit-controls'].cases, 18);
  assert.equal(rows['actual-keydown-two-before-frame'].cases, 162);
  assert.equal(rows['actual-keydown-three-before-frame'].cases, 1458);
  assert.equal(rows['actual-keydown-frame-separated-controls'].cases, 162);
  assert.equal(result.checks.reduce((n, row) => n + row.cases, 0), result.cases);
  assert.equal(result.checks.reduce((n, row) => n + row.mismatches, 0), result.mismatches);
  assert.ok(result.checks.every((row) => row.samples.length <= 12 && row.mismatches <= row.cases));
  assert.equal(result.keyboard_traces.length, 2);
  // Do not pin known game defects as mandatory future behavior.
  await assert.rejects(runInputAudit(ROOT), /fresh process/);
});

test('Input CLI rejects unknown flags and never overwrites earlier evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-input-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--bad'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/); assert.equal(bad.stdout, '');
  const dir = mkdtempSync(join(tmpdir(), 'rop2-input-audit-'));
  try {
    const output = join(dir, 'existing.json');
    writeFileSync(output, 'preserve prior evidence');
    const duplicate = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(duplicate.status, 2); assert.match(duplicate.stderr, /EEXIST/);
    assert.equal(readFileSync(output, 'utf8'), 'preserve prior evidence');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-input-audit-`));
    rmSync(dir, { recursive: true, force: true });
  }
});
