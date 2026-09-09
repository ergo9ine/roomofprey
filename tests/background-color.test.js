/** Faithful cumulative opcode-27 background inversion (native RGB565 path). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import {
  PROTECTED_565,
  invert565,
  applyInvertCount,
  pack565,
  expand565,
  deriveInvertedRgba,
  invertCountForSnapshot,
} from '../src/render/background.js';
import { Renderer } from '../src/render/renderer.js';

const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

/** Minimal synthetic map builder (same shape as vm-core tests). */
function synthMap({ id = 900, conds = ['01'], funcs = ['0e01'], imageId = 0 } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}
const synthSession = (map, overrides = {}) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
  ...overrides,
});

/** Drive every wait openly until the session goes idle. */
function driveToIdle(session, limit = 100000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return v;
    if (n++ > limit) throw new Error(`drive stall wait=${v.wait} func=${v.funcId} pc=${v.pc}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
}

// ---------- 1. exact packed formula + protected colors ----------

test('invert565 preserves exactly the three native protected colors', () => {
  assert.deepEqual([...PROTECTED_565], [0xf81f, 0xfff7, 0xf901]);
  for (const p of PROTECTED_565) {
    assert.equal(invert565(p), p);
    assert.equal(applyInvertCount(p, 1), p);
    assert.equal(applyInvertCount(p, 5), p);
  }
  assert.equal(invert565(0x0000), 0xffff);
  assert.equal(invert565(0xffff), 0x0000);
});

test('representative contract vectors invert exactly (sequential RGB565)', () => {
  const cases = [
    [0x0000, 0xffff, 0x0000],
    [0xffff, 0x0000, 0xffff],
    [0x1234, 0xedcb, 0x1234],
    [0x07e0, 0xf81f, 0xf81f],
    [0xf81f, 0xf81f, 0xf81f],
    [0xfff7, 0xfff7, 0xfff7],
    [0xf901, 0xf901, 0xf901],
  ];
  for (const [input, once, twice] of cases) {
    assert.equal(applyInvertCount(input, 1), once, `once ${input.toString(16)}`);
    assert.equal(applyInvertCount(input, 2), twice, `twice ${input.toString(16)}`);
  }
});

test('exhaustive 65536 double-inversion mismatches are exactly the three native cases', () => {
  const bad = [];
  for (let p = 0; p < 65536; p++) {
    const once = applyInvertCount(p, 1);
    const twice = applyInvertCount(once, 1);
    if (twice !== p) bad.push([p, once, twice]);
  }
  assert.deepEqual(
    bad.map(([p, once]) => [p, once]),
    [[0x0008, 0xfff7], [0x06fe, 0xf901], [0x07e0, 0xf81f]],
  );
  // Second inversion never restores these: they are protected after one op.
  for (const [, once, twice] of bad) assert.equal(twice, once);
  assert.equal(bad.length, 3);
});

test('pack/expand round-trips and boolean toggle is unfaithful', () => {
  // Bit-aligned channels (max 248/252/248), not normalized 255.
  assert.deepEqual(expand565(0xf81f), { r: 248, g: 0, b: 248 });
  assert.deepEqual(expand565(0xfff7), { r: 248, g: 252, b: 184 });
  assert.deepEqual(expand565(0xf901), { r: 248, g: 32, b: 8 });
  assert.equal(pack565(248, 0, 248), 0xf81f);
  // A boolean toggle would restore 07e0; native does not.
  assert.notEqual(applyInvertCount(0x07e0, 2), 0x07e0);
});

// ---------- 2. RGBA buffer path: source immutability, two sessions ----------

test('deriveInvertedRgba never mutates the source and is repeatable', () => {
  const src = new Uint8ClampedArray([0x12, 0x34, 0x56, 255, 248, 0, 248, 255, 10, 20, 30, 128]);
  const before = Uint8ClampedArray.from(src);
  const once = deriveInvertedRgba(src, 1);
  const again = deriveInvertedRgba(src, 1);
  assert.deepEqual(src, before); // immutable shared source cache
  assert.deepEqual(once, again); // two sessions derive identically
  assert.notDeepEqual(once, src); // non-protected pixels change
  // Alpha is preserved exactly.
  assert.equal(once[3], 255);
  assert.equal(once[11], 128);
  // Protected magenta pixel (248,0,248 -> 0xF81F) is preserved.
  assert.deepEqual([once[4], once[5], once[6]], [248, 0, 248]);
  const twice = deriveInvertedRgba(src, 2);
  assert.deepEqual(twice.slice(4, 8), Uint8ClampedArray.from([248, 0, 248, 255]));
});

test('deriveInvertedRgba count-0 is identity and sequential counts accumulate', () => {
  const src = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
  assert.deepEqual(deriveInvertedRgba(src, 0), src);
  const once = deriveInvertedRgba(src, 1);
  // black -> white, white -> black through the quantized path.
  assert.deepEqual([once[0], once[1], once[2]], [248, 252, 248]);
  assert.deepEqual([once[4], once[5], once[6]], [0, 0, 0]);
  const viaTwo = deriveInvertedRgba(src, 2);
  const step = deriveInvertedRgba(once, 1);
  assert.deepEqual(viaTwo, step);
});

// ---------- 3. VM cumulative state, resets, serialization ----------

test('opcode27 accumulates a count (not a boolean) and emits it', () => {
  const map = synthMap({ conds: ['01'], funcs: ['', '1b1b'] });
  const s = synthSession(map);
  s.loadMap(900);
  const end = driveToIdle(s);
  assert.equal(end.bgInvertCount, 2);
  assert.equal(end.mapInverted, true);
  const inv = s.drainEffects().filter((e) => e.type === 'invert');
  assert.equal(inv.length, 2);
  assert.deepEqual(inv.map((e) => e.count), [1, 2]);
});

test('fresh map load resets the inversion history', () => {
  const map = synthMap({ id: 900, conds: ['01'], funcs: ['', '1b'] });
  const s = synthSession(map);
  s.loadMap(900);
  driveToIdle(s);
  assert.equal(s.snapshot().bgInvertCount, 1);
  s.loadMap(900); // same map re-entry supplies a fresh background
  const v = driveToIdle(s);
  // Entry re-runs its single opcode27 exactly once.
  assert.equal(v.bgInvertCount, 1);
  // A map without any inversion in its entry stream resets to zero.
  const plain = synthSession(synthMap({ id: 900, conds: ['01'], funcs: ['', ''] }));
  plain.loadMap(900);
  assert.equal(driveToIdle(plain).bgInvertCount, 0);
  assert.equal(plain.snapshot().mapInverted, false);
});

test('opcode26 raw replacement resets the inversion history', () => {
  // F1: invert, invert, then raw swap to image 3.
  const map = synthMap({ conds: ['01'], funcs: ['', '1b1b1a03'] });
  const s = synthSession(map);
  s.loadMap(900);
  const end = driveToIdle(s);
  assert.equal(end.bgImageId, 3);
  assert.equal(end.bgInvertCount, 0);
  assert.equal(end.mapInverted, false);
});

test('condition4 image replacement resets the inversion history', () => {
  // Entry runs F1 (invert once); chunk 5 runs cond4 [14,6] then F2 (empty).
  const map = synthMap({ conds: ['01', '', '', '', '', 'fa0e0602'], funcs: ['', '1b', ''] });
  const s = synthSession(map);
  s.loadMap(900);
  driveToIdle(s);
  assert.equal(s.snapshot().bgInvertCount, 1);
  s.game.eventBytes = [0, 0b01000000]; // event bit 14 set
  assert.equal(s.dispatchEvent(255, 5), true);
  const end = driveToIdle(s);
  assert.equal(end.bgImageId, 6);
  assert.equal(end.bgInvertCount, 0);
  assert.equal(end.mapInverted, false);
});

test('serialize round-trips the exact count; corrupt counts throw', () => {
  const map = synthMap({ conds: ['01'], funcs: ['', '1b1b'] });
  const s = synthSession(map);
  s.loadMap(900);
  driveToIdle(s);
  const data = s.serialize();
  assert.equal(data.game.bgInvertCount, 2);
  const back = GameSession.deserialize(data, {
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  assert.equal(back.snapshot().bgInvertCount, 2);
  assert.equal(back.snapshot().mapInverted, true);
  const tampered = structuredClone(data);
  tampered.game.bgInvertCount = -1;
  assert.throws(() => GameSession.deserialize(tampered, {
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  }));
  const mismatch = structuredClone(data);
  mismatch.game.mapInverted = false; // must equal (count > 0)
  assert.throws(() => GameSession.deserialize(mismatch, {
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  }));
});

// ---------- 4. actual corpus seam: 23 opcode-27 calls incl. named windows ----------

test('actual corpus carries 23 opcode27 calls at the contracted windows', () => {
  const root = new URL('..', import.meta.url);
  const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
  let count = 0;
  const at = new Map();
  for (const map of mapsJson.maps) {
    for (const chunk of (map.functions?.chunks ?? [])) {
      const ins = decodeFunctionChunk(hex(chunk.hex), { mapId: map.id, chunkId: chunk.id });
      for (const i of ins) {
        if (i.opcode === 27) {
          count += 1;
          if (!at.has(map.id)) at.set(map.id, []);
          at.get(map.id).push([chunk.id, i.offset]);
        }
      }
    }
  }
  assert.equal(count, 23);
  for (const [mapId, chunkId, offset] of [[16, 3, 27], [16, 4, 27], [20, 23, 62], [26, 0, 23]]) {
    assert.ok((at.get(mapId) ?? []).some(([c, o]) => c === chunkId && o === offset),
      `missing opcode27 map${mapId} F${chunkId} byte${offset}`);
  }
});

test('actual opcode27 script window emits invert state the renderer consumes', async () => {
  // Real map16 F3 window: opcode27 at byte 27 (invert), then opcode26[16]
  // at byte 37 (raw reset). Drive a synthetic session through the same
  // two-instruction window shape: right after loadMap the invert has run
  // (the opcode yields) but the raw swap has not; draining to idle then
  // applies the reset. Feed the mid-window snapshot into the ACTUAL
  // renderer path (invertCountOf + derivedBackground + paintMap).
  const map = synthMap({ conds: ['01'], funcs: ['', '1b1a10'] });
  const s = synthSession(map);
  s.loadMap(900);
  const mid = s.snapshot();
  assert.equal(mid.bgInvertCount, 1);
  assert.equal(mid.mapInverted, true);
  const fx = s.drainEffects().find((e) => e.type === 'invert');
  assert.deepEqual([fx.count, fx.inverted], [1, true]);
  // The scene layer maps the snapshot through the shared helper the app
  // uses (src/app.js buildSceneState), and the renderer reads the same
  // field back: the emitted state is consumed, not dropped.
  assert.equal(invertCountForSnapshot(mid), 1);

  const log = { bg: null, sprites: 'untouched' };
  const stubCtx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {},
  };
  const renderer = new Renderer({ getContext: () => stubCtx });
  assert.equal(renderer.invertCountOf({ invertCount: invertCountForSnapshot(mid) }), 1);
  assert.equal(renderer.invertCountOf({ mapInverted: true }), 1); // legacy fallback
  assert.equal(renderer.invertCountOf({ invertCount: 0, mapInverted: false }), 0);
  // Paint path uses the derived background, never the source, and sprite
  // art is drawn from unconverted sources (layer ownership).
  const source = { tag: 'bg-src', width: 4, height: 4 };
  const sensorDerived = { tag: 'bg-derived', width: 4, height: 4 };
  renderer.derivedBackground = (src, url, count) => {
    assert.equal(src, source);
    assert.equal(url, 'bg-url');
    assert.equal(count, 1);
    log.bg = sensorDerived;
    return sensorDerived;
  };
  let paintedBg = null;
  let paintedSprites = null;
  renderer.paintMap = (geometry, bg, spriteImages, sprites) => {
    paintedBg = bg;
    paintedSprites = spriteImages;
  };
  renderer.loadImage = async (url) => (url === 'bg-url' ? source : { tag: `sprite:${url}` });
  await renderer.render({
    screen: 'scene',
    map: {
      background: { url: 'bg-url', format: 'png' },
      bgTransform: { flipH: false, flipV: false },
      invertCount: invertCountForSnapshot(mid),
      mapW: 100, mapH: 100, camera: { x: 0, y: 0 },
      sprites: [{ images: [{ url: 's0', format: 'png' }], parts: [], x: 1, y: 2 }],
      markers: [],
    },
    overlay: null, effectSprite: null, effectImage: null,
    face: null, frame: null, name: null, text: null, popup: null, icons: null,
  });
  // The wired scene path called derivedBackground with the emitted count
  // and painted the derived canvas (paintMap override records it).
  assert.equal(log.bg, sensorDerived);
  assert.equal(paintedBg, sensorDerived);
  assert.equal(paintedSprites.length, 1);
  // Draining the window then applies the raw swap, which resets history
  // exactly like native Map_changeMapImg (map16 F3 byte37 op26[16]).
  const end = driveToIdle(s);
  assert.equal(end.bgImageId, 16);
  assert.equal(end.bgInvertCount, 0);
  assert.equal(end.mapInverted, false);
});

test('renderer scene paint converts only the background (sprites untouched)', async () => {
  const seen = [];
  const stubCtx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {},
    drawImage: (src) => { seen.push(src && src.tag); },
  };
  const renderer = new Renderer({ width: 0, height: 0, getContext: () => stubCtx });
  const bgSrc = { tag: 'bg-src', width: 2, height: 2 };
  const bgConv = { tag: 'bg-conv', width: 2, height: 2 };
  const sprArt = { tag: 'sprite-art', width: 2, height: 2 };
  renderer.loadImage = async (url) => {
    if (url === 'bg') return bgSrc;
    if (url === 's0') return sprArt;
    throw new Error(`unexpected load ${url}`);
  };
  renderer.derivedBackground = (src, url, count) => {
    assert.equal(src, bgSrc);
    assert.equal(count, 2);
    return bgConv;
  };
  await renderer.render({
    screen: 'scene',
    map: {
      background: { url: 'bg', format: 'png' },
      bgTransform: { flipH: false, flipV: false },
      invertCount: 2,
      mapW: 100, mapH: 100, camera: { x: 0, y: 0 },
      sprites: [{ images: [{ url: 's0', format: 'png' }], parts: [{ image: 0, x: 0, y: 0 }], x: 5, y: 5 }],
      markers: [],
    },
    overlay: null, effectSprite: null, effectImage: null,
    face: null, frame: null, name: null, text: null, popup: null, icons: null,
  });
  assert.ok(seen.includes('bg-conv'), 'converted background must paint');
  assert.ok(!seen.includes('bg-src'), 'raw source must never paint when inverted');
  assert.ok(seen.includes('sprite-art'), 'sprite art paints from its own source');
});

test('host scene plumbing and renderer read the same invertCount field', () => {
  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.ok(appSrc.includes('invertCount: invertCountForSnapshot(snap)'),
    'app buildSceneState must forward the cumulative count');
  const rendererSrc = fs.readFileSync(new URL('../src/render/renderer.js', import.meta.url), 'utf8');
  assert.ok(rendererSrc.includes('invertCountOf(showMap)'),
    'renderer scene paint must consume the map invertCount');
  assert.ok(rendererSrc.includes('derivedBackground('),
    'renderer must derive (never CSS-filter or mutate) the background');
});
