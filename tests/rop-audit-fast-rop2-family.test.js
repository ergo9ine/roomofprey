import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { NATIVE_PUZZLE_CURSOR, NATIVE_PUZZLE_HELD_BAND, contentTokens, drawProjection, extractFamilyHost, nativeClockDraw, nativeFamilyFrame, nativeFamilyKey, readAnaWire, runFamilyAudit } from '../tools/rop-audit/rop2-family-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const SPRITES = resolve(ROOT, 'public/assets2/sprites.json');
const fixture = { skip: (!existsSync(NATIVE) || !existsSync(SPRITES)) && 'reviewed original fixtures unavailable' };
const wireBytes = () => Buffer.from(JSON.parse(readFileSync(SPRITES, 'utf8')).sprites.find((r) => r.name === 's/SPR_MINI_00_0').payloadHex, 'hex');
const common = { popup: 'play', done: false, success: false };
const ana = () => ({ ...common, slot: 1, digits: [0, 0, 0, 0], answer: [1, 2, 3, 4], cursor: 0, mode: -1, frame: 0 });
const digi = () => ({ ...common, slot: 2, digits: [-1, -1, -1], answer: [9, 6, 1], count: 0, last: -1, okFlag: 0, clrFlag: 0 });
const puzzle = () => ({ ...common, slot: 7, tiles: [3, 5, 6, 0, 7, 11, 4, 1, 14, 15, 9, 13, 2, 12, 8, 10], held: -1, cursor: 0, swapCmd: 0 });

test('Ana wire reads two four-cell actions to exact EOF and rejects changed art', fixture, () => {
  const bytes = wireBytes(); assert.equal(bytes.length, 47);
  assert.deepEqual(readAnaWire(bytes).counts, [4, 4]);
  bytes[10] ^= 1; assert.throws(() => readAnaWire(bytes), /Unreviewed Ana/);
});

test('Ana keys wrap selected digit, clamp cursor and defer submit to renderer', () => {
  const s = ana(), left = nativeFamilyKey(s, -3);
  assert.deepEqual(left.digits, [9, 0, 0, 0]); assert.equal(left.mode, 0);
  assert.equal(nativeFamilyKey(s, -1).cursor, 0);
  assert.equal(nativeFamilyKey({ ...s, cursor: 3 }, -2).cursor, 3);
  const submit = nativeFamilyKey({ ...s, digits: [1, 2, 3, 4] }, -5);
  assert.equal(submit.popup, 'play'); assert.equal(submit.mode, 2);
  const frame = nativeFamilyFrame(submit);
  assert.equal(frame.state.popup, 'success'); assert.equal(frame.state.mode, -1);
  assert.equal(frame.draws.some((d) => d[0] === 'mark'), false);
  assert.deepEqual(s, ana());
});

test('Ana native spin skips its digit, draws last, keeps the row marks on every spin frame, and settles at max not max+1', () => {
  let s = nativeFamilyKey(ana(), -4); const cells = [];
  for (let i = 0; i < 4; i += 1) {
    const result = nativeFamilyFrame(s); s = result.state;
    assert.deepEqual(result.draws.filter((d) => d[0] === 'digit').map((d) => d[1]), [1, 2, 3]);
    // Ana_Render: both spin arms leave via 0x6794c `b 0x67894` — the marks
    // follow the sprite on every spin frame (not only the settle frame).
    assert.deepEqual(result.draws.slice(-2), [['mark', 0, 0], ['mark', 0, 2]]);
    const spin = result.draws.filter((d) => d[0] === 'spin');
    if (i < 3) { assert.deepEqual(result.draws.at(-3), spin[0]); assert.equal(spin.length, 1); cells.push(spin[0][3]); }
    else assert.equal(spin.length, 0, 'the settle frame (frame >= max, BLT @0x6793c) draws no sprite');
  }
  assert.deepEqual(cells, [0, 1, 2]); assert.equal(s.frame, 4); assert.equal(s.mode, -1);
  assert.equal(nativeFamilyFrame(s).draws.filter((d) => d[0] === 'digit').length, 4);
});

test('Digi digit/CLR/OK tokens are consumed after drawing, including result frame', () => {
  const first = nativeFamilyKey(digi(), 57), painted = nativeFamilyFrame(first);
  assert.deepEqual(painted.draws, [['press', 9], ['entered', 0, 9]]);
  assert.equal(painted.state.last, -1);
  const cleared = nativeFamilyFrame(nativeFamilyKey(painted.state, -16));
  assert.deepEqual(cleared.draws, [['press', 101]]); assert.equal(cleared.state.clrFlag, 0);
  const submitted = nativeFamilyFrame(nativeFamilyKey(digi(), -5));
  assert.equal(submitted.state.popup, 'failure'); assert.equal(submitted.state.okFlag, 0);
  assert.deepEqual(submitted.draws, [['press', 100]]);
  assert.deepEqual(nativeFamilyFrame(submitted.state).draws, []);
});

