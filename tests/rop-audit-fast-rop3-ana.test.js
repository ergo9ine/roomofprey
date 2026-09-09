import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { ANA_ART_PIN, dialRoute, inspectAnaMount, nativeAnaAnswer, nativeAnaContent, nativeAnaKey, nativeAnaVerdict, rawStream, reachableAnaStates,
  readAnaContract, runAnaAudit, webAnaContent } from '../tools/rop-audit/rop3-ana-fast-audit.mjs';
import { loadOriginalArt } from '../tools/rop-audit/rop3-digi-grasp-render-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readAnaContract(readFileSync(ELF)), art = () => loadOriginalArt(ROOT, [ANA_ART_PIN]);
const state = (extra = {}) => ({ slot: 0, code: [0, 1, 2, 3], cursor: 0, armed: 0, cells: Array(10).fill(0), count: 0, popup: 'play', ...extra });

test('Ana contract follows original GOT tables, skips Y padding and derives logical400px DPY45', fixture, () => {
  const c = contract(); assert.deepEqual(c.x, [-38, 14]); assert.deepEqual(c.selX, [-72, 64, -28]);
  assert.deepEqual(c.y, [49, 79, 109, 139, 168, 203]); assert.equal(c.display.dpy, 45); assert.equal(c.cursorBias, 4);
  assert.deepEqual(c.codes, { 13: [2, 4, 6, 9], 14: [7, 6, 2, 5], 15: [2, 5, 4, 7] });
});

test('Ana contract rejects changed native bytes before using an apparent coordinate table', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x79fec] ^= 1;
  assert.throws(() => readAnaContract(bytes), /Unreviewed native binary/);
});

test('Ana mark and cursor original children have reviewed29x24 and16x12 dimensions', fixture, () => {
  const a = art(); assert.deepEqual(a.evidence[0].dimensions, [{ width: 29, height: 24 }, { width: 16, height: 12 }]);
  assert.match(a.evidence[0].png_check, /NOT checked/);
});

test('Original fourth digit rejects equality with the first or second digit, not merely the third', () => {
  const r = rawStream([0, 0, 0, 3]); assert.deepEqual(nativeAnaAnswer(r.rng), [0, 1, 2, 3]); assert.equal(r.calls(), 4);
  const second = rawStream([0, 0, 1, 4]); assert.deepEqual(nativeAnaAnswer(second.rng), [0, 1, 2, 4]); assert.equal(second.calls(), 4);
});

test('Original rejection rescans earlier digits after later collisions and keeps inclusive reroll bounds', () => {
  const values = [0, 1, 2, 1, 0, 3], ranges = []; let at = 0;
  const out = nativeAnaAnswer((lo, hi) => { ranges.push([lo, hi]); return values[at++]; });
  assert.deepEqual(out, [0, 1, 2, 3]); assert.equal(at, 6);
  assert.deepEqual(ranges, [[0, 1], [1, 9], [0, 8], [0, 8], [0, 8], [0, 8]]);
});

test('Original month branch and all forced third-digit arms preserve four distinct digits', () => {
  for (const [raw, answer] of [
    [[0, 0, 3], [0, 1, 2, 3]], [[0, 1, 3], [0, 2, 1, 3]],
    [[1, 0, 3], [1, 0, 2, 3]], [[1, 1, 3], [1, 2, 0, 3]], [[1, 2, 3], [1, 2, 0, 3]],
  ]) assert.deepEqual(nativeAnaAnswer(rawStream(raw).rng), answer);
  assert.throws(() => nativeAnaAnswer(() => 99), /inclusive bounds/);
  assert.throws(() => nativeAnaAnswer((lo) => lo), /budget exhausted/);
  assert.throws(() => rawStream([-1]), /Nonnegative/);
});

test('Ana arrows and numeric aliases share column-major movement, clamps and submit-row arming', () => {
  for (let cursor = 0; cursor < 10; cursor += 1) for (const [key, alias] of [[-1, 50], [-2, 56], [-3, 52], [-4, 54], [-5, 53]]) {
    assert.deepEqual(nativeAnaKey(state({ cursor }), key), nativeAnaKey(state({ cursor }), alias));
  }
  assert.equal(nativeAnaKey(state(), -1).cursor, 0);
  assert.equal(nativeAnaKey(state({ cursor: 9 }), -4).cursor, 9);
  const armed = nativeAnaKey(state({ cursor: 4 }), -2); assert.equal(armed.armed, 1); assert.equal(armed.cursor, 4);
  const up = nativeAnaKey(armed, -1); assert.equal(up.armed, 0); assert.equal(up.cursor, 4);
  assert.equal(nativeAnaKey(armed, -4).cursor, 9);
  assert.deepEqual(nativeAnaKey(state(), -16), state());
});

test('Four selections block a fifth but an existing selection can still be cleared', () => {
  const s = state({ cells: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0], count: 4, cursor: 4 });
  assert.deepEqual(nativeAnaKey(s, -5), s);
  const off = nativeAnaKey({ ...s, cursor: 3 }, -5); assert.equal(off.count, 3); assert.equal(off.cells[3], 0);
  assert.equal(s.count, 4); assert.equal(s.cells[3], 1);
});

test('Equal-code verdict checks membership: duplicate answer can win with three cells, isolating generator responsibility', () => {
  const cells = [1, 1, 0, 0, 0, 0, 0, 0, 0, 1];
  assert.equal(nativeAnaVerdict([0, 1, 2, 3], cells), false);
  assert.equal(nativeAnaVerdict([0, 1, 2, 0], cells), true);
  assert.equal(nativeAnaKey(state({ cursor: 4, armed: 1, cells, count: 3 }), -5).popup, 'failure');
  assert.throws(() => nativeAnaVerdict([10, 1, 2, 3], cells), /verdict domain/);
});

