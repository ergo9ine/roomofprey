/** Packs 1-3 NATIVE fit pin: derived from each APK's own classes.dex, not measured.
 *
 *  V4 host derivation (addresses are file offsets into each pack's v4 classes.dex;
 *  container/Dex SHA and size pins now target v6; host re-derivation awaits W3/W5;
 *  full table in `.analysis/fit/native-derivation.md`):
 *  `MainActivity$GameSurface.onSurfaceChanged` (midx 171, code_off 248280):
 *  240.0f @248306 -> sx = w/240; 400.0f @248316 -> sy = h/400;
 *  Math.min + `iput touchScale` @248324-248332 -> scale = min(w/240, h/400);
 *  marginX = (w-240*scale)/2 @248336-248346, marginY = (h-400*scale)/2
 *  @248350-248356 (0.5f @248340). `onTouchEvent` (midx 173, code_off 246968):
 *  x clamp #239 @247158, y clamp #399 @247200. No rotate call in either
 *  method; manifest screenOrientation = 1 (portrait) for all three.
 *  classes.dex sha256 b0b2ff...65ba is identical for packs 1-3 (pack 4 is
 *  the transposed 61062112...e9) — verified per-APK, not assumed.
 *
 *  Static contract test (no browser, no images): the fixtures pin the
 *  DERIVED numbers, and every assertion below checks the port embeds those
 *  numbers — so a shared-stylesheet change that is wrong for all packs at
 *  once fails here, which the measured-rect pin cannot catch.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const load = (p) => JSON.parse(readFileSync(join(here, 'fixtures', 'packs123-fit-native', p), 'utf8'));
const packs = [load('pack1.json'), load('pack2.json'), load('pack3.json')];

const shell = readFileSync(join(root, 'src', 'ui', 'frame-shell.js'), 'utf8');
const renderer = readFileSync(join(root, 'src', 'render', 'renderer.js'), 'utf8');
const maps = readFileSync(join(root, 'src', 'resources', 'maps.js'), 'utf8');
const app = readFileSync(join(root, 'src', 'app.js'), 'utf8');
const css = readFileSync(join(root, 'public', 'styles.css'), 'utf8');

test('each native derives to 240x400 portrait letterbox with no rotation', () => {
  assert.equal(packs.length, 3);
  for (const f of packs) {
    assert.deepEqual(f.logical, { w: 240, h: 400 }, `${f.apk}: logical frame`);
    assert.equal(f.surface_changed.touchscale_rule, 'min(w/240,h/400)', `${f.apk}: uniform min scale`);
    assert.equal(f.surface_changed.const_sx_float, 240.0, `${f.apk}: sx denominator`);
    assert.equal(f.surface_changed.const_sy_float, 400.0, `${f.apk}: sy denominator`);
    assert.equal(f.fit, 'letterbox', `${f.apk}: letterbox`);
    assert.equal(f.crops, false, `${f.apk}: never crops`);
    assert.equal(f.stretches, false, `${f.apk}: never stretches`);
    assert.equal(f.rotates, false, `${f.apk}: no rotation`);
    assert.equal(f.manifest_orientation, 1, `${f.apk}: portrait lock`);
    // Clamps are exactly the derived frame minus one: x 0..239, y 0..399.
    assert.equal(f.touch.clamp_x_max, f.logical.w - 1, `${f.apk}: x clamp`);
    assert.equal(f.touch.clamp_y_max, f.logical.h - 1, `${f.apk}: y clamp`);
  }
});

test('the three natives share one wrapper bytes identity (per-APK verified)', () => {
  const dexes = new Set(packs.map((f) => f.dex_sha256));
  assert.equal(dexes.size, 1, 'packs 1-3 share identical classes.dex');
  for (const f of packs) {
    assert.equal(f.surface_changed.code_off, 248280, `${f.apk}: code_off`);
    assert.equal(f.touch.code_off, 246968, `${f.apk}: touch code_off`);
  }
});

test('port embeds the derived scale rule, not just the measured ratio', () => {
  assert.ok(shell.includes('min(w/240, h/400)'), 'frame-shell cites derived min(w/240, h/400)');
  assert.ok(shell.includes('FRAME_ASPECT = 240 / 400'), 'frame-shell aspect is derived 240/400');
  assert.ok(shell.includes('(w - width) / 2'), 'marginX centered');
  assert.ok(shell.includes('(usableH - height) / 2'), 'marginY centered');
});

test('port backing store is the derived 240x400 frame', () => {
  assert.ok(renderer.includes('LOGICAL_WIDTH = 240'), 'renderer logical width 240');
  assert.ok(renderer.includes('LOGICAL_HEIGHT = 400'), 'renderer logical height 400');
  assert.ok(maps.includes('LOGICAL_WIDTH = 240'), 'maps logical width 240');
  assert.ok(maps.includes('LOGICAL_HEIGHT = 400'), 'maps logical height 400');
  assert.ok(renderer.includes('this.canvas.width = LOGICAL_WIDTH'), 'canvas width bound');
  assert.ok(renderer.includes('this.canvas.height = LOGICAL_HEIGHT'), 'canvas height bound');
});

test('port touch projection clamps the derived frame 0..239 x 0..399', () => {
  assert.ok(app.includes('Math.min(239,'), 'touch x clamps at derived #239');
  assert.ok(app.includes('Math.min(399,'), 'touch y clamps at derived #399');
});

test('shared stylesheet keeps the derived 240/400 box outside pack-4 scope', () => {
  const chunks = css.split('}');
  const portrait = chunks.filter((c) => c.includes('aspect-ratio: 240 / 400'));
  assert.ok(portrait.length >= 4, `shared 240/400 rules present (got ${portrait.length})`);
  for (const c of portrait) {
    assert.ok(!c.includes('data-pack'), 'derived 240/400 rule is not pack-scoped');
  }
});