test('Digi full count rejects fourth digit but accepts repeat values and count-independent verdict', () => {
  let s = digi();
  for (const k of [57, 54, 49]) s = nativeFamilyFrame(nativeFamilyKey(s, k)).state;
  assert.deepEqual(nativeFamilyKey(s, 50).digits, [9, 6, 1]);
  assert.equal(nativeFamilyFrame(nativeFamilyKey(s, -5)).state.popup, 'success');
  assert.deepEqual(nativeFamilyKey(nativeFamilyKey(digi(), 53), 53).digits, [5, 5, -1]);
});

test('Puzzle frame hides two swapping cells, retains recovery phase1 and cursor only after idle tiles', () => {
  const s = { ...puzzle(), held: 0, cursor: 1, swapCmd: 2 };
  const first = nativeFamilyFrame(s);
  assert.equal(first.draws.length, 14); assert.ok(first.draws.every((d) => d[0] === 'tile' && d[1] > 1));
  assert.deepEqual(first.state.tiles.slice(0, 2), [5, 3]);
  assert.equal(first.state.swapCmd, 1); assert.equal(first.state.held, -1);
  const second = nativeFamilyFrame(first.state);
  assert.equal(second.draws.length, 16); assert.equal(second.state.swapCmd, 0);
  assert.ok(!first.draws.concat(second.draws).some((d) => d[0] === 'cursor'), 'no cursor while the command decays 2->1->0');
  const third = nativeFamilyFrame(second.state);
  // Puzzle_drawCursor @0x65598 tail-called AFTER all 16 tiles: eight
  // DM_FillRectBlendingRGB mode-4 rects around the cursor cell, in call order.
  assert.deepEqual(third.draws.slice(-8), NATIVE_PUZZLE_CURSOR.map((rect) => ['cursor', 1, ...rect]));
  assert.ok(third.draws.slice(0, -8).every((d) => d[0] === 'tile'));
  const held = nativeFamilyFrame({ ...puzzle(), held: 5, cursor: 6 });
  assert.deepEqual(held.draws.slice(5, 7), [['tile', 5, 11], ['held-band', 5, ...NATIVE_PUZZLE_HELD_BAND]], 'held band right after its own tile (0x668a0)');
  assert.deepEqual(s.tiles, puzzle().tiles);
});

test('Puzzle tokens read the 565 rect ops (DM_FillRectBlendingRGB) at their cell offsets', () => {
  const at = (i, [dx, dy, w, h, mode, rgb]) => ({ op: 'fillBlend', x: -0x44 + 34 * (i % 4) + dx, y: -0x53 + 34 * Math.floor(i / 4) + dy, w, h, mode, rgb });
  const band = at(5, [0, 0, ...NATIVE_PUZZLE_HELD_BAND]);
  assert.deepEqual(contentTokens([...NATIVE_PUZZLE_CURSOR.map((r) => at(15, r)), band], { slot: 7 }),
    [...NATIVE_PUZZLE_CURSOR.map((r) => ['cursor', 15, ...r]), ['held-band', 5, ...NATIVE_PUZZLE_HELD_BAND]]);
  assert.equal(contentTokens([{ ...band, x: band.x + 1 }], { slot: 7 })[0][1], 'off-grid 1,0', 'a shifted band never passes as its cell');
});

test('Puzzle recovery frame clears next-frame pickup even with one key per frame', () => {
  let s = puzzle();
  for (const key of [-5, -4, -5]) s = nativeFamilyFrame(nativeFamilyKey(s, key)).state;
  assert.equal(s.swapCmd, 1);
  s = nativeFamilyKey(s, -5); assert.equal(s.held, 1);
  s = nativeFamilyFrame(s).state; assert.equal(s.held, -1); assert.equal(s.swapCmd, 0);
});

test('Puzzle success is checked after same-cell or distinct-cell exchange, CLR is failure exit', () => {
  const identity = Array.from({ length: 16 }, (_, i) => i);
  const s = { ...puzzle(), tiles: identity, held: 0, cursor: 0, swapCmd: 2 };
  assert.equal(nativeFamilyFrame(s).state.popup, 'success');
  assert.equal(nativeFamilyFrame({ ...s, cursor: 1 }).state.popup, 'play');
  const exit = nativeFamilyKey(puzzle(), -16); assert.equal(exit.done, true); assert.equal(exit.success, false);
});

