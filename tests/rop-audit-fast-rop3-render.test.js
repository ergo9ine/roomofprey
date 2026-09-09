import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { ART_PINS, nativeGraspContent, originalDimensions, packedDimensions, readRenderContract, runRenderAudit } from '../tools/rop-audit/rop3-digi-grasp-render-fast-audit.mjs';
import { createRop3MiniHost, extractGaugeHost } from '../tools/rop-audit/rop3-gauge-clock-fast-audit.mjs';
import * as rules from '../src/game/rop3/minigames/index.js';
import * as painter from '../src/render/rop3/minigame.js';
import * as artContract from '../src/game/rop3/minigames/contract.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readRenderContract(readFileSync(ELF));
const original = (pin) => readFileSync(resolve(ROOT, '.analysis/rop3/analysis/records', pin.file));
const art = () => Object.fromEntries(ART_PINS.map((pin) => [pin.name, originalDimensions(original(pin), pin).map((dim, child) => ({ ...dim, record: pin.name, name: pin.name, child }))]));
const state = (extras = {}) => ({ slot: 10, tiles: Array.from({ length: 16 }, (_, i) => i), cursor: 0, held: -1, swapStage: 0, ...extras });

test('Render contract decodes original mapping, backing and cursor colors, and signed HSB deltas', fixture, () => {
  const c = contract();
  assert.deepEqual(c.mapping, [0, 1, 2, 1, 3, 4, 2, 5, 6, 7, 3, 8, 9, 6, 10, 11]);
  assert.equal(c.backingSize, 131); assert.equal(c.backingColor, 0x2a2924);
  assert.deepEqual(c.cursorColors, [0xdcdcd8, 0x42403b]);
  assert.equal(c.headerChild, 28); assert.equal(c.heldBrightness, -35); assert.equal(c.cursorBrightness, -15);
});

test('Render reference rejects changed original code before trusting primitive constants', fixture, () => {
  const changed = Buffer.from(readFileSync(ELF)); changed[0x79098] ^= 1;
  assert.throws(() => readRenderContract(changed), /Unreviewed native binary/);
});

test('All29 Grasp children and the Digi panel are measured from pinned original records', fixture, () => {
  const images = art(), grasp = images['i/MGR_MINI_10'], panel = images['i/IMG_MINI_B_04'];
  assert.equal(grasp.length, 29);
  assert.deepEqual(grasp.map((i) => [i.width, i.height]), [
    ...Array.from({ length: 12 }, () => [28, 28]), ...Array.from({ length: 13 }, () => [23, 22]),
    [23, 21], [23, 22], [23, 22], [163, 69],
  ]);
  assert.equal(panel.length, 1); assert.equal(panel[0].width, 161); assert.equal(panel[0].height, 191);
  const changed = Buffer.from(original(ART_PINS[0])); changed[10] ^= 1;
  assert.throws(() => originalDimensions(changed, ART_PINS[0]), /Unreviewed original art/);
});

test('Packed dimension inspection supports both flag states but rejects invalid storage; no pixel interpretation claim', () => {
  for (const kind of [4, 8, 0x14, 0x18]) {
    const bytes = Buffer.alloc(9); bytes[0] = kind; bytes[1] = 1; bytes.writeUInt16LE(1, 2); bytes.writeUInt16LE(1, 4);
    assert.deepEqual(packedDimensions(bytes), { width: 1, height: 1 });
    assert.throws(() => packedDimensions(bytes.subarray(0, 8)), /exact EOF/);
  }
  assert.throws(() => packedDimensions(Buffer.alloc(2)), /header/);
  const bad = Buffer.alloc(9); bad[0] = 2; bad[1] = 1; bad.writeUInt16LE(1, 2); bad.writeUInt16LE(1, 4);
  assert.throws(() => packedDimensions(bad), /dimension-only/);
});

test('Fresh Grasp content includes the upper hint,131-square backing, selected glyph and three nested rectangles', fixture, () => {
  const out = nativeGraspContent(state(), contract(), art());
  assert.deepEqual(out.header, [{ child: 28, x: 39, y: 96, width: 163, height: 69 }]);
  assert.deepEqual(out.backing, [{ x: 54, y: 171, w: 131, h: 131, color: '#2a2924' }]);
  assert.equal(out.tiles.length, 16); assert.equal(out.tiles[0].brightness, -15);
  assert.deepEqual(out.glyphs, [{ child: 12, x: 61, y: 178, width: 23, height: 22, brightness: 0, blendMode: 4 }]);
  assert.deepEqual(out.cursor, [
    { kind: 'outline', x: 57, y: 174, w: 30, h: 30, color: '#dcdcd8' },
    { kind: 'outline', x: 58, y: 175, w: 28, h: 28, color: '#dcdcd8' },
    { kind: 'outline', x: 59, y: 176, w: 26, h: 26, color: '#42403b' },
  ]);
});

