import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { STATIC_ART_PINS, generatedCalendarCodes, imageBox, inspectMiniArtLoader, lightReachableGraph, nativeCalendarImages,
  nativeExitImage, nativeLightArrows, nativeLightCounterFills, nativeLightImages, nativeLightStep, nativePuzzleImages, nativeRuleImages,
  readStaticContract, runStaticRenderAudit, solvePuzzleStarts, webStaticContent } from '../tools/rop-audit/rop3-static-render-fast-audit.mjs';
import { loadOriginalArt, originalDimensions } from '../tools/rop-audit/rop3-digi-grasp-render-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readStaticContract(readFileSync(ELF)), art = () => loadOriginalArt(ROOT, STATIC_ART_PINS);
const CAL = 'i/MGR_MINI_01', LIGHT = 'i/MGR_MINI_02', PUZZLE = 'i/MGR_MINI_11', RULE = 'i/MGR_MINI_12', GUI = 'i/MGR_GUI', TIMER = 'i/MGR_TIMER';
const lightState = (extra = {}) => ({ variant: 0, mask: 0, attempts: 5, combo: 0, popup: 'play', ...extra });
const painterFor = (paint) => ({ describeRoP3MinigameDraw: () => ({ draws: [] }), paintRoP3Minigame: paint });
const hash = (b) => createHash('sha256').update(b).digest('hex');

test('Static contract resolves true calendar and Light signed GOT tables and original resource banks', fixture, () => {
  const c = contract(); assert.deepEqual(c.monthX, [-23, -11]); assert.equal(c.monthY, -64);
  assert.deepEqual(c.day, [-82, 23, 3, 24]); assert.deepEqual(c.lightX, [-60, -31, 0, 27, -71]);
  assert.deepEqual(c.lightY, [-65, -37, -10, 18, 67]); assert.deepEqual(c.counterColors, [0xb7823a, 0x434343]);
  assert.equal(c.arrowColor, 0x737373); assert.equal(c.units.length, 4); assert.equal(c.stamps.length, 17); assert.equal(c.starts.length, 6);
});

test('Static contract rejects an unreviewed native ELF before reading apparently valid tables', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x797ac] ^= 1;
  assert.throws(() => readStaticContract(bytes), /Unreviewed native binary/);
});

test('Dimension loader distinguishes a one-child MGR group from a raw one-image IMG without guessing', () => {
  const raw = Buffer.alloc(11); raw[0] = 4; raw[1] = 1; raw.writeUInt16LE(2, 2); raw.writeUInt16LE(3, 4);
  const group = Buffer.alloc(raw.length + 8); group.writeUInt32LE(1); group.writeUInt32LE(raw.length, 4); raw.copy(group, 8);
  const pin = (b, grouped = false) => ({ name: 'test', sha256: hash(b), children: 1, grouped });
  assert.deepEqual(originalDimensions(raw, pin(raw)), [{ width: 2, height: 3 }]);
  assert.deepEqual(originalDimensions(group, pin(group, true)), [{ width: 2, height: 3 }]);
  assert.throws(() => originalDimensions(group, pin(group)), /packed format/);
  assert.throws(() => originalDimensions(raw, pin(raw, true)));
  const extra = Buffer.concat([group, Buffer.from([0])]);
  assert.throws(() => originalDimensions(extra, pin(extra, true)), /Grouped art exact EOF/);
  assert.throws(() => originalDimensions(group, { ...pin(group, true), sha256: hash(raw) }), /Unreviewed original art/);
});

test('Six original art records include Rule117x162, Back42x18 and Timer99x14 without claiming pixel equivalence', fixture, () => {
  const a = art(); assert.equal(a.evidence.length, 6);
  assert.deepEqual(a.evidence.find((e) => e.name === RULE).dimensions, [{ width: 117, height: 162 }]);
  for (const child of [5, 28]) assert.deepEqual([a.images[GUI][child].width, a.images[GUI][child].height], [42, 18]);
  assert.deepEqual([a.images[TIMER][1].width, a.images[TIMER][1].height], [99, 14]);
  assert.ok(a.evidence.every((e) => e.png_check.includes('NOT checked')));
});

test('Calendar generation domain has118 unique witnessed codes,13 with a two-digit month', () => {
  const codes = generatedCalendarCodes(); assert.equal(codes.length, 118);
  assert.equal(new Set(codes.map((a) => a.join(','))).size, 118); assert.equal(codes.filter((a) => a[0] === 1).length, 13);
  assert.ok(codes.every((a) => new Set(a).size === 4 && a[2] * 10 + a[3] <= 28));
  assert.deepEqual([...new Set(codes.map(([a, b]) => a * 10 + b))].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);
});

