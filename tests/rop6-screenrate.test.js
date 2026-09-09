/** RoP6 (회색도시 2) G11 ScreenRate proofs: the title's first-run
 * aspect-ratio choice — driven on the REAL form-31 blob, the REAL SET_07
 * rows and the REAL set-465 art through the real modules.
 *
 * Guest cites: main binary; record `.analysis/rop6/audit/CF-small-surfaces.md`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_SCREENRATE_CELLS,
  ROP6_SCREENRATE_MODES,
  ROP6_SCREENRATE_ROWS,
  ROP6_SCREENRATE_SOUNDS,
  createRoP6ScreenRate,
  mountRoP6ScreenRate,
  roP6ScreenRateShouldShow,
  roP6ScreenRateTap,
} from '../src/ui/rop6/screenrate.js';
import {
  ROP6_SCREENRATE_BG_SET,
  ROP6_SCREENRATE_NOTICE_STYLE,
  ROP6_SCREENRATE_TITLE_STYLE,
  blitRoP6ScreenRateOps,
  countRoP6RasterPx,
  createRoP6Raster,
  fitRoP6AspectFit,
  screenRateOps,
} from '../src/render/rop6/screenrate-paint.js';
import { getRoP6Cell, getRoP6Text, parseRoP6Tables } from '../src/game/rop6/tables.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BLOB31 = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_30.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));

const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(
  path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin'),
)));

const countFFFD = (s) => (s.match(/�/g) || []).length;

test('form 31 mounts with blob-exact cells', () => {
  const m = mountRoP6ScreenRate(BLOB31, INFO);
  assert.ok(!m.refusal, m.refusal);
  const rect = (n) => m.byName.get(n).rect;
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.touch0), { x: 202, y: 426, w: 438, h: 153 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.touch1), { x: 653, y: 426, w: 438, h: 153 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.notice0), { x: 238, y: 581, w: 369, h: 70 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.notice1), { x: 687, y: 581, w: 369, h: 70 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.title), { x: -181, y: 44, w: 337, h: 45 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.bg), { x: 0, y: 0, w: 1281, h: 769 });
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.touchDecision), { x: -154, y: 0, w: 334, h: 113 });
  // Each type twin exactly covers its sprite pair (the pairing is geometric).
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.act0), rect(ROP6_SCREENRATE_CELLS.touch0));
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.noAct0), rect(ROP6_SCREENRATE_CELLS.touch0));
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.act1), rect(ROP6_SCREENRATE_CELLS.touch1));
  assert.deepEqual(rect(ROP6_SCREENRATE_CELLS.noAct1), rect(ROP6_SCREENRATE_CELLS.touch1));
  assert.match(mountRoP6ScreenRate(new Uint8Array([1, 2, 3]), INFO).refusal, /rop6-screenrate-bad-blob/);
});

test('gate: shown iff fresh-chosen AND the server flag is armed', () => {
  // `StateCheck @0x17e0e9`: [GS+0x329dd] != 0 → mainmenu; else
  // [ServerData+0x2e5] == 0 → mainmenu; else the ScreenRate form.
  assert.equal(roP6ScreenRateShouldShow({ chosen: 0, serverFlag: 0 }), false);
  assert.equal(roP6ScreenRateShouldShow({ chosen: 0, serverFlag: 1 }), true);
  assert.equal(roP6ScreenRateShouldShow({ chosen: 1, serverFlag: 1 }), false);
  assert.equal(roP6ScreenRateShouldShow({ chosen: 1, serverFlag: 0 }), false);
  assert.equal(roP6ScreenRateShouldShow({}), false);
});

test('first run shows it, a choice stores the mode, second run skips', () => {
  // Gate AV27: the bridge bakes `result_switch: 1`, T4 arms [SD+0x2e5]
  // (`strb.w @0x198694`), so a fresh device SHOWS form 31 after login —
  // the old never-appears reading is REFUTED.
  assert.equal(roP6ScreenRateShouldShow({ chosen: 0, serverFlag: 1 }), true);
  const m = mountRoP6ScreenRate(BLOB31, INFO);
  // Fresh fullview byte 0 preselects type 0 (5:3 letterbox, mode 2).
  const s = createRoP6ScreenRate({ fullview: 0 });
  assert.equal(s.selected, 0);
  // The user picks fit-to-device: `SetFullView(1)` stores fullview 1,
  // manager mode 1 (`ite eq @0x152ffa-0x152ffe`, vtbl+0x18c @0x153002).
  const pick = roP6ScreenRateTap(m, s, 800, 500, 'release');
  assert.deepEqual([pick.k, pick.fullview, pick.mode], ['screenrate-select', 1, 1]);
  assert.equal(pick.sound, 'screenrate_menu_fullscreen_btn');
  // Decision stores chosen = 1 + Save(3,-1,-1) + mainmenu (`@0x17e0a9`).
  const d = roP6ScreenRateTap(m, s, 100, 50, 'release');
  assert.equal(d.k, 'screenrate-decision');
  assert.deepEqual(d.stores, { fullview: 1, chosen: 1 });
  assert.deepEqual(d.save, { slot: 3, a: -1, b: -1 });
  assert.equal(d.go, 'mainmenu');
  // Second run: chosen != 0 skips whatever the flag says (`bne @0x17e11e`).
  assert.equal(roP6ScreenRateShouldShow({ chosen: 1, serverFlag: 1 }), false);
  assert.equal(roP6ScreenRateShouldShow({ chosen: 1, serverFlag: 0 }), false);
});

test('strings come from the real SET_07 rows, UTF-8 clean', () => {
  const R = ROP6_SCREENRATE_ROWS;
  const title = getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.title, 0));
  const n0 = getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.notice0, 0));
  const n1 = getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.notice1, 0));
  const bg = getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.bg, 0));
  assert.equal(title, '화면 비율 설정');
  assert.equal(n0, '게임을 5:3 원본 비율로\n표시합니다.');
  assert.equal(n1, '게임을 단말기 화면에 맞춰\n표시합니다.');
  assert.equal(bg, '465');
  assert.equal(countFFFD(title + n0 + n1), 0);
});

test('choice: pre-select, tap select, modes, decision stores', () => {
  const m = mountRoP6ScreenRate(BLOB31, INFO);
  // `__Init @0x178215` pre-selects the stored fullview byte.
  const s0 = createRoP6ScreenRate({ fullview: 0 });
  assert.equal(s0.selected, 0);
  const s1 = createRoP6ScreenRate({ fullview: 1 });
  assert.equal(s1.selected, 1);
  assert.equal(createRoP6ScreenRate({ fullview: 7 }).selected, -1);

  // Twin taps select (`+0x30` words 0/1, release-inside); same-type is a
  // store no-op; `SetFullView` modes: type 0 → 2, type 1 → 1 (`@0x152fd8`).
  // The handler `@0x1781b4` sounds AFTER `__ChangeSelectedType @0x178120`
  // unconditionally — even a same-type re-tap plays (SET_03 rec122/123
  // id 446 → s446.mp3, one-shot @vol 100).
  assert.deepEqual(ROP6_SCREENRATE_MODES, { 0: 2, 1: 1 });
  assert.deepEqual(ROP6_SCREENRATE_SOUNDS, { 0: 'screenrate_menu_oriscreen_btn', 1: 'screenrate_menu_fullscreen_btn' });
  assert.equal(getRoP6Text(TABLES, getRoP6Cell(TABLES, 3, 122, 0)), 'screenrate_menu_oriscreen_btn');
  assert.equal(getRoP6Text(TABLES, getRoP6Cell(TABLES, 3, 123, 0)), 'screenrate_menu_fullscreen_btn');
  const t1 = roP6ScreenRateTap(m, s0, 800, 500, 'release');
  assert.equal(t1.k, 'screenrate-select');
  assert.deepEqual([t1.selected, t1.fullview, t1.mode, t1.changed], [1, 1, 1, true]);
  assert.equal(t1.sound, 'screenrate_menu_fullscreen_btn');
  const t1b = roP6ScreenRateTap(m, s0, 800, 500, 'release');
  assert.equal(t1b.changed, false);
  assert.equal(t1b.sound, 'screenrate_menu_fullscreen_btn', 'same-type re-tap still sounds (no store gate before @0x1781fa)');
  const t0 = roP6ScreenRateTap(m, s0, 400, 500, 'release');
  assert.deepEqual([t0.selected, t0.fullview, t0.mode], [0, 0, 2]);
  assert.equal(t0.sound, 'screenrate_menu_oriscreen_btn');
  assert.deepEqual(roP6ScreenRateTap(m, s0, 400, 500, 'press'), { k: 'screenrate-press', type: 0 });

  // Decision: selected > 1 no-ops; else stores + save + mainmenu
  // (`Decision @0x17806d`, `__FromScreenRateMenu @0x17e0a9`).
  const d = roP6ScreenRateTap(m, s0, 100, 50, 'release');
  assert.equal(d.k, 'screenrate-decision');
  assert.deepEqual(d.stores, { fullview: 0, chosen: 1 });
  assert.deepEqual(d.save, { slot: 3, a: -1, b: -1 });
  assert.equal(d.go, 'mainmenu');
  const bad = createRoP6ScreenRate({ fullview: 7 });
  assert.match(bad.decide().refusal, /rop6-screenrate-decide-invalid/);

  // Display cells refuse; the fade ramps to 100.
  assert.match(roP6ScreenRateTap(m, s0, 640, 100, 'release').refusal, /rop6-screenrate-(miss|dead-cell)/);
  for (let i = 0; i < 10; i += 1) s0.tick();
  assert.equal(s0.alpha, 100);
});

test('paint: aspect-fit BG from real set-465 art + exact text registers', async () => {
  const m = mountRoP6ScreenRate(BLOB31, INFO);
  const cells = Object.fromEntries([...m.byName].map(([k, v]) => [k, v.rect]));
  const s = createRoP6ScreenRate({ fullview: 1 });
  for (let i = 0; i < 10; i += 1) s.tick();
  const R = ROP6_SCREENRATE_ROWS;
  const strings = {
    title: getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.title, 0)),
    notice0: getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.notice0, 0)),
    notice1: getRoP6Text(TABLES, getRoP6Cell(TABLES, R.set, R.notice1, 0)),
  };
  const ops = screenRateOps(s, cells, strings);
  const imgs = ops.filter((o) => o.t === 'img');
  assert.equal(imgs.length, 1);
  assert.deepEqual([imgs[0].set, imgs[0].img, imgs[0].fit], [ROP6_SCREENRATE_BG_SET, 0, 'aspect']);
  const texts = ops.filter((o) => o.t === 'text');
  assert.equal(texts.length, 3);
  assert.deepEqual([texts[0].str, texts[0].color, texts[0].align, texts[0].alpha],
    [strings.title, ROP6_SCREENRATE_TITLE_STYLE.color, 0x12, 100]);
  assert.deepEqual([texts[0].x, texts[0].y], [-181 + (337 >> 1), 44 + (45 >> 1)]);
  assert.deepEqual([texts[1].str, texts[1].color, texts[1].align], [strings.notice0, ROP6_SCREENRATE_NOTICE_STYLE.color, 0x12]);
  assert.deepEqual([texts[2].str, texts[2].color, texts[2].align], [strings.notice1, ROP6_SCREENRATE_NOTICE_STYLE.color, 0x12]);
  const sprites = ops.filter((o) => o.t === 'sprite-state');
  assert.deepEqual(sprites.map((o) => [o.cell, o.shown, o.state]), [
    ['m_sgScreenTypeBtn0_Act', false, 1],
    ['m_sgScreenTypeBtn0_NoAct', true, 1],
    ['m_sgScreenTypeBtn1_Act', true, 1],
    ['m_sgScreenTypeBtn1_NoAct', false, 1],
  ]);

  // Aspect-fit math (`@0x177e6c`: min-ratio, centred): the real BG art is
  // 1280x768 and the BG panel is 1281x769, so scale ≈ 1 and the draw
  // covers the panel.
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', rel))),
  });
  const art = await loader.loadImage(465, 0);
  assert.deepEqual([art.w, art.h], [1280, 768]);
  const f = fitRoP6AspectFit(art.w, art.h, 1281, 769);
  assert.ok(Math.abs(f.scale - 1281 / 1280) < 1e-9);
  assert.deepEqual([f.dw, f.dh, f.dx, f.dy], [1281, 769, 0, 0]);
  assert.match(fitRoP6AspectFit(0, 768, 1281, 769).refusal, /rop6-screenrate-fit-degenerate/);

  // Real pixels land; a null image refuses with a blank buffer (fails).
  const raster = createRoP6Raster(1280, 768);
  const out = blitRoP6ScreenRateOps(ops, { image: (set, img) => (set === 465 && img === 0 ? art : null) }, raster);
  assert.ok(out.imgPx > 0, 'BG pixels must land');
  assert.equal(countRoP6RasterPx(raster) > 0, true);
  const blank = createRoP6Raster(1280, 768);
  const outNull = blitRoP6ScreenRateOps(ops, { image: () => null }, blank);
  assert.equal(outNull.imgPx, 0);
  assert.equal(countRoP6RasterPx(blank), 0);
  assert.match(outNull.refused.join(';'), /rop6-talkextras-img-null/);
});
