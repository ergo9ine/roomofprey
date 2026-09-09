import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { DIGI_ART_PIN, nativeDigiContent, nativeDigiEchoFrame, nativeDigiEchoKey, readDigiRenderContract, runDigiRenderAudit, webDigiContent } from '../tools/rop-audit/rop3-digi-render-fast-audit.mjs';
import { loadOriginalArt } from '../tools/rop-audit/rop3-digi-grasp-render-fast-audit.mjs';
import { nativeDigiCreate, nativeDigiStart, readDigiGraspContract } from '../tools/rop-audit/rop3-digi-grasp-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readDigiRenderContract(readFileSync(ELF));
const rulesContract = () => readDigiGraspContract(readFileSync(ELF));
const art = () => loadOriginalArt(ROOT, [DIGI_ART_PIN]);
const state = (extras = {}) => ({ slot: 4, round: 0, len: 3, cmd: [0, 1, 2], input: [], pos: 0,
  phase: 0, tick: 0, playIdx: 0, last: -9999, echoCounter: -1, popup: 'play', ...extras });
const content = (s) => nativeDigiContent(s, contract(), art().images);

test('Digi render contract reads original signed XY tables including the separate upper indicator row', fixture, () => {
  const c = contract(); assert.deepEqual(c.x, [-61, -20, 20, -40]); assert.deepEqual(c.y, [-78, -39, 1, 39, -91]);
  assert.deepEqual(c.inset, [10, 11]); assert.equal(c.size, 19); assert.equal(c.litColor, 0xfff5b0);
  assert.equal(c.darkColor, 0); assert.equal(c.cellMode, 4); assert.equal(c.indicatorMode, 2);
});

test('Digi rendering fails closed on an unreviewed native instruction byte', fixture, () => {
  const changed = Buffer.from(readFileSync(ELF)); changed[0x7c67c] ^= 1;
  assert.throws(() => readDigiRenderContract(changed), /Unreviewed native binary/);
});

test('Shared original-art loader checks Digi grouped EOF/hash and PNG dimensions with no pixel claim', fixture, () => {
  const a = art(); assert.deepEqual(a.evidence[0].dimensions, [{ width: 40, height: 43 }, { width: 76, height: 12 }]);
  assert.match(a.evidence[0].png_check, /NOT checked/);
  assert.throws(() => loadOriginalArt(ROOT, [{ ...DIGI_ART_PIN, sha256: '0'.repeat(64) }]), /Unreviewed original art/);
});

test('Phase0 lights all12 insets pale yellow, then draws12 cell faces; phase1 has black insets and no faces', fixture, () => {
  const a = content(state()), b = content(state({ phase: 1 }));
  assert.equal(a.fills.length, 12); assert.equal(a.cells.length, 12); assert.equal(a.indicator.length, 0);
  assert.deepEqual(a.fills[0], { x: 69, y: 133, w: 19, h: 19, color: '#fff5b0' });
  assert.deepEqual(a.fills[11], { x: 150, y: 250, w: 19, h: 19, color: '#fff5b0' });
  assert.deepEqual(a.order, [...Array(12).fill('fill'), ...Array(12).fill('cell')]);
  assert.ok(b.fills.every((f) => f.color === '#000000')); assert.equal(b.cells.length, 0);
  assert.deepEqual(b.fills.map(({ color: _c, ...v }) => v), a.fills.map(({ color: _c, ...v }) => v));
});

test('Phase2 uses precisely one selected command cell for all12 digits and each playback position', fixture, () => {
  const c = contract(), a = art();
  for (let rotation = 0; rotation < 12; rotation += 1) for (let playIdx = 0; playIdx < 3; playIdx += 1) {
    const s = state({ phase: 2, playIdx, cmd: [rotation, (rotation + 1) % 12, (rotation + 2) % 12] });
    const out = nativeDigiContent(s, c, a.images), d = s.cmd[playIdx];
    assert.equal(out.fills.length, 1); assert.equal(out.cells.length, 1);
    assert.equal(out.cells[0].x, 120 + c.x[d % 3]); assert.equal(out.cells[0].y, 200 + c.y[Math.floor(d / 3)]);
    assert.equal(out.fills[0].x, out.cells[0].x + 10); assert.equal(out.fills[0].y, out.cells[0].y + 11);
    assert.deepEqual(out.effectModes, { cell: [4], indicator: [] });
  }
});