test('Calendar two-digit month draws tens then returns to the common ones-digit branch', fixture, () => {
  const c = contract(), a = art(), months = (answer) => nativeCalendarImages(answer, c, a.images).filter((i) => i.src === CAL && i.child === 1);
  assert.deepEqual(months([0, 1, 2, 3]).map(({ sx, x, y, w, h }) => [sx, x, y, w, h]), [[12, 109, 136, 12, 18]]);
  assert.deepEqual(months([1, 0, 2, 3]).map(({ sx, x }) => [sx, x]), [[12, 97], [0, 109]]);
  assert.deepEqual(months([1, 2, 0, 3]).map(({ sx, x }) => [sx, x]), [[12, 97], [24, 109]]);
});

test('Calendar day offset is one-based and the selected GUI call is last', fixture, () => {
  const c = contract(), a = art();
  for (const [code, xy] of [[[0, 1, 2, 3], [61, 275]], [[1, 2, 0, 3], [84, 203]]]) {
    const out = nativeCalendarImages(code, c, a.images); assert.deepEqual([out.at(-2).x, out.at(-2).y], xy);
    assert.deepEqual(out.at(-1), nativeExitImage(a.images));
  }
});

test('Rule anchor0x12 centers odd-width art while GUI0x24 anchors Back to the lower right', fixture, () => {
  const a = art(), out = nativeRuleImages(a.images);
  assert.deepEqual(out.map(({ src, child, x, y }) => [src, child, x, y]), [[RULE, 0, 62, 119], [GUI, 5, 198, 382]]);
  assert.deepEqual(nativeExitImage(a.images, true), { ...out[1], child: 28 });
  assert.throws(() => nativeExitImage(a.images, 1));
});

test('Puzzle draws Back first followed by eight grid tiles, skips99 and adds no synthetic panel', fixture, () => {
  const a = art(), board = [99, 0, 1, 2, 3, 4, 5, 6, 7], out = nativePuzzleImages(board, a.images);
  assert.equal(out.length, 9); assert.deepEqual(out[0], nativeExitImage(a.images));
  assert.deepEqual(out.slice(1).map(({ child, x, y }) => [child, x, y]), [
    [0, 97, 119], [1, 142, 119], [2, 52, 164], [3, 97, 164], [4, 142, 164], [5, 52, 209], [6, 97, 209], [7, 142, 209],
  ]);
  assert.ok(out.slice(1).every((i) => i.src === PUZZLE && i.w === 45 && i.h === 45));
});

test('Light child0 uses top-center anchor and all16 bulbs use the true separate X/Y tables', fixture, () => {
  const c = contract(), a = art(), out = nativeLightImages(lightState({ mask: 65535 }), c, a.images);
  assert.deepEqual(out[0], { src: LIGHT, child: 0, sx: 0, sy: 0, w: 120, h: 124, x: 60, y: 129 });
  const bulbs = out.filter((i) => i.src === LIGHT && i.child === 1); assert.equal(bulbs.length, 16);
  assert.deepEqual(bulbs.map((i) => [i.x, i.y]), [135, 163, 190, 218].flatMap((y) => [60, 89, 120, 147].map((x) => [x, y])));
});

test('Light previews select all96 three-pixel children from the actual six stamp indices for each variant', fixture, () => {
  const c = contract(), a = art();
  for (let variant = 0; variant < 4; variant += 1) {
    const out = nativeLightImages(lightState({ variant }), c, a.images).filter((i) => i.src === LIGHT && i.child >= 2);
    assert.equal(out.length, 96);
    for (const [i, p] of out.entries()) {
      const unit = Math.floor(i / 16), bit = i % 16;
      assert.deepEqual([p.child, p.x, p.y, p.w, p.h], [2 + c.stamps[c.units[variant][unit]][bit], 56 + 23 * unit + 4 * (bit % 4), 270 + 4 * Math.floor(bit / 4), 3, 3]);
    }
  }
});

test('Light counter divides99px strip by11, retains leading zero and colors five inner bars for0..5 attempts', fixture, () => {
  const c = contract(), a = art();
  for (let attempts = 0; attempts <= 5; attempts += 1) {
    const digits = nativeLightImages(lightState({ attempts }), c, a.images).filter((i) => i.src === TIMER);
    assert.deepEqual(digits.map(({ sx, sy, w, h, x, y }) => [sx, sy, w, h, x, y]), [[0, 0, 9, 14, 38, 95], [attempts * 9, 0, 9, 14, 47, 95]]);
    const bars = nativeLightCounterFills(attempts, c); assert.equal(bars.length, 5);
    assert.equal(bars.filter((b) => b.color === '#b7823a').length, attempts);
    assert.deepEqual(bars.map(({ x, y, w, h }) => [x, y, w, h]), [38, 50, 62, 74, 86].map((x) => [x, 112, 11, 2]));
  }
});