test('Reachability closes exactly on386 legal masks times12 cursor/armed states, without submitting to leave play', () => {
  const states = reachableAnaStates([0, 1, 2, 3]); assert.equal(states.length, 4632);
  assert.equal(new Set(states.map((s) => s.cells.join(''))).size, 386);
  assert.ok(states.every((s) => s.count <= 4 && s.popup === 'play' && (!s.armed || s.cursor % 5 === 4)));
});

test('Native marks use mark X but cursor uses its separate X table and DPY plus true Y', fixture, () => {
  const c = contract(), a = art();
  const s = state({ cells: [1, 0, 0, 0, 0, 0, 0, 0, 0, 1], count: 2 });
  const out = nativeAnaContent(s, c, a.images);
  assert.deepEqual(out.marks, [{ child: 0, x: 82, y: 94, width: 29, height: 24 }, { child: 0, x: 134, y: 213, width: 29, height: 24 }]);
  assert.deepEqual(out.cursor, { child: 1, x: 48, y: 98, width: 16, height: 12 });
  assert.deepEqual(nativeAnaContent({ ...s, cursor: 9 }, c, a.images).cursor, { child: 1, x: 184, y: 217, width: 16, height: 12 });
  assert.deepEqual(nativeAnaContent({ ...s, cursor: 4, armed: 1 }, c, a.images).cursor, { child: 1, x: 92, y: 252, width: 16, height: 12 });
});

test('Oracle rejects count/cell inconsistencies and impossible armed rows instead of validating synthetic garbage', fixture, () => {
  for (const extra of [{ slot: 1 }, { count: 1 }, { cursor: 10 }, { armed: 1 }, { cells: Array(10).fill(1), count: 10 }, { cells: Array(10).fill(2), count: 20 }]) {
    assert.throws(() => nativeAnaKey(state(extra), -1), /reachable Ana state/);
  }
  assert.throws(() => nativeAnaKey(state(), NaN), /Ana play key/);
  const s = Object.freeze(state({ cells: Object.freeze(Array(10).fill(0)) }));
  assert.equal(nativeAnaContent(s, contract(), art().images).marks.length, 0);
});

test('Actual mount inspector fails if origin propagation changes or mount is missing', () => {
  // 2026-10-01 parity port: the native inputs ride on the create ctx and the
  // painter env is the room-image call (move-back-means: env:{backImgIdx}).
  const source = 'function mountRoP3Minigame(){createCtx.backImgIdx=0;createCtx.dpy=45;createCtx.showY=45;createCtx.touch=1;rop3Mini={env:rop3MiniRoomEnv()};}';
  assert.deepEqual(inspectAnaMount(source).environment_keys, ['backImgIdx', 'dpy', 'showY', 'touch']);
  assert.throws(() => inspectAnaMount(source.replace('createCtx.dpy=45;', '')), /environment changed/);
  assert.throws(() => inspectAnaMount('function renamed(){}'), /mount declaration/);
});

test('Painter projection can match native geometry without hardcoding known game defects', fixture, () => {
  const a = art(), c = contract(), s = state(), expected = nativeAnaContent(s, c, a.images);
  const painter = {
    describeRoP3MinigameDraw: () => ({ draws: [] }),
    paintRoP3Minigame: (ctx) => { for (const p of [...expected.marks, expected.cursor]) ctx.drawImage(a.images[ANA_ART_PIN.name][p.child], p.x, p.y); },
  };
  assert.deepEqual(webAnaContent(painter, s, a), expected);
});

test('Automatic short routes reach a result through ordinary movement and one confirmation per selected cell', () => {
  const codes = [[0, 1, 2, 3], [2, 4, 6, 9], [7, 6, 2, 5], [2, 5, 4, 7]];
  const map = { ArrowUp: -1, ArrowDown: -2, ArrowLeft: -3, ArrowRight: -4, Enter: -5 };
  for (const code of codes) {
    let s = state({ code }); for (const key of dialRoute(code)) if (key) s = nativeAnaKey(s, map[key]);
    assert.equal(s.popup, 'success'); assert.equal(s.count, 4);
  }
});

test('Ana audit checks declared finite domains, native-record sites and live host without certifying unsealed parity', fixture, async () => {
  const r = await runAnaAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.deepEqual(r.checks.slice(0, 8).map((c) => c.cases), [4, 11, 5400, 5095200, 18528, 12, 1945440, 1]);
  const frames = r.host_traces.reduce((n, t) => n + t.frames.length, 0);
  assert.deepEqual(r.checks.slice(8).map((c) => c.cases), [frames, frames]); assert.equal(r.cases, 7064596 + 2 * frames);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0)); assert.equal(r.host_traces.length, 4);
  assert.equal(r.script_sites.chunks, 3774); assert.equal(r.script_sites.sites.length, 6); assert.equal(Object.keys(r.host_sha256).length, 12); // + rop3MiniTextFn / rop3MiniRoomEnv
  assert.equal(r.diagnostics.excluded_selection_masks_over_four, 638);
  // Deliberately do not pin current game mismatch counts or a bad generated code.
  await assert.rejects(runAnaAudit(ROOT), /fresh process/);
});

test('Ana CLI rejects unknown switches and preserves an existing result file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-ana-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-ana-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-ana-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