test('Untyped input phase draws only the76x12 indicator at80,109, not the digit row at80,161', fixture, () => {
  const out = content(state({ phase: 3 })); assert.deepEqual(out.fills, []); assert.deepEqual(out.cells, []);
  assert.deepEqual(out.indicator, [{ child: 1, x: 80, y: 109, width: 76, height: 12 }]);
  assert.deepEqual(out.effectModes, { cell: [], indicator: [2] });
});

test('An accepted key blanks echo for one frame; subsequent frame draws only the latest cell behind/after the indicator', fixture, () => {
  const s = state({ phase: 3 }), pressed = nativeDigiEchoKey(s, '5'.charCodeAt(0));
  assert.equal(s.pos, 0); assert.equal(pressed.last, 4); assert.equal(pressed.echoCounter, -1);
  assert.equal(content(pressed).fills.length, 0); assert.equal(content(pressed).cells.length, 0);
  const next = nativeDigiEchoFrame(pressed, () => 0, rulesContract()), shown = content(next);
  assert.equal(next.echoCounter, 0); assert.deepEqual(shown.order, ['fill', 'indicator', 'cell']);
  assert.deepEqual(shown.cells, [{ child: 0, x: 100, y: 161, width: 40, height: 43 }]);
  assert.deepEqual(shown.fills, [{ x: 110, y: 172, w: 19, h: 19, color: '#fff5b0' }]);
});

test('Counter0..99 never hides the echoed digit and99 wraps to0 without a blank frame', fixture, () => {
  const c = contract(), a = art(), base = state({ phase: 3, pos: 1, input: [11], last: 11, echoCounter: 0 });
  const first = nativeDigiContent(base, c, a.images);
  for (let echoCounter = 0; echoCounter < 100; echoCounter += 1) assert.deepEqual(nativeDigiContent({ ...base, echoCounter }, c, a.images), first);
  const next = nativeDigiEchoFrame({ ...base, echoCounter: 99 }, () => 0, rulesContract());
  assert.equal(next.echoCounter, 0); assert.deepEqual(nativeDigiContent(next, c, a.images), first);
});

test('Ignored keys preserve feedback and a second key replaces, rather than accumulates, the cell echo', fixture, () => {
  const base = state({ phase: 3, pos: 1, input: [4], last: 4, echoCounter: 12 });
  assert.deepEqual(nativeDigiEchoKey(base, -5), base);
  const next = nativeDigiEchoKey(base, 35); assert.equal(next.last, 11); assert.equal(next.echoCounter, -1);
  const out = content(nativeDigiEchoFrame(next, () => 0, rulesContract()));
  assert.equal(out.cells.length, 1); assert.equal(out.cells[0].x, 140); assert.equal(out.cells[0].y, 239);
});

test('Original display ignores older typed digits and stale untyped backing bytes', fixture, () => {
  const a = state({ slot: 5, len: 5, cmd: [0, 1, 2, 3, 4], phase: 3, pos: 3, input: [0, 1, 2], last: 2, echoCounter: 20 });
  assert.deepEqual(content(a), content({ ...a, input: [11, 11, 2, 10, 7] }));
});

test('The final accepted digit is blank before its verdict; next-round state resets echo counter', fixture, () => {
  const c = rulesContract(); let roll = 0;
  const full = state({ phase: 3, pos: 3, input: [0, 1, 2], last: 2 });
  assert.deepEqual(content(full).cells, []);
  const next = nativeDigiEchoFrame(full, () => roll++ % 12, c);
  assert.equal(next.round, 1); assert.equal(next.echoCounter, -1); assert.equal(next.last, -9999); assert.equal(next.tick, 1);
});

