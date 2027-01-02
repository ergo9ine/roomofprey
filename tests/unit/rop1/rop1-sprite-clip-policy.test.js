// WEB-07 / QA-10: placed-sprite clip classification must follow the active
// effect, not the mere presence of shake metadata or its offsets.
// Rest frames (including inert zero-offset shake metadata) are ROP1-B380,
// live shake frames (including zero-displacement ticks) are ROP1-B347, and
// cover wipes are ROP1-B286. Each switch is exercised independently.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  createPatchPolicy,
  getActivePatchPolicy,
  setActivePatchPolicy,
} from '../../../src/packs/rop1/domain/patches/policy.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { makeSoftwareRoom } from '../../../tools/rop-audit/rop1-scene-cpu-audit.mjs';
import { executeOne } from '../../../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';

const root = resolve(import.meta.dirname, '../../..');
const WIDTH = 240, HEIGHT = 400;
// 206x206 room: show rect (17, 97, 206, 206).

/** Recording canvas with real Canvas clip semantics (same pattern as the
 *  B286/B347/B380 suites): save/restore carry the clip, clip() intersects,
 *  drawImage/fillRect paint only inside it, get/putImageData ignore it. */
function host() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([0, 0, 0, 255], i);
  let clip = { x: 0, y: 0, w: WIDTH, h: HEIGHT }, pending = null;
  const stack = [];
  const intersect = (a, b) => {
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    const right = Math.min(a.x + a.w, b.x + b.w), bottom = Math.min(a.y + a.h, b.y + b.h);
    return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
  };
  const fill = (x, y, w, h, rgb) => {
    for (let row = Math.max(0, y); row < Math.min(HEIGHT, y + h); row++)
      for (let col = Math.max(0, x); col < Math.min(WIDTH, x + w); col++) {
        if (col < clip.x || col >= clip.x + clip.w || row < clip.y || row >= clip.y + clip.h) continue;
        pixels.set(rgb, (row * WIDTH + col) * 4);
      }
  };
  const ctx = {
    canvas: { width: WIDTH, height: HEIGHT },
    globalAlpha: 1, fillStyle: '#000',
    save() { stack.push(clip); }, restore() { clip = stack.pop() ?? { x: 0, y: 0, w: WIDTH, h: HEIGHT }; },
    beginPath() {}, rect(x, y, w, h) { pending = { x, y, w, h }; },
    clip() { if (pending) clip = intersect(clip, pending); pending = null; },
    fillRect(x, y, w, h) { fill(x, y, w, h, [0, 0, 0, 255]); },
    drawImage(source, x, y) { fill(x, y, source.width, source.height, [255, 255, 255, 255]); },
    strokeRect() {}, translate() {}, scale() {},
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4);
      for (let row = 0; row < h; row++)
        data.set(pixels.subarray(((y + row) * WIDTH + x) * 4, ((y + row) * WIDTH + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++)
        pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          ((y + row) * WIDTH + x) * 4);
    },
  };
  return {
    renderer: Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas }),
    lit: (x, y) => pixels[(y * WIDTH + x) * 4] > 20,
  };
}

// Left-edge overhang (screen x=16) + bottom overhang (screen y=303), the
// map-21/map-20 witnesses from the B380 suite.
function overhangSprites() {
  return [
    { nativeLcdClip: true, x: -1, y: 50, parts: [{ image: 0, x: 0, y: 0 }] },
    { nativeLcdClip: true, x: 50, y: 206, parts: [{ image: 0, x: 0, y: 0 }] },
  ];
}

const COVER_OUT = { kind: 'coverOut', type: 5, total: 5, counter: 0, drawCount: 5, speed: 1, step: 41 };
const COVER_IN = { kind: 'coverIn', type: 5, total: 5, counter: 5, speed: 1, step: 41 };

function paint(h, { sprites = overhangSprites(), shake, shakeActive, mapEffect = null, mode = 'patched', overrides = {} } = {}) {
  const events = [];
  const policy = createPatchPolicy({ mode, overrides, onPatchFired: (event) => events.push(event) });
  const part = { width: 30, height: 30 };
  const geometry = viewportGeometry(206, 206, 0, 0);
  if (shake) { geometry.originX += shake.dx; geometry.originY += shake.dy; }
  h.renderer.paintMap(geometry, { width: 206, height: 206 },
    sprites.map(() => [part]), sprites, [], {
      nativeCursorBoundary: true,
      mapEffect,
      ...(shake ? { nativeShake: shake } : {}),
      ...(shakeActive === undefined ? {} : { nativeShakeActive: shakeActive }),
      patchPolicy: policy,
    });
  return events;
}

