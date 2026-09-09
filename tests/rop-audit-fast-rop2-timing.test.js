import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { NATIVE_TIMING_BYTES, extractTimingHost, nativeTimingGlyph, nativeTimingKey, readReviewedTimingSprite, runTimingAudit, seedTimingState } from '../tools/rop-audit/rop2-timing-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const SPRITES = resolve(ROOT, 'public/assets2/sprites.json');
const NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const requiresFixture = { skip: (!existsSync(SPRITES) || !existsSync(NATIVE)) && 'reviewed original fixtures unavailable' };
const fixtureWire = () => Buffer.from(JSON.parse(readFileSync(SPRITES, 'utf8')).sprites.find((row) => row.name === 's/SPR_MINI_04_0').payloadHex, 'hex');
const wire = { actions: Array.from({ length: 28 }, (_, i) => ({ count: i < 24 ? i % 2 ? 8 : 1 : i % 2 ? 1 : 2 })) };
const initial = () => ({ seqLen: 3, penalty: 2, hp: 10, command: [0, 1, 11], flags: [1, 0, 0], frames: [7, 9, 12], pos: 0, roundDone: false });

test('Timing wire walker reads original frame counts and rejects any changed payload', requiresFixture, () => {
  const bytes = fixtureWire(), result = readReviewedTimingSprite(bytes);
  assert.equal(bytes.length, 2939);
  assert.deepEqual(result.actions.map((a) => a.count), wire.actions.map((a) => a.count));
  assert.equal(result.actions[0].cells[0].children[0], 0);
  assert.deepEqual(result.actions[25].cells[0].children, [14, 13]);
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => readReviewedTimingSprite(bytes), /Unreviewed Timing/);
});

test('Timing press resets old and next glyph counters, not already typed glyphs', () => {
  const start = initial();
  const first = nativeTimingKey(start, 48);
  assert.deepEqual(first.frames, [0, 0, 12]);
  assert.deepEqual(first.flags, [2, 1, 0]);
  first.frames[0] = 1;
  const next = nativeTimingKey(first, 49);
  assert.deepEqual(next.frames, [1, 0, 0]);
  assert.deepEqual(next.flags, [2, 2, 1]);
  assert.deepEqual(start, initial());
});

test('Timing key oracle keeps CLR and internal sentinel separate from wrong keys', () => {
  const s = initial();
  for (const key of [-16, -9999]) assert.deepEqual(nativeTimingKey(s, key), s);
  assert.equal(nativeTimingKey(s, -5).hp, 8);
  assert.equal(nativeTimingKey({ ...s, hp: 0 }, -5).hp, 0);
  assert.equal(nativeTimingKey({ ...s, pos: 2, flags: [4, 4, 1] }, 35).roundDone, true);
  assert.throws(() => nativeTimingKey({ ...s, pos: 3 }, 48), /out-of-bounds/);
  for (const key of [NaN, Infinity, 0.5, 2147483648]) assert.throws(() => nativeTimingKey(s, key), /int32/);
});

test('Native current-glyph draw return wraps and is stored before increment', () => {
  let frame = 0;
  const cells = [];
  for (let i = 0; i < 25; i += 1) {
    const next = nativeTimingGlyph({ value: 0, flag: 1, frame }, wire);
    cells.push(next.draws[0].cell); frame = next.frame;
  }
  assert.deepEqual(cells, Array.from({ length: 25 }, (_, i) => i % 8));
  assert.deepEqual(nativeTimingGlyph({ value: 0, flag: 0, frame: 255 }, wire), { flag: 0, frame: 0, failure: false, draws: [{ action: 0, cell: 0 }] });
});

test('Native base glyph remains under every correct/wrong overlay', () => {
  for (const [flag, action] of [[2, 24], [3, 26], [4, 25], [5, 27]]) {
    const output = nativeTimingGlyph({ value: 3, flag, frame: 0 }, wire);
    assert.deepEqual(output.draws, [{ action: 6, cell: 0 }, { action, cell: 0 }]);
  }
  assert.deepEqual(nativeTimingGlyph({ value: 3, flag: 1, frame: 0 }, wire).draws, [{ action: 7, cell: 0 }]);
});

test('Native settle checks pre-increment counter and zero HP for either animation', () => {
  const s = { value: 0, flag: 2, frame: 0 };
  assert.equal(nativeTimingGlyph(s, wire).flag, 2);
  assert.equal(nativeTimingGlyph({ ...s, frame: 1 }, wire).flag, 2);
  assert.equal(nativeTimingGlyph({ ...s, frame: 2 }, wire).flag, 4);
  assert.equal(nativeTimingGlyph({ ...s, frame: 2, hp: 0 }, wire).failure, true);
  assert.equal(nativeTimingGlyph({ ...s, playing: false }, wire).frame, 0);
  for (const change of [{ frame: -1 }, { frame: 256 }, { value: 12 }, { flag: 6 }, { hp: NaN }]) {
    assert.throws(() => nativeTimingGlyph({ ...s, ...change }, wire), /Unreviewed/);
  }
});