test('Clock native geometry sign-extends sum after adding tens and independently gates lower rows', () => {
  assert.deepEqual(nativeClockDraw([1, 2, 0, 0]), [['clock', 0, -42, 55]]);
  assert.deepEqual(nativeClockDraw([-1, -1, -1, -1]), [['clock', 0, -42, -88], ['clock', 1, 4, -110], ['clock', 2, 23, -88]]);
  assert.equal(nativeClockDraw([1, 127, 0, 0])[0][3], -1386); // raw-byte oracle only, NOT generated-answer reachability
  assert.equal(nativeFamilyKey({ ...common, slot: 5 }, 0).success, true);
  assert.equal(nativeFamilyKey({ ...common, slot: 5 }, -9999).done, false);
});

test('Family oracle rejects unsupported domains rather than certifying arbitrary states', () => {
  for (const state of [{ ...ana(), slot: 4 }, { ...ana(), cursor: 4 }, { ...digi(), count: 4 }, { ...puzzle(), swapCmd: 2 }, { ...puzzle(), tiles: Array(16).fill(0) }]) assert.throws(() => nativeFamilyFrame(state), /Unreviewed/);
  assert.throws(() => nativeFamilyKey(ana(), NaN), /int32/);
  assert.throws(() => nativeFamilyKey({ ...ana(), popup: 'failure' }, -5), /PLAY-only/);
  assert.throws(() => nativeClockDraw([1, 2, 3]), /Four reviewed/);
});

test('Family host extraction includes real pump and painter and fails on missing/duplicate functions', () => {
  const names = ['rop2MiniStep', 'rop2GameSlice', 'rop2MiniKeyForEvent', 'runRoP2SoftkeyTap', 'handleRoP2SoftkeyTap',
    'routeRoP2LogicalTap', 'clampTouchToFrame', 'isPrimaryPointerButton',
    'hostKeyDeliveryAllowed', 'eventLogicalPoint', 'rop2InputLive', 'rop2FrameOwnerOnce', 'rop2Pump', 'rop2PaintFrame', 'paintRoP2MiniFrame'];
  const source = names.map((n) => `function ${n}(){}`).join('\n') + '\ndocument.addEventListener("keydown",e=>rop2MiniKeyForEvent(e));';
  assert.equal(Object.keys(extractFamilyHost(source).hashes).length, 16);
  for (const dependency of ['hostKeyDeliveryAllowed', 'eventLogicalPoint', 'rop2InputLive']) {
    assert.throws(() => extractFamilyHost(source.replace(`function ${dependency}`, 'function absent')), /Missing/);
  }
  assert.throws(() => extractFamilyHost(source.replace('function rop2Pump', 'function other')), /Missing/);
  assert.throws(() => extractFamilyHost(source + '\nfunction f(){function rop2Pump(){}}'), /Duplicate/);
});

test('Draw comparison ignores independent-row reorder but preserves overlapping cursor/tile order', () => {
  const native = [['digit', 0, 1], ['digit', 1, 2], ['mark', 0, 0]];
  const reordered = [['digit', 0, 1], ['mark', 0, 0], ['digit', 1, 2]];
  assert.deepEqual(drawProjection(native, 1), drawProjection(reordered, 1));
  assert.notDeepEqual(drawProjection([['tile', 0, 3], ['cursor', 0]], 7), drawProjection([['cursor', 0], ['tile', 0, 3]], 7));
});

test('Family audit preserves coverage and actual pump traces without making known defects permanent', fixture, async () => {
  const result = await runFamilyAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.tools_unchanged, true);
  assert.equal(result.cases, 662255);
  assert.deepEqual(result.checks.map((r) => r.cases), [4, 65760, 40000, 449360, 74528, 31232, 274, 721, 80, 272, 19, 5]);
  assert.equal(result.checks.reduce((n, r) => n + r.cases, 0), result.cases);
  assert.equal(result.checks.reduce((n, r) => n + r.mismatches, 0), result.mismatches);
  assert.ok(result.checks.every((r) => r.samples.length <= 8 && r.mismatches <= r.cases));
  assert.equal(result.host_traces.length, 6);
  assert.deepEqual(result.host_traces.filter((t) => t.trace).map((t) => t.trace.length), [5, 3, 3, 3, 5]);
  await assert.rejects(runFamilyAudit(ROOT), /fresh process/);
});

test('Family CLI fails on unknown options and refuses to overwrite evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-family-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--bad'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop2-family-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const repeated = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(repeated.status, 2); assert.match(repeated.stderr, /EEXIST/);
    assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-family-audit-`));
    rmSync(dir, { recursive: true, force: true });
  }
});
