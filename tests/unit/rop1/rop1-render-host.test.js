// Consolidated unit suite (8 source files): tests/unit/rop1/rop1-render-host.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { hitTest, resolveSceneLayout } from '../../../src/game/player-actions.js';
import { decodeFunctionChunk } from '../../../src/game/script.js';
import { GameSession } from '../../../src/game/vm.js';
import * as P2 from '../../../src/packs/rop2/render/prim565.js';
import * as P3 from '../../../src/packs/rop3/render/prim565.js';
import { applyInvertCount, deriveInvertedRgba, expand565, invert565, invertCountForSnapshot, pack565 as __imp_0_pack565, PROTECTED_565 } from '../../../src/render/background.js';
import { ASCII_ADVANCE, ASCII_EXTENT, composeKoreanGlyphBytes, createBitmapFont, extentForChar, ICON_PIXEL_OFFSET, ICON_PRINTABLE_ADVANCE, isFontData, KOREAN_ADVANCE, KOREAN_EXTENT, KS_COUNT, ksIndexForPair, RFTC_LENGTH, RFTE_LENGTH, RFTK_LENGTH, RFTT_LENGTH, ROW_UNION, rowUnionOfAll } from '../../../src/render/font.js';
import { paintNativeAlphaRect } from '../../../src/render/native-alpha.js';
import { buildNativeChoicePlan, paintNativeChoice } from '../../../src/render/native-choice.js';
import { BACKDROP_DIM_ALPHA, backdropAlphaForCounter, CANCEL_GLYPH, COLORS as __imp_2_COLORS, confirmationPlan, deleteNoticePlan, DIM_ALPHA, drawFrameForCounter, ENDING_DETAIL, endingDetailPlan, endingGridPlan, HEADING_CONFIRM, HEADING_ENDING, mainMenuPlan, MENU_BACKDROP, NEW_HEADING, newGamePlan, NOTEBOOK_CONFIRM, NOTEBOOK_ENDING, paintMenuPlan, paintMenuPlanGuarded, prepareAndPaintMenu } from '../../../src/render/native-title-menu.js';
import { Renderer } from '../../../src/render/renderer.js';
import { layoutText } from '../../../src/render/text.js';
import { directionParts, loadSprites, safeDirectionParts } from '../../../src/resources/sprites.js';
import { createNativeChoice } from '../../../src/ui/native-choice.js';
import { createNativeTitleMenu, describeControls, describeEndingDetail, describeEndingGrid, normalizeEndingSource } from '../../../src/ui/native-title-menu.js';
import { COLORS as __imp_1_COLORS, nativeAlpha565 } from '../../../tools/rop-audit/rop1-alpha-cpu-audit.mjs';
import { createSoftwareCanvas, sha, stripPngGamma } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { assertOverlayPaintReport, OVERLAY_PAINT_TARGETS } from '../../headless/overlay-paint.mjs';
import { hostContext } from '../../helpers/s07-host.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path, { dirname, extname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/background-color.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("background-color", async () => {
      const pack565 = __imp_0_pack565;