test('Timing seeds go through the native calloc(0x64) bytes the port executes, not only its snapshot fields', () => {
  // Timing_pressKey @0x6430c offsets: +0x45 len, +0x47 cmd, +0x4c frames, +0x51 flags, +0x56 HP, +0x57 pos.
  assert.deepEqual(NATIVE_TIMING_BYTES, { seqLen: 0x45, penalty: 0x46, cmd: 0x47, frame: 0x4c, flag: 0x51, hp: 0x56, pos: 0x57, roundDone: 0x58 });
  const mem = new Array(0x64).fill(0); mem[0x45] = 3;
  const state = { mem, seqLen: 3, hp: 0, pos: 0, roundDone: false, command: [0, 0, 0], flags: [0, 0, 0], frames: [0, 0, 0], frameOps: [] };
  const seeded = seedTimingState(state, { hp: 8, pos: 1, flags: [4, 1, 0], command: [1, 2, 11], frames: [0, -1, 3] });
  assert.deepEqual(seeded.mem.slice(0x47, 0x4a), [1, 2, 11]);
  assert.deepEqual(seeded.mem.slice(0x4c, 0x4f), [0, 0xff, 3]);
  assert.deepEqual(seeded.mem.slice(0x51, 0x54), [4, 1, 0]);
  assert.deepEqual([seeded.mem[0x56], seeded.mem[0x57]], [8, 1]);
  assert.deepEqual({ hp: seeded.hp, pos: seeded.pos, flags: seeded.flags, command: seeded.command, frames: seeded.frames }, { hp: 8, pos: 1, flags: [4, 1, 0], command: [1, 2, 11], frames: [0, -1, 3] });
  assert.equal(seeded.frameOps, null, 'the next plan runs on the seeded bytes');
  assert.ok(state.mem.every((v, i) => v === (i === 0x45 ? 3 : 0)), 'the source state is untouched');
  assert.throws(() => seedTimingState({ ...state, mem: undefined }), /calloc\(0x64\)/);
  assert.throws(() => seedTimingState({ ...state, seqLen: 5 }), /\+0x45/);
  assert.throws(() => seedTimingState(state, { flags: [1, 0] }), /exactly seqLen/);
});

test('Timing extraction includes actual paint and clock seams and fails on duplicates', () => {
  const source = 'function outer(){ function rop2MiniStep(){} function rop2GameSlice(){} function paintRoP2MiniFrame(){} }';
  assert.equal(Object.keys(extractTimingHost(source).hashes).length, 3);
  assert.throws(() => extractTimingHost(source.replace('paintRoP2MiniFrame', 'other')), /Missing host seam/);
  assert.throws(() => extractTimingHost(source + 'function rop2MiniStep(){}'), /Duplicate/);
});

test('Timing audit keeps seeded/painter/cadence limits and never certifies an unsealed source', requiresFixture, async () => {
  const result = await runTimingAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.tools_unchanged, true);
  assert.equal(result.cases, 125920);
  assert.equal(result.checks.reduce((n, row) => n + row.cases, 0), result.cases);
  assert.equal(result.checks.reduce((n, row) => n + row.mismatches, 0), result.mismatches);
  assert.ok(result.checks.every((row) => row.samples.length <= 12 && row.mismatches <= row.cases));
  assert.equal(result.host_traces.length, 2);
  assert.ok(result.host_traces.every((row) => row.trace.length === 33));
  assert.equal(result.staggered_traces.length, 2);
  // Observed game defects are not permanent test expectations.
  await assert.rejects(runTimingAudit(ROOT), /fresh process/);
});

test('Timing CLI rejects unknown flags and refuses to overwrite evidence', requiresFixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-timing-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--bad-flag'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /usage:/);
  assert.equal(bad.stdout, '');
  const dir = mkdtempSync(join(tmpdir(), 'rop2-timing-audit-'));
  try {
    const output = join(dir, 'existing.json');
    writeFileSync(output, 'preserve prior evidence');
    const duplicate = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(duplicate.status, 2);
    assert.match(duplicate.stderr, /EEXIST/);
    assert.equal(readFileSync(output, 'utf8'), 'preserve prior evidence');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-timing-audit-`));
    rmSync(dir, { recursive: true, force: true });
  }
});