const idsOf = (events) => events.map((event) => event.id);
const eventsOf = (events, id) => events.filter((event) => event.id === id);

test('rest with inert zero-offset shake metadata clips via B380, never B347', () => {
  const on = host();
  const onEvents = paint(on, { shake: { dx: 0, dy: 0 } });
  assert.equal(on.lit(16, 150), false, 'left overhang clipped at rest');
  assert.equal(on.lit(67, 303), false, 'bottom overhang clipped at rest');
  assert.equal(on.lit(18, 150), true, 'inside-room sprite still paints');
  assert.deepEqual(eventsOf(onEvents, 'ROP1-B347'), [], 'inert metadata must not report B347');
  assert.deepEqual(eventsOf(onEvents, 'ROP1-B286'), [], 'inert metadata must not report B286');

  // B380 is the rest switch: with it off (B347 still on) the overhang shows.
  const no380 = host();
  paint(no380, { shake: { dx: 0, dy: 0 }, overrides: { 'ROP1-B380': false } });
  assert.equal(no380.lit(16, 150), true, 'B347 alone does not clip at rest');

  // And with B347 off (B380 on) rest still clips.
  const no347 = host();
  paint(no347, { shake: { dx: 0, dy: 0 }, overrides: { 'ROP1-B347': false } });
  assert.equal(no347.lit(16, 150), false, 'B380 alone clips at rest');
});

test('rest without any shake metadata keeps the legacy B380 default', () => {
  const on = host();
  paint(on, {});
  assert.equal(on.lit(16, 150), false, 'no metadata: B380 clips');
  const off = host();
  paint(off, { overrides: { 'ROP1-B380': false } });
  assert.equal(off.lit(16, 150), true, 'no metadata, B380 off: native overhang');
});

test('legacy nonzero offsets without a marker are a live shake (B347)', () => {
  const on = host();
  const events = paint(on, { shake: { dx: 0, dy: 5 }, overrides: { 'ROP1-B380': false } });
  assert.equal(on.lit(16, 155), false, 'shake-shifted left overhang clipped by B347');
  assert.equal(on.lit(67, 308), false, 'row below the show rect stays black during shake');
  assert.equal(eventsOf(events, 'ROP1-B347').length, 1, 'B347 reported once for the frame');
  assert.deepEqual(eventsOf(events, 'ROP1-B347')[0].detail, { dx: 0, dy: 5, sprites: 2 });

  const off = host();
  const offEvents = paint(off, { shake: { dx: 0, dy: 5 }, overrides: { 'ROP1-B347': false } });
  assert.equal(off.lit(67, 308), true, 'B380 alone does not clip a live shake');
  assert.deepEqual(eventsOf(offEvents, 'ROP1-B347'), []);
});

test('live shake with zero displacement still classifies as B347', () => {
  for (const marker of ['option', 'object']) {
    const on = host();
    const events = paint(on, marker === 'option'
      ? { shake: { dx: 0, dy: 0 }, shakeActive: true, overrides: { 'ROP1-B380': false } }
      : { shake: { dx: 0, dy: 0, active: true }, overrides: { 'ROP1-B380': false } });
    assert.equal(on.lit(16, 150), false, `${marker} marker: zero-offset shake clips`);
    assert.equal(on.lit(67, 303), false, `${marker} marker: bottom overhang clipped`);
    assert.deepEqual(eventsOf(events, 'ROP1-B347').map((e) => e.detail),
      [{ dx: 0, dy: 0, sprites: 2 }], `${marker} marker reports B347 with zero offsets`);

    const off = host();
    paint(off, marker === 'option'
      ? { shake: { dx: 0, dy: 0 }, shakeActive: true, overrides: { 'ROP1-B347': false } }
      : { shake: { dx: 0, dy: 0, active: true }, overrides: { 'ROP1-B347': false } });
    assert.equal(off.lit(16, 150), true, `${marker} marker, B347 off: B380 does not clip a live shake`);
  }
});