test('Light four arrows have26 original row fills and translate23px for every combo selection', fixture, () => {
  const c = contract(), first = nativeLightArrows(0, c); assert.equal(first.length, 26);
  assert.deepEqual(first.slice(0, 7).map(({ x, y, w }) => [x, y, w]), [[52, 274, 1], [51, 275, 2], [50, 276, 3], [49, 277, 4], [50, 278, 3], [51, 279, 2], [52, 280, 1]]);
  assert.deepEqual(first.slice(7, 14).map((p) => p.x), Array(7).fill(74));
  assert.deepEqual(first.slice(14, 20).map((p) => p.w), [11, 9, 7, 5, 3, 1]);
  assert.deepEqual(first.slice(20).map((p) => p.w), [1, 3, 5, 7, 9, 11]);
  assert.deepEqual([first[14].x, first[14].y, first[20].x, first[20].y], [58, 259, 63, 290]);
  assert.ok(first.every((p, i) => p.h === 1 && p.color === (i < 14 ? '#ffffff' : '#737373')));
  for (let combo = 0; combo < 6; combo += 1) assert.deepEqual(nativeLightArrows(combo, c), first.map((p) => ({ ...p, x: p.x + combo * 23 })));
});

test('Light BFS closes all reachable key edges, preserves parents and yields ordinary success and failure routes', fixture, () => {
  const c = contract(), graphs = [0, 1, 2, 3].map((v) => lightReachableGraph(c, v));
  assert.deepEqual(graphs.map((g) => [g.nodes.length, g.edges]), [[663, 1422], [407, 918], [658, 1422], [655, 1404]]);
  for (const g of graphs) {
    const seen = new Set(g.nodes.map((n) => JSON.stringify(n.state))); assert.equal(seen.size, g.nodes.length);
    for (const n of g.nodes) {
      if (n.parent !== -1) assert.deepEqual(nativeLightStep(g.nodes[n.parent].state, n.key, c), n.state);
      if (n.state.popup === 'play') for (const key of [-3, -4, -5]) assert.ok(seen.has(JSON.stringify(nativeLightStep(n.state, key, c))));
    }
    for (const [outcome, keys] of Object.entries(g.routes)) {
      let s = g.nodes[0].state; for (const key of keys) s = nativeLightStep(s, key, c); assert.equal(s.popup, outcome);
    }
  }
  const stamp = c.stamps[c.units[0][0]].reduce((n, b, i) => n | b << i, 0);
  const initial = Object.freeze(lightState({ attempts: 1, mask: 65535 ^ stamp }));
  const won = nativeLightStep(initial, -5, c); assert.equal(won.attempts, 0); assert.equal(won.popup, 'success'); assert.equal(initial.attempts, 1);
});

test('All six original puzzle starts solve with legal numeric keys and do not mutate input boards', fixture, () => {
  const c = contract(), starts = c.starts.map((a) => Object.freeze([...a])), routes = solvePuzzleStarts(starts);
  assert.deepEqual(routes.map((r) => r.length), [24, 20, 26, 20, 24, 24]);
  for (const [n, route] of routes.entries()) {
    const board = [...starts[n]];
    for (const key of route) {
      assert.match(key, /^[1-9]$/); const i = Number(key) - 1, blank = board.indexOf(99);
      assert.ok(Math.abs(i - blank) === 3 || (Math.abs(i - blank) === 1 && Math.floor(i / 3) === Math.floor(blank / 3)));
      [board[i], board[blank]] = [board[blank], board[i]];
    }
    assert.deepEqual(board, [0, 1, 2, 3, 4, 5, 6, 7, 99]); assert.deepEqual(starts[n], c.starts[n]);
  }
  assert.deepEqual(solvePuzzleStarts([[0, 1, 2, 3, 4, 5, 6, 7, 99]]), [[]]);
});

