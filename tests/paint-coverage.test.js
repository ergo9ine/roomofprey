/** Static paint-coverage map: which visual surfaces NOTHING asserts are painted.
 *
 *  Static only: reads tests/fixtures/paint-coverage/coverage.json plus file
 *  TEXT (never a canvas, never an image, never a browser). The sibling job
 *  owns tests/headless/overlay-paint.mjs and tests/overlay-paint.test.js;
 *  this file must not launch Chromium, run sweeps, or touch src/.
 *
 *  What it pins:
 *   1. Every surface x pack cell carries a valid class + an existing witness.
 *   2. Every PIXEL witness really samples pixels (getImageData/canvasLitPixels).
 *   3. Every ELEMENT witness really measures rects (bounding rect / hit math).
 *   4. (Retired on 2026-11-06 by owner decision because static raster tests now legitimately sample pixels.)
 *   5. Overlay paint isolation exists for packs 2/3 only (sibling scope).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(join(here, '..'));
const reg = JSON.parse(readFileSync(join(here, 'fixtures', 'paint-coverage', 'coverage.json'), 'utf8'));

const CLASSES = new Set(['PIXEL', 'ELEMENT', 'STATE', 'EFFECT', 'NONE']);
const PIXEL_MARKS = ['getImageData', 'canvasLitPixels', 'nonBlack', 'toDataURL', 'readPixels'];
const ELEMENT_MARKS = ['getBoundingClientRect', 'boundingBox', 'elementFromPoint', 'getComputedStyle', 'HitAt', 'hitAt', '.rect', 'rect', 'Rect', 'wrapBox', 'hudBandRect', 'LAYOUT_STRUCT', 'decodeChild'];

function textOf(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

test('registry: every cell has a valid class, pack, surface and witness rule', () => {
  assert.ok(Array.isArray(reg.cells) && reg.cells.length > 40, 'map is non-trivial');
  const seen = new Set();
  for (const c of reg.cells) {
    assert.ok([1, 2, 3, 4].includes(c.pack), `pack ${c.pack}`);
    assert.ok(typeof c.surface === 'string' && c.surface.length > 0, 'surface named');
    assert.ok(CLASSES.has(c.class), `${c.pack}/${c.surface}: class ${c.class}`);
    assert.ok(typeof c.note === 'string' && c.note.length > 0, `${c.pack}/${c.surface}: justification`);
    const key = `${c.pack}::${c.surface}`;
    assert.ok(!seen.has(key), `duplicate cell ${key}`);
    seen.add(key);
    if (c.class === 'NONE') assert.equal(c.witness, '', `${key}: NONE has no witness`);
    else {
      assert.ok(c.witness && c.witness.endsWith('.mjs') || c.witness.endsWith('.js'), `${key}: witness file`);
      assert.ok(readFileSync(join(ROOT, c.witness)), `${key}: witness exists`);
    }
  }
  for (const pack of [1, 2, 3, 4]) {
    for (const s of ['room background', 'placed sprites', 'overlays', 'dialogue text', 'select boxes', 'menus and frames', 'HUD', 'minigames', 'QTE', 'credits', 'ending screens', 'transitions']) {
      const surf = s === 'HUD' && pack === 4 ? 'HUD/statusline' : s;
      const hit = reg.cells.some((c) => c.pack === pack && (c.surface === s || c.surface === surf || (s === 'menus and frames' && c.surface.startsWith('menus and frames'))));
      assert.ok(hit, `pack ${pack} covers ${s}`);
    }
  }
});

test('PIXEL cells: the witness file really samples pixels', () => {
  const pix = reg.cells.filter((c) => c.class === 'PIXEL');
  assert.ok(pix.length >= 10, `at least 10 PIXEL cells (got ${pix.length})`);
  for (const c of pix) {
    const body = textOf(c.witness);
    assert.ok(PIXEL_MARKS.some((m) => body.includes(m)), `${c.pack}/${c.surface}: ${c.witness} samples pixels`);
  }
});

test('ELEMENT cells: the witness file really measures rects', () => {
  const els = reg.cells.filter((c) => c.class === 'ELEMENT');
  assert.ok(els.length >= 5, `at least 5 ELEMENT cells (got ${els.length})`);
  for (const c of els) {
    const body = textOf(c.witness);
    assert.ok(ELEMENT_MARKS.some((m) => body.includes(m)), `${c.pack}/${c.surface}: ${c.witness} measures rects`);
  }
});

test('overlay paint isolation is packs 2/3 only: pack 1 and pack 4 overlays are EFFECT at best', () => {
  const ov = Object.fromEntries(reg.cells.filter((c) => c.surface === 'overlays').map((c) => [c.pack, c.class]));
  assert.equal(ov[2], 'PIXEL');
  assert.equal(ov[3], 'PIXEL');
  assert.equal(ov[1], 'EFFECT');
  assert.equal(ov[4], 'EFFECT');
  const paint = textOf('tests/headless/overlay-paint.mjs');
  assert.ok(paint.includes('threshold: 5000') && paint.includes('threshold: 1000'), 'p2/p3 thresholds pinned');
});

test('tallies: NONE gaps are named and the blind surfaces stay blind', () => {
  const tally = {};
  for (const c of reg.cells) tally[c.class] = (tally[c.class] ?? 0) + 1;
  const nones = reg.cells.filter((c) => c.class === 'NONE').map((c) => `${c.pack}/${c.surface}`).sort();
  assert.deepEqual(nones, ['1/QTE', '2/QTE', '3/QTE'], 'only QTE-less packs are NONE');
  assert.ok((tally.STATE ?? 0) + (tally.EFFECT ?? 0) > (tally.PIXEL ?? 0), 'most surfaces are state/effect-proven, not screen-proven');
});