test('B347 telemetry stays gated on an actual overhang', () => {
  const h = host();
  const inside = [{ nativeLcdClip: true, x: 50, y: 50, parts: [{ image: 0, x: 0, y: 0 }] }];
  const events = paint(h, { sprites: inside, shake: { dx: 0, dy: 5 }, shakeActive: true });
  assert.equal(h.lit(70, 160), true, 'fully-inside sprite still paints during shake');
  assert.deepEqual(eventsOf(events, 'ROP1-B347'), [], 'no overhang, no B347 receipt');
});

test('cover wipes classify as B286 even with shake metadata present', () => {
  const on = host();
  const events = paint(on, {
    shake: { dx: 0, dy: 0 }, mapEffect: COVER_OUT,
    overrides: { 'ROP1-B380': false, 'ROP1-B347': false },
  });
  assert.equal(on.lit(16, 150), false, 'B286 clips the left overhang during the wipe');
  assert.deepEqual(eventsOf(events, 'ROP1-B286').map((e) => e.detail),
    [{ kind: 'coverOut', sprites: 2 }]);
  assert.deepEqual(eventsOf(events, 'ROP1-B347'), []);

  const off = host();
  paint(off, {
    shake: { dx: 0, dy: 0 }, mapEffect: COVER_OUT,
    overrides: { 'ROP1-B286': false },
  });
  assert.equal(off.lit(16, 150), true, 'B380 does not clip a cover wipe (B286 context)');

  // Wipe precedence over a simultaneously live shake.
  const both = host();
  const bothEvents = paint(both, {
    shake: { dx: 0, dy: 5 }, shakeActive: true, mapEffect: COVER_IN,
  });
  assert.equal(both.lit(16, 155), false, 'wipe clip wins over shake metadata');
  assert.equal(eventsOf(bothEvents, 'ROP1-B286').length, 1);
  assert.deepEqual(eventsOf(bothEvents, 'ROP1-B347'), [], 'no B347 receipt during a wipe');
});

test('strict-original keeps the native overhang in every context', () => {
  for (const opts of [
    {},
    { shake: { dx: 0, dy: 0 } },
    { shake: { dx: 0, dy: 5 }, shakeActive: true },
    { mapEffect: COVER_OUT },
  ]) {
    const h = host();
    const events = paint(h, { ...opts, mode: 'strict-original' });
    assert.ok(h.lit(16, opts.shake?.dy ? 155 : 150), `native overhang painted for ${JSON.stringify(opts)}`);
    assert.deepEqual(idsOf(events).filter((id) => ['ROP1-B286', 'ROP1-B347', 'ROP1-B380'].includes(id)), []);
  }
});

test('host payload marks live shake apart from rest and gates B380 receipts', async () => {
  const previous = getActivePatchPolicy();
  const events = [];
  const policy = createPatchPolicy({ mode: 'patched', onPatchFired: (event) => events.push(event) });
  const h = await makeSoftwareRoom(root);
  try {
    setActivePatchPolicy(policy);
    h.session.enterMap(20);
    const snap = h.session.snapshot();
    const build = (extra) => {
      events.length = 0;
      return h.c.buildSceneState({ ...snap, shake: null, mapEffect: null, ...extra });
    };
    const receipts = () => events.filter((e) => e.id === 'ROP1-B380'
      && e.site === 'app.mapSpriteDraws.placedSpriteClip');

    const rest = build({});
    assert.equal(rest.map.nativeShakeActive, false, 'rest snapshot is not an active shake');
    assert.deepEqual(Object.keys(rest.map.nativeShake), ['dx', 'dy', 'approvedB325'],
      'inert shake metadata keeps its established shape');
    assert.deepEqual({ ...rest.map.nativeShake }, { dx: 0, dy: 0, approvedB325: true });
    assert.ok(receipts().length > 0, 'rest frames emit the host B380 receipt');
    assert.ok(rest.map.sprites.length > 0, 'map 20 placed sprites are drawn');

    const shaken = build({ shake: { dx: 0, dy: 0, callsLeft: 1, settle: true } });
    assert.equal(shaken.map.nativeShakeActive, true,
      'a live shake snapshot is active even at zero displacement');
    assert.deepEqual(Object.keys(shaken.map.nativeShake), ['dx', 'dy', 'approvedB325']);
    assert.equal(receipts().length, 0, 'no B380 receipt during a live shake (renderer owns B347)');

    const wiped = build({ mapEffect: COVER_OUT });
    assert.equal(wiped.map.nativeShakeActive, false);
    assert.equal(receipts().length, 0, 'no B380 receipt during a cover wipe (renderer owns B286)');

    build({ mapEffect: { kind: 'blind', type: 20, total: 5, counter: 0, drawCount: 5, speed: 0 } });
    assert.ok(receipts().length > 0, 'remaining effects keep the rest (B380) receipt');
  } finally {
    setActivePatchPolicy(previous);
    h.env.restore();
  }
});

