import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { cursorHost, extractCursorHost, nativeCenter, nativeDoubleTap, nativeKeyStep, nativeMove, nativeViewport,
  readCursorContract, readCursorCorpus, replayMapEntry, runCursorAudit } from '../tools/rop-audit/rop1-cursor-fast-audit.mjs';
import * as core from '../src/game/vm.js';
import * as actions from '../src/game/player-actions.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const TOOL = resolve(ROOT, 'tools/rop-audit/rop1-cursor-fast-audit.mjs');
const source = () => readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
const nativeFixture = { skip: !existsSync(ELF) && 'Original Pack1 ELF unavailable' };
const corpusFixture = { skip: (!existsSync(ELF) || !existsSync(resolve(ROOT, '.analysis/rop1/analysis/records/mf__FILE_M_00.bin'))) && 'Original Pack1 corpus unavailable' };

test('Cursor proof pins26 reviewed spans, dispatch, coordinates, OK byte, literal6/9/40 and199/500ms thresholds', nativeFixture, () => {
  const p = readCursorContract(readFileSync(ELF)); assert.equal(p.reviewed.length, 26);
  for (const at of [0x505c4, 0x50bfc, 0x30cfc, 0x30418, 0x31118, 0x30e3c, 0x3109c, 0x31b3c, 0x3162c, 0x3dc44, 0x3cfe4]) {
    assert.ok(p.reviewed.some(s => s.address === at));
  }
});
test('Changed native bytes refuse reuse, including data outside locally sampled instructions', nativeFixture, () => {
  for (const at of [16, 0x30dd8, 0x31644, 0x3dd38]) {
    const b = Buffer.from(readFileSync(ELF)); b[at] ^= 1; assert.throws(() => readCursorContract(b), /Unreviewed native binary/);
  }
});
test('Native viewport distinguishes DP origin from letterboxed show origin and centers odd image dimensions', () => {
  const v = nativeViewport(249, 206);
  assert.deepEqual(v.origin, { x: 0, y: 97 }); assert.deepEqual(v.camera, { x: 4, y: 0 });
  assert.deepEqual(nativeCenter({ x: 17, y: 29 }, v.camera, v, true), { x: 124, y: 155 });
  const small = nativeViewport(174, 206); assert.deepEqual(small.origin, { x: 33, y: 97 });
  assert.deepEqual(nativeCenter({ x: 0, y: 0 }, small.camera, small, true), { x: 87, y: 155 });
  for (const x of [0, 39, 4097, NaN, 200.1]) assert.throws(() => nativeViewport(x, 206));
});
test('Inside test uses inclusive deadzone limits relaxed only at camera endpoints', () => {
  const v = nativeViewport(350, 410), c = { x: 55, y: 57 }, keep = { x: 95, y: 77 };
  assert.deepEqual(nativeCenter(keep, c, v), keep);
  assert.deepEqual(nativeCenter({ x: 94, y: 77 }, c, v), { x: 175, y: 257 });
  assert.deepEqual(nativeCenter({ x: 95, y: 76 }, c, v), { x: 175, y: 257 });
  const zero = { x: 0, y: 0 }; assert.deepEqual(nativeCenter(zero, zero, v), zero);
  const end = { x: 350, y: 410 }; assert.deepEqual(nativeCenter(end, { x: 110, y: 114 }, v), end);
});
test('Original moves camera by raw delta even when positive cursor is already clamped', () => {
  const v = nativeViewport(275, 206), p = { x: 265, y: 80 }, c = { x: 20, y: 0 };
  const before = JSON.stringify({ p, c, v });
  assert.deepEqual(nativeMove(p, c, v, 6, 0), { cursor: p, camera: { x: 26, y: 0 } });
  assert.equal(JSON.stringify({ p, c, v }), before);
  // Negative scrolling has NO unconditional final cursor clamp in native.
  assert.deepEqual(nativeMove({ x: 4, y: 80 }, c, v, -6, 0), { cursor: { x: -2, y: 80 }, camera: { x: 14, y: 0 } });
});
test('Small/equal-screen images clamp normally; both axes use independent camera limits', () => {
  for (const w of [174, 240]) {
    const v = nativeViewport(w, 206);
    assert.deepEqual(nativeMove({ x: w - 11, y: 195 }, { x: 0, y: 0 }, v, 9, 9),
      { cursor: { x: w - 10, y: 196 }, camera: { x: 0, y: 0 } });
  }
  const v = nativeViewport(350, 410);
  assert.deepEqual(nativeMove({ x: 340, y: 400 }, { x: 20, y: 20 }, v, 6, 9),
    { cursor: { x: 340, y: 400 }, camera: { x: 26, y: 29 } });
});
test('Native step and double-tap oracle distinguish timestamp0,500/501,199/200 and direction changes', () => {
  assert.equal(nativeKeyStep({ timestampPresent: false }), 5);
  for (const elapsed of [0, 199, 499, 500]) assert.equal(nativeKeyStep({ elapsed }), 6);
  assert.equal(nativeKeyStep({ elapsed: 501 }), 9);
  assert.equal(nativeKeyStep({ double: true, elapsed: 1000 }), 40);
  assert.equal(nativeKeyStep({ double: true, visible: false }), 0);
  for (const key of ['left', 'right', 'up', 'down']) {
    assert.equal(nativeDoubleTap(key, key, 199), true); assert.equal(nativeDoubleTap(key, key, 200), false);
    assert.equal(nativeDoubleTap(null, key, 199), false);
  }
  assert.equal(nativeDoubleTap('up', 'down', 100), false);
  assert.throws(() => nativeKeyStep({ elapsed: -1 })); assert.throws(() => nativeDoubleTap('up', 'up', -1));
});
test('Host extraction retains actual helpers and clauses; changed frame/keyup owner fails closed', () => {
  const text = source(), h = extractCursorHost(text); assert.equal(h.movement_calls, 4);
  assert.ok(h.source.includes('function moveSessionCursor(')); assert.ok(h.source.includes('case \'skip\''));
  assert.throws(() => extractCursorHost(text + '\nfunction newFrame(){moveSessionCursor(1,0,false);}'), /caller count changed/);
  assert.throws(() => extractCursorHost(text + '\nfunction newRelease(){cursorHoldState.dir=null;}'), /Hold owner changed/);
  assert.throws(() => extractCursorHost(text.replace("case 'down': {", "case 'not-down': {")), /idle input switch/);
});
test('Host seam does not hardcode current wrong5px: controlled facade observes host decisions without browser', () => {
  const h = extractCursorHost(source()), calls = [];
  const snap = { error: null, wait: null, queue: [], useData: [-1, -1, -1] }, s = { game: {}, snapshot: () => snap };
  const a = { ...actions, movePlayerCursor: (_s, _snap, x, y, opts) => { calls.push({ x, y, fast: opts.fast }); return { snapshot: snap }; } };
  const host = cursorHost(h, s, a);
  assert.equal(host.map({ key: 'ArrowRight' }).action, 'right');
  host.press({ key: 'ArrowRight' }, 1000); host.press({ key: 'ArrowRight' }, 1300); host.press({ key: 'ArrowRight' }, 1501);
  assert.equal(calls.length, 3); assert.equal(calls[0].x, 1);
  assert.equal(host.map({ key: 'ArrowRight', ctrlKey: true }), null);
});
test('Raw71-record proof and one-shot target-C0 replay keep map109 recursive entry and all terminal boundaries visible', corpusFixture, () => {
  const c = readCursorCorpus(ROOT); assert.equal(c.records.length, 71);
  const visits = [];
  class TracedSession extends core.GameSession {
    evaluateAndQueue(map, chunk, id) {
      if (map.id === 109 && id === 0) visits.push({ ...this.game.cursor });
      return super.evaluateAndQueue(map, chunk, id);
    }
  }
  const r = replayMapEntry({ GameSession: TracedSession }, c.context, 109, { x: 17, y: 29 }, true);
  // Approved ROP1-B15 (S05-02): the harness injects the APK centre once (y 155).
  // The re-entry is production Cursor_moveCenter, which omits DPY, so y is 103.
  assert.deepEqual(visits, [{ x: 125, y: 155 }, { x: 125, y: 103 }], 'Production loader now centers each re-entry; the harness injects only once');
  assert.ok(r.beforeC0); assert.notEqual(r.after.reason, 'limit');
  const map1 = replayMapEntry(core, c.context, 1, { x: 17, y: 29 }, true);
  assert.equal(map1.after.reason, 'idle'); assert.equal(map1.after.mapId, 1);
});
// Harness binding for openNativeMenu in cursor sandbox supplied via tests/helpers/host-input-source.js (commit c12e2fab09).
test('Unsealed real audit reports complete counted domains, bounded evidence and derived mismatches, not mandatory persistent bugs', corpusFixture, async () => {
  const r = await runCursorAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.original_records, 71); assert.equal(r.function_chunks, 1017); assert.equal(r.entry_isolation.length, 71);
  assert.equal(r.geometry_domains.filter(g => g.domain === 'staged-corpus-dimensions').length, 15);
  assert.equal(r.groups.movement.comparisons, r.geometry_domains.reduce((n, g) => n + g.comparisons, 0));
  assert.equal(r.comparisons, Object.values(r.groups).reduce((n, g) => n + g.comparisons, 0));
  assert.equal(r.mismatches, Object.values(r.groups).reduce((n, g) => n + g.mismatches, 0));
  for (const group of Object.values(r.groups)) for (const e of group.examples) assert.notDeepEqual(e.expected, e.actual);
  assert.equal(r.key_sequences.length, 28);
  for (const seq of r.key_sequences) for (const row of seq.rows) {
    assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual)
      && JSON.stringify(row.expected_delta) === JSON.stringify(row.actual_delta));
  }
  assert.equal(r.entry_isolation_mismatches, r.entry_isolation.filter(x => !x.equal).length);
  const noRepeat = r.key_sequences.find(k => k.direction === 'right' && k.label === 'held-single-keydown');
  assert.deepEqual(noRepeat.rows.map(r => r.expected.cursor.x), [406, 412, 418, 424, 430, 439]);
  const boundary = r.key_sequences.find(k => k.direction === 'right' && k.label === 'held-repeat-boundary');
  assert.deepEqual(boundary.rows.map(r => r.expected_delta.x), [6, 6, 6, 6, 9]);
  const double = r.key_sequences.find(k => k.direction === 'right' && k.label === 'double-tap-199');
  assert.equal(double.rows.at(-1).expected_delta.x, 40);
  assert.ok(r.not_checked.some(s => s.includes('not original CPU')));
  await assert.rejects(() => runCursorAudit(ROOT, { measureSource: false }), /fresh process/);
});
test('CLI rejects malformed flags before expensive audit and preserves existing evidence', () => {
  for (const args of [['--pack', '1'], ['--root'], ['--root', ROOT, '--root', ROOT], ['--output', '--root']]) {
    const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop1-cursor-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'preserved');
    const r = spawnSync(process.execPath, [TOOL, '--root', join(dir, 'missing'), '--output', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserved');
  } finally {
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.match(dir.split(sep).at(-1), /^rop1-cursor-audit-/);
    rmSync(dir, { recursive: true, force: true });
  }
});
