import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { FRAME_RECORDS, createFrameRenderer, createMountedFrameHost, extractFrameHost, nativeFrameFills, readFrameContract,
  runFrameAudit } from '../tools/rop-audit/rop3-frame-fast-audit.mjs';
import { RETURN_RECORDS, setupOriginalPressRoute } from '../tools/rop-audit/rop3-return-fast-audit.mjs';
import { recordingContext } from '../tools/rop-audit/rop2-primitive-fast-audit.mjs';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import * as rules from '../src/game/rop3/minigames/index.js';
import * as painter from '../src/render/rop3/minigame.js';
import * as contract from '../src/game/rop3/minigames/contract.js';
import * as touch from '../src/game/rop3/minigames/touch.js';
import * as layouts from '../src/resources/rop3/touch-layout.js';
import * as sprite from '../src/render/rop3/sprite.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const read = (p) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', p)));
const app = () => readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
const fixture = { skip: ![ELF, ...[RETURN_RECORDS[0], ...FRAME_RECORDS].map((p) => resolve(ROOT, '.analysis/rop3/analysis/records', p.file)),
  ...['manifest.json', 'maps.json', 'shell-records.json', 'linked-text.json', 'sprites.json'].map((p) => resolve(ROOT, 'public/assets3', p))].every(existsSync) && 'Original Pack3 common-frame fixtures unavailable' };

test('Common frame reference pins BOTH native dim calls and callee stack argument domains', fixture, () => {
  const c = readFrameContract(readFileSync(ELF)); assert.equal(c.dimPercent, 60); assert.equal(c.dimByte, 153);
  assert.equal(c.lcd, 0xbc1d4); assert.equal(c.widthOffset, 0x4c); assert.equal(c.heightOffset, 0x4e);
  assert.equal(c.reviewed.length, 5); assert.ok(c.reviewed.every((r) => /^[a-f0-9]{64}$/.test(r.sha256)));
  const fills = nativeFrameFills(c); assert.deepEqual(fills.map(({ w, h, alpha }) => [w, h, alpha]), [[240, 400, 1], [240, 400, 0.6]]);
});

test('Common frame rejects altered native inputs instead of silently reusing reference facts', fixture, () => {
  const b = Buffer.from(readFileSync(ELF)); b[100] ^= 1; assert.throws(() => readFrameContract(b), /Unreviewed native binary/);
});

test('Native common dim follows LCD dimensions;60 is opacity, never height', () => {
  const c = { dimByte: 153 }, fills = nativeFrameFills(c, 320, 480);
  assert.equal(fills[1].h, 480); assert.equal(fills[1].w, 320); assert.equal(fills[1].alpha, 0.6);
  for (const bad of [0, -1, 1.5, 32768, NaN]) assert.throws(() => nativeFrameFills(c, 240, bad));
});

test('Frame extraction includes actual mount, async resource loader, paint owner and create-context adapter', () => {
  const h = extractFrameHost(app()); assert.equal(Object.keys(h.hashes).length, 10); // + rop3MiniTextFn / rop3MiniRoomEnv
  for (const n of ['mountRoP3Minigame', 'ensureRoP3MiniArt', 'rop3PaintFrame', 'minigameCreateCtx']) assert.ok(h.hashes[n]);
  assert.throws(() => extractFrameHost('function paintRoP3MiniFrame(){}'), /Missing frame seam/);
});

test('Frame extraction detects implementation changes and rejects duplicate seams', () => {
  const source = app(), a = extractFrameHost(source), b = extractFrameHost(source.replace('function mountRoP3Minigame() {', 'function mountRoP3Minigame() {\nvoid 0;'));
  assert.notEqual(a.hashes.mountRoP3Minigame, b.hashes.mountRoP3Minigame);
  assert.throws(() => extractFrameHost(source + '\nfunction mountRoP3Minigame(){}'), /Duplicate|already been declared/);
});

test('Frame image loader records exact dimensions and fails on absent or ambiguous metadata', async () => {
  const r = createFrameRenderer({ images: [{ src: 'assets3/x.png', width: 7, height: 9 }] });
  const im = await r.loadImage('/assets3/x.png', 'rgb565'); assert.equal(im.width, 7); assert.equal(im.height, 9);
  assert.equal('px' in im, false); assert.equal(r.loads.length, 1);
  await assert.rejects(r.loadImage('/missing.png'), /Unique frame image/);
  await assert.rejects(createFrameRenderer({ images: [{ src: 'x' }, { src: 'x' }] }).loadImage('x'), /Unique frame image/);
});