test('Held tile shifts two pixels down and wins brightness priority when cursor and selection overlap', fixture, () => {
  const c = contract(), images = art();
  const apart = nativeGraspContent(state({ held: 3, cursor: 7 }), c, images);
  assert.equal(apart.tiles[3].y, 177); assert.equal(apart.tiles[3].brightness, -35);
  assert.equal(apart.tiles[7].brightness, -15); assert.equal(apart.glyphs[0].child, 19);
  const same = nativeGraspContent(state({ held: 3, cursor: 3 }), c, images);
  assert.equal(same.tiles[3].brightness, -35); assert.equal(same.glyphs.length, 0);
});

test('Requested swap omits the selected pair before updating state; recovery suppresses cursor and effects', fixture, () => {
  const c = contract(), images = art();
  for (const cursor of [0, 1]) {
    const out = nativeGraspContent(state({ held: 0, cursor, swapStage: 2 }), c, images);
    assert.equal(out.tiles.length, cursor === 0 ? 15 : 14);
    assert.equal(out.cursor.length, 0); assert.equal(out.glyphs.length, 0);
    assert.ok(out.tiles.every((t) => t.brightness === 0));
  }
  const recovered = nativeGraspContent(state({ swapStage: 1 }), c, images);
  assert.equal(recovered.tiles.length, 16); assert.equal(recovered.cursor.length, 0);
  assert.ok(recovered.tiles.every((t) => t.brightness === 0));
});

test('Cursor geometry is static for every position; the render reference does not consume or mutate state', fixture, () => {
  const c = contract(), images = art();
  for (let cursor = 0; cursor < 16; cursor += 1) {
    const s = Object.freeze({ ...state({ cursor }), tiles: Object.freeze(state().tiles) });
    const a = nativeGraspContent(s, c, images), b = nativeGraspContent({ ...s, frameCounter: 100 }, c, images);
    assert.deepEqual(a, b); assert.equal(a.cursor[0].x, 57 + (cursor % 4) * 32);
    assert.equal(a.cursor[0].y, 174 + Math.floor(cursor / 4) * 32);
  }
});

test('Render oracle rejects malformed boards, unreviewed phases and invalid pending swaps', fixture, () => {
  for (const extras of [{ tiles: [0] }, { tiles: Array(16).fill(0) }, { cursor: 16 }, { held: -2 }, { swapStage: 3 }, { swapStage: 2 }, { slot: 4 }]) {
    assert.throws(() => nativeGraspContent(state(extras), contract(), art()), /Reviewed Grasp render state/);
  }
});

test('Actual host harness accepts supplied background environment and complete original-dimension banks', fixture, async () => {
  const images = art(), h = createRop3MiniHost(extractGaugeHost(readFileSync(resolve(ROOT, 'src/app.js'), 'utf8')), rules, painter, artContract);
  let roll = 0; h.start(4, { ctx: { rng: () => roll++ % 12 }, closeIntro: false, env: { backImgIdx: 4 }, images });
  h.paint(); assert.equal(h.plan().backImgIdx, 4); assert.equal(h.state().popup, 'intro');
  h.key('Enter'); await h.pump(150); assert.equal(h.plan().backImgIdx, 4);
  h.start(10, { images }); assert.equal(h.state().held, -1); h.paint();
  assert.ok(h.images().every((call) => Number.isInteger(call.child)));
});

test('Rendering audit covers declared components and host routes without claiming unsealed or pixel parity', fixture, async () => {
  const r = await runRenderAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.tools_unchanged, true); assert.deepEqual(r.checks.map((c) => c.cases), [16, 20, 8704, 4, 5]);
  assert.equal(r.cases, 8749); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.host_traces.length, 5); assert.equal(r.host_traces.at(-1).frames.length, 5);
  assert.equal(r.original_art[0].dimensions.length, 29); assert.equal(Object.keys(r.host_sha256).length, 12); // includes text/env seams and both real v6 delivery helpers
  assert.ok(r.not_checked.some((s) => s.includes('HSB numerical')));
  // No known web bug count is pinned as the required outcome of this test.
  await assert.rejects(runRenderAudit(ROOT), /fresh process/);
});

test('Rendering CLI is fail-closed on unknown options and cannot replace existing evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-digi-grasp-render-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-render-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-render-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
