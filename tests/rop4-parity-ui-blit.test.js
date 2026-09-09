/** Pack-4 native-parity pins - SDKGraphics::drawRegion @0x682a4, the blit under
 *  every UI sprite. Golden vectors: tests/fixtures/rop4-parity-ui/blit-vectors.json
 *  (tools/rop-audit/rop4-ui-blit-cpu.py: real UI image children loaded natively,
 *  drawn with every transform / anchor / sub-rect / clip / translate onto a seeded
 *  400x240 565 framebuffer). src/render/rop4/ui565.js must reproduce each
 *  framebuffer byte for byte from the STAGED image data (so the decode of the
 *  served containers is pinned as well). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { Fb565, prepareImage } from '../src/render/rop4/ui565.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'blit-vectors.json'), 'utf8'));
const W = 400; const H = 240;

function stagedContainer(name) {
  for (const dir of ['images', 'ui/images']) {
    const f = path.join(ROOT, 'public', 'assets4', dir, `${name}.json`);
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  }
  throw new Error(`container ${name} is not staged (run scripts/rop4-stage-ui.mjs)`);
}

function seedWords(seed) {
  let s = (seed >>> 0) || 1;
  const out = new Uint16Array(W * H);
  for (let i = 0; i < W * H; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    out[i] = s >>> 16;
  }
  return out;
}
const sha = (words) => crypto.createHash('sha256').update(Buffer.from(words.buffer, words.byteOffset, words.byteLength)).digest('hex');

const containers = new Map();
const images = V.children.map((c) => {
  if (!containers.has(c.container)) containers.set(c.container, stagedContainer(c.container));
  const child = containers.get(c.container).children[c.child];
  assert.equal(child.w, c.w, `${c.container}[${c.child}] width`);
  assert.equal(child.h, c.h, `${c.container}[${c.child}] height`);
  return prepareImage(child);
});

test('every drawRegion vector reproduces the native framebuffer', () => {
  const bad = [];
  for (const c of V.cases) {
    const fb = new Fb565(W, H, seedWords(c.seed));
    fb.alpha = c.alpha;
    if (c.clip) fb.setClip(...c.clip);
    if (c.translate) fb.translate(...c.translate);
    const [sx, sy, w, h, t, x, y, a] = c.args;
    fb.drawRegion(images[c.i], sx, sy, w, h, t, x, y, a);
    if (sha(fb.data) !== c.sha) bad.push({ i: c.i, child: V.children[c.i], args: c.args, alpha: c.alpha, clip: c.clip, translate: c.translate });
  }
  assert.deepEqual(bad.slice(0, 4), [], `${bad.length}/${V.cases.length} drawRegion cases differ`);
});

test('every scaled drawRegion vector (the DrawEffect stretch leaf @0x64150) reproduces the native framebuffer', () => {
  // GrpMgr::DrawEffect @0x9e6d4 -> DrawEffectClip @0x9e63c: scale bytes (100,100) take
  // DrawImageRotateClip -> drawRegion @0x682a4; anything else DrawImageRotateExClip
  // @0x9e2f0 -> drawRegion @0x64150 (percent scale, nearest neighbour).
  const bad = [];
  let n = 0;
  for (const c of V.leafCases) {
    if (c.kind !== 'scaled') continue;
    n += 1;
    const fb = new Fb565(W, H, seedWords(c.seed));
    fb.alpha = c.alpha;
    fb.drawRegionScaled(images[c.i], ...c.args);
    if (sha(fb.data) !== c.sha) bad.push({ child: V.children[c.i], args: c.args, alpha: c.alpha });
  }
  assert.ok(n >= 200);
  assert.deepEqual(bad.slice(0, 4), [], `${bad.length}/${n} scaled cases differ`);
});

test('every drawRegionRoatate vector (the 90 / 270 degree leaf of DrawEffect @0x64b74: a transposed blit) reproduces the native framebuffer', () => {
  // the transform picks the walks: t 0 -> source rows run against the destination columns, 1 -> as is, 2 -> both reversed, 3 -> columns reversed
  const bad = [];
  let n = 0;
  for (const c of V.leafCases) {
    if (c.kind !== 'rot') continue;
    n += 1;
    const fb = new Fb565(W, H, seedWords(c.seed));
    fb.alpha = c.alpha;
    fb.drawRegionRotate(images[c.i], ...c.args);
    if (sha(fb.data) !== c.sha) bad.push({ child: V.children[c.i], args: c.args, alpha: c.alpha });
  }
  assert.ok(n >= 200);
  assert.deepEqual(bad.slice(0, 4), [], `${bad.length}/${n} rotate cases differ`);
});

test('every scaled drawRegionRoatate vector (the 11-int leaf @0x6368c, A-01) reproduces the native framebuffer', () => {
  // the transposed stretch: dest is trunc(h * pctH / 100) wide and trunc(w * pctW / 100) high; 4bpp samples from the even column
  const bad = [];
  let n = 0;
  for (const c of V.leafCases) {
    if (c.kind !== 'rotscaled') continue;
    n += 1;
    const fb = new Fb565(W, H, seedWords(c.seed));
    fb.alpha = c.alpha;
    fb.drawRegionRotateScaled(images[c.i], ...c.args);
    if (sha(fb.data) !== c.sha) bad.push({ child: V.children[c.i], args: c.args, alpha: c.alpha });
  }
  assert.ok(n >= 200);
  assert.deepEqual(bad.slice(0, 4), [], `${bad.length}/${n} scaled-rotate cases differ`);
});