test('covered settled coverOut frame emits no B380 receipt and real rest after coverIn resumes them', async () => {
  const previous = getActivePatchPolicy();
  const events = [];
  const policy = createPatchPolicy({ mode: 'patched', onPatchFired: (event) => events.push(event) });
  const h = await makeSoftwareRoom(root);
  try {
    setActivePatchPolicy(policy);
    h.session.enterMap(20);
    const receipts = () => events.filter((event) => event.id === 'ROP1-B380'
      && event.site === 'app.mapSpriteDraws.placedSpriteClip');
    const build = () => {
      events.length = 0;
      return h.c.buildSceneState(h.session.snapshot());
    };

    // Ordinary rest on the real map-20 host: sprites are prepared, advances
    // are planned, and the B380 placed-sprite receipt fires for each sprite.
    const rest = build();
    const restSpriteCount = rest.map.sprites.length;
    assert.ok(restSpriteCount > 0, 'map 20 has placed sprites at rest');
    assert.equal(receipts().length, restSpriteCount, 'rest frames emit one B380 receipt per placed sprite');
    const restAdvances = rest.placedAdvances;

    // Real coverOut wipe through the VM: live wipe frames keep the B286
    // context (no host B380 receipt) and still prepare sprites/advances.
    executeOne(h.session, 45, [105, 0]);
    const wipeStart = h.session.snapshot();
    assert.equal(wipeStart.covered, false);
    assert.equal(wipeStart.mapEffect?.kind, 'coverOut');
    const wipeScene = build();
    assert.equal(wipeScene.map.sprites.length, restSpriteCount, 'live wipe still prepares sprites');
    assert.deepEqual(wipeScene.placedAdvances, restAdvances, 'live wipe still plans advances');
    assert.equal(receipts().length, 0, 'live wipe emits no host B380 receipt');

    // Advance to the settling frame: the VM latches covered=true, hides the
    // settled mapEffect, and keeps wait='mapEffect' for the next owner tick.
    for (let guard = 0; guard < 20 && h.session.snapshot().mapEffect !== null; guard += 1) {
      h.session.tick();
    }
    const settledSnap = h.session.snapshot();
    assert.equal(settledSnap.covered, true, 'coverOut settle latches covered');
    assert.equal(settledSnap.mapEffect, null, 'settled snapshot hides the finished mapEffect');
    assert.equal(settledSnap.wait, 'mapEffect', 'settle frame still waits for the next owner tick');
    const covered = build();
    assert.equal(covered.map.covered, true, 'scene passes covered:true to the renderer early return');
    assert.equal(covered.map.sprites.length, restSpriteCount, 'covered frame still prepares sprites');
    assert.deepEqual(covered.placedAdvances, restAdvances, 'covered frame still plans advances');
    assert.equal(receipts().length, 0, 'covered frame applies no clip and emits no host B380 receipt');

    // A real coverIn returns the same room to rest: covered clears, the wipe
    // settles, the wait drains, and ordinary rest receipts resume unchanged.
    executeOne(h.session, 45, [5, 0]);
    assert.equal(h.session.snapshot().covered, false, 'coverIn clears the covered latch');
    assert.equal(h.session.snapshot().mapEffect?.kind, 'coverIn');
    for (let guard = 0; guard < 20 && h.session.snapshot().mapEffect !== null; guard += 1) {
      h.session.tick();
    }
    assert.equal(h.session.snapshot().covered, false);
    assert.equal(h.session.snapshot().mapEffect, null);
    h.session.tick();
    const restAgainSnap = h.session.snapshot();
    assert.equal(restAgainSnap.covered, false);
    assert.equal(restAgainSnap.mapEffect, null);
    assert.equal(restAgainSnap.wait, null);
    const restAgain = build();
    assert.equal(restAgain.map.sprites.length, restSpriteCount, 'following rest still prepares sprites');
    assert.deepEqual(restAgain.placedAdvances, restAdvances, 'following rest still plans advances');
    assert.equal(receipts().length, restSpriteCount, 'following real rest resumes the B380 receipts');
  } finally {
    setActivePatchPolicy(previous);
    h.env.restore();
  }
});
