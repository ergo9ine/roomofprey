/** RoP4 scene boot (src/game/rop4/boot.js): the host seam over staged bytes.
 *
 * Drives the boot against the REAL staged pack (`public/assets4/`, the same
 * files the browser serves) with a stub canvas: landscape mount, 311-bank
 * join, scene-0 funnel to scene-163 idle, committed draw-call list with
 * staged bg dims, byte-exact dialogue layout, tap routing, and the named
 * bg-pixels-unstaged gap. Never opens an image (structured numbers only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  createRoP4Boot,
  rop4LogicalSize,
  rop4MapIdOfSystemAsset,
  rop4UnstagedBg,
  ROP4_BANK_COUNT,
  ROP4_BOOT_FORMAT,
} from '../src/game/rop4/boot.js';
import { ROP4_PACK } from '../src/game/registry.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');

const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });

test('rop4 boot: landscape 400x240 comes from the registry and resizes the canvas', async () => {
  assert.deepEqual(rop4LogicalSize(), { width: 400, height: 240 });
  assert.equal(ROP4_PACK.logical.width, 400);
  assert.equal(ROP4_PACK.logical.height, 240);
  const canvas = stubCanvas();
  await createRoP4Boot({ fetchJson, canvas });
  assert.equal(canvas.width, 400);
  assert.equal(canvas.height, 240);
});

test('rop4 boot: system asset ids map into the 311-bank op80 space', () => {
  assert.equal(ROP4_BANK_COUNT, 311);
  assert.equal(rop4MapIdOfSystemAsset(344), 172);
  assert.equal(rop4MapIdOfSystemAsset(482), 310);
  assert.throws(() => rop4MapIdOfSystemAsset(343), /outside band C/);
  assert.throws(() => rop4MapIdOfSystemAsset(483), /outside band C/);
  assert.throws(() => rop4UnstagedBg('df524_0'), /bg-pixels-unstaged/);
});

test('rop4 boot: joins the full 311-bank space and funnels scene 0 -> 163 idle', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  assert.equal(boot.format, ROP4_BOOT_FORMAT);
  assert.equal(boot.session.mapsById.size, 311);
  // [rop4-parity-saves] The fresh-install Cash default sets bit 0 of gd+0x1847 (FS_LoadCashData @0x8e7d0 `SetBuyItem(2,0,1)`,
  // Unicorn: tests/rop4-parity-bonus.test.js), so scene 0's cond-0 arm takes F1 -> scene 48 (`5a01...503000`) and
  // scene 48's own default arm hops on to 163 (the old pin `funnel 163` + `transitions [163]` was the all-zero cash state).
  assert.deepEqual(boot.funnel, { scene: 48, chunk: 'F1', arm: 'cond0(1)', op80: 48, hex: '5a0100000000503000' });
  const run = await boot.drainOpening();
  assert.equal(run.idle, true);
  assert.equal(run.sceneId, 163);
  assert.equal(run.mapId, 163);
  assert.equal(run.wait, null);
  assert.equal(run.wall, null);
  assert.deepEqual(run.transitions, [{ targetMapId: 48, via: 'op80' }, { targetMapId: 163, via: 'op80' }]);
  assert.ok(run.steps > 0, 'the drain pumps the VM');
  assert.equal(boot.audioTracks.length, 87);
  assert.equal(boot.audioFirstSrc, '/assets4/audio/e74ab413.ogg');
});

test('rop4 boot: renders scene 163 through the committed draw-call list', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  await boot.drainOpening();
  const { list, bgAsset, bg } = await boot.renderRoom();
  assert.equal(bgAsset, 'df523_0');
  assert.deepEqual([bg.w, bg.h], [324, 240]);
  assert.equal(list.calls[0].kind, 'background');
  assert.equal(list.calls.length, 30);
  assert.deepEqual([...new Set(list.calls.map((c) => c.kind))].sort(),
    ['background', 'hotspot', 'sprite']);
});

test('rop4 boot: lays out staged dialogue bytes to pages with a caption', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  const scene = boot.scenario.byScene.get(163);
  const entry = scene.strings.entries.find((e) => e.text.length > 0);
  assert.ok(entry, 'scene 163 carries text');
  const laid = boot.layoutDialogueHex(entry.hex, 'chunk');
  assert.ok(laid.pages.length >= 1, 'at least one page');
  assert.equal(laid.stats.pageCount, laid.pages.length);
  const caption = boot.captionForHex(entry.hex);
  assert.equal(typeof caption, 'string');
  assert.ok(caption.length > 0, 'CP949 decodes to a non-empty caption');
});

test('rop4 boot: routes pointer events through input4 (door hit, empty miss)', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  await boot.drainOpening();
  assert.equal(boot.keyKind(0x10), 'ok');
  assert.deepEqual(boot.tapPhase('release', true), { kind: 'confirm-tap' });
  const tap = boot.tapAt(307 + 1, 60 + 1);
  assert.equal(tap.tap.kind, 'hit');
  assert.equal(tap.resolution.status, 'chunk');
  assert.equal(tap.resolution.condId, 23);
  const miss = boot.tapAt(1, 1);
  assert.equal(miss.tap.kind, 'miss');
  assert.equal(miss.resolution, null);
});

test('rop4 boot: paints a 400x240 frame from staged pixels with the 0xF81F key', async () => {
  const realImageData = globalThis.ImageData;
  const seen = [];
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const canvas = { width: 0, height: 0, getContext: () => null };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    const calls = { put: 0, stroke: 0, fill: 0, rect: 0 };
    const fakeCtx = {
      get globalAlpha() { return 1; },
      set globalAlpha(_) {},
      set fillStyle(_) {},
      set strokeStyle(_) {},
      fillRect: () => { calls.rect += 1; },
      strokeRect: () => { calls.stroke += 1; },
      fillText: () => { calls.fill += 1; },
      putImageData: (img, x, y) => { seen.push({ w: img.width, h: img.height, x, y }); calls.put += 1; },
    };
    canvas.getContext = () => fakeCtx;
    // Re-mount the context path: create a second boot sharing the canvas.
    const boot2 = await createRoP4Boot({ fetchJson, canvas });
    await boot2.drainOpening();
    const report = await boot2.paintSceneFrame({ caption: 'test' });
    assert.equal(report.painted, true);
    assert.deepEqual(report.canvas, { width: 400, height: 240 });
    assert.equal(seen.length, 1);
    assert.deepEqual([seen[0].w, seen[0].h], [400, 240]);
    assert.match(report.key, /0xF81F/);
    // Objects::DrawObject @0xbbc2c: every object starts hidden (GameData show bits 0 ->
    // SetColAniObjIdx @0x934d0 SetObjShow(false)); scene 163's entry script shows none, so the
    // first frame draws zero object parts (the old port painted all 5 colAni unconditionally)
    assert.equal(report.spritesPainted, 0);
    assert.deepEqual(report.spritesSkipped, []);
    // [p4-H2 move-back] the caption now walks the native per-glyph advance
    // grid (`nativefont.js`, `GetRealHanWidth @0x7bd2c` /
    // `GetRealEngWidth @0x7bf9c`), so the text sink fires once PER GLYPH,
    // not once per line: 'test' = 4 glyphs. A fall back to one fillText per
    // line is exactly the pre-H2 host-metrics regression this catches.
    // [rop4-parity-text T1] with the real MX font installed (createRoP4Boot loads font-mx.json) the glyph sink is
    // the bitmap blit (fillRect pixels), not fillText: the host-rasteriser walk was the labelled fallback.
    assert.equal(calls.fill, 0, 'no host fillText once the real MX font is installed');
    assert.ok(calls.rect >= report.dialogue.glyphs, 'each glyph paints at least one native bitmap pixel');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 boot: narrow bgs keep the engine bar — 324-wide bg at native top-left', async () => {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const canvas = { width: 0, height: 0, getContext: () => null };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    assert.equal(boot.currentSceneId, 163);
    const { bgAsset, bg } = await boot.renderRoom();
    assert.equal(bgAsset, 'df523_0');
    assert.deepEqual([bg.w, bg.h], [324, 240], 'scene 163 bg is narrower than the 400-wide playfield');
    const fakeCtx = {
      get globalAlpha() { return 1; },
      set globalAlpha(_) {},
      set fillStyle(_) {},
      set strokeStyle(_) {},
      fillRect: () => {},
      strokeRect: () => {},
      fillText: () => {},
      putImageData: () => {},
    };
    canvas.getContext = () => fakeCtx;
    const boot2 = await createRoP4Boot({ fetchJson, canvas });
    await boot2.drainOpening();
    const report = await boot2.paintSceneFrame({});
    assert.equal(report.painted, true);
    // Scene::InitVar @0xa7a04: the 324-wide photo is centred in the 360-wide GameFrame (viewX = 18)
    assert.deepEqual(report.bg, { asset: 'df523_0', w: 324, h: 240, placedAt: { x: 18, y: 0 } });
    assert.match(report.scale, /0xa92f0/, 'placement cites the audited bg painter Map::DrawMapImg');
    assert.match(report.scale, /leaves a bar/, 'the engine genuinely leaves a bar — the host matches it');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 boot: missing staged pixels fail closed with the named gap', async () => {
  const boot = await createRoP4Boot({
    fetchJson: async (p) => {
      if (p.startsWith('images/')) throw new Error(`404 ${p}`);
      return fetchJson(p);
    },
    canvas: stubCanvas(),
  });
  await boot.drainOpening();
  await assert.rejects(() => boot.renderRoom(), /bg-pixels-unstaged/);
});

test('rop4 boot: system-bank 211 renders through the bank group, not the scene namespace', async () => {
  // 211 is op80 211 = asset 383 (172 + 211, C band 344..482 via
  // `add r0,r8,#0xac @0xab508` in `Scene::LoadScene @0xab4bc`) — a saved
  // map field the host must never read as a scene id (`unknown scene 211`
  // was the host applying `sceneRecordOf` to a bank id; the save lane is
  // correct and the VM seam accepts it).
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  boot.session.loadMap(211);
  boot.syncSceneFromVm();
  assert.equal(boot.currentSceneId, 211);
  assert.equal(boot.session.mapId, 211);
  const run = boot.runToIdle({});
  boot.syncSceneFromVm();
  assert.equal(run.wall, null);
  assert.equal(run.idle, true);
  const { list, bgAsset, bg } = await boot.renderRoom();
  assert.equal(bgAsset, 'df484_0', 'bank 383 header bg 0 -> 0x1E4 + 0');
  assert.deepEqual([bg.w, bg.h], [324, 240]);
  assert.equal(list.calls[0].kind, 'background');
  assert.equal(list.calls[0].asset, 'df484_0');
  // The empty bank room (map 171: 0 sections, 0 keyed rows) is a bare
  // background — one call — and taps miss honestly.
  assert.equal(list.calls.length, 1);
  const miss = boot.tapAt(1, 1);
  assert.equal(miss.tap.kind, 'miss');
});