/** Faithful cumulative opcode-27 background inversion (native RGB565 path). */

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
  const root = new URL('..', __TESTS_URL);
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
  const appSrc = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  assert.ok(appSrc.includes('invertCount: invertCountForSnapshot(snap)'),
    'app buildSceneState must forward the cumulative count');
  const rendererSrc = fs.readFileSync(new URL('../src/render/renderer.js', __TESTS_URL), 'utf8');
  assert.ok(rendererSrc.includes('invertCountOf(showMap)'),
    'renderer scene paint must consume the map invertCount');
  assert.ok(rendererSrc.includes('derivedBackground('),
    'renderer must derive (never CSS-filter or mutate) the background');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/font.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("font", async () => {
const C = new Uint8Array(readFileSync('.analysis/records/0461-19f61957.bin'));
const E = new Uint8Array(readFileSync('.analysis/records/0462-19f61959.bin'));
const K = new Uint8Array(readFileSync('.analysis/records/0463-19f6195f.bin'));
const T = new Uint8Array(readFileSync('.analysis/records/0464-19f61968.bin'));
const fontJson = JSON.parse(readFileSync('public/assets/font.json', 'utf-8'));

test('raw lengths are exact', () => {
  assert.equal(C.length, RFTC_LENGTH);
  assert.equal(E.length, RFTE_LENGTH);
  assert.equal(K.length, RFTK_LENGTH);
  assert.equal(T.length, RFTT_LENGTH);
  assert.equal(RFTC_LENGTH, 199);
  assert.equal(RFTE_LENGTH, 1045);
  assert.equal(RFTK_LENGTH, 7920);
  assert.equal(RFTT_LENGTH, 4700);
});

test('font.json provenance matches raw sources', () => {
  assert.equal(fontJson.schemaVersion, 1);
  assert.equal(fontJson.source.rftc.sha256, hashHex(C));
  assert.equal(fontJson.source.rfte.sha256, hashHex(E));
  assert.equal(fontJson.source.rftk.sha256, hashHex(K));
  assert.equal(fontJson.source.rftt.sha256, hashHex(T));
  assert.equal(fontJson.source.rftc.size, 199);
  assert.equal(fontJson.source.rfte.size, 1045);
  assert.equal(fontJson.source.rftk.size, 7920);
  assert.equal(fontJson.source.rftt.size, 4700);
  assert.ok(isFontData(fontJson));
});

function hashHex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

test('provenance hashes are the proven values', () => {
  assert.equal(hashHex(C), '004bca4b276b37668f80e96884dc4ec988e55e84ed461392c35ec402796358b7');
  assert.equal(hashHex(E), '07a3ef04312c077f6467fcd8fbc96c3abcf611988053a3df64d012af4ac0ca95');
  assert.equal(hashHex(K), '84558af7788471a48bcbd1594ac08d7c0196b1d8a15665eeb94043e05c51c2d2');
  assert.equal(hashHex(T), 'a6ec38dffa5a50f5bdb0a58940783194d596f59a4561e7663c1bc5f1d4491246');
});

test('KS index bounds cover all 2350 pairs', () => {
  assert.equal(ksIndexForPair(0xb0, 0xa1), 0);
  assert.equal(ksIndexForPair(0xc8, 0xfe), 2349);
  assert.equal(ksIndexForPair(0xb1, 0xa8), 101);
  assert.throws(() => ksIndexForPair(0xaf, 0xa1), RangeError);
  assert.throws(() => ksIndexForPair(0xb0, 0xa0), RangeError);
  assert.throws(() => ksIndexForPair(0xc9, 0xfe), RangeError);
  let count = 0;
  for (let lead = 0xb0; lead <= 0xc8; lead++) {
    for (let trail = 0xa1; trail <= 0xfe; trail++) {
      const idx = ksIndexForPair(lead, trail);
      assert.ok(idx >= 0 && idx < KS_COUNT);
      count += 1;
    }
  }
  assert.equal(count, 2350);
});

test('all 2350 pairs decode via euc-kr and preserve native T', () => {
  const decoder = new TextDecoder('euc-kr', { fatal: true });
  for (let lead = 0xb0; lead <= 0xc8; lead++) {
    for (let trail = 0xa1; trail <= 0xfe; trail++) {
      const idx = ksIndexForPair(lead, trail);
      const key = decoder.decode(Uint8Array.of(lead, trail));
      assert.equal(key, fontJson.unicodeKeys[idx]);
      const j = (T[2 * idx] << 8) | T[2 * idx + 1];
      const flat = fontJson.koreanBytes.slice(idx * 22, idx * 22 + 22);
      const recomposed = composeKoreanGlyphBytes(C, K, T, idx);
      assert.deepEqual(flat, [...recomposed]);
      assert.ok(j >= 0 && j <= 0xffff);
    }
  }
});

test('three APK anomalies preserved, not recomputed', () => {
  const decoder = new TextDecoder('euc-kr', { fatal: true });
  const cases = [
    { idx: 101, lead: 0xb1, trail: 0xa8, char: '괩', point: 'U+AD29', johab: 0x89f1 },
    { idx: 426, lead: 0xb4, trail: 0xd3, char: '닒', point: 'U+B2D2', johab: 0x93af },
    { idx: 1298, lead: 0xbd, trail: 0xed, char: '쏀', point: 'U+C3C0', johab: 0xb157 },
  ];
  for (const c of cases) {
    assert.equal(ksIndexForPair(c.lead, c.trail), c.idx);
    const key = decoder.decode(Uint8Array.of(c.lead, c.trail));
    assert.equal(key, c.char);
    assert.equal(`U+${key.codePointAt(0).toString(16).toUpperCase()}`, c.point);
    assert.equal((T[2 * c.idx] << 8) | T[2 * c.idx + 1], c.johab);
    assert.equal(fontJson.unicodeKeys[c.idx], c.char);
  }
  // idx101 standard Johab would be 0x89f3; APK has 0x89f1.
  assert.notEqual((T[2 * 101] << 8) | T[2 * 101 + 1], 0x89f3);
});

test('independent golden rows from read-only audit (composition unchanged)', () => {
  const hexOf = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const font = createBitmapFont(fontJson);
  const goldens = {
    '검': '7c40044005c00840704000403fc0204020403fc00000',
    '은': '1f0020801f0000007fc000000000200020003f800000',
    '방': '448044807cc044807c8000801f00208020801f000000',
    '?': '7008083020002000000000',
    'A': '20505088f8888800000000',
    '괩': '7d40054005c0054015407f403fc0204020403fc00000',
    '닒': '40404040404040407f4000403fc005003d0022803c40',
    '쏀': '1540154017402b40514001401f80204020401f800000',
  };
  for (const [ch, hex] of Object.entries(goldens)) {
    const g = font.glyphForChar(ch);
    if (g.kind === 'korean') assert.equal(hexOf(g.bytes), hex, `golden ${ch}`);
    else assert.equal(hexOf(g.rowBytes), hex, `golden ${ch}`);
  }
});

test('occupied extents and icon geometry (wrap/draw only, no composition change)', () => {
  assert.equal(KOREAN_EXTENT, 10);
  assert.equal(ASCII_EXTENT, 6);
  assert.equal(ICON_PIXEL_OFFSET, 3);
  assert.equal(ICON_PRINTABLE_ADVANCE, 7);
  assert.equal(extentForChar('A'), 6);
  assert.equal(extentForChar('가'), 10);
  assert.equal(extentForChar(' '), 6);
  const font = createBitmapFont(fontJson);
  assert.equal(font.extentForChar('A'), 6);
  assert.equal(font.extentForChar('검'), 10);
});

test('composition offsets stay in bounds and row union is 0xffc0', () => {
  const flat = Uint8Array.from(fontJson.koreanBytes);
  assert.equal(rowUnionOfAll(flat), ROW_UNION);
  assert.equal(ROW_UNION, 0xffc0);
  for (let idx = 0; idx < KS_COUNT; idx++) {
    const g = composeKoreanGlyphBytes(C, K, T, idx);
    assert.equal(g.length, 22);
  }
  assert.throws(() => composeKoreanGlyphBytes(C, K, T, -1), RangeError);
  assert.throws(() => composeKoreanGlyphBytes(C, K, T, 2350), RangeError);
});

test('BitmapFont lookup, advances, immutability, no Buffer', () => {
  const font = createBitmapFont(fontJson);
  assert.ok(Object.isFrozen(font));
  const ga = font.glyphForChar('가');
  assert.equal(ga.kind, 'korean');
  assert.equal(ga.advance, KOREAN_ADVANCE);
  assert.equal(ga.advance, 11);
  const a = font.glyphForChar('A');
  assert.equal(a.kind, 'ascii');
  assert.equal(a.advance, ASCII_ADVANCE);
  assert.equal(a.rowBytes.length, 11);
  // ASCII E row for 'A' matches raw record bytes.
  const rawA = [...E.slice((65 - 32) * 11, (65 - 32) * 11 + 11)];
  assert.deepEqual([...a.rowBytes], rawA);
  assert.equal(font.advanceForChar(' '), 7);
  const missing = font.glyphForChar('€');
  assert.equal(missing.kind, 'missing');
  const diag = font.missingGlyph('€');
  assert.match(diag.message, /missing glyph/);
  assert.equal(diag.codePoint, 'U+20AC');
  assert.throws(() => font.missingGlyph('A'), RangeError);
  // drawing uses Canvas2D fillRect with custom color + center support
  const calls = [];
  const ctx = { fillStyle: '', fillRect(x, y, w, h) { calls.push([x, y, w, h, this.fillStyle]); } };
  const adv = font.drawGlyph(ctx, 'A', 3, 5, '#e39c54');
  assert.equal(adv, 7);
  assert.ok(calls.length > 0 && calls.every((c) => c[4] === '#e39c54'));
  const centered = font.drawLine(ctx, 'A', 0, 0, { color: '#fff', align: 'center', boxWidth: 21 });
  assert.equal(centered.width, 7);
  assert.throws(() => font.drawLine(ctx, 'A', 0, 0, { align: 'center' }), TypeError);
  const src = readFileSync('src/render/font.js', 'utf-8');
  assert.ok(!src.includes('Buffer.'), 'src must not use Buffer');
  assert.ok(!src.includes('node:buffer'), 'src must not use node:buffer');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-choice-alpha-raster.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-choice-alpha-raster", async () => {
      const COLORS = __imp_1_COLORS;
// Finite raster regressions for Pack1 drawSelectBar. The expected words below
// are ELF-derived controls, not a fresh guest execution or full-frame verdict.
// Reviewed ELF SHA256 efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930:
// DM_FillRectAlphaRGB 0x32b0c / RGB565 arm 0x32cc4..0x32d48;
// DM_DrawLineAlphaRGB 0x32920 -> DM_ProcAlphaRGB 0x3282c.
// Proof receipt SHA256 f1fe2096059f76f53857775160a5844e3b89be9dadb839f85b0bd8d0fbf13b03
// (rop1-choice-alpha-elf-proof-2026-10-02-v1.json). Embed its small controls
// here so the ignored scratch receipt is not a test runtime dependency.

const ROOT = resolve(__TESTS_DIR, '..');
const ALPHAS = [0, 210, 255];
const CONTROLS = [
  { dst: [56, 132, 216], gray: 0, words: [0x3c3b, 0x08a4, 0x0000] },
  { dst: [56, 132, 216], gray: 150, words: [0x3c3b, 0x8494, 0x94b2] },
  { dst: [200, 80, 32], gray: 0, words: [0xca84, 0x2060, 0x0000] },
  { dst: [200, 80, 32], gray: 150, words: [0xca84, 0x9c50, 0x94b2] },
  { dst: [255, 255, 255], gray: 0, words: [0xffff, 0x2965, 0x0000] },
  { dst: [255, 255, 255], gray: 150, words: [0xffff, 0xa534, 0x94b2] },
];
const BASE = CONTROLS[0].dst;
const pack565 = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
const truncatedRgba = word => [(word >>> 11) << 3, ((word >>> 5) & 63) << 2, (word & 31) << 3, 255];
const pixel = (ctx, x, y) => [...ctx.getImageData(x, y, 1, 1).data];
const fillBase = (ctx, rgb = BASE) => {
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgb(${rgb.join(',')})`;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
};

// This proxy forwards every operation to an actual native software Canvas.
// It records calls for no-write assertions; it does not simulate any pixels.
function trackedContext(actual, missing = null) {
  const calls = [];
  const ctx = new Proxy(actual, {
    get(target, key) {
      if (key === missing) return undefined;
      const value = Reflect.get(target, key, target);
      if (typeof value !== 'function') return value;
      return (...args) => { calls.push([key, ...args]); return value.apply(target, args); };
    },
    set(target, key, value) { return Reflect.set(target, key, value, target); },
  });
  return { ctx, calls };
}
const visibleWrites = calls => calls.filter(([kind]) => ['fillRect', 'drawImage', 'strokeRect', 'putImageData'].includes(kind));

async function withCanvas(run) {
  const env = createSoftwareCanvas(ROOT, { gammaControl: true });
  try { await run(env); } finally { env.restore(); }
}
async function originalChoiceAssets(env) {
  const record = env.manifest.records.find(row => row.name === 'p/RMGM');
  assert.ok(record && record.imageIds.length > 1, 'original p/RMGM cursor record required');
  const entry = env.manifest.images.find(row => row.id === record.imageIds[1]);
  assert.ok(entry, 'original p/RMGM[1] image required');
  const bytes = readFileSync(resolve(ROOT, 'public', entry.src.slice(1)));
  assert.equal(sha(bytes), entry.id, 'cursor pixels must be the manifest-pinned original asset');
  const image = await env.api.loadImage(stripPngGamma(bytes));
  const cursor = env.createCanvas(image.width, image.height);
  cursor.getContext('2d').drawImage(image, 0, 0);
  const font = createBitmapFont(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/font.json'), 'utf8')));
  return { font, rmgm: [null, cursor] };
}

test('actual Canvas alpha pixels match 18 ELF-derived controls at alpha 0/210/255', () => withCanvas(env => {
  for (const c of CONTROLS) for (let i = 0; i < ALPHAS.length; i++) {
    const ctx = env.createCanvas(3, 3).getContext('2d');
    fillBase(ctx, c.dst);
    paintNativeAlphaRect(ctx, { x: 1, y: 1, w: 1, h: 1 }, ALPHAS[i], [c.gray, c.gray, c.gray]);
    assert.equal(pack565(pixel(ctx, 1, 1)), c.words[i], `dst=${c.dst} gray=${c.gray} alpha=${ALPHAS[i]}`);
    // Alpha 0 returns before quantization: white stays raw 255, not 248/252.
    assert.deepEqual(pixel(ctx, 1, 1), ALPHAS[i] === 0 ? [...c.dst, 255] : truncatedRgba(c.words[i]));
    assert.deepEqual(pixel(ctx, 0, 0), [...c.dst, 255], 'outside the rectangle is byte-preserved');
  }
}));

test('alpha 255 keeps the independently calibrated /256 channel boundary, rather than becoming an opaque Canvas fill', () => withCanvas(env => {
  for (const [dst, src] of COLORS) {
    const ctx = env.createCanvas(1, 1).getContext('2d');
    fillBase(ctx, dst);
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 1, h: 1 }, 255, src);
    assert.equal(pack565(pixel(ctx, 0, 0)), nativeAlpha565(dst, src, 255));
  }
  const ctx = env.createCanvas(1, 1).getContext('2d');
  fillBase(ctx, [0, 0, 0]);
  paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 1, h: 1 }, 255, [128, 128, 128]);
  assert.deepEqual(pixel(ctx, 0, 0), [120, 124, 120, 255]);
  assert.equal(pack565(pixel(ctx, 0, 0)), 0x7bef);
  assert.notEqual(pack565(pixel(ctx, 0, 0)), pack565([128, 128, 128]));
}));

test('zero alpha and rectangles clipped entirely away make no pixel reads or writes', () => withCanvas(env => {
  const actual = env.createCanvas(7, 6).getContext('2d');
  fillBase(actual, [255, 255, 255]);
  const before = Buffer.from(actual.getImageData(0, 0, 7, 6).data);
  const { ctx, calls } = trackedContext(actual);
  paintNativeAlphaRect(ctx, { x: -2, y: -2, w: 20, h: 20 }, 0, [150, 150, 150]);
  for (const rect of [{ x: 7, y: 0, w: 2, h: 6 }, { x: 0, y: 6, w: 7, h: 2 }, { x: -3, y: 0, w: 2, h: 6 }]) {
    paintNativeAlphaRect(ctx, rect, 210, [150, 150, 150]);
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(Buffer.from(actual.getImageData(0, 0, 7, 6).data), before);
}));

test('explicit framebuffer clipping preserves every outside pixel at alpha 0/210/255', () => withCanvas(env => {
  for (let i = 0; i < ALPHAS.length; i++) {
    const ctx = env.createCanvas(7, 6).getContext('2d');
    fillBase(ctx);
    paintNativeAlphaRect(ctx, { x: -2, y: 4, w: 5, h: 7 }, ALPHAS[i], [150, 150, 150]);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) {
      const expected = x < 3 && y >= 4 && ALPHAS[i] !== 0 ? truncatedRgba(CONTROLS[1].words[i]) : [...BASE, 255];
      assert.deepEqual(pixel(ctx, x, y), expected, `alpha=${ALPHAS[i]} pixel=${x},${y}`);
    }
  }
}));

test('production choice paints the center and all four endpoint-inclusive vertical edges with ELF-derived RGB565 alpha', () => withCanvas(async env => {
  const assets = await originalChoiceAssets(env);
  const renderer = new Renderer(env.createCanvas(240, 400));
  renderer.setFont(assets.font);
  const choice = createNativeChoice({ id: 'raster-edges', labels: ['가', '나'], W: 240, H: 400 });
  choice.handleKey('Enter'); // phase 8: both rows unselected; cursor cannot cover an edge probe.
  fillBase(renderer.ctx);
  renderer.ctx.globalAlpha = 0.37;
  const priorAlpha = renderer.ctx.globalAlpha;
  assert.equal(paintNativeChoice(renderer, buildNativeChoicePlan(choice.snapshot()), assets).status, 'painted');
  assert.equal(renderer.ctx.globalAlpha, priorAlpha, 'the caller state is restored');
  const expected = truncatedRgba(CONTROLS[0].words[1]);
  for (const y of [149, 176]) {
    for (let dy = 0; dy < 20; dy++) assert.deepEqual(pixel(renderer.ctx, 100, y + dy), expected);
    // Approved ROP1-B152 (S10-01): the outer lines run y+2..y+17 (h-3), so
    // both corner profiles mirror; the APK stopped them at y+16 (h-4).
    for (const [x, first, last] of [[32, 2, 17], [207, 2, 17], [33, 1, 18], [206, 1, 18]]) {
      for (let dy = first; dy <= last; dy++) assert.deepEqual(pixel(renderer.ctx, x, y + dy), expected, `edge=${x} endpoint=${y + dy}`);
      assert.deepEqual(pixel(renderer.ctx, x, y + first - 1), [...BASE, 255]);
      assert.deepEqual(pixel(renderer.ctx, x, y + last + 1), [...BASE, 255]);
    }
    assert.deepEqual(pixel(renderer.ctx, 100, y + 20), [...BASE, 255]);
    assert.deepEqual(pixel(renderer.ctx, 208, y + 10), [...BASE, 255]);
  }
  for (let y = 169; y < 176; y++) assert.deepEqual(pixel(renderer.ctx, 100, y), [...BASE, 255], 'the row gap stays clear');
}));

test('Approved ROP1-B152 (S10-01): the production choice bar corner profile is symmetric', () => withCanvas(async env => {
  const assets = await originalChoiceAssets(env);
  const renderer = new Renderer(env.createCanvas(240, 400));
  renderer.setFont(assets.font);
  const choice = createNativeChoice({ id: 's10-01-corners', labels: ['가', '나'], W: 240, H: 400 });
  // EventMgr_drawSelect 0x35b30 phase 8: both bars unselected, no cursor art.
  choice.handleKey('Enter');
  fillBase(renderer.ctx);
  assert.equal(paintNativeChoice(renderer, buildNativeChoicePlan(choice.snapshot()), assets).status, 'painted');
  const background = [...BASE, 255];
  const changed = (x, y) => {
    const p = renderer.ctx.getImageData(x, y, 1, 1).data;
    return p[0] !== background[0] || p[1] !== background[1] || p[2] !== background[2];
  };
  const edgeProfile = (top) => {
    const profile = [];
    for (let dy = 0; dy < 20; dy++) {
      let left = null;
      let right = null;
      for (let x = 32; x <= 207; x++) {
        if (changed(x, top + dy)) { if (left === null) left = x; right = x; }
      }
      profile.push([left, right]);
    }
    return profile;
  };
  // drawSelectBar 0x358d0 (0x35984 y+2 start, 0x35990 y+h-4 end in the APK;
  // Approved ROP1-B152 ends the outer lines at y+h-3). Shipped map-0 bar
  // geometry: x=32, y=149, w=176, h=20.
  const symmetric = [[34, 205], [33, 206], ...Array(16).fill([32, 207]), [33, 206], [34, 205]];
  assert.deepEqual(edgeProfile(149), symmetric, 'left/right corner profile mirrors at both ends');
  assert.deepEqual(edgeProfile(176), symmetric, 'second row uses the same literal geometry');
  // Nothing outside the two bar rectangles is touched: the extra corner row
  // is the only change versus the APK's asymmetric y+h-4 end.
  for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
    if ((x >= 32 && x <= 207 && y >= 149 && y <= 168) || (x >= 32 && x <= 207 && y >= 176 && y <= 195)) continue;
    assert.equal(changed(x, y), false, `outside the bars pixel=${x},${y}`);
  }
}));

test('choice alpha applies only to bars; the recovered bitmap font and original cursor still paint opaque', () => withCanvas(async env => {
  const assets = await originalChoiceAssets(env);
  const renderer = new Renderer(env.createCanvas(240, 400));
  renderer.setFont(assets.font);
  const plan = buildNativeChoicePlan(createNativeChoice({ id: 'opaque-art', labels: ['가', '나'], W: 240, H: 400 }).snapshot());
  fillBase(renderer.ctx);
  const expected = env.createCanvas(240, 400).getContext('2d');
  fillBase(expected);
  assets.font.drawLine(expected, '가', 39, 154, { color: '#ffffff' });
  assets.font.drawLine(expected, '나', 39, 181, { color: 'rgb(57,57,57)' });
  expected.drawImage(assets.rmgm[1], 32, 149);
  const out = paintNativeChoice(renderer, { ...plan, alpha: 0 }, assets);
  assert.equal(out.status, 'painted');
  assert.deepEqual(Buffer.from(renderer.ctx.getImageData(0, 0, 240, 400).data), Buffer.from(expected.getImageData(0, 0, 240, 400).data));
  assert.deepEqual(pixel(renderer.ctx, 100, 149), [...BASE, 255], 'zero-alpha bars leave their background intact');
  fillBase(renderer.ctx);
  paintNativeChoice(renderer, plan, assets);
  assert.deepEqual(pixel(renderer.ctx, 100, 149), truncatedRgba(CONTROLS[1].words[1]), 'the selected gray150 bar takes the native blend');
}));

test('a choice target missing either pixel-access method fails before any visible write', () => withCanvas(async env => {
  const assets = await originalChoiceAssets(env);
  const plan = buildNativeChoicePlan(createNativeChoice({ id: 'pixel-access', labels: ['가', '나'], W: 240, H: 400 }).snapshot());
  for (const method of ['getImageData', 'putImageData']) {
    const actual = env.createCanvas(240, 400).getContext('2d');
    fillBase(actual);
    const before = Buffer.from(actual.getImageData(0, 0, 240, 400).data);
    const tracked = trackedContext(actual, method);
    assert.throws(() => paintNativeChoice({ ctx: tracked.ctx, font: assets.font }, plan, assets), /RGB565 pixel context required/);
    assert.equal(visibleWrites(tracked.calls).length, 0);
    assert.deepEqual(Buffer.from(actual.getImageData(0, 0, 240, 400).data), before);
  }
}));

test('ordinary shared Renderer Canvas drawing keeps its existing source-over contract', () => withCanvas(env => {
  const source = env.createCanvas(1, 1);
  fillBase(source.getContext('2d'), [150, 150, 150]);
  const renderer = new Renderer(env.createCanvas(240, 400));
  fillBase(renderer.ctx);
  const expected = env.createCanvas(240, 400).getContext('2d');
  fillBase(expected);
  expected.globalAlpha = 0.5; expected.drawImage(source, 10, 11); expected.globalAlpha = 1;
  renderer.drawAnchored(source, 10, 11, 9, 0.5);
  assert.deepEqual(pixel(renderer.ctx, 10, 11), pixel(expected, 10, 11));
  assert.equal(renderer.ctx.globalAlpha, 1);
  assert.notEqual(pack565(pixel(renderer.ctx, 10, 11)), CONTROLS[1].words[1], 'ordinary Canvas draws do not opt into choice alpha210');
}));

// Other packs own their alpha domains. Reuse their committed guest-executed
// primitive vectors, without spawning a CPU oracle or claiming whole-pack QA.
for (const [pack, api] of [[2, P2], [3, P3]]) {
  test(`Pack${pack} alpha rectangle calls retain their own committed native framebuffer vectors`, () => {
    const fixture = JSON.parse(readFileSync(resolve(ROOT, `tests/fixtures/rop${pack}-parity-primitives/native-vectors.json`), 'utf8'));
    const cases = fixture.cases.filter(row => row.fn === 'DM_FillRectAlphaRGB');
    assert.ok(cases.length >= 3, 'native alpha-domain canaries must include more than a zero-alpha case');
    for (const c of cases) {
      let state = (c.seed >>> 0) || 1;
      const words = new Uint16Array(240 * 400);
      for (let i = 0; i < words.length; i++) {
        state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0;
        words[i] = state >>> 16;
      }
      // Both primitive modules accept this shared framebuffer shape; Pack3
      // does not re-export Pack2's array-adapter factory under that name.
      api.dmFillRectAlphaRGB(P2.rop2ArrayFb565(240, 400, words), ...c.args);
      const digest = createHash('sha256').update(Buffer.from(words.buffer, words.byteOffset, words.byteLength)).digest('hex');
      assert.equal(digest, c.sha256, `Pack${pack} ${c.fn} args=${c.args}`);
    }
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-title-menu-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-title-menu-render", async () => {
      const COLORS = __imp_2_COLORS;
const here = path.dirname(fileURLToPath(__TESTS_URL));
const spritesJson = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'));
const sprites = loadSprites(spritesJson);
const rcm = sprites.get('s/RCM');
const rcno = sprites.get('s/RCNO');
const font = createBitmapFont(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'font.json'), 'utf8')));
const catalogs = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'catalogs.json'), 'utf8'));
const linkedText = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8'));

const STATIC_CHILD = [28, 22, 25, 18, 3, 6, 15, 0, 12];
const ANIM_CHILDREN = [[29, 30], [23, 24], [26, 27], [19, 20], [4, 5], [7, 8], [16, 17], [1, 2], [13, 14]];

const PREVIEW = Object.freeze({ mapTitle: '5층 창고', playtime: '01:23:45', route: 1 });
const LOAD_TEXT = Object.freeze({
  0: '신규 데이터를 작성합니다',
  1: '데이터를 불러 게임을 시작합니다.',
  2: 'OK',
  4: 'no data',
  5: '이전 데이터는 삭제됩니다 새로 하시겠습니까?',
  6: '이어하기',
  7: '2회차 재도전',
});
const loadText = (id) => {
  if (!Object.hasOwn(LOAD_TEXT, id)) throw new RangeError(`no load text ${id}`);
  return LOAD_TEXT[id];
};

function controllerFor(view, options = {}) {
  // Handoff long past (HandsOnFrame_Finalize 0x490a0 /
  // TitleFrame_KeyPressed 0x5e1f0-0x5e204 gate open): these plans cover
  // post-handoff views, not the ~0.5s title input gate.
  const controller = createNativeTitleMenu({ hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000, ...options });
  controller.pressKey('ok');
  if (view === 'main') return controller;
  controller.pressKey('ok');
  if (view === 'new') return controller;
  throw new Error(`unsupported view ${view}`);
}

test('s/RCM proves 9 sequences of 13 frames; static direction2 frame0 only', () => {
  assert.equal(rcm.parsed.sequenceCount, 9);
  for (const sequence of rcm.parsed.sequences) {
    assert.equal(sequence.frameCount, 13);
    sequence.frames.forEach((frame, index) => {
      const staticParts = frame.directions[1].parts;
      if (index === 0) assert.equal(staticParts.length, 1);
      else assert.equal(staticParts.length, 0);
    });
  }
});

test('static rows use the exact s/RMM child per sequence; animation uses variants plus scratch 21', () => {
  for (const sequence of rcm.parsed.sequences) {
    const seq = sequence.index;
    const staticParts = directionParts(rcm, seq, 0, 2);
    assert.equal(staticParts.length, 1);
    assert.equal(staticParts[0].image, STATIC_CHILD[seq]);
    const animated = new Set();
    for (let frame = 0; frame < 13; frame++) {
      for (const part of directionParts(rcm, seq, frame, 1)) animated.add(part.image);
    }
    assert.deepEqual([...animated].sort((a, b) => a - b), [STATIC_CHILD[seq], ...ANIM_CHILDREN[seq], 21].sort((a, b) => a - b));
  }
});

test('sprite parts keep original signed offsets, order, and child index', () => {
  const parts = directionParts(rcm, 3, 0, 2);
  assert.deepEqual({ ...parts[0] }, { index: 0, flags: 0, image: 18, x: -27, y: -17, hex: '0012e5ef' });
  const animated = directionParts(rcm, 3, 0, 1);
  assert.equal(animated.length, 6);
  assert.ok(animated.every((part) => Number.isInteger(part.x) && Number.isInteger(part.y)));
});

test('main plan: proven rows, origins, selected animation, dim alpha', () => {
  const controller = controllerFor('main');
  controller.pressKey('down');
  const plan = mainMenuPlan(controller.state, { rcm });
  assert.equal(plan.view, 'main');
  assert.equal(plan.generation, controller.state.generation);
  assert.equal(plan.owner, controller.state.owner);
  assert.equal(plan.revision, controller.state.revision);
  assert.equal(plan.owner, controller.owner);
  assert.equal(plan.ops[0].op, 'fill');
  assert.deepEqual({ ...plan.ops[1] }, { op: 'image', group: 'background', x: 120, y: 255, anchor: 0x12, alpha: 1 });
  const rows = plan.ops.filter((op) => op.op === 'sprite');
  assert.deepEqual(rows.map((row) => row.seq), [3, 4, 5, 6, 8]);
  assert.deepEqual(rows.map((row) => [row.x, row.y]), [[120, 127], [120, 164], [120, 201], [120, 238], [120, 275]]);
  assert.deepEqual(rows.map((row) => [row.direction, row.frame, row.alpha]), [
    [2, 0, DIM_ALPHA], [1, 0, 1], [2, 0, DIM_ALPHA], [2, 0, DIM_ALPHA], [2, 0, DIM_ALPHA],
  ]);
  // Static rows resolve to the exact s/RMM child; selected row animates.
  assert.equal(rows[0].parts[0].image, 18);
  assert.equal(rows[2].parts[0].image, 6);
  assert.ok(rows[1].parts.length > 1 || rows[1].parts[0].image !== 3);
});

test('selected frame wraps 12 to 0 in plans; backdrop dims at counters 11 and 13', () => {
  assert.equal(drawFrameForCounter(12), 12);
  assert.equal(drawFrameForCounter(13), 0);
  assert.equal(backdropAlphaForCounter(11), BACKDROP_DIM_ALPHA);
  assert.equal(backdropAlphaForCounter(13), BACKDROP_DIM_ALPHA);
  assert.equal(backdropAlphaForCounter(0), 1);
  assert.equal(backdropAlphaForCounter(12), 1);
  assert.throws(() => drawFrameForCounter(14), RangeError);
  const controller = controllerFor('main');
  for (let i = 0; i < 13; i++) controller.commitPaint(controller.state);
  assert.equal(controller.state.anim, 13);
  const wrapped = mainMenuPlan(controller.state, { rcm });
  const selectedRow = wrapped.ops.filter((op) => op.op === 'sprite')[0];
  assert.equal(selectedRow.direction, 1);
  assert.equal(selectedRow.frame, 0);
  assert.equal(wrapped.ops.filter((op) => op.op === 'sprite')[1].frame, 0);
  assert.equal(wrapped.ops[1].alpha, BACKDROP_DIM_ALPHA);
});

test('new plan: proven rows, seq3 heading, cancel glyph', () => {
  const controller = controllerFor('new');
  const plan = newGamePlan(controller.state, { rcm });
  const rows = plan.ops.filter((op) => op.op === 'sprite' && op.group === 'rmm' && op.y >= 164);
  assert.deepEqual(rows.map((row) => row.seq), [0, 1, 2]);
  assert.deepEqual(rows.map((row) => [row.x, row.y]), [[120, 164], [120, 201], [120, 238]]);
  const heading = plan.ops.find((op) => op.op === 'sprite' && op.y === NEW_HEADING.y);
  assert.deepEqual(
    { seq: heading.seq, direction: heading.direction, frame: heading.frame, x: heading.x, y: heading.y, alpha: heading.alpha },
    { seq: 3, direction: 2, frame: 0, x: 150, y: 134, alpha: 130 / 255 },
  );
  assert.deepEqual({ ...plan.ops.at(-1) }, { op: 'icon', group: 'rpt1', child: 9, x: 240, y: 400, anchor: 0x24 });
  assert.deepEqual({ ...CANCEL_GLYPH }, { group: 'rpt1', child: 9, x: 240, y: 400, anchor: 0x24 });
});

test('confirmation plans record exact text ids, anchors, and underline vectors', () => {
  const fresh = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [], createdAt: 0, now: () => 60_000 });
  fresh.pressKey('ok');
  fresh.pressKey('ok');
  fresh.pressKey('up');
  fresh.pressKey('ok');
  assert.equal(fresh.state.confirm.kind, 'fresh');
  const freshPlan = confirmationPlan(fresh.state, { rcno }, { loadText, preview: PREVIEW });
  const notebook = freshPlan.ops.find((op) => op.op === 'sprite');
  assert.deepEqual(
    { seq: notebook.seq, direction: notebook.direction, frame: notebook.frame, x: notebook.x, y: notebook.y },
    { ...NOTEBOOK_CONFIRM },
  );
  assert.equal(rcno.parsed.sequences[2].frameCount, 1);
  const heading = freshPlan.ops.find((op) => op.group === 'rmmt');
  assert.deepEqual(
    { child: heading.child, x: heading.x, y: heading.y, anchor: heading.anchor },
    { child: 0, ...HEADING_CONFIRM },
  );
  const texts = Object.fromEntries(freshPlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(texts['load:5'].text, LOAD_TEXT[5]);
  assert.deepEqual([texts['load:5'].x, texts['load:5'].y], [120, 201]);
  assert.equal(texts['rtcm:11'].text, '예');
  assert.deepEqual([texts['rtcm:11'].x, texts['rtcm:11'].y], [90, 252]);
  assert.equal(texts['rtcm:12'].text, '아니오');
  assert.deepEqual([texts['rtcm:12'].x, texts['rtcm:12'].y], [150, 252]);
  assert.equal(texts['preview:title'].text, '5층 창고');
  assert.deepEqual([texts['preview:title'].x, texts['preview:title'].y, texts['preview:title'].color], [120, 156, '#000000']);
  // Approved ROP1-B50 / ROP1-B78 (S19-V01) fills the APK's empty NewGameSub_Render 0x59b48 time line at (174,167).
  assert.deepEqual([texts['preview:time'].text, texts['preview:time'].x, texts['preview:time'].y,
    texts['preview:time'].color, texts['preview:time'].align], [PREVIEW.playtime, 174, 167, COLORS.black, 'right']);
  assert.equal(texts['preview:route-star'].text, '*');
  assert.equal(texts['preview:route-star'].color, COLORS.routeStar);
  const underline = freshPlan.ops.find((op) => op.group === 'rmgm');
  assert.deepEqual({ child: underline.child, x: underline.x, y: underline.y, anchor: underline.anchor }, { child: 3, x: 150, y: 265, anchor: 0x11 });

  // Continue with ending bit1: two choices with the exact ids and underline pitch.
  const cont = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [1], createdAt: 0, now: () => 60_000 });
  cont.pressKey('ok');
  cont.pressKey('ok');
  cont.pressKey('ok');
  cont.pressKey('down');
  const contPlan = confirmationPlan(cont.state, { rcno }, { loadText, preview: PREVIEW });
  const contTexts = Object.fromEntries(contPlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(contTexts['load:6'].text, '이어하기');
  assert.deepEqual([contTexts['load:6'].x, contTexts['load:6'].y], [120, 237]);
  assert.equal(contTexts['load:7'].text, '2회차 재도전');
  assert.deepEqual([contTexts['load:7'].x, contTexts['load:7'].y], [120, 256]);
  const contUnderline = contPlan.ops.find((op) => op.group === 'rmgm');
  assert.deepEqual([contUnderline.x, contUnderline.y], [120, 269]);

  // Continue with no checkpoint uses the literal OK label and ID0 header.
  const bare = createNativeTitleMenu({ hasCheckpoint: false, endings: [1], createdAt: 0, now: () => 60_000 });
  bare.pressKey('ok');
  bare.pressKey('ok');
  bare.pressKey('down');
  bare.pressKey('ok');
  const barePlan = confirmationPlan(bare.state, { rcno }, { loadText, preview: null });
  const bareTexts = Object.fromEntries(barePlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(bareTexts['load:2'].text, 'OK');
  assert.equal(bareTexts['load:0'].text, LOAD_TEXT[0]);
  assert.equal(bareTexts['load:4'].text, 'no data');
});

// Approved ROP1-B238 (S15-05): NewGameSub_Render 0x598ec reads _isFileExist;
// 0x59910 sets the no-save first-option id sb=2 ('OK'), and with a save
// 0x59944 sets sb=6 ('이어하기') only for _iMaxSel==2. The APK's one-option
// branch 0x59c98 ignores sb and always draws getLinkedText(7,6); the dual
// branch 0x599f8 uses sb. The approved port draws the computed id in both.
test('Approved ROP1-B238 (S15-05): the no-save one-option confirmation draws load id 2 OK', () => {
  const openConfirm = (options) => {
    const controller = createNativeTitleMenu({
      hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000, ...options,
    });
    controller.pressKey('ok');
    controller.pressKey('ok');
    if (controller.state.newSelected !== 1) controller.pressKey('down');
    assert.equal(controller.pressKey('ok').next.view, 'confirm');
    return controller;
  };
  const textsOf = (controller, preview) => Object.fromEntries(
    confirmationPlan(controller.state, { rcno }, { loadText, preview })
      .ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));

  // No save, no ending 1: one option, correct label OK.
  const noSave = openConfirm({});
  assert.deepEqual(noSave.state.confirm,
    { kind: 'continue', maxSel: 1, sel: 0, hasFile: false });
  const noSaveTexts = textsOf(noSave, null);
  assert.ok(noSaveTexts['load:2'], 'the no-save single choice uses load id 2');
  assert.equal(noSaveTexts['load:2'].text, 'OK');
  assert.equal(noSaveTexts['load:6'], undefined, 'the APK-only 이어하기 label is gone');
  assert.deepEqual([noSaveTexts['load:2'].x, noSaveTexts['load:2'].y], [120, 236],
    'the one-option label position is unchanged');
  const singleControl = describeControls(noSave.state).find((entry) => entry.id === 'continue-0');
  assert.equal(singleControl.label, 'OK');
  assert.deepEqual(singleControl.rect, [95, 233, 50, 22],
    'Approved ROP1-B218 touch union is unchanged by the shorter label');

  // A save exists: the one-option label stays 이어하기 and the same geometry.
  const withSave = openConfirm({ hasCheckpoint: true, checkpointPreview: PREVIEW });
  assert.deepEqual(withSave.state.confirm,
    { kind: 'continue', maxSel: 1, sel: 0, hasFile: true });
  const withSaveTexts = textsOf(withSave, PREVIEW);
  assert.equal(withSaveTexts['load:6'].text, '이어하기');
  assert.equal(withSaveTexts['load:2'], undefined);
  assert.deepEqual([withSaveTexts['load:6'].x, withSaveTexts['load:6'].y], [120, 236]);
  assert.equal(describeControls(withSave.state).find((entry) => entry.id === 'continue-0').label, '이어하기');
  assert.deepEqual(describeControls(withSave.state).find((entry) => entry.id === 'continue-0').rect,
    [95, 233, 50, 22]);

  // Packs 2-6 keep the previous one-option label and behaviour exactly.
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = openConfirm({ packId });
    assert.equal(other.state.packId, packId);
    const otherTexts = textsOf(other, null);
    assert.equal(otherTexts['load:6'].text, '이어하기', `pack ${packId}`);
    assert.equal(otherTexts['load:2'], undefined, `pack ${packId}`);
    assert.equal(describeControls(other.state).find((entry) => entry.id === 'continue-0').label,
      '이어하기', `pack ${packId}`);
  }

  // Ending 1 unlocked without a save: the dual layout is identical to the base.
  const dual = openConfirm({ endings: [1] });
  assert.deepEqual(dual.state.confirm,
    { kind: 'continue', maxSel: 2, sel: 0, hasFile: false });
  const dualTexts = textsOf(dual, null);
  assert.equal(dualTexts['load:2'].text, 'OK');
  assert.equal(dualTexts['load:7'].text, '2회차 재도전');
  assert.deepEqual([dualTexts['load:2'].x, dualTexts['load:2'].y], [120, 237]);
  assert.deepEqual([dualTexts['load:7'].x, dualTexts['load:7'].y], [120, 256]);
  assert.deepEqual(describeControls(dual.state).filter((entry) => entry.id.startsWith('continue-'))
    .map((entry) => [entry.id, entry.label]), [['continue-0', 'OK'], ['continue-1', '2회차 재도전']]);
});

test('ending plan: notebook, heading, icons, marker, footer, cancel', () => {
  const controller = createNativeTitleMenu({ endings: [3], createdAt: 0, now: () => 60_000 });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  const endings = normalizeEndingSource([3]);
  const reader = {
    title: (id) => `제목${id}`,
    outline: (id) => `개요${id}`,
  };
  const grid = describeEndingGrid(controller.state, endings, reader);
  const plan = endingGridPlan(controller.state, { rcno }, grid);
  assert.equal(plan.ops[0].op, 'fill');
  const notebook = plan.ops[1];
  assert.deepEqual(
    { seq: notebook.seq, x: notebook.x, y: notebook.y },
    { seq: NOTEBOOK_ENDING.seq, x: NOTEBOOK_ENDING.x, y: NOTEBOOK_ENDING.y },
  );
  assert.deepEqual({ ...NOTEBOOK_ENDING }, { seq: 2, direction: 1, frame: 0, x: 120, y: 166 });
  const heading = plan.ops[2];
  assert.deepEqual({ child: heading.child, x: heading.x, y: heading.y, anchor: heading.anchor }, { ...HEADING_ENDING });
  const icons = plan.ops.filter((op) => op.group === 'rmkw');
  assert.equal(icons.length, 18);
  // Locked cells use p/RMKW[2]; the single unlocked cell 3 uses [0] here (unselected).
  assert.deepEqual(icons.map((icon) => icon.child), Array.from({ length: 18 }, (_, id) => (id === 3 ? 0 : 2)));
  assert.deepEqual([icons[4].x, icons[4].y, icons[4].anchor], [153, 120, 9]);
  assert.deepEqual([icons[17].x, icons[17].y], [109, 180]);
  // Selected locked cell 0 carries the marker; footer shows only RTCM10.
  const markers = plan.ops.filter((op) => op.group === 'rmgm');
  assert.equal(markers.length, 1);
  assert.deepEqual({ child: markers[0].child, x: markers[0].x, y: markers[0].y, anchor: markers[0].anchor }, { child: 1, x: 65, y: 120, anchor: 0x12 });
  const box = plan.ops.find((op) => op.op === 'box');
  assert.deepEqual({ ...box }, { op: 'box', x: 1, y: 323, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaaaaa' });
  const footerTexts = plan.ops.filter((op) => op.op === 'text');
  assert.equal(footerTexts.length, 1);
  assert.deepEqual(
    { text: footerTexts[0].text, x: footerTexts[0].x, y: footerTexts[0].y, color: footerTexts[0].color },
    { text: '미확인 엔딩', x: 120, y: 339, color: '#ffffff' },
  );
  assert.deepEqual({ ...plan.ops.at(-1) }, { op: 'icon', group: 'rpt1', child: 9, x: 240, y: 400, anchor: 0x24 });
});

test('ending plan refuses forged locked footers and accepts unlocked title/outline', () => {
  const controller = createNativeTitleMenu({ endings: [3], createdAt: 0, now: () => 60_000 });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  const endings = normalizeEndingSource([3]);
  const forged = describeEndingGrid(controller.state, endings, { title: () => '가짜', outline: () => '가짜' });
  const tampered = { ...forged, footer: { kind: 'locked', title: '가짜', outline: null } };
  assert.throws(() => endingGridPlan(controller.state, { rcno }, tampered), Error);
  controller.pressKey('right');
  controller.pressKey('right');
  controller.pressKey('right');
  const grid = describeEndingGrid(controller.state, endings, { title: (id) => `제목${id}`, outline: (id) => `개요${id}` });
  const plan = endingGridPlan(controller.state, { rcno }, grid);
  const footerTexts = plan.ops.filter((op) => op.op === 'text');
  assert.deepEqual(
    footerTexts.map((op) => [op.text, op.x, op.y, op.color]),
    [['제목3', 120, 339, '#ffcc00'], ['개요3', 120, 354, '#ffffff']],
  );
});

function stubRenderer(calls, { withFont = false } = {}) {
  return {
    font: withFont ? font : null,
    ctx: {
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      fillRect(...args) { calls.push(['fillRect', ...args]); },
      strokeRect(...args) { calls.push(['strokeRect', ...args]); },
      drawImage(...args) { calls.push(['drawImage', args[0]?.id ?? null, ...args.slice(1)]); },
    },
    clear() { calls.push(['clear']); },
    drawAnchored(source, x, y, anchor, alpha) { calls.push(['anchored', source?.id ?? null, x, y, anchor, alpha]); },
    drawSpriteParts(images, parts, x, y, alpha) {
      for (const part of parts) {
        if (!images[part.image]) throw new Error(`stub renderer: sprite part images[${part.image}] missing`);
      }
      calls.push(['sprite', images.map((image) => image?.id ?? null), parts.map((part) => part.image), x, y, alpha]);
    },
    drawRunText(text, x, y, color, align) { calls.push(['text', text, x, y, color, align]); },
  };
}

const stubImage = (id) => ({ id });

function stubAssets() {
  return {
    background: stubImage('i/RTBP'),
    rmm: Array.from({ length: 31 }, (_, i) => stubImage(`s/RMM:${i}`)),
    rmno: Array.from({ length: 19 }, (_, i) => stubImage(`s/RMNO:${i}`)),
    rmmt: Array.from({ length: 10 }, (_, i) => stubImage(`p/RMMT:${i}`)),
    rmgm: Array.from({ length: 7 }, (_, i) => stubImage(`p/RMGM:${i}`)),
    rmkw: Array.from({ length: 9 }, (_, i) => stubImage(`p/RMKW:${i}`)),
    rpt1: Array.from({ length: 10 }, (_, i) => stubImage(`c/RPT1:${i}`)),
  };
}

test('Approved ROP1-B78 (S19-V01) / ROP1-B50: replacement confirmation paints saved playtime', () => {
  // NewGameMenu_extern_init 0x5a584/0x5a5a4/0x5a5a8 clears _chTime
  // (0x8f96c). NewGameSub_LoadFile 0x59dcc-0x59df4 loads elapsed time
  // into _lPlayTime instead; NewGameSub_Render 0x59b48-0x59b88 still
  // draws the empty _chTime at (174,167), even with a valid checkpoint.
  for (const route of [0, 1]) {
    const preview = { mapTitle: '5층 시작의 관', playtime: '00:01:58', route };
    const controller = createNativeTitleMenu({
      hasCheckpoint: true, checkpointPreview: preview, endings: [],
      createdAt: 0, now: () => 60_000,
    });
    controller.pressKey('ok');
    controller.pressKey('ok');
    controller.pressKey('up');
    controller.pressKey('ok');
    assert.equal(controller.state.confirm.kind, 'fresh');
    assert.equal(controller.state.confirm.hasFile, true);
    assert.deepEqual(controller.checkpointPreview, preview, 'valid nonzero metadata is retained');

    const plan = confirmationPlan(controller.state, { rcno }, { loadText, preview: controller.checkpointPreview });
    const textOps = plan.ops.filter((op) => op.op === 'text');
    assert.deepEqual(textOps.map((op) => [op.textId, op.text, op.x, op.y]), [
      ['load:5', LOAD_TEXT[5], 120, 201],
      ['preview:title', preview.mapTitle, 120, 156],
      ['preview:time', preview.playtime, 174, 167],
      ...(route === 1 ? [['preview:route-star', '*', 115, 167]] : []),
      ['rtcm:11', '예', 90, 252],
      ['rtcm:12', '아니오', 150, 252],
    ], 'the populated preview displays saved playtime text');
    // HF_DrawTextAnchorH2 0x59b70 passes anchor 2: the right edge stays at x=174.
    assert.equal(textOps.find((op) => op.textId === 'preview:time').align, 'right');

    const calls = [];
    assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
    assert.deepEqual(calls.filter((call) => call[0] === 'text').map((call) => call.slice(1, 4)), [
      [preview.mapTitle, 120, 156],
      [preview.playtime, 174, 167],
      ...(route === 1 ? [['*', 115, 167]] : []),
    ]);
    assert.equal(calls.find((call) => call[1] === preview.playtime)[5], 'right');
    assert.equal(calls.some((call) => call[0] === 'fillRect' && call[2] >= 167 && call[2] < 178), false,
      'the time is one right-aligned run rather than width-constrained text');
  }
});

function glyphInk() {
  const rects = [];
  const ctx = {
    imageSmoothingEnabled: false,
    globalAlpha: 1,
    fillStyle: '#000000',
    fillRect(x, y, w, h) { rects.push({ x, y, w, h, color: this.fillStyle }); },
    drawImage() {},
    strokeRect() {},
  };
  return { rects, canvas: { width: 0, height: 0, getContext: () => ctx } };
}

test('ROP1-B50: route-1 confirmation time is black and clear of the star', () => {
  // NewGameSub_Render 0x59b38..0x59b88 sets white and draws the empty time
  // buffer through HF_DrawTextAnchorH2 0x48570 anchor 2 (x - width at
  // 0x485c8..0x485ec) at frameX+0x36 = 174, y = 167. The route star at
  // 0x59d00 is frameX-5 = 115; the '*' bitmap inks columns 116..119.
  // HF_GetWidth2 0x470f4 counts 1+7 per ASCII glyph, so eight glyphs start
  // at x = 117 and cover the star. The approved preview keeps the run at
  // x >= 123 and paints it black on the notebook.
  let playtimeMs = 0;
  const storage = { getItem: () => 'saved-bytes' };
  const bindings = {
    migrateLegacyRunSlots() {},
    peekSave: () => ({ envelope: { checkpoint: { route: 1, mapId: 105 }, playtimeMs, mapTitle: '5층 창고' } }),
    slotKey: () => 'checkpoint',
    RUN_SLOT: 'quick:0',
    GAME_PACK: { id: 1 },
    mapTitleText: () => '5층 창고',
  };
  const checkpoint = hostContext(['chooseTitleCheckpoint', 'formatPlaytime'], bindings);
  const samples = [
    [3723456, '1:02:03'],
    [123456789, '34:17'],
    [100 * 3600 * 1000, '100:00'],
    [9999 * 3600 * 1000, '9999:00'],
    [10000 * 3600 * 1000, '10000'],
    [0, '0:00:00'],
  ];
  for (const [ms, expected] of samples) {
    playtimeMs = ms;
    const choice = checkpoint.chooseTitleCheckpoint(storage);
    const playtime = choice.preview.playtime;
    const menu = createNativeTitleMenu({
      hasCheckpoint: true, checkpointPreview: choice.preview, endings: [], createdAt: 0, now: () => 60_000,
    });
    menu.pressKey('ok');
    menu.pressKey('ok');
    menu.pressKey('ok');
    assert.equal(menu.state.view, 'confirm');
    const plan = confirmationPlan(menu.state, { rcno }, { loadText, preview: choice.preview });
    const op = plan.ops.find((item) => item.textId === 'preview:time');
    const { canvas, rects } = glyphInk();
    const renderer = new Renderer(canvas);
    renderer.setFont(font);
    renderer.drawAnchored = () => {};
    renderer.drawSpriteParts = () => {};
    assert.equal(paintMenuPlan(renderer, stubAssets(), plan, { nativeAlpha: true }), 'painted');
    const time = rects.filter((rect) => rect.w === 1 && rect.h === 1 && rect.color === op.color && rect.y >= 167 && rect.y < 185);
    const star = rects.filter((rect) => rect.w === 1 && rect.h === 1 && rect.color === COLORS.routeStar);
    assert.ok(time.length > 0, `${playtime} paints time ink`);
    assert.ok(star.length > 0, 'route star paints ink');
    const starAt = new Set(star.map((rect) => `${rect.x},${rect.y}`));
    const overlap = time.filter((rect) => starAt.has(`${rect.x},${rect.y}`)).map((rect) => [rect.x, rect.y]);
    assert.deepEqual(overlap, [], `${playtime} time pixels meet the route star`);
    const left = Math.min(...time.map((rect) => rect.x));
    assert.ok(left >= 123, `${playtime} left edge ${left}`);
    assert.notEqual(op.color, COLORS.white);
    assert.equal(op.color, COLORS.black);
    assert.equal(playtime, expected);
  }
  const pack2 = hostContext(['chooseTitleCheckpoint', 'formatPlaytime'], { ...bindings, GAME_PACK: { id: 2 } });
  playtimeMs = 3723456;
  assert.equal(pack2.chooseTitleCheckpoint(storage).preview.playtime, '');
});

test('Approved ROP1-B78 (S19-V01): chooseTitleCheckpoint playtime reaches the confirmation plan', () => {
  // NewGameSub_LoadFile 0x59e18 stores _lPlayTime and never formats _chTime 0x8f96c.
  const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const take = (name) => {
    const start = appSource.search(new RegExp(`^(?:export )?(?:async )?function ${name}\\(`, 'm'));
    assert.notEqual(start, -1, name);
    const end = appSource.indexOf('\n}', start);
    return appSource.slice(start, end + 2).replace(/^export /, '');
  };
  const envelope = { checkpoint: { route: 1, mapId: 105 }, playtimeMs: 5025000, mapTitle: '저장된 방' };
  const state = {
    RUN_SLOT: 'quick:0', slotKey: () => 'checkpoint', migrateLegacyRunSlots() {},
    peekSave: () => ({ ok: true, envelope }), mapTitleText: () => '시작의 방',
    GAME_PACK: { id: 1 },
  };
  const storage = { getItem: () => 'saved bytes' };
  const { chooseTitleCheckpoint } = new Function('state', `with (state) { ${take('formatPlaytime')}\n${take('chooseTitleCheckpoint')}; return { chooseTitleCheckpoint }; }`)(state);
  const choice = chooseTitleCheckpoint(storage);
  assert.equal(choice.preview.playtime, '1:23:45');
  const controller = createNativeTitleMenu({
    hasCheckpoint: true, checkpointPreview: choice.preview, endings: [],
    createdAt: 0, now: () => 60_000,
  });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('up');
  controller.pressKey('ok');
  const plan = confirmationPlan(controller.state, { rcno }, { loadText, preview: choice.preview });
  const time = plan.ops.find((op) => op.textId === 'preview:time');
  assert.equal(time.text, '1:23:45');
  assert.equal(time.align, 'right');
  assert.equal(time.x, 174);
  assert.equal(time.y, 167);
});

test('paint uses renderer sprite/anchor/font APIs and never swallows missing assets', () => {
  const controller = controllerFor('main');
  const plan = mainMenuPlan(controller.state, { rcm });
  const calls = [];
  const status = paintMenuPlan(stubRenderer(calls), stubAssets(), plan);
  assert.equal(status, 'painted');
  assert.equal(calls[0][0], 'clear');
  assert.deepEqual(calls[1].slice(0, 5), ['anchored', 'i/RTBP', 120, 255, 0x12]);
  const spritesCalls = calls.filter((call) => call[0] === 'sprite');
  assert.equal(spritesCalls.length, 5);
  // Static row resolves through the exact s/RMM child image.
  assert.ok(spritesCalls[0][1].length > 0);
  assert.throws(() => paintMenuPlan(stubRenderer([]), { ...stubAssets(), rmm: [] }, plan), Error);
  assert.throws(() => paintMenuPlan(stubRenderer([]), { ...stubAssets(), background: null }, plan), Error);
  assert.throws(() => paintMenuPlan(stubRenderer([]), stubAssets(), { ops: [{ op: 'mystery' }] }), Error);
  // Ending paint covers icons, marker, box, locked footer, cancel.
  const ending = createNativeTitleMenu({ endings: [], createdAt: 0, now: () => 60_000 });
  ending.pressKey('ok');
  ending.pressKey('ok');
  ending.pressKey('down');
  ending.pressKey('down');
  ending.pressKey('ok');
  const grid = describeEndingGrid(ending.state, normalizeEndingSource([]), null);
  const endingPlan = endingGridPlan(ending.state, { rcno }, grid);
  const endingCalls = [];
  assert.equal(paintMenuPlan(stubRenderer(endingCalls), stubAssets(), endingPlan), 'painted');
  assert.ok(endingCalls.some((call) => call[0] === 'fillRect'));
  assert.ok(endingCalls.some((call) => call[0] === 'text' && call[1] === '미확인 엔딩'));
  // Confirmation paint covers notebook, heading, description, options, cancel.
  const fresh = createNativeTitleMenu({ hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000 });
  fresh.pressKey('ok');
  fresh.pressKey('ok');
  fresh.pressKey('ok');
  const freshPlan = confirmationPlan(fresh.state, { rcno }, { loadText, preview: null });
  const freshCalls = [];
  assert.equal(paintMenuPlan(stubRenderer(freshCalls, { withFont: true }), stubAssets(), freshPlan), 'painted');
  // Width-constrained option labels paint as bitmap glyph runs (1x1
  // pixels), while the short no-data line keeps its single text run.
  assert.ok(freshCalls.some((call) => call[0] === 'fillRect' && call[3] === 1 && call[4] === 1));
  assert.ok(freshCalls.some((call) => call[0] === 'text' && call[1] === 'no data'));
  // Width-constrained text without the recovered font throws instead
  // of substituting a system font.
  assert.throws(() => paintMenuPlan(stubRenderer([]), stubAssets(), freshPlan), Error);
});

test('guarded paint goes stale without touching the renderer', () => {
  const controller = controllerFor('main');
  const plan = mainMenuPlan(controller.state, { rcm });
  const calls = [];
  assert.equal(paintMenuPlanGuarded(stubRenderer(calls), stubAssets(), plan, controller.state), 'painted');
  assert.ok(calls.length > 0);
  controller.pressKey('down');
  const staleCalls = [];
  assert.equal(paintMenuPlanGuarded(stubRenderer(staleCalls), stubAssets(), plan, controller.state), 'stale');
  assert.equal(staleCalls.length, 0);
  // Only a painted result authorizes the animation commit.
  const before = controller.state.anim;
  controller.commitPaint(plan);
  assert.equal(controller.state.anim, before);
});

test('closed owner plan is stale against a replacement owner at equal numerals', () => {
  const closed = controllerFor('main');
  const closedPlan = mainMenuPlan(closed.state, { rcm });
  closed.invalidate();
  const replacement = controllerFor('main');
  assert.equal(replacement.state.revision, closedPlan.revision);
  assert.notEqual(replacement.state.owner, closedPlan.owner);
  const calls = [];
  const status = paintMenuPlanGuarded(stubRenderer(calls), stubAssets(), closedPlan, replacement.state);
  assert.equal(status, 'stale');
  assert.equal(calls.length, 0);
  const before = replacement.state.anim;
  replacement.commitPaint(closedPlan);
  assert.equal(replacement.state.anim, before);
  // The live owner's own current plan still paints and commits once.
  const livePlan = mainMenuPlan(replacement.state, { rcm });
  const liveCalls = [];
  assert.equal(paintMenuPlanGuarded(stubRenderer(liveCalls), stubAssets(), livePlan, replacement.state), 'painted');
  assert.ok(liveCalls.length > 0);
  replacement.commitPaint(livePlan);
  assert.equal(replacement.state.anim, 1);
});

test('async preparation rechecks the live owner before any canvas write', async () => {
  const controller = controllerFor('main');
  const plan = mainMenuPlan(controller.state, { rcm });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const pending = prepareAndPaintMenu(
    stubRenderer([]),
    () => gate.then(() => stubAssets()),
    plan,
    () => controller.state,
  );
  // Ownership changes while assets resolve: the paint must go stale.
  controller.pressKey('down');
  release();
  const staleCalls = [];
  const staleStatus = await prepareAndPaintMenu(
    stubRenderer(staleCalls),
    () => gate.then(() => stubAssets()),
    plan,
    () => controller.state,
  );
  assert.equal(staleStatus, 'stale');
  assert.equal(staleCalls.length, 0);
  assert.equal(await pending, 'stale');
  // A current plan through the same async path paints.
  const livePlan = mainMenuPlan(controller.state, { rcm });
  const liveCalls = [];
  const liveStatus = await prepareAndPaintMenu(
    stubRenderer(liveCalls),
    async () => stubAssets(),
    livePlan,
    () => controller.state,
  );
  assert.equal(liveStatus, 'painted');
  assert.ok(liveCalls.length > 0);
  await assert.rejects(prepareAndPaintMenu(stubRenderer([]), null, livePlan, () => controller.state));
  await assert.rejects(prepareAndPaintMenu(stubRenderer([]), async () => stubAssets(), livePlan, null));
});

test('paint then commit advances only on main/new label views', async () => {
  // Confirmation paint + commit preserves the shared counter.
  const controller = freshConfirmController();
  const plan = confirmationPlan(controller.state, { rcno }, { loadText, preview: PREVIEW });
  const calls = [];
  assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
  assert.ok(calls.length > 0);
  const committed = controller.commitPaint(plan);
  assert.equal(committed.anim, 0);
  assert.equal(committed.revision, plan.revision);
  // Ending grid paint + commit preserves it too.
  const grid = createNativeTitleMenu({ endings: [3], createdAt: 0, now: () => 60_000 });
  grid.pressKey('ok');
  grid.pressKey('ok');
  grid.pressKey('down');
  grid.pressKey('down');
  grid.pressKey('ok');
  const model = describeEndingGrid(grid.state, normalizeEndingSource([3]), null);
  const gridPlan = endingGridPlan(grid.state, { rcno }, model);
  assert.equal(paintMenuPlan(stubRenderer([], { withFont: true }), stubAssets(), gridPlan), 'painted');
  assert.equal(grid.commitPaint(gridPlan).anim, 0);
  // Main label paint + commit still wraps 12 -> 13 -> 1.
  const main = controllerFor('main');
  for (let i = 0; i < 12; i++) main.commitPaint(mainMenuPlan(main.state, { rcm }));
  assert.equal(main.state.anim, 12);
  const wrap = mainMenuPlan(main.state, { rcm });
  assert.equal(paintMenuPlan(stubRenderer([]), stubAssets(), wrap), 'painted');
  main.commitPaint(wrap);
  assert.equal(main.state.anim, 13);
  const zero = mainMenuPlan(main.state, { rcm });
  assert.equal(zero.ops.filter((op) => op.op === 'sprite')[0].frame, 0);
  assert.equal(paintMenuPlan(stubRenderer([]), stubAssets(), zero), 'painted');
  main.commitPaint(zero);
  assert.equal(main.state.anim, 1);
});

test('menu backdrop anchor and notebook origins match the audited layout', () => {
  assert.deepEqual({ ...MENU_BACKDROP }, { x: 120, y: 255, anchor: 0x12 });
  assert.deepEqual({ ...NOTEBOOK_CONFIRM }, { seq: 2, direction: 1, frame: 0, x: 120, y: 200 });
  assert.deepEqual({ ...NOTEBOOK_ENDING }, { seq: 2, direction: 1, frame: 0, x: 120, y: 166 });
  assert.deepEqual({ ...HEADING_CONFIRM }, { x: 182, y: 125, anchor: 0x21 });
  assert.deepEqual({ ...HEADING_ENDING }, { child: 2, x: 182, y: 91, anchor: 0x21 });
  assert.deepEqual({ ...ENDING_DETAIL.frame }, { x: 10, y: 10, w: 220, h: 304 });
  assert.deepEqual({ ...ENDING_DETAIL.body }, { x: 29, y: 29, width: 177 });
});

test('real t/_T_L5 warning lays out to two 15px lines at width140', () => {
  const source = linkedText.banks.load.entries.find((entry) => entry.id === 5).text;
  assert.equal(source, '이전 데이터는 삭제됩니다 새로 하시겠습니까?');
  const laid = layoutText(source, { font, width: 140, maxLines: 32, align: 'center' });
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 2);
  assert.deepEqual(laid.pages[0].lines.map((line) => line.width), [135, 102]);
  assert.deepEqual(laid.pages[0].lines.map((line) => line.items[0].y), [0, 15]);
});

test('all confirmation/load strings fit one width140 page with no raw markup', () => {
  for (const entry of linkedText.banks.load.entries) {
    if (entry.id === 8) continue;
    const laid = layoutText(entry.text, { font, width: 140, maxLines: 32, align: 'center' });
    assert.equal(laid.pages.length, 1, `load:${entry.id} paginates`);
    for (const line of laid.pages[0].lines) {
      for (const item of line.items) {
        assert.ok(item.kind !== 'glyph' || ![';', '&', '|', '{', '}', '$', '\\'].includes(item.char),
          `load:${entry.id} leaks markup ${JSON.stringify(item.char)}`);
      }
    }
  }
});

function freshConfirmController() {
  const controller = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [], createdAt: 0, now: () => 60_000 });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('up');
  controller.pressKey('ok');
  assert.equal(controller.state.confirm.kind, 'fresh');
  return controller;
}

test('fresh warning paint stays inside width140 with two glyph bands', () => {
  const controller = freshConfirmController();
  const plan = confirmationPlan(controller.state, { rcno }, { loadText, preview: PREVIEW });
  const desc = plan.ops.find((op) => op.textId === 'load:5');
  assert.deepEqual([desc.x, desc.y, desc.width, desc.align], [120, 201, 140, 'center']);
  const calls = [];
  assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
  const glyphs = calls.filter((call) => call[0] === 'fillRect' && call[3] === 1 && call[4] === 1);
  assert.ok(glyphs.length > 0);
  // Description lines sit at y201/216; option labels paint at y252+.
  const descGlyphs = glyphs.filter((call) => call[2] < 245);
  assert.ok(descGlyphs.length > 0);
  const xs = descGlyphs.map((call) => call[1]);
  const ys = descGlyphs.map((call) => call[2]);
  // Centered width140 box spans x50..190: the old single-run paint
  // clipped at x-2, the laid-out paint never leaves the box.
  assert.ok(Math.min(...xs) >= 50, `min x ${Math.min(...xs)}`);
  assert.ok(Math.max(...xs) < 190, `max x ${Math.max(...xs)}`);
  const bands = [...new Set(ys.map((y) => Math.floor((y - 201) / 15)))].sort((a, b) => a - b);
  assert.deepEqual(bands, [0, 1]);
});

function endingDetailController(id, unlocked) {
  const controller = createNativeTitleMenu({ endings: unlocked, createdAt: 0, now: () => 60_000 });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  for (let i = 0; i < id; i++) controller.pressKey('right');
  const opened = controller.pressKey('ok');
  assert.equal(opened.next.view, 'ending-detail');
  return controller;
}

test('ending detail overlay uses the confirmed frame and body geometry', () => {
  const id = 3;
  const controller = endingDetailController(id, [3]);
  const endings = normalizeEndingSource([3]);
  const reader = {
    title: (i) => catalogs.groups['1'].rows[i].title,
    outline: (i) => catalogs.groups['1'].rows[i].outline,
    dsc: (i) => catalogs.groups['1'].rows[i].dsc,
  };
  const grid = describeEndingGrid(controller.state, endings, reader);
  const detail = describeEndingDetail(id, endings, reader);
  const plan = endingDetailPlan(controller.state, { rcno }, grid, detail);
  assert.equal(plan.owner, controller.state.owner);
  const box = plan.ops.filter((op) => op.op === 'box').at(-1);
  assert.deepEqual({ ...box }, { op: 'box', x: 10, y: 10, w: 220, h: 304, fillAlpha: 150 / 255, border: '#aaaaaa' });
  const body = plan.ops.find((op) => op.textId === `ending:dsc:${id}`);
  assert.deepEqual([body.x, body.y, body.width, body.align, body.color], [29, 29, 177, 'left', '#ffffff']);
  const calls = [];
  assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
  assert.ok(calls.some((call) => call[0] === 'fillRect' && call[1] === 10 && call[2] === 10));
  // Locked detail is refused before any plan exists.
  assert.throws(() => describeEndingDetail(0, endings, reader), RangeError);
});

test('all 18 ending descriptions paint markup-free inside width177', () => {
  const reader = {
    title: (i) => catalogs.groups['1'].rows[i].title,
    outline: (i) => catalogs.groups['1'].rows[i].outline,
    dsc: (i) => catalogs.groups['1'].rows[i].dsc,
  };
  const endings = normalizeEndingSource(catalogs.groups['1'].rows.map((row) => row.id));
  const allIds = catalogs.groups['1'].rows.map((row) => row.id);
  for (const row of catalogs.groups['1'].rows) {
    const laid = layoutText(row.dsc, { font, width: 177, maxLines: 32, align: 'left' });
    assert.equal(laid.pages.length, 1, `ending ${row.id} paginates`);
    assert.ok(laid.pages[0].lines.length <= 19, `ending ${row.id} exceeds the overlay frame`);
    for (const line of laid.pages[0].lines) {
      for (const item of line.items) {
        assert.ok(item.kind !== 'glyph' || ![';', '&', '|', '{', '}', '$', '\\'].includes(item.char),
          `ending ${row.id} leaks markup ${JSON.stringify(item.char)}`);
      }
    }
    const controller = endingDetailController(row.id, allIds);
    const grid = describeEndingGrid(controller.state, endings, reader);
    const plan = endingDetailPlan(controller.state, { rcno }, grid, describeEndingDetail(row.id, endings, reader));
    const calls = [];
    assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
  }
});

test('Approved ROP1-B134 (S19-01): confirmation popup backdrop always draws at alpha 255 (1) regardless of frozen list counter', () => {
  // MenuFrame_drawBack 0x5205c reads _mainSprite+0xc at 0x5206c and sets alpha 150 (0x96)
  // if counter is 11 or 13, else alpha 255 (0xff).
  // NewGameSub_Render 0x598d0 (bl 0x5205c at 0x59958) renders the confirmation popup
  // but never advances _mainSprite+0xc, freezing the counter reached by MenuFrame_Render
  // (0x52170/78) or NewGame_Render (0x5a4e4/ec).
  // Under Approved ROP1-B134, the port corrects this APK presentation quirk:
  // confirmationPlan always draws the menu backdrop at alpha 255 (1), while main
  // and new game menus preserve their native dim frames at counters 11 and 13.
  for (const frozenAnim of [0, 10, 11, 12, 13]) {
    // 1. Fresh new game confirmation popup
    const freshMenu = createNativeTitleMenu({
      hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [],
      createdAt: 0, now: () => 60_000,
    });
    freshMenu.pressKey('ok'); // title -> main
    freshMenu.pressKey('ok'); // main -> new
    // Select "처음부터" (up/down resets anim to 0 in NewGame_KeyPressed 0x5a2ec)
    freshMenu.pressKey('up');

    // Advance list animation to frozenAnim
    for (let i = 0; i < frozenAnim; i++) {
      freshMenu.commitPaint(newGamePlan(freshMenu.state, { rcm }));
    }
    assert.equal(freshMenu.state.anim, frozenAnim);

    // Verify that the new game menu itself still dims at 11 and 13 (native rule preserved)
    const newPlan = newGamePlan(freshMenu.state, { rcm });
    if (frozenAnim === 11 || frozenAnim === 13) {
      assert.equal(newPlan.ops[1].alpha, BACKDROP_DIM_ALPHA);
    } else {
      assert.equal(newPlan.ops[1].alpha, 1);
    }

    // Enter fresh confirmation (OK does not reset anim; freezes counter reached)
    freshMenu.pressKey('ok');
    assert.equal(freshMenu.state.view, 'confirm');
    assert.equal(freshMenu.state.confirm.kind, 'fresh');
    assert.equal(freshMenu.state.anim, frozenAnim, 'anim counter is frozen');

    const freshPlan = confirmationPlan(freshMenu.state, { rcno }, { loadText, preview: PREVIEW });
    assert.equal(freshPlan.ops[1].alpha, 1, `fresh confirmation backdrop alpha must be 1 (alpha 255) when anim is ${frozenAnim}`);

    const calls = [];
    assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), freshPlan), 'painted');
    const bgCall = calls.find((c) => c[0] === 'anchored' && c[4] === 0x12);
    assert.ok(bgCall, 'backdrop image painted');
    assert.equal(bgCall[5], 1, `backdrop painted with alpha 1 when anim is ${frozenAnim}`);

    // 2. Continue confirmation popup
    const contMenu = createNativeTitleMenu({
      hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [],
      createdAt: 0, now: () => 60_000,
    });
    contMenu.pressKey('ok'); // title -> main
    contMenu.pressKey('ok'); // main -> new
    for (let i = 0; i < frozenAnim; i++) {
      contMenu.commitPaint(newGamePlan(contMenu.state, { rcm }));
    }
    contMenu.pressKey('ok'); // default selection on new is continue (이어하기)
    assert.equal(contMenu.state.view, 'confirm');
    assert.equal(contMenu.state.confirm.kind, 'continue');
    assert.equal(contMenu.state.anim, frozenAnim);

    const contPlan = confirmationPlan(contMenu.state, { rcno }, { loadText, preview: PREVIEW });
    assert.equal(contPlan.ops[1].alpha, 1, `continue confirmation backdrop alpha must be 1 (alpha 255) when anim is ${frozenAnim}`);

    // 3. Delete notice plan
    const deleteNoticeState = {
      ...freshMenu.state,
      view: 'delete-notice',
      confirm: { kind: 'delete-notice', text: '데이터를 삭제했습니다' },
    };
    const deletePlan = deleteNoticePlan(deleteNoticeState, { rcno }, { loadText, preview: PREVIEW });
    assert.equal(deletePlan.ops[1].alpha, 1, `delete notice backdrop alpha must be 1 (alpha 255) when anim is ${frozenAnim}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/overlay-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("overlay-paint", async () => {
/** Overlay paint proof (packs 2/3): isolated browser cases, own harness.
 *
 *  Owns ONLY this file (plus tests/headless/overlay-paint.mjs and the
 *  fixture it loads). Runs each pack case individually by name against a
 *  local static server + real Chromium headless. Never opens/views an
 *  image: assertions are draw records, getImageData counts, geometry and
 *  session state. No screenshots.
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const ROOT = resolve(join(here, '..'));
const PUB = join(ROOT, 'public');
const HEADLESS = join(ROOT, 'tests', 'headless');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath === '/manifest.webmanifest') return join(PUB, 'manifest.webmanifest');
  if (urlPath === '/favicon.ico') return null;
  if (urlPath.startsWith('/icons/') && urlPath.endsWith('.png')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets2/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets3/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets4/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
    return join(ROOT, urlPath.slice(1));
  }
  if (urlPath.startsWith('/__qa__/')) return join(HEADLESS, decodeURIComponent(urlPath.slice('/__qa__/'.length)));
  return undefined;
}

async function startServer() {
  const { readFile } = await import('node:fs/promises');
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('nf'); return; }
      const buf = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      if (req.method === 'GET') res.end(buf);
      else res.end();
    } catch {
      res.writeHead(404); res.end('nf');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}

async function findChrome() {
  const fromEnv = process.env.QA_HEADLESS_CHROME_PATH
    || process.env.PLAYWRIGHT_CHROME_PATH
    || process.env.CHROME_PATH;
  const candidates = [
    fromEnv,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      const info = await stat(c);
      if (info.isFile()) return c;
    } catch { /* try next */ }
  }
  return null;
}

let paintServer = null;
let paintChromePath = null;
let paintChromium = null;

test.after(async () => {
  if (paintServer) {
    await new Promise((r) => paintServer.close(r));
    paintServer = null;
  }
});

test('overlay paint harness: local server + real Chromium', async () => {
  paintServer = await startServer();
  paintChromePath = await findChrome();
  assert.ok(paintChromePath, 'real Chromium required (install Chrome or set QA_HEADLESS_CHROME_PATH)');
  paintChromium = await import('playwright-core');
  assert.ok(paintChromium && paintChromium.chromium, 'playwright-core loads');
});

async function runPack(pack) {
  assert.ok(paintServer && paintChromePath, 'harness ready');
  const target = OVERLAY_PAINT_TARGETS[pack];
  const base = `http://127.0.0.1:${paintServer.address().port}`;
  const browser = await paintChromium.chromium.launch({ executablePath: paintChromePath, args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    try {
      await page.goto(`${base}/__qa__/overlay-paint-fixture.html?pack=${pack}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__qa && window.__qa.done === true, null, { timeout: 60000 });
      const report = await page.evaluate(() => window.__qa);
      assertOverlayPaintReport(pack, report);
      return report;
    } finally {
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

test('pack 2 room 2 overlay paints non-black pixels (blank under the old index reading)', { timeout: 120_000 }, async () => {
  const report = await runPack(2);
  assert.equal(report.names.definition, 'sao/SPR_AO_43');
  assert.equal(report.names.container, 'iao/IMG_AO_43');
});

test('pack 3 room 2 overlay paints non-black pixels via its own MGR_AO_ resolver (blank before the wiring)', { timeout: 120_000 }, async () => {
  const report = await runPack(3);
  assert.equal(report.names.definition, 'sao/SPR_AO_03');
  assert.equal(report.names.container, 'iao/MGR_AO_03');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/paint-coverage.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("paint-coverage", async () => {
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

const here = dirname(fileURLToPath(__TESTS_URL));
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/placed-sprite-animation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("placed-sprite-animation", async () => {
/** Native placed-sprite draw-phase lifecycle (bounded followup).
 *
 * Native evidence (direct APK disassembly, not executed): bounded native
 * addendum in `.analysis/opencode/headless-visual-audit.md`.
 * - drawAniObj 0x3a21c reads local visibility (0x3a23c, hidden exits at
 *   0x3a248 with no call and no advance), local motion+0x24 / direction+0x28
 *   (0x3a2f0/2f4), calls SS_DrawSpriteColl (0x3a304), stores the returned
 *   normalized frame at resource+0xc (0x3a30c), then increments it (0x3a31c..324).
 * - SS_DrawSpriteColl 0x5cf64..94 normalizes a negative or out-of-range
 *   stored frame to 0 against the CURRENT sequence, draws it, and returns
 *   the rendered frame. No portrait modulo-3 applies here.
 * - AniObject_SetMotion 0x39a58 writes motion only: sequence changes keep
 *   the resource phase until draw-time normalization.
 * - loadEvtObj 0x3a540..57c (calloc) installs a zeroed frame bank on every
 *   room load, including same-room reloads.
 * - The phase lives on the loaded resource (resource-keyed); the corpus
 *   has no room with a duplicate global sprite id, so instance-keying
 *   coincides here, but the resource-key contract is explicit.
 *
 * Seeded visual vector (NOT a full-route claim): map 2 / placed index 0 /
 * global resource 6 (`os/_SPR_ANI_06`), sequence 0 with 19 frames:
 * rendered frames 0/1/2/3 draw children 0/2/3/1 at (-3,-6), frames 4..18
 * are empty yet still count as rendered draws, and the next draw wraps to
 * 0. Sequence 1 holds a single empty frame.
 */

// ---- Minimal DOM stub: importing src/app.js runs module top-level code
// (canvas lookup, boot fetch). Boot is parked on a pending promise so it
// stays silent; only the pure placed-sprite exports are exercised here. ----
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? stubCanvas() : stubElement()),
  addEventListener() {},
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
  exitFullscreen: () => Promise.resolve(),
  fullscreenElement: null,
  documentElement: { requestFullscreen: () => Promise.resolve() },
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {}); // park boot silently
const app = await import("../../../src/app.js?__m=6");

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const defs = loadSprites(spritesJson);
const ani06 = defs.get('os/_SPR_ANI_06');

test('normalizePlacedFrame: native SS_DrawSpriteColl wrap rule (0x5cf64..94)', () => {
  assert.equal(app.normalizePlacedFrame(0, 19), 0);
  assert.equal(app.normalizePlacedFrame(18, 19), 18);
  assert.equal(app.normalizePlacedFrame(19, 19), 0); // stored N after the N-1 draw wraps
  assert.equal(app.normalizePlacedFrame(40, 19), 0);
  assert.equal(app.normalizePlacedFrame(-1, 19), 0);
  assert.equal(app.normalizePlacedFrame('x', 19), 0);
  assert.equal(app.normalizePlacedFrame(0, 0), null); // empty sequence: no native call
  assert.equal(app.normalizePlacedFrame(0, -2), null);
});

test('seeded vector ties to real corpus art (map 2 / index 0 / resource 6)', () => {
  const map2 = mapsJson.maps.find((m) => m.id === 2);
  assert.ok(map2);
  assert.equal(map2.sprites[0].resourceId, 6);
  assert.deepEqual([map2.sprites[0].x, map2.sprites[0].y], [104, 160]);
  const seqs = ani06.parsed.sequences;
  assert.equal(seqs[0].frameCount, 19);
  assert.equal(seqs[1].frameCount, 1);
  // Rendered frames 0..3 use children 0/2/3/1 at (-3,-6), direction 1.
  const childOf = (frame) => directionParts(ani06, 0, frame, 1);
  assert.deepEqual(childOf(0), [{ index: 0, flags: 0, image: 0, x: -3, y: -6, hex: '0000fdfa' }]);
  assert.deepEqual(childOf(1), [{ index: 0, flags: 0, image: 2, x: -3, y: -6, hex: '0002fdfa' }]);
  assert.deepEqual(childOf(2), [{ index: 0, flags: 0, image: 3, x: -3, y: -6, hex: '0003fdfa' }]);
  assert.deepEqual(childOf(3), [{ index: 0, flags: 0, image: 1, x: -3, y: -6, hex: '0001fdfa' }]);
  // Frames 4..18 are empty yet still count as rendered native calls.
  for (let frame = 4; frame <= 18; frame++) {
    assert.deepEqual(childOf(frame), [], `seq0 frame ${frame} must be empty`);
  }
  // Sequence 1 holds one empty frame: it resolves (not a zero-frame
  // sequence) and draws empty, still counting as a rendered draw.
  assert.deepEqual(safeDirectionParts(ani06, 1, 0, 1), []);
  assert.deepEqual(directionParts(ani06, 1, 0, 1), []);
});

test('full 20 successful draws: 0..18 then wrap to 0, empty frames advance', () => {
  const tracker = app.createPlacedSpriteTracker();
  const expectedChild = [0, 2, 3, 1];
  for (let draw = 0; draw < 20; draw++) {
    const rendered = tracker.renderedFor(6, 19);
    assert.equal(rendered, draw % 19, `draw ${draw} renders ${(draw % 19)}`);
    const parts = directionParts(ani06, 0, rendered, 1);
    if (rendered <= 3) {
      assert.equal(parts[0].image, expectedChild[rendered]);
      assert.deepEqual([parts[0].x, parts[0].y], [-3, -6]);
    } else {
      assert.deepEqual(parts, [], `frame ${rendered} is empty but still drawn`);
    }
    // One commit per successful owned paint (draw current, store rendered+1).
    tracker.commit(6, rendered);
    assert.equal(tracker.storedFor(6), rendered + 1);
  }
  // After 20 draws the bank holds 1 (no portrait modulo-3 anywhere).
  assert.equal(tracker.storedFor(6), 1);
  assert.equal(tracker.renderedFor(6, 19), 1);
});

test('repeated builds without commit are stable (stale-paint safe plan)', () => {
  const tracker = app.createPlacedSpriteTracker();
  assert.equal(tracker.renderedFor(6, 19), 0);
  assert.equal(tracker.renderedFor(6, 19), 0);
  assert.equal(tracker.storedFor(6), 0);
  tracker.commit(6, 0);
  assert.equal(tracker.renderedFor(6, 19), 1);
  assert.equal(tracker.renderedFor(6, 19), 1); // still stable until the next commit
});

test('hidden sprites hold phase (0x3a248: no call, no advance)', () => {
  const tracker = app.createPlacedSpriteTracker();
  tracker.commit(6, tracker.renderedFor(6, 19)); // draw 0 -> stored 1
  tracker.commit(6, tracker.renderedFor(6, 19)); // draw 1 -> stored 2
  // Hidden paint: the host skips the draw, so it plans and commits nothing.
  assert.equal(tracker.storedFor(6), 2);
  // Next visible draw continues at 2, not 0.
  assert.equal(tracker.renderedFor(6, 19), 2);
  tracker.commit(6, 2);
  assert.equal(tracker.storedFor(6), 3);
});

test('sequence change retains phase until draw-time normalization (0x39a58)', () => {
  const tracker = app.createPlacedSpriteTracker();
  for (let i = 0; i < 4; i++) tracker.commit(6, tracker.renderedFor(6, 19)); // stored 4
  // Same resource on a wider sequence keeps the phase (motion never resets it).
  assert.equal(tracker.renderedFor(6, 7), 4);
  // A narrower sequence normalizes at draw time only; the stored phase is
  // untouched until the draw commits rendered+1.
  assert.equal(tracker.renderedFor(6, 3), 0);
  assert.equal(tracker.storedFor(6), 4); // normalization did not reset the bank
  tracker.commit(6, 0); // the narrowed draw stores 0+1
  assert.equal(tracker.storedFor(6), 1);
  // Back on the original sequence the retained phase (1) draws frame 1.
  assert.equal(tracker.renderedFor(6, 19), 1);
});

test('same-room reload resets the bank (loadEvtObj calloc 0x3a540..57c)', () => {
  const tracker = app.createPlacedSpriteTracker();
  for (let i = 0; i < 7; i++) tracker.commit(6, tracker.renderedFor(6, 19));
  assert.equal(tracker.storedFor(6), 7);
  tracker.reset(); // fresh room load, even for the same room
  assert.equal(tracker.storedFor(6), 0);
  assert.equal(tracker.renderedFor(6, 19), 0);
});

test('stale/cancelled paints commit nothing; shared resources chain in draw order', () => {
  const tracker = app.createPlacedSpriteTracker();
  // Plan-then-discard: a superseded/cancelled/stale build never commits.
  const planned = tracker.renderedFor(6, 19);
  assert.equal(planned, 0);
  assert.equal(tracker.storedFor(6), 0); // discarded plan leaves the bank alone
  // The live paint then draws frame 0 for real.
  tracker.commit(6, tracker.renderedFor(6, 19));
  assert.equal(tracker.storedFor(6), 1);
  // Old-session completion must not advance the current bank either: only
  // the owned paint's own advance log commits (here: nothing further).
  assert.equal(tracker.storedFor(6), 1);
  // Resource-keyed order: two draws sharing one resource in a single paint
  // see rendered, rendered+1 (corpus has no such duplicate; contract only).
  const first = tracker.renderedFor(9, 5);
  tracker.commit(9, first);
  const second = tracker.renderedFor(9, 5);
  assert.equal(second, first + 1);
});

test('no global-frame skipping and no portrait cadence leak into placed phases', () => {
  const tracker = app.createPlacedSpriteTracker();
  // Three commits advance to exactly 3: never wrapped by a modulo-3 rule.
  for (let i = 0; i < 3; i++) tracker.commit(6, tracker.renderedFor(6, 19));
  assert.equal(tracker.storedFor(6), 3);
  assert.equal(tracker.renderedFor(6, 19), 3);
  // Phases advance once per owned paint only: no wall-clock or gameFrame
  // input exists on this path.
  assert.equal(tracker.renderedFor(6, 19), 3);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/sparse-door-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("sparse-door-render", async () => {
/** Map102 sparse-door render regression: native SLOT identities survive a real enter.
 *
 * Map102 authors 0 doors. The APK's opcode 32 slot 5 store (EvtObject_SetDoorState
 * 0x3a1f4, no bounds check) lands in an unused _cEvtObj slot and changes nothing.
 * Approved ROP1-B150 (S01-V01): the port skips that out-of-range store and no
 * longer fabricates inert records or a doorUnconfigured diagnostic. This test
 * drives the REAL map102 entry to the observed deadwait (F3 pc5 text22) and
 * runs the REAL resolver + host marker plan + hit test.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

function buildImageDims() {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
}
const imageDimensions = buildImageDims();
const mapsById = new Map(mapsJson.maps.map((m) => [m.id, m]));

const fresh = () => new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });

function driveOpeningToIdle(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.error) throw new Error(`drive halted: ${v.error.message}`);
    if (v.wait === null && v.queue.length === 0) return v;
    if (n++ > limit) throw new Error('drive: step budget exceeded');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'animation' || v.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

/** Exact host marker plan from src/app.js buildSceneState (doors + zones + sprites). */
function hostMarkerPlan(layout) {
  const markers = [];
  for (const zone of layout.zones) {
    if (zone.enabled === false) continue;
    markers.push({ x: zone.x + (zone.w >> 1), y: zone.y + (zone.h >> 1) });
  }
  for (const door of layout.doors) {
    if (!door || door.eventId === null || door.eventId === undefined) continue;
    markers.push({ x: door.x + ((door.w || 0) >> 1), y: door.y + ((door.h || 0) >> 1) });
  }
  for (const item of layout.sprites) {
    if (item.eventId === null || item.eventId === undefined) continue;
    if (!item.visible) continue;
    markers.push({ x: item.x, y: item.y });
  }
  return markers;
}

test('map102 out-of-range door slot 5 is skipped and renders without exceptions', () => {
  const session = fresh();
  session.startNewGame();
  driveOpeningToIdle(session);
  const map102 = mapsById.get(102);
  assert.equal(map102.doors.length, 0, 'map102 authors zero doors');
  const authoredCopy = JSON.stringify(map102.doors);

  session.loadMap(102);
  for (let i = 0; i < 20 && session.snapshot().wait !== 'dialogue'; i++) session.tick();
  const snap = session.snapshot();
  assert.equal(snap.mapId, 102);
  assert.equal(snap.funcId, 3);
  assert.equal(snap.pc, 5);
  assert.equal(snap.wait, 'dialogue');
  assert.equal(snap.dialogue.textId, 22);

  // Approved ROP1-B150 (S01-V01): door slot 5 is beyond map102's 0 authored
  // doors, so the op32 state store is skipped and no inert record is created.
  assert.deepEqual(snap.doors, []);
  const fx = session.drainEffects();
  assert.equal(fx.some((effect) => effect.type === 'doorUnconfigured'), false);

  // Real shared resolver: no fabricated slots, no door markers.
  const layout = resolveSceneLayout(map102, session.snapshot());
  assert.deepEqual(layout.doors, []);
  const markers = hostMarkerPlan(layout);
  assert.ok(Array.isArray(markers));

  // JSON roundtrip stays empty and the resolver still does not throw.
  const revived = JSON.parse(JSON.stringify(session.snapshot()));
  assert.deepEqual(revived.doors, []);
  const layout2 = resolveSceneLayout(map102, revived);
  assert.deepEqual(layout2.doors, []);
  assert.ok(hostMarkerPlan(layout2).length >= 0);

  // No door is hittable: origin stays empty.
  assert.equal(hitTest({ x: 0, y: 0 }, session.snapshot(), map102), null);
  assert.equal(hitTest({ x: 0, y: 0 }, revived, map102), null);

  // Source record immutable: entering never fabricates authored doors.
  assert.equal(JSON.stringify(map102.doors), authoredCopy);
});

test('legacy sparse/null snapshots normalize without compacting later slots', () => {
  const sparse = [];
  sparse[5] = { x: 0, y: 0, eventId: null, imageIndex: -1, w: 0, h: 0, state: 1, unconfigured: true };
  const base = { objPos: {}, objShow: {}, spriteMotions: {}, doors: sparse, zones: [] };
  const map102 = mapsById.get(102);
  const layout = resolveSceneLayout(map102, base);
  assert.equal(layout.doors.length, 6);
  assert.deepEqual(layout.doors.map((d) => d.index), [0, 1, 2, 3, 4, 5]);
  assert.ok(hostMarkerPlan(layout).length >= 0);

  const nulled = JSON.parse(JSON.stringify(base));
  assert.equal(nulled.doors[0], null);
  const layoutNull = resolveSceneLayout(map102, nulled);
  assert.deepEqual(layoutNull.doors.map((d) => d.index), [0, 1, 2, 3, 4, 5]);
  assert.equal(layoutNull.doors[5].eventId, null);
  assert.ok(hostMarkerPlan(layoutNull).length >= 0);
});

test('configured slots keep index/geometry/hit target and objPos overrides', () => {
  const session = fresh();
  session.startNewGame();
  driveOpeningToIdle(session);
  const snap = session.snapshot();
  assert.equal(snap.mapId, 0);
  const map0 = mapsById.get(0);
  // Native configured door 0 survives with exact geometry.
  assert.equal(snap.doors[0].eventId, 2);
  const layout = resolveSceneLayout(map0, snap);
  assert.equal(layout.doors[0].index, 0);
  assert.equal(layout.doors[0].eventId, 2);
  assert.equal(layout.doors[0].x, snap.doors[0].x);
  assert.equal(layout.doors[0].y, snap.doors[0].y);
  assert.deepEqual(hitTest({ x: 75, y: 100 }, snap, map0), { kind: 'door', eventId: 2, index: 0 });

  // Scene-local kind4 override wins for the same SLOT index.
  const moved = {
    ...snap,
    objPos: { ...snap.objPos, '4:0': { x: 10, y: 20 } },
  };
  const movedLayout = resolveSceneLayout(map0, moved);
  assert.deepEqual([movedLayout.doors[0].x, movedLayout.doors[0].y], [10, 20]);
  assert.equal(movedLayout.doors[0].index, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
