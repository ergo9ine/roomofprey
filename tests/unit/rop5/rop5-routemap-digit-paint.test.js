// Pack5 audit regression: Form 43 corner unread badges paint SET_32:1
// digits as native 11x16 crops at a 9px advance, centred inside the clip
// panel. Native `routemap_hub_keys99plus` paints 64 at x 23/32 (y 533,
// clip [21,533,22,16]) and 186 at x 24/33/42 (y 451, clip [21,451,33,16]).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { centeredDigitX } from '../../../src/packs/rop5/ui/cfl-ui/bitmap-numbers.js';
import { createCflUiRouteMapForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/routemap-form.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const STRIP = Object.freeze({ tag: '32:1' });

function blobBytes(kind, n) {
  return new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', kind, `1_${n}.bin`)));
}

/** Minimal recording ctx sufficient for a full Form 43 draw. */
function recordingCtx() {
  const draws = [];
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    fillText: noop,
    strokeText: noop,
    measureText: (text) => ({ width: Array.from(String(text)).length * 9 }),
    drawImage: (...args) => draws.push(args),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }),
  };
  return { ctx, draws };
}

/** Assets over the real sprite sets, with a marked 32:1 digit strip. */
function makeAssets() {
  const cache = new Map();
  const spriteSet = (setNo) => {
    if (!cache.has(setNo)) {
      let wrapped;
      try {
        wrapped = parseRoP5SpriteSet(blobBytes('sprite.png', setNo), setNo, { allowTrailing: true });
      } catch {
        wrapped = { header: {}, links: [], frames: [], spriteDatas: [], datas: [] };
      }
      cache.set(setNo, wrapped);
    }
    return cache.get(setNo);
  };
  return {
    spriteSet,
    spriteImage: (setNo, idx) => ({ setNo, idx, w: 8, h: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    measure: () => 8,
    imageAt(setNo, imgNo) {
      if (setNo === 32 && imgNo === 1) return { drawable: STRIP, w: 110, h: 16 };
      return { drawable: { setNo, idx: imgNo }, w: 8, h: 8 };
    },
  };
}

const ASSETS = makeAssets();
const digitDraws = (draws) => draws.filter((args) => args[0] === STRIP);

/** Paint the full Form 43 route map with the 64/186 corner badges. */
function paintBadges() {
  const parsed = parseRoP5Form(blobBytes('gameui.png', 42), { formIndex: 42 });
  const adapter = createCflUiRouteMapForm(parsed, {
    surface: SURFACE,
    extraCount: 64,
    collectionCount: 186,
  });
  const { ctx, draws } = recordingCtx();
  const trace = [];
  drawCflUiForm(ctx, adapter.form, ASSETS, { traceSink: (op) => trace.push(op) });
  return { draws, trace };
}

test('routemap-digit-paint: centeredDigitX centres badge digits in the clip panel', () => {
  assert.equal(centeredDigitX(21, 22, 2, 9), 23, 'extra 2-digit panel [21,533,22,16]');
  assert.equal(centeredDigitX(21, 33, 3, 9), 24, 'collection 3-digit panel [21,451,33,16]');
});

test('routemap-digit-paint: SET_32:1 badges draw 11x16 crops at a 9px advance', () => {
  const { draws, trace } = paintBadges();
  assert.deepEqual(digitDraws(draws), [
    [STRIP, 66, 0, 11, 16, 23, 533, 11, 16],
    [STRIP, 44, 0, 11, 16, 32, 533, 11, 16],
    [STRIP, 11, 0, 11, 16, 24, 451, 11, 16],
    [STRIP, 88, 0, 11, 16, 33, 451, 11, 16],
    [STRIP, 66, 0, 11, 16, 42, 451, 11, 16],
  ], '64 at 23/32 y533 and 186 at 24/33/42 y451');
  const extra = trace.find((op) => op.role === 'extra-unread-badge');
  assert.deepEqual(extra.box, [32, 542, 22, 16], 'extra trace metadata unchanged');
  assert.equal(extra.value, 64);
  assert.equal(extra.setNo, 32);
  assert.equal(extra.baseImg, 1);
  const collection = trace.find((op) => op.role === 'collection-unread-badge');
  assert.deepEqual(collection.box, [32, 460, 33, 16], 'collection trace metadata unchanged');
  assert.equal(collection.value, 186);
  assert.equal(collection.setNo, 32);
  assert.equal(collection.baseImg, 1);
});
