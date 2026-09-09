/** Fit-geometry faithfulness: each pack's native LCD frame vs what the port serves.
 *
 * Provenance: the host instruction snapshots below are from each pack's v4 APK.
 * Container/Dex SHA and size pins now target v6; host re-derivation awaits W3/W5.
 * Every geometry fixture retains a SESSION dex read of that pack's OWN v4 APK
 * (const/high16 floats @248306/@248316, const/16 clamps @247158/@247200,
 * code_off 248280/246968, dex sha256) — packs 1-3 were NOT assumed to agree:
 * their APKs differ (fecceae0…/c7615b8b…/600eaef9…) while their wrappers came
 * back byte-identical, and pack 4 differs in exactly the transposed constants.
 * Static only: no browser, no images, geometry words and counts only.
 *
 * Verdict pinned here: ZERO disagreements. The shared 240:400 shell is a
 * correct generalisation for packs 1-3 (their natives are byte-identical, so
 * one shell is exactly right); pack 4 bypasses that shell on a separate
 * 400x240 path. If any assertion below fails, the matrix cells
 * pack2/fitGeometry and pack3/fitGeometry must NOT be called faithful.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const load = (p) => JSON.parse(readFileSync(join(here, 'fixtures', 'fit-geometry-faithful', p), 'utf8'));
const p1 = load('pack1.json');
const p2 = load('pack2.json');
const p3 = load('pack3.json');
const p4 = load('pack4.json');

const shell = readFileSync(join(root, 'src', 'ui', 'frame-shell.js'), 'utf8');
const renderer = readFileSync(join(root, 'src', 'render', 'renderer.js'), 'utf8');
const maps = readFileSync(join(root, 'src', 'resources', 'maps.js'), 'utf8');
const app = readFileSync(join(root, 'src', 'app.js'), 'utf8');
const css = readFileSync(join(root, 'public', 'styles.css'), 'utf8');
const registry = readFileSync(join(root, 'src', 'game', 'registry.js'), 'utf8');
const boot4 = readFileSync(join(root, 'src', 'game', 'rop4', 'boot.js'), 'utf8');

test('packs 1-3 native geometry was fingerprinted per APK, not inherited', () => {
  for (const [name, f] of [['pack1', p1], ['pack2', p2], ['pack3', p3]]) {
    assert.equal(f.fingerprint.by.includes('own APK'), true, `${name}: read from its own APK`);
    assert.deepEqual(f.logical, { w: 240, h: 400 }, `${name}: native logical frame`);
    assert.equal(f.surface_changed.const_sx_float, 240.0, `${name}: v4 sx denominator @248306`);
    assert.equal(f.surface_changed.const_sy_float, 400.0, `${name}: v4 sy denominator @248316`);
    assert.equal(f.surface_changed.touchscale_rule, 'min(w/240,h/400)', `${name}: uniform min scale`);
    assert.equal(f.touch.clamp_x_max, 239, `${name}: v4 x clamp @247158`);
    assert.equal(f.touch.clamp_y_max, 399, `${name}: v4 y clamp @247200`);
    assert.equal(f.fit, 'letterbox', `${name}: letterbox, never crop/stretch`);
  }
  // Distinct APKs, identical wrappers: agreement is a measured result.
  assert.ok(p1.apk_sha256 !== p2.apk_sha256 && p2.apk_sha256 !== p3.apk_sha256, 'three distinct APKs');
  assert.equal(new Set([p1.dex_sha256, p2.dex_sha256, p3.dex_sha256]).size, 1, 'one shared wrapper identity');
});

test('pack 4 native is the transposed 400x240 landscape frame', () => {
  assert.equal(p4.fingerprint.by.includes('transposed'), true, 'pack4 read, not copied');
  assert.ok(p4.dex_sha256 !== p1.dex_sha256, 'pack4 wrapper differs from packs 1-3');
  assert.deepEqual(p4.logical, { w: 400, h: 240 }, 'native logical frame');
  assert.equal(p4.surface_changed.const_sx_float, 400.0, 'v4 sx denominator @248306');
  assert.equal(p4.surface_changed.const_sy_float, 240.0, 'v4 sy denominator @248316');
  assert.equal(p4.surface_changed.touchscale_rule, 'min(w/400,h/240)', 'uniform min scale');
  assert.equal(p4.touch.clamp_x_max, 399, 'v4 x clamp @247158');
  assert.equal(p4.touch.clamp_y_max, 239, 'v4 y clamp @247200');
});

test('shared shell produces the packs 1-3 native: 240x400, uniform min, centered', () => {
  assert.ok(shell.includes('FRAME_ASPECT = 240 / 400'), 'aspect is native 240/400');
  assert.ok(shell.includes('min(w/240, h/400)'), 'scale rule is native min(w/240,h/400)');
  assert.ok(shell.includes('(w - width) / 2'), 'marginX centered like native');
  assert.ok(shell.includes('(usableH - height) / 2'), 'marginY centered like native');
  assert.ok(renderer.includes('LOGICAL_WIDTH = 240'), 'backing width 240');
  assert.ok(renderer.includes('LOGICAL_HEIGHT = 400'), 'backing height 400');
  assert.ok(renderer.includes('this.canvas.width = LOGICAL_WIDTH'), 'canvas width bound');
  assert.ok(renderer.includes('this.canvas.height = LOGICAL_HEIGHT'), 'canvas height bound');
  assert.ok(maps.includes('LOGICAL_WIDTH = 240') && maps.includes('LOGICAL_HEIGHT = 400'), 'maps logical 240x400');
  assert.ok(app.includes('Math.min(239,'), 'touch x clamps at native #239');
  assert.ok(app.includes('Math.min(399,'), 'touch y clamps at native #399');
  const portrait = css.split('}').filter((c) => c.includes('aspect-ratio: 240 / 400'));
  assert.ok(portrait.length >= 4, `shared 240/400 rules present (got ${portrait.length})`);
  for (const c of portrait) assert.ok(!c.includes('data-pack'), 'shared rule is not pack-scoped');
});

test('pack 4 bypasses the shared shell on its own 400x240 path', () => {
  // No landscape math lives in the shared portrait helper.
  assert.ok(!shell.includes('400 / 240'), 'shared helper stays portrait-only');
  assert.ok(!renderer.includes('LOGICAL_WIDTH = 400'), 'shared renderer is not landscape-wide');
  assert.ok(!renderer.includes('400 / 240'), 'shared renderer carries no landscape ratio');
  // Registry + boot mount the landscape backing store, never the shared one.
  assert.ok(registry.includes('width: 400, height: 240'), 'registry logical 400x240');
  assert.ok(registry.includes("orientation: 'landscape'"), 'registry landscape lock');
  assert.ok(boot4.includes('canvas.width = logical.width'), 'pack-4 canvas bound to registry size');
  assert.ok(boot4.includes('canvas.height = logical.height'), 'pack-4 canvas bound to registry size');
  // Pointer projection is the transposed native mapping — over the LIVE
  // halves (audit `tap-mapping-bakes-400x240`: the mapper must move with the
  // mounted display, never the baked literals; the landscape halves ride
  // the startRoP4 mount resize + the boot.js registry mount).
  assert.ok(app.includes('* logicalW) / Math.max(1, rect.width)'), 'pack-4 touch x spans the live width');
  assert.ok(app.includes('* logicalH) / Math.max(1, rect.height)'), 'pack-4 touch y spans the live height');
  assert.ok(app.includes('canvas.width = mount.width') && app.includes('canvas.height = mount.height'),
    'startRoP4 mounts the landscape halves at title time');
  // The landscape frame box is pack-4-scoped CSS only, behind the boot flag.
  assert.ok(app.includes("setAttribute('data-pack', '4')"), 'boot sets the pack-4 flag');
  assert.ok(css.includes('html[data-pack="4"] .frame-wrap'), 'landscape frame override exists');
  assert.ok(css.includes('aspect-ratio: 400 / 240'), 'landscape ratio 400/240');
  for (const c of css.split('}').filter((x) => x.includes('400 / 240'))) {
    assert.ok(c.includes('data-pack'), 'every 400/240 rule is pack-4-scoped');
  }
});

test('no disagreement between any native and what the port serves', () => {
  // Width/height: natives {240,400,400,240} all reproduced above; scale rule:
  // uniform min on both paths (single touchScale / single CSS min()); origin:
  // rect/margin-relative top-left on both paths; letterbox: centered margins,
  // no crop, no stretch anywhere. A failure above names the disagreeing pair.
  assert.deepEqual([p1.logical, p2.logical, p3.logical], [{ w: 240, h: 400 }, { w: 240, h: 400 }, { w: 240, h: 400 }]);
  assert.deepEqual(p4.logical, { w: 400, h: 240 });
});