test('The last playback frame updates to input without incrementing its echo counter yet', fixture, () => {
  const c = rulesContract(), s = state({ phase: 2, tick: 4, playIdx: 2 });
  const next = nativeDigiEchoFrame(s, () => 0, c); assert.equal(next.phase, 3); assert.equal(next.echoCounter, -1);
  assert.equal(nativeDigiEchoFrame(next, () => 0, c).echoCounter, 0);
});

test('Content projection supports integer origins without mutating source state', fixture, () => {
  const s = Object.freeze(state({ phase: 2, cmd: Object.freeze([0, 1, 2]), input: Object.freeze([]) }));
  const c = contract(), a = art(), out = nativeDigiContent(s, c, a.images, { ox: 100, oy: 180 });
  assert.equal(out.cells[0].x, 39); assert.equal(out.cells[0].y, 102);
  assert.throws(() => nativeDigiContent(s, c, a.images, { ox: 0.5, oy: 0 }), /Integer origin/);
});

test('Render reference rejects unreachable echoes, bad playback indexes, duplicate commands and unknown phases', fixture, () => {
  const c = contract(), a = art();
  for (const extra of [{ slot: 6 }, { phase: 4 }, { cmd: [0, 0, 1] }, { echoCounter: 100 }, { phase: 2, playIdx: 3 },
    { phase: 3, pos: 1, input: [0], last: 1 }, { phase: 3, pos: 3, input: [0, 1, 2], last: 2, echoCounter: 0 }, { pos: 1, input: [0], last: 0 }]) {
    assert.throws(() => nativeDigiContent(state(extra), c, a.images), /Reviewed Digi rendering/);
  }
  assert.deepEqual(nativeDigiContent(nativeDigiCreate(4, rulesContract()), c, a.images).order, []);
  let roll = 0; const fresh = nativeDigiStart(nativeDigiCreate(4, rulesContract()), () => roll++ % 12, rulesContract());
  assert.equal(content({ ...fresh, echoCounter: -1 }).cells.length, 12);
});

test('Painter projection accepts a geometry-correct alternative, keeping mode arguments as a separate diagnostic', fixture, () => {
  const a = art(), s = state({ phase: 3, pos: 1, input: [5], last: 5, echoCounter: 0 }), expected = content(s);
  const stub = {
    describeRoP3MinigameDraw: () => ({ draws: [] }),
    paintRoP3Minigame(ctx) {
      for (const f of expected.fills) { ctx.fillStyle = f.color; ctx.fillRect(f.x, f.y, f.w, f.h); }
      for (const i of [...expected.indicator, ...expected.cells]) ctx.drawImage(a.images[DIGI_ART_PIN.name][i.child], i.x, i.y);
    },
  };
  const actual = webDigiContent(stub, s, a);
  assert.deepEqual({ ...actual, effectModes: expected.effectModes }, expected);
  assert.deepEqual(actual.effectModes, { cell: [0], indicator: [0] });
  stub.paintRoP3Minigame = (ctx) => { ctx.globalCompositeOperation = 'screen'; ctx.drawImage(a.images[DIGI_ART_PIN.name][0], 0, 0); };
  assert.throws(() => webDigiContent(stub, s, a), /compositing requires review/);
});

test('Fast rendering audit covers finite components and24 actual-host sequences but cannot certify unsealed results', fixture, async () => {
  const r = await runDigiRenderAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.deepEqual(r.checks.map((c) => c.cases), [2, 48, 1800, 29766, 3336]); assert.equal(r.cases, 34952);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0)); assert.equal(r.effect_mode_diagnostic.cases, r.cases);
  assert.equal(r.host_traces.length, 2); assert.equal(r.host_traces[0].frames.length, 15); assert.equal(Object.keys(r.host_sha256).length, 12); // includes text/env seams and both real v6 delivery helpers
  assert.ok(r.not_checked.some((s) => s.includes('EXCLUDED from mismatch totals')));
  // No known web bug is required to remain unfixed for this test to pass.
  await assert.rejects(runDigiRenderAudit(ROOT), /fresh process/);
});

test('Digi rendering CLI rejects unknown arguments and never overwrites previous evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-digi-render-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-digi-render-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-digi-render-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