test('Static oracles reject malformed states and clips rather than silently normalize out-of-domain inputs', fixture, () => {
  const c = contract(), a = art();
  assert.throws(() => nativeCalendarImages([2, 1, 0, 3], c, a.images), /calendar answer/);
  assert.throws(() => nativePuzzleImages(Array(9).fill(0), a.images), /puzzle permutation/);
  assert.throws(() => solvePuzzleStarts([[0, 1]]), /puzzle permutation/);
  for (const extra of [{ variant: 4 }, { mask: -1 }, { mask: 65536 }, { combo: 6 }, { attempts: 6 }, { popup: 'unknown' }]) {
    assert.throws(() => nativeLightImages(lightState(extra), c, a.images), /Light domain/);
  }
  assert.throws(() => nativeLightStep(lightState(), 53, c), /LEFT\/RIGHT\/OK/);
  assert.throws(() => nativeLightStep(lightState({ popup: 'success' }), -5, c));
  assert.throws(() => nativeLightCounterFills(-1, c), /attempt range/); assert.throws(() => nativeLightArrows(6, c), /combo range/);
  assert.throws(() => imageBox(a.images, CAL, 1, 0, 0, 9, [119, 0, 12, 18]));
});

test('Painter projection can match corrected native images and fills without requiring existing game defects', fixture, () => {
  const c = contract(), a = art(), s = lightState({ mask: 33, attempts: 3, combo: 2 });
  const expected = nativeLightImages(s, c, a.images), fills = [...nativeLightCounterFills(s.attempts, c), ...nativeLightArrows(s.combo, c)];
  const painter = painterFor((ctx) => {
    for (const p of expected) ctx.drawImage(a.images[p.src][p.child], p.sx, p.sy, p.w, p.h, p.x, p.y, p.w, p.h);
    for (const p of fills) { ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.w, p.h); }
  });
  assert.deepEqual(webStaticContent(painter, s, a), { images: expected, fills, other: [] });
});

test('Painter projection fails closed for unreviewed image/fill alpha, blending, scale, filter or state balance', fixture, () => {
  const a = art(), im = a.images[CAL][0], project = (paint) => webStaticContent(painterFor(paint), {}, a);
  for (const draw of [(ctx) => ctx.drawImage(im, 0, 0), (ctx) => ctx.fillRect(0, 0, 1, 1)]) {
    assert.throws(() => project((ctx) => { ctx.globalAlpha = 0.5; draw(ctx); }));
    assert.throws(() => project((ctx) => { ctx.globalCompositeOperation = 'lighter'; draw(ctx); }));
  }
  assert.throws(() => project((ctx) => ctx.drawImage({ ...im }, 0, 0)), /Selected original art/);
  assert.throws(() => project((ctx) => ctx.drawImage(im, 0, 0, 1, 1, 0, 0, 2, 2)), /unscaled clips/);
  assert.throws(() => project((ctx) => { ctx.filter = 'brightness(50%)'; }), /pixel filter/);
  assert.throws(() => project((ctx) => ctx.save()));
});

test('Asset loader inspector records changed GUI loading without pinning its present absence', () => {
  const source = 'async function ensureRoP3MiniArt(){await loadRecord("i/MGR_TIMER");}';
  const before = inspectMiniArtLoader(source), after = inspectMiniArtLoader(source.replace('}', 'await loadRecord("i/MGR_GUI");}'));
  assert.deepEqual(before.literal_records, [TIMER]); assert.deepEqual(after.literal_records, [TIMER, GUI]);
  assert.notEqual(before.sha256, after.sha256); assert.match(after.scope, /not executed/);
  assert.throws(() => inspectMiniArtLoader('function renamed(){}'));
});

test('Static audit covers declared finite domains and actual host routes but never certifies unsealed or whole-game parity', fixture, async () => {
  const r = await runStaticRenderAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.deepEqual(r.checks.slice(0, 16).map((c) => c.cases), [17, 118, 118, 6, 1, 550, 362880, 362880, 4, 2383, 2383, 4, 24, 24, 24, 5166]);
  const frames = r.host_traces.reduce((n, t) => n + t.frames.length, 0); assert.equal(frames, 209); assert.equal(r.host_traces.length, 18);
  assert.deepEqual(r.checks.slice(16).map((c) => c.cases), [frames, frames]); assert.equal(r.cases, 736582 + frames * 2);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.script_sites.chunks, 3774); assert.equal(r.script_sites.sites.length, 9); assert.equal(Object.keys(r.host_sha256).length, 12); // includes text/env seams and both real v6 delivery helpers
  assert.equal(r.original_art.length, 6); assert.equal(r.reachability.calendar_codes, 118); assert.match(r.not_checked.join(' '), /unreachable parity class/);
  // No assertion freezes a current game mismatch count, omitted graphic or wrong coordinate.
  await assert.rejects(runStaticRenderAudit(ROOT), /fresh process/);
});

test('Static CLI rejects unknown flags and never overwrites an existing result file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-static-render-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-static-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-static-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