test('Real painter accepts a corrected common-fill control without pinning the broken game constants', () => {
  const plan = painter.describeRoP3MinigameDraw(rules.createMiniGame(7)), r = recordingContext();
  const fills = nativeFrameFills({ dimByte: 153 });
  // native leaf vocabulary (2026-10-01 parity port): DM_FillRectRGB + DM_FillRectAlphaRGB(60 %)
  const draws = [{ k: 'fill', x: 0, y: 0, w: 240, h: 400, rgb: 0 },
    { k: 'fillA', x: 0, y: 0, w: 240, h: 400, alphaPct: 60, rgb: 0 }];
  painter.paintRoP3Minigame(r.ctx, { ...plan, draws }, {}); r.assertBalanced(); assert.deepEqual(r.calls, fills);
});

test('Room-backdrop component is drawable when the host actually supplies metadata and art', () => {
  const plan = painter.describeRoP3MinigameDraw(rules.stepMiniGame(rules.createMiniGame(7), { type: 'tick', nowMs: 50, frames: 1 }).state, { roomImage: 'mt/IMG_M_00' }), r = recordingContext();
  const image = { name: 'original-bg', width: 280, height: 280 };
  painter.paintRoP3Minigame(r.ctx, { ...plan, draws: plan.draws.filter((d) => d.k === 'img' && d.src === 'room') }, { images: { 'mt/IMG_M_00': [image] } });
  assert.equal(r.calls.filter((c) => c.kind === 'image' && c.src === 'original-bg').length, 1); r.assertBalanced();
});

async function mounted({ failImage = false, failText = false } = {}) {
  const renderer = createFrameRenderer(read('manifest.json'));
  if (failImage) renderer.loadImage = async () => { throw new Error('frame image unavailable'); };
  const fetchJson = async (p) => { if (failText && p === 'linked-text.json') throw new Error('text unavailable'); return read(p); };
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://audit.invalid/' }); await setupOriginalPressRoute(boot);
  const host = createMountedFrameHost(extractFrameHost(app()), boot, renderer, [rules, painter, contract, touch, layouts, sprite], fetchJson, layouts.loadTouchLayouts(read('shell-records.json')));
  await host.mount(); return host;
}

test('Real original-scene mount initializes actual touch pages, parses sprite bytes in one realm and paints intro/PLAY', fixture, async () => {
  const h = await mounted(); const intro = h.paint(); assert.equal(intro.popup, 'intro'); assert.ok(intro.attached_pages.length);
  h.key('Enter'); const play = h.paint(); assert.equal(play.popup, 'play');
  assert.ok(play.loaded_records.includes('i/MGR_MINI_06_1')); assert.ok(play.calls.length);
  assert.ok(!h.dataset.rop3MiniError); // no assertion that an absent background or bad dim must persist
});

test('Async image failure is a failed frame audit, not a parity difference', fixture, async () => {
  await assert.rejects(mounted({ failImage: true }), /frame image unavailable/);
});

test('Degraded linked-text fallback cannot masquerade as an intact mounted-frame audit', fixture, async () => {
  await assert.rejects(mounted({ failText: true }), /degraded text-bank mount/);
});

test('Integrated common-frame run retains separate synthetic domains, actual setup and result endpoints; no unsealed pass', fixture, async () => {
  const r = await runFrameAudit(ROOT, { measureSource: false }); assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.cases, 268); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.checks.find((c) => c.id === 'common-black-clear-control').mismatches, 0);
  for (const t of r.traces) { assert.equal(t.setup.request.slot, 7); assert.equal(t.setup.inputs.length, 13); assert.deepEqual(t.frames.map((f) => f.popup), ['intro', 'play', t.outcome]); }
  assert.match(r.not_checked.join(' '), /unused slot5/); await assert.rejects(runFrameAudit(ROOT), /fresh process/);
});

test('Common-frame CLI rejects unknown arguments and preserves existing evidence files', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-frame-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, windowsHide: true, encoding: 'utf8' }); assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-frame-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, windowsHide: true, encoding: 'utf8' });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-frame-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
