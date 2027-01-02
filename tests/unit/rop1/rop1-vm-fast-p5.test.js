// Consolidated unit suite (16 source files): tests/unit/rop1/rop1-vm-fast-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { NativeCursorInput } from '../../../src/packs/rop1/application/player-actions.js';
import { canStartNewCycle, createProfile, exportProfile, getSwitchEnd, importProfile, mergeProfileEndings, setSwitchEndOn } from '../../../src/platform/classic/profile.js';
import { decodeFunctionChunk } from '../../../src/platform/classic/script.js';
import { createGameState, getSwitchEvent, initUseData, insertItem, setUseChar, setUseItemSlot } from '../../../src/platform/classic/state.js';
import { CHECKPOINT_VERSION, GameHaltError, GameSession, isWorldPointInDisplayedMap, isWorldPointOnMap, TITLE_INITIAL } from '../../../src/packs/rop1/application/vm.js';
import { _shouldStopSkipWhenCleared as _shouldStopSkipWhenClearedImpl } from '../../../src/packs/rop1/application/vm/lifecycle.js';
import { STRICT_ORIGINAL_POLICY } from '../../../src/packs/rop1/domain/patches/policy.js';
import { slateBoxRect, slateHitFromPoint } from '../../../src/packs/rop1/domain/minigames/slate.js';
import { paintSteamImageAlpha } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { paintNativeAlphaImage } from '../../../src/platform/classic/native-alpha.js';
import { HUD_CHILD_DIMS, HUD_OUTER_LINE_RGB, HUD_OUTER_LINES } from '../../../src/platform/classic/native-hud.js';
import { paintMenuPlan, prepareAndPaintMenu } from '../../../src/packs/rop1/presentation/render/native-title-menu.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { overlayForSnapshot } from '../../../src/platform/classic/scene.js';
import { loadManifest, singleImage, stripPngTrns } from '../../../src/resources/assets.js';
import { getCharacterProfile, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import { createNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { readTitleEvidence } from '../../../tools/rop-audit/rop1-title-cpu-audit.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop1-scripted-cursor-camera-low-clamp.test.js ---
await __suiteDescribe("rop1-scripted-cursor-camera-low-clamp", async () => {
const view = {
  dims: { w: 275, h: 275 },
  displayed: { w: 206, h: 206 },
  maxscroll: { x: 69, y: 69 },
};

function sessionAt(cursor, camera, packId = 1) {
  const session = Object.create(GameSession.prototype);
  session.gamePack = { id: packId };
  session.game = { cursor: { ...cursor } };
  session.camera = { ...camera };
  session.viewport = { dims: { ...view.dims } };
  session.cursorCameraTarget = null;
  session.refreshNativeCursorContact = () => {};
  return session;
}

test('Approved ROP1-B160 (S05-01): Pack 1 negative X movement clamps to 4 while the camera is scrolled', () => {
  // Cursor_moveX 0x312f8..0x3131c used to store the raw sum when camX != 0.
  const session = sessionAt({ x: 4, y: 4 }, { x: 2, y: 2 });
  const next = session.applyScriptedCursorDelta(view, -2, 0, ['x']);

  assert.equal(next.cursor.x, 4);
  assert.equal(session.cursorCameraTarget.x, 0);
});

test('Approved ROP1-B409 (S05-R1-01): Pack 1 negative Y movement clamps to 4 in patched mode and keeps raw in strict-original', () => {
  const session = sessionAt({ x: 4, y: 4 }, { x: 2, y: 2 });
  const next = session.applyScriptedCursorDelta(view, 0, -2, ['y']);

  assert.equal(next.cursor.y, 4);
  assert.equal(session.cursorCameraTarget.y, 0);

  const strict = sessionAt({ x: 4, y: 4 }, { x: 2, y: 2 });
  strict.patchPolicy = STRICT_ORIGINAL_POLICY;
  const nextStrict = strict.applyScriptedCursorDelta(view, 0, -2, ['y']);

  assert.equal(nextStrict.cursor.y, 2);
  assert.equal(strict.cursorCameraTarget.y, 0);
});

test('Pack 1 negative scripted movement still clamps to 4 when that axis camera is zero', () => {
  const session = sessionAt({ x: 4, y: 4 }, { x: 0, y: 0 });
  const next = session.applyScriptedCursorDelta(view, -2, -2, ['x', 'y']);

  assert.deepEqual(next.cursor, { x: 4, y: 4 });
});

test('Pack 1 scripted cursor movement retains the high-side clamp while camera is scrolled', () => {
  const session = sessionAt({ x: 270, y: 100 }, { x: 2, y: 0 });
  const next = session.applyScriptedCursorDelta(view, 100, 0, ['x']);

  assert.equal(next.cursor.x, session.clampCursorTarget(370, 100).tx);
});
});

// --- tests/rop1-shake-background-window.test.js ---
await __suiteDescribe("rop1-shake-background-window", async () => {
// Renderer-only regressions with decoded synthetic assets. The first case's
// edge is observed in the saved normal map101 replay (row4836, 249270ms),
// not a claim that this synthetic scene is an earned gameplay replay.

const env = createSoftwareCanvas(process.cwd());
after(() => env.restore());

async function renderBackground({ w = 248, h = 206, camera = { x: 4, y: 0 }, shake,
  sprite = false, cursor = false, hud = false, badge = false, nativeBoundary = true,
  cursorSuffix, flipH = false, flipV = false } = {}) {
  const background = env.createCanvas(w, h);
  const source = background.getContext('2d');
  source.fillStyle = '#fff'; source.fillRect(0, 0, w, h);
  const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
  const images = new Map([['decoded-unit-background', background]]);
  const imageRef = (url, width, height, color) => {
    const image = env.createCanvas(width, height), ctx = image.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0, 0, width, height); images.set(url, image); return { url };
  };
  const spriteRef = sprite ? imageRef('unit-sprite', 3, 3, '#f00') : null;
  const cursorRef = cursor ? imageRef('unit-cursor', 3, 3, '#00f') : null;
  renderer.loadImage = async url => {
    assert.ok(images.has(url), `unexpected asset ${url}`); return images.get(url);
  };
  const state = { screen: 'scene', map: { mapW: w, mapH: h, camera,
    background: { url: 'decoded-unit-background' }, markers: [], nativeCursorBoundary: nativeBoundary,
    bgTransform: { flipH, flipV },
    nativeCursorPaint: cursorSuffix === undefined ? undefined : () => cursorSuffix,
    sprites: sprite ? [{ x: 244, y: 50, images: [spriteRef], parts: [{ image: 0, x: 0, y: 0 }], nativeLcdClip: true }] : [],
    cursor: cursor ? { kind: 'icon', x: 244, y: 70, anchor: 9, image: cursorRef } : null,
    ...(shake === undefined ? {} : { nativeShake: shake }) } };
  if (hud) state.hud = { outer: true, ui: HUD_CHILD_DIMS.map(({ w, h }, i) => imageRef(`hud-${i}`, w, h, '#0f0')) };
  if (badge) {
    state.badge = { image: imageRef('unit-badge', 10, 12, '#0f0'), name: 'unit recipient' };
    renderer.drawRunText = () => {}; // Text raster is unrelated to edge-fill ordering.
  }
  const resolved = await renderer.resolveSceneAssets(state);
  const result = renderer.paintComposedScene(resolved);
  assert.equal(result.status, 'painted');
  return { geometry: resolved.geometry,
    pixels: canvas.getContext('2d').getImageData(0, 0, 240, 400).data,
    pixel: (x, y) => Array.from(canvas.getContext('2d').getImageData(x, y, 1, 1).data) };
}

function differingPixels(pixels, whiteRect) {
  const [left, top, width, height] = whiteRect;
  let different = 0;
  for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
    const expected = x >= left && x < left + width && y >= top && y < top + height ? 255 : 0;
    const at = (y * 240 + x) * 4;
    if (pixels[at] !== expected || pixels[at + 1] !== expected || pixels[at + 2] !== expected || pixels[at + 3] !== 255) different++;
  }
  return different;
}

test('saved map101 shake boundary leaves the observed right four-pixel strip black', async () => {
  const h = await renderBackground({ shake: { dx: -5, dy: -2 } });
  assert.deepEqual([h.geometry.originX, h.geometry.originY], [-9, 95]);
  // Native RAW row4836 has black x235..238/y97..300, while the old full-image
  // paint leaves these 4*204=816 pixels white. Other pixels already agree.
  assert.equal(differingPixels(h.pixels, [0, 97, 235, 204]), 0);
});

test('unshaken native background retains the complete stationary show window', async () => {
  const h = await renderBackground({ shake: { dx: 0, dy: 0 } });
  assert.equal(differingPixels(h.pixels, [0, 97, 240, 206]), 0);
});

test('a scene without nativeShake retains its legacy complete background paint', async () => {
  const h = await renderBackground();
  assert.equal(differingPixels(h.pixels, [0, 97, 240, 206]), 0);
});

// Exact state4 post-draw rectangle conditions from native drawMap:
// left/top when camera-offset < 0; right/bottom when camera-offset > max.
// Equality does not paint. Positive X is a static-only branch: Pack1's
// normal UM_Rand(-5,0) cannot produce it. These are branch regressions.
for (const [name, opts, expected] of [
  ['negative offsets beyond both scroll maxima', { w: 248, h: 304, camera: { x: 4, y: 4 }, shake: { dx: -5, dy: -5 } }, [0, 52, 235, 291]],
  ['positive offsets beyond both scroll minima', { w: 248, h: 304, camera: { x: 4, y: 4 }, shake: { dx: 5, dy: 5 } }, [5, 57, 235, 291]],
  ['negative offsets exactly on both maxima', { w: 248, h: 304, camera: { x: 4, y: 4 }, shake: { dx: -4, dy: -4 } }, [0, 52, 240, 296]],
  ['positive offsets exactly on both minima', { w: 248, h: 304, camera: { x: 4, y: 4 }, shake: { dx: 4, dy: 4 } }, [0, 52, 240, 296]],
  ['shake inside a larger scrolled map', { w: 260, h: 320, camera: { x: 10, y: 12 }, shake: { dx: -5, dy: -5 } }, [0, 52, 240, 296]],
  ['centered small map with mixed-sign shake', { w: 200, h: 160, camera: { x: 0, y: 0 }, shake: { dx: -5, dy: 2 } }, [20, 122, 195, 158]],
]) test(`state4 edge fill: ${name}`, async () => {
  const h = await renderBackground(opts);
  assert.equal(differingPixels(h.pixels, expected), 0);
});

for (const [flipH, flipV] of [[true, false], [false, true], [true, true]]) {
  test(`shake edge fill survives background flip ${flipH}/${flipV}`, async () => {
    const h = await renderBackground({ shake: { dx: -5, dy: -2 }, flipH, flipV });
    assert.equal(differingPixels(h.pixels, [0, 97, 235, 204]), 0);
  });
}

test('shake blackens the strip after both ordinary sprite and native cursor paint', async () => {
  const h = await renderBackground({ shake: { dx: -5, dy: -2 }, sprite: true, cursor: true });
  assert.equal(differingPixels(h.pixels, [0, 97, 235, 204]), 0,
    'a background-only clip would leave sprite/cursor pixels in the black strip');
});

test('outer HUD remains a later owner outside the shaken map window', async () => {
  const h = await renderBackground({ shake: { dx: -5, dy: -2 }, hud: true });
  const { x, y } = HUD_OUTER_LINES[0], at = (y * 240 + x) * 4;
  assert.deepEqual(Array.from(h.pixels.slice(at, at + 4)), [HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB, 255]);
  for (let y = 97; y <= 300; y++) for (let x = 235; x <= 238; x++) {
    const p = (y * 240 + x) * 4;
    assert.deepEqual(Array.from(h.pixels.slice(p, p + 4)), [0, 0, 0, 255]);
  }
});

test('native target badge is painted before full-map left/top shake edge fills', async () => {
  const h = await renderBackground({ w: 248, h: 304, camera: { x: 0, y: 0 },
    shake: { dx: 5, dy: 5 }, badge: true });
  assert.deepEqual(h.pixel(4, 60), [0, 0, 0, 255], 'left edge covers the badge first column');
  assert.deepEqual(h.pixel(8, 55), [0, 0, 0, 255], 'top edge covers the badge first rows');
  assert.deepEqual(h.pixel(5, 57), [0, 255, 0, 255], 'badge remains beyond both edge fills');
});

test('small-room target badge remains outside the map show clip', async () => {
  const h = await renderBackground({ w: 200, h: 160, camera: { x: 0, y: 0 },
    shake: { dx: -5, dy: 2 }, badge: true });
  assert.deepEqual(h.pixel(4, 55), [0, 255, 0, 255]);
  assert.deepEqual(h.pixel(13, 66), [0, 255, 0, 255]);
});

test('legacy non-native composition retains its external badge after map paint', async () => {
  const h = await renderBackground({ w: 248, h: 304, camera: { x: 0, y: 0 },
    nativeBoundary: false, badge: true });
  assert.deepEqual(h.pixel(4, 55), [0, 255, 0, 255]);
  assert.deepEqual(h.pixel(13, 66), [0, 255, 0, 255]);
});

test('a cursor-installed map effect replaces the prepared shake suffix', async () => {
  const h = await renderBackground({ shake: { dx: -5, dy: -2 },
    cursorSuffix: { mapEffect: { kind: 'flash', counter: 10, mode: 1 }, focusSpot: null } });
  assert.equal(differingPixels(h.pixels, [0, 97, 240, 206]), 0,
    'the new white flash must not receive old shake black strips');
});
});

// --- tests/rop1-skip-stop-owner.test.js ---
await __suiteDescribe("rop1-skip-stop-owner", async () => {
// nativeCursorInput is the host's transient cursor-contact owner and is never serialized in a checkpoint
// (vm.js refreshNativeCursorContact); a restored session legitimately starts without it.
const checkpointSnapshot = session => { const { nativeCursorInput, ...rest } = session.snapshot(); return rest; };

// Original EventMgr_movieSkip stops after a dispatch wrapper clears skip.
// A newly installed 44/47 fade must retain its setter state until the next
// tickMovie. Fresh map50 native trace directly proves 47 (alpha254/dx-12,
// zero tickAlpha calls at t0; 242/-18 at t1). The 44 and choice cases below
// are bounded sibling-wrapper/owner regressions, not extra native captures.
// Approved ROP1-B162 (S04-02): # landing on an ALREADY running fade finishes
// it in that tick. A newly installed 44/47 still waits for the next tick.
// No observed native state is injected.
function fixture(hex, pack = 1) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [1, 2, 3].map(id => ({ id, text: `text${id}` })) } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(context);
  // Shared-base scope control only; not native evidence for another APK.
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900); session.drainEffects();
  const calls = { normal: 0, fade: 0, fade44: 0 };
  for (const [method, key] of [['tickNormal', 'normal'], ['progressFade', 'fade'], ['progressScreenAlpha', 'fade44']]) {
    const actual = session[method];
    session[method] = function (...args) { calls[key]++; return actual.apply(this, args); };
  }
  return { session, context, calls };
}

function disableReentryHold(session) {
  const body = _shouldStopSkipWhenClearedImpl.toString();
  const guard = 'return this.gamePack.id === 1 && guard > 1;';
  assert.equal(body.split(guard).length, 2, 'Changed product seam requires reviewing this negative control');
  // Instance-only negative control disabling ONLY the Pack-1 reentry hold hook
  // consulted by vm-core's tickSkipping; all other production branches survive.
  session._shouldStopSkipWhenCleared = () => false;
}

for (const [owner, prefix] of [['dialogue', '2201'], ['delay', '0e05']]) {
  test(`Pack1 skip drains ${owner} into op47 setter254, without a same-tick normal service`, () => {
    const { session: s, calls } = fixture(prefix + '2f0105');
    assert.equal(s.wait, owner); s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, 'fade'); assert.equal(s.skipping, false);
    assert.equal(s.alpha, 254, 'new fade setter must not prematurely become242');
    assert.equal(s.fade.step, -12); assert.deepEqual(calls, { normal: 0, fade: 0, fade44: 0 });
    s.tick(); assert.equal(s.alpha, 242); assert.equal(s.fade.step, -18);
    assert.deepEqual(calls, { normal: 1, fade: 1, fade44: 0 });
  });
}

for (const [name, setup, opcode, start, first, dx] of [
  ['to scene', '2e01', '2c0132373c00', 1, 6, 5],
  // Approved ROP1-B251 (S09-01): direction 0 starts the disabled -1 at the
  // 254 endpoint, so the retained setter state is 254 and the first
  // tickAlpha step is 249 (not the old one-tick -1 -> floor snap).
  ['disabled to color', '', '2c0032373c00', 254, 249, -5],
]) {
  test(`Pack1 skip stop at op44 ${name} retains setter state until next tick`, () => {
    const { session: s, calls } = fixture('2201' + setup + opcode);
    s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, 'fade44'); assert.equal(s.skipping, false);
    assert.equal(s.alpha, start); assert.equal(s.game.screenAlpha.dx, dx);
    assert.deepEqual(calls, { normal: 0, fade: 0, fade44: 0 });
    s.tick(); assert.equal(s.alpha, first); assert.equal(calls.fade44, 1);
  });
}

for (const [name, code, wait, start, end, kind] of [
  ['47 to color', '2f0105', 'fade', 254, 0, 'fade'],
  ['47 to scene', '2f0005', 'fade', 1, 255, 'fade'],
  ['44 to scene', '2e012c0132373c00', 'fade44', 1, 255, 'fade44'],
]) {
  test(`Approved ROP1-B162: # on already running ${name} finishes at the end alpha in one tick`, () => {
    const { session: s, calls } = fixture(code);
    assert.equal(s.wait, wait); assert.equal(s.alpha, start);
    s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, null);
    assert.equal(s.alpha, end);
    assert.equal(s.skipping, false);
    assert.equal(calls.normal, 0);
    assert.ok(calls[kind] > 1, 'the running fade is fast-finished, not stepped once');
    const serviced = calls[kind];
    s.tick();
    assert.equal(calls[kind], serviced, 'a finished fade is not stepped again on the next tick');
  });
}

test('negative control: ordinary non-skip continuation also creates a fade without servicing it', () => {
  const { session: s, calls } = fixture('0e012f0105');
  s.tick(); assert.equal(s.wait, 'fade'); assert.equal(s.alpha, 254);
  assert.deepEqual(calls, { normal: 1, fade: 0, fade44: 0 });
  s.tick(); assert.equal(s.alpha, 242); assert.equal(calls.fade, 1);
});

test('direct non-skipping tickSkipping helper call retains its prior normal single-step contract', () => {
  const { session: s, calls } = fixture('2f0105');
  assert.equal(s.skipping, false); s.tickSkipping();
  assert.equal(s.alpha, 242); assert.deepEqual(calls, { normal: 1, fade: 1, fade44: 0 });
});

test('skip drain entering op51 stops at the real choice, without normal-owner reentry or an answer', () => {
  const { session: s, calls } = fixture('22013301020304050e05');
  s.setSkipEvent(true); s.tick();
  assert.equal(s.wait, 'select'); assert.equal(s.skipping, false);
  assert.equal(s.select.confirmed, false); assert.equal(s.select.confirmedIndex, null);
  assert.equal(s.select.options.length, 2); assert.equal(s.delayTicks, 0);
  assert.equal(calls.normal, 0, 'the choice setter ends this movieSkip invocation');
  const saved = s.serialize(); s.didRender(); assert.deepEqual(s.serialize(), saved);
  s.tick(); assert.equal(s.wait, 'select'); assert.equal(s.select.confirmed, false);
});

test('negative control: # on an existing select leaves it unconfirmed and never pumps past it', () => {
  const { session: s, calls } = fixture('3301020304050e05');
  const selectId = s.select.id; s.setSkipEvent(true); s.tick();
  assert.equal(s.wait, 'select'); assert.equal(s.select.id, selectId);
  assert.equal(s.select.confirmed, false); assert.equal(s.skipping, true);
  assert.deepEqual(calls, { normal: 0, fade: 0, fade44: 0 });
});

test('skip stop continuation survives serialize/deserialize without consuming its new fade', () => {
  const { session: s, context } = fixture('22012f0105');
  s.setSkipEvent(true); s.tick(); assert.equal(s.alpha, 254);
  const saved = JSON.parse(JSON.stringify(s.serialize()));
  const restored = GameSession.deserialize(saved, context);
  s.didRender(); assert.deepEqual(JSON.parse(JSON.stringify(s.serialize())), saved);
  restored.tick(); assert.equal(restored.alpha, 242); assert.equal(s.alpha, 254);
  s.tick(); assert.deepEqual(checkpointSnapshot(restored), checkpointSnapshot(s));
});

for (const pack of [2, 3, 4]) {
  test(`shared-base Pack${pack} retains its preexisting skip-stop normal reentry`, () => {
    const { session: s, calls } = fixture('22012f0105', pack);
    s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, 'fade'); assert.equal(s.alpha, 242); assert.equal(s.skipping, false);
    assert.deepEqual(calls, { normal: 1, fade: 1, fade44: 0 });
  });
}

for (const [name, suffix, expectedAlpha, oldAlpha, stepOwner] of [
  ['47', '2f0105', 254, 242, 'fade'],
  ['44', '2e012c0132373c00', 1, 6, 'fade44'],
]) {
  test(`removing only the reentry hold reproduces and detects the premature ${name} alpha step`, () => {
    const { session: s, calls } = fixture('2201' + suffix);
    disableReentryHold(s);
    s.setSkipEvent(true); s.tick();
    assert.equal(s.alpha, oldAlpha); assert.equal(calls.normal, 1); assert.equal(calls[stepOwner], 1);
    assert.throws(() => assert.equal(s.alpha, expectedAlpha), { code: 'ERR_ASSERTION' });
  });
}

test('removing the hold is observable at choice entry even though tickNormal cannot answer the choice', () => {
  const { session: s, calls } = fixture('2201330102030405');
  disableReentryHold(s); s.setSkipEvent(true); s.tick();
  assert.equal(s.wait, 'select'); assert.equal(s.select.confirmed, false);
  assert.equal(calls.normal, 1);
  assert.throws(() => assert.equal(calls.normal, 0), { code: 'ERR_ASSERTION' });
});
});

// --- tests/rop1-slate-inclusive-touch.test.js ---
await __suiteDescribe("rop1-slate-inclusive-touch", async () => {
// ARM rectangle contracts, not a substitute for the saved native RAW replay.

// MiniGame_checkTouchPoint 0x53184/0x5349c/0x5354c passes width/height7
// to MainFrame_isPointInZone 0x4db3c: reject only x>left+w / y>top+h.
// Approved ROP1-B131 (S14-02, round 14): minigame hit tests match drawn art with strict upper bounds.
for (let layer=0;layer<3;layer++) {
  test(`Approved ROP1-B131 (S14-02): slate selector ${layer} matches drawn 7x7 art with strict upper bounds`,()=>{
    const r=slateBoxRect(layer);
    assert.deepEqual(r,{x:62+layer*9,y:262,w:7,h:7},'draw dimensions stay 7x7');
    for(let y=r.y-1;y<=r.y+r.h+1;y++)for(let x=r.x-1;x<=r.x+r.w+1;x++) {
      const inside=x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h;
      assert.deepEqual(slateHitFromPoint(x,y),inside?{kind:'select',layer}:{kind:'move'},`${x},${y}`);
    }
  });
}

test('Approved ROP1-B131 (S14-02): x78,y262 is outside selector layer 1 and moves picture',()=>{
  assert.deepEqual(slateHitFromPoint(77,262),{kind:'select',layer:1});
  assert.deepEqual(slateHitFromPoint(78,262),{kind:'move'});
  assert.deepEqual(slateHitFromPoint(86,262),{kind:'select',layer:2});
  assert.deepEqual(slateHitFromPoint(87,262),{kind:'move'});
});

// MiniGame_checkTouchRegion 0x52d9c obtains image2 dimensions 120x146;
// Approved ROP1-B131 applies strict upper bounds matching drawn art.
test('Approved ROP1-B131 (S14-02): slate picture matches 120x146 art and rejects x180/y273',()=>{
  for(const [x,y]of [[60,127],[179,127],[60,272],[179,272],[179,200],[120,272]])
    assert.deepEqual(slateHitFromPoint(x,y),{kind:'move'},`${x},${y}`);
  for(const [x,y]of [[59,127],[60,126],[180,127],[179,126],[59,272],[60,273],[180,272],[179,273]])
    assert.equal(slateHitFromPoint(x,y),null,`${x},${y}`);
});

// 0x533f8 calls MainFrame_checkPointCancel; zone (188,368,50,30);
// Approved ROP1-B131 applies strict upper bounds matching drawn art.
test('Approved ROP1-B131 (S14-02): slate cancel matches 50x30 art and rejects x238/y398',()=>{
  for(const [x,y]of [[188,368],[237,368],[188,397],[237,397],[237,380],[200,397]])
    assert.deepEqual(slateHitFromPoint(x,y),{kind:'cancel'},`${x},${y}`);
  for(const [x,y]of [[187,368],[188,367],[238,368],[237,367],[187,397],[188,398],[238,397],[237,398]])
    assert.equal(slateHitFromPoint(x,y),null,`${x},${y}`);
});

test('invalid coordinates remain rejected',()=>{
  for(const [x,y]of [[NaN,262],[78,NaN],[Infinity,262],[78,-Infinity],['78',262],[78,null]])
    assert.equal(slateHitFromPoint(x,y),null);
});
});

// --- tests/rop1-stairs-black-screen-fixed.test.js ---
await __suiteDescribe("rop1-stairs-black-screen-fixed", async () => {
/**
 * RoP1: 홀 (map 7) -> 계단 (map 13) must end with the stairs VISIBLE.
 *
 * Live report 2026-09-20 ("4층에서 계단으로 이동하나 화면 블랙으로만 나옴") after
 * 11730cd kept a black hold (_screenAlpha 0) across enterMap. The real scripts
 * (public/assets/maps.json, decoded with decodeFunctionChunk):
 *   map 7  chunk 16: 47(1,5) 25(13)   - exit fade to black, then the map change
 *   map 13 chunk 7 : 45(5,0) 28       - cover-in wipe; never steps _screenAlpha
 * so nothing after the map change clears the screen alpha: the map change itself
 * must (the certified behaviour). This pins that with the real chunk bytes.
 *
 * HARD RULE: never opens images; judges by snapshot state and overlay luminance.
 */

const HALL_EXIT_HEX = '2f0105190d'; // 47(1,5) 25(13)
const STAIRS_ENTRY_HEX = '2d05001c'; // 45(5,0) 28

function synthMap({ id, conds = ['01'], funcs = [''], imageId = 0 }) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}

function opcodesOf(hex) {
  return decodeFunctionChunk(Uint8Array.from(Buffer.from(hex, 'hex')), { mapId: 0, chunkId: 0 })
    .map((x) => `${x.opcode}(${Array.from(x.operands ?? []).join(',')})`).join(' ');
}

/** Mean luminance of a grey-180 scene under the snapshot's screen overlay. */
function meanLuminance(snap) {
  const ov = overlayForSnapshot(snap);
  if (!ov || !(ov.opacity > 0)) return 180;
  const a = Math.min(1, Math.max(0, ov.opacity));
  return Math.round(180 * (1 - a));
}

test('the real hall/stairs chunks say what they say', () => {
  const maps = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')).maps;
  const hall = maps.find((m) => m.id === 7);
  const stairs = maps.find((m) => m.id === 13);
  assert.equal(hall.name, '홀');
  assert.equal(stairs.name, '계단');
  assert.equal(hall.functions.chunks[16].hex, HALL_EXIT_HEX);
  assert.equal(stairs.functions.chunks[7].hex, STAIRS_ENTRY_HEX);
  assert.equal(opcodesOf(HALL_EXIT_HEX), '47(1,5) 25(13)');
  assert.equal(opcodesOf(STAIRS_ENTRY_HEX), '45(5,0) 28()');
});

test('홀 -> 계단: exit fade reaches black, the map change clears the overlay, the cover-in reveals the stairs', () => {
  const session = new GameSession({
    mapsJson: { maps: [synthMap({ id: 7, funcs: ['', HALL_EXIT_HEX] }), synthMap({ id: 13, funcs: ['', STAIRS_ENTRY_HEX] })] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });

  session.loadMap(7);
  assert.equal(session.snapshot().wait, 'fade', 'the hall exit starts with the 47(1,5) fade');

  let guard = 0;
  let lastHall = null;
  while (session.snapshot().mapId === 7) {
    lastHall = session.snapshot();
    session.tick();
    if (++guard > 1000) assert.fail('hall exit fade never reached the map change');
  }
  assert.equal(lastHall.alpha, 0, 'the exit fade settles at alpha 0 (black) before 25(13)');
  assert.equal(meanLuminance(lastHall), 0);

  const boundary = session.snapshot();
  assert.equal(boundary.mapId, 13);
  assert.equal(boundary.alpha, -1, 'the map change clears _screenAlpha (no black hold into a map without 47(0)/46(0))');
  assert.equal(boundary.black, false);
  assert.equal(boundary.mapEffect?.kind, 'coverIn', 'the stairs entry is the 45(5,0) cover-in wipe');

  guard = 0;
  while (session.snapshot().wait === 'mapEffect') {
    session.tick();
    if (++guard > 5000) assert.fail('cover-in never finished');
  }
  const settled = session.snapshot();
  assert.equal(settled.mapId, 13);
  assert.equal(settled.mapEffect, null, 'the cover-in completes');
  assert.equal(settled.alpha, -1, 'no screen overlay remains after the cover-in');
  assert.equal(overlayForSnapshot(settled), null, 'the renderer paints no black fill over the stairs');
  assert.equal(meanLuminance(settled), 180, 'the stairs room is visible at full brightness');
});
});

// --- tests/rop1-title-alpha.test.js ---
await __suiteDescribe("rop1-title-alpha", async () => {
// Native saved menu pixels (menu-current v2/v3): the dim white row has
// RGB565 word14791, whereas Canvas /255 produces14823. This one-pixel
// renderer regression is not a substitute for the actual full-menu replay.
function fixture() {
  let pixel = new Uint8ClampedArray([0, 0, 0, 255]);
  const source = { width: 1, height: 1, getContext: () => ({
    getImageData: () => ({ data: new Uint8ClampedArray([255, 255, 255, 255]) }),
  }) };
  const renderer = Object.create(Renderer.prototype);
  renderer.nativeImagePixels = new WeakMap();
  renderer.ctx = { canvas: { width: 1, height: 1 }, globalAlpha: 1,
    getImageData: () => ({ data: pixel.slice(), width: 1, height: 1 }),
    putImageData(image) { pixel = image.data.slice(); },
    drawImage() { pixel.fill(Math.round(255 * this.globalAlpha), 0, 3); },
  };
  return { renderer, source, word: () => ((pixel[0] >> 3) << 11) | ((pixel[1] >> 2) << 5) | (pixel[2] >> 3) };
}
const sprite = { op: 'sprite', group: 'rows', parts: [{ image: 0, x: 0, y: 0 }], x: 0, y: 0, alpha: 60 / 255 };

test('Pack1 title alpha opt-in reaches the existing native sprite blender', () => {
  const f = fixture();
  paintMenuPlan(f.renderer, { rows: [f.source] }, { ops: [sprite] }, { nativeAlpha: true });
  assert.equal(f.word(), 14791);
});

test('title painter default retains the existing Canvas path for other callers', () => {
  const f = fixture();
  paintMenuPlan(f.renderer, { rows: [f.source] }, { ops: [sprite] });
  assert.equal(f.word(), 14823);
});

test('async title preparation forwards alpha mode only after its owner check', async () => {
  const f = fixture(), owner = {}, plan = { owner, revision: 1, ops: [sprite] };
  const assets = async () => ({ rows: [f.source] });
  assert.equal(await prepareAndPaintMenu(f.renderer, assets, plan, () => ({ owner: {}, revision: 1 }), { nativeAlpha: true }), 'stale');
  assert.equal(f.word(), 0);
  assert.equal(await prepareAndPaintMenu(f.renderer, assets, plan, () => plan, { nativeAlpha: true }), 'painted');
  assert.equal(f.word(), 14791);
});
});

// --- tests/rop1-title-color-parity.test.js ---
await __suiteDescribe("rop1-title-color-parity", async () => {
const root = resolve(__TESTS_DIR, '..');
const chunks = bytes => {
  const names = [];
  for (let at = 8; at < bytes.length; at += bytes.readUInt32BE(at) + 12) names.push(bytes.toString('ascii', at + 4, at + 8));
  return names;
};

test('native title PNG gamma removal is opt-in and leaves original bytes/default loader untouched', () => {
  const manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  const ref = singleImage(manifest, 's/RPA'), bytes = readFileSync(resolve(root, 'public', ref.src.slice(1))), before = Buffer.from(bytes);
  assert.ok(chunks(bytes).includes('gAMA'));
  const normal = stripPngTrns(bytes), native = stripPngTrns(bytes, { discardGamma: true });
  assert.ok(chunks(Buffer.from(normal.bytes)).includes('gAMA'));
  assert.ok(!chunks(Buffer.from(native.bytes)).includes('gAMA'));
  assert.equal(native.stripped, normal.stripped + 1);
  assert.deepEqual(bytes, before);
});

test('title image cache separates native-gamma and default decoding in either request order', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const ref = singleImage(loadManifest(env.manifest), 's/RPA');
    for (const nativeFirst of [true, false]) {
      const renderer = new Renderer(env.createCanvas(240, 400));
      const a = await renderer.loadImage(ref.src, ref.format, { discardGamma: nativeFirst });
      const b = await renderer.loadImage(ref.src, ref.format, { discardGamma: !nativeFirst });
      assert.notEqual(a, b);
      assert.equal(await renderer.loadImage(ref.src, ref.format, { discardGamma: nativeFirst }), a);
      const [native, normal] = nativeFirst ? [a, b] : [b, a];
      const n = native.getContext('2d').getImageData(0, 0, native.width, native.height).data;
      const d = normal.getContext('2d').getImageData(0, 0, normal.width, normal.height).data;
      assert.notDeepEqual(n, d, 'Real decoder must observe gAMA effect on original badge');
    }
  } finally { env.restore(); }
});

test('title direct and sprite alpha paths use original packed-integer image primitive', () => {
  assert.equal(paintSteamImageAlpha, paintNativeAlphaImage, 'One native primitive, no divergent duplicate arithmetic');
  const env = createSoftwareCanvas(root);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const source = env.createCanvas(1, 1), ctx = source.getContext('2d');
    ctx.fillStyle = 'rgb(109,173,237)'; ctx.fillRect(0, 0, 1, 1);
    for (const alpha of [30, 130]) {
      renderer.ctx.fillStyle = 'rgb(201,97,45)'; renderer.ctx.fillRect(0, 0, 240, 400);
      renderer.drawAnchored(source, 10, 20, 0, alpha / 255, true);
      renderer.drawSpriteParts([source], [{ image: 0, x: 0, y: 0 }], 11, 20, alpha / 255, true);
      const expected = [
        ((((109 >> 3) * alpha + (201 >> 3) * (255 - alpha)) >> 8) << 3),
        ((((173 >> 2) * alpha + (97 >> 2) * (255 - alpha)) >> 8) << 2),
        ((((237 >> 3) * alpha + (45 >> 3) * (255 - alpha)) >> 8) << 3), 255,
      ];
      assert.deepEqual([...renderer.ctx.getImageData(10, 20, 1, 1).data], expected);
      assert.deepEqual([...renderer.ctx.getImageData(11, 20, 1, 1).data], expected);
      assert.deepEqual([...renderer.ctx.getImageData(12, 20, 1, 1).data], [201, 97, 45, 255]);
    }
  } finally { env.restore(); }
});
});

// --- tests/rop1-title-confirm-cancel-boundary.test.js ---
await __suiteDescribe("rop1-title-confirm-cancel-boundary", async () => {
// NewGameSub_Render handles the latched cancel point while retaining the
// confirmation pixels. These state regressions complement the actual CPU pair.
function freshConfirmation(deferConfirmTouch = true) {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 사색의 관', playtime: '', route: 1 },
    endings: [2, 0, 0],
    deferConfirmTouch,
  });
  menu.skipTitleGate();
  menu.pressKey('ok');
  menu.pressKey('ok');
  menu.pressKey('up');
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.confirm.sel, 1);
  return menu;
}

// NewGameSub_Render0x59c58 consumes the current point before option draw;
// 0x59c60 re-reads maxSel. Approved ROP1-B260 (S07-01): the pack-1 port
// keeps the entered layout on that retiring frame instead of the APK's
// one-option collapse. Present/host transitions are tested separately.
function paintConfirmation(menu, plan = { ...menu.paintIdentity(), view: 'confirm' }) {
  if (!menu.isCurrentPlan(plan)) return menu.commitPaint(plan);
  const render = menu.beginConfirmRender();
  menu.commitPaint(render?.state ?? plan);
  menu.endConfirmRender();
  return render?.state ?? menu.state;
}

test('confirmation cancel retains the rendered owner until its valid paint commits', () => {
  const menu = freshConfirmation();
  const before = menu.state;
  assert.equal(menu.touch(213, 383).changed, false);
  assert.equal(menu.state.view, before.view);
  assert.deepEqual(menu.state.confirm, before.confirm);
  assert.equal(menu.isCurrentPlan(before), false, 'the stored receipt retires a pre-input plan');
  const receipt = menu.state;
  // A second point cannot replace MainFrame's first latched point.
  menu.touch(90, 257);
  assert.equal(menu.state, receipt);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.state.newSelected, 0);
  assert.equal(menu.state.anim, before.anim);
});

test('selection keys preserve a pending cancel, but stale paint cannot consume it', () => {
  const menu = freshConfirmation();
  menu.touch(213, 383);
  const stale = { ...menu.paintIdentity(), view: 'confirm' };
  menu.pressKey('left');
  assert.equal(menu.state.confirm.sel, 0);
  menu.commitPaint(stale);
  assert.equal(menu.state.view, 'confirm');
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
});

test('keyboard owner change clears the old cancel point before reopening', () => {
  const menu = freshConfirmation();
  menu.touch(213, 383);
  menu.pressKey('back');
  assert.equal(menu.state.view, 'new');
  menu.pressKey('ok');
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'confirm');
});

test('other callers retain immediate confirmation cancellation', () => {
  const menu = freshConfirmation(false);
  assert.equal(menu.touch(213, 383).changed, true);
  assert.equal(menu.state.view, 'new');
});

test('an outside first point blocks cancellation until the current confirmation paint', () => {
  const menu = freshConfirmation();
  menu.touch(1, 1);
  const stale = { ...menu.paintIdentity(), view: 'confirm' };
  menu.pressKey('left');
  menu.commitPaint(stale);
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.confirm.sel, 0);
  // Rendering consumes the outside point, so the next frame may cancel.
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
});

// Approved ROP1-B20 (S06-07): pendingConfirmTouch keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): a zero-x confirmation point is not replaced by cancel', () => {
  const menu = freshConfirmation();
  menu.touch(0, 1);
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'confirm');
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new', 'the next frame can cancel after X=0 was consumed');
});

test('leaving confirmation clears an outside point', () => {
  const menu = freshConfirmation();
  menu.pressKey('back');
  assert.equal(menu.state.view, 'new');
  menu.pressKey('ok');
  menu.touch(1, 1);
  menu.pressKey('back');
  menu.pressKey('ok');
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
});

// Approved ROP1-B260 (S07-01): NewGame_SetElementFunc 0x59f28..0x59f30 stores
// _iMaxSel=1 while NewGameSub_Render runs and 0x59c60 re-reads it; the approved
// pack-1 port keeps the entered two-option layout on the retiring frame.
test('Continue cancellation keeps the entered two options on the retiring Render', () => {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '', route: 1 },
    endings: [1],
    deferConfirmTouch: true,
  });
  menu.skipTitleGate();
  menu.pressKey('ok');
  menu.pressKey('ok');
  menu.pressKey('ok');
  menu.pressKey('down');
  assert.equal(menu.state.confirm.maxSel, 2);
  assert.equal(menu.state.confirm.sel, 1);
  const stale = { ...menu.paintIdentity(), view: 'confirm' };
  menu.touch(213, 383);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.confirm.maxSel, 2);
  assert.equal(menu.paintState.confirm.maxSel, 2, 'no Render has consumed the point yet');
  assert.equal(menu.isCurrentPlan(stale), false);
  menu.commitPaint(stale);
  assert.equal(menu.state.view, 'confirm');
  const painted = paintConfirmation(menu);
  assert.equal(painted.confirm.maxSel, 2, 'the retiring frame keeps the entered _iMaxSel');
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.paintState, menu.state);
});

function newMenu(deferNewMenuTouch = true) {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '', route: 1 },
    endings: [1],
    deferNewMenuTouch,
  });
  menu.skipTitleGate();
  menu.pressKey('ok');
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'new');
  return menu;
}

// Approved ROP1-B20 (S06-07): pendingNewTouch keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): new-menu X=0 is not replaced by cancel', () => {
  const menu = newMenu();
  menu.pressKey('up');
  const beforeAnim = menu.state.anim;
  menu.touch(0, 150);
  assert.equal(menu.state.view, 'new');
  const plan = { ...menu.paintIdentity(), view: 'new' };
  menu.touch(213, 383);
  assert.equal(menu.isCurrentPlan(plan), true, 'the rejected cancel does not retire the X=0 plan');
  menu.commitPaint(plan);
  assert.equal(menu.state.view, 'confirm', 'painting X=0 opens confirmation; cancel did not replace it');
  assert.equal(menu.state.anim, beforeAnim + 1);
});

test('new-menu first positive point selects in the painted frame and activates on a later frame', () => {
  const menu = newMenu();
  menu.touch(10, 150);
  menu.touch(213, 383);
  assert.equal(menu.state.newSelected, 1);
  assert.equal(menu.paintState.newSelected, 0);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'new' });
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.state.newSelected, 0);
  const beforeAnim = menu.state.anim;
  menu.touch(10, 150);
  assert.equal(menu.paintState.view, 'new');
  menu.commitPaint({ ...menu.paintIdentity(), view: 'new' });
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.anim, beforeAnim + 1);
});

test('a keyboard owner transition clears an unpainted new-menu point', () => {
  const menu = newMenu();
  menu.touch(10, 150);
  const stale = { ...menu.paintIdentity(), view: 'new' };
  menu.pressKey('back');
  menu.pressKey('ok');
  menu.commitPaint(stale);
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.paintState, menu.state);
  assert.equal(menu.state.newSelected, 1);
});

test('new-menu callers without the opt-in keep immediate touch selection', () => {
  const menu = newMenu(false);
  assert.equal(menu.touch(10, 150).changed, true);
  assert.equal(menu.state.newSelected, 0);
  assert.equal(menu.touch(10, 150).changed, true);
  assert.equal(menu.state.view, 'confirm');
});

test('default NO keeps the confirmation receipt until paint and ignores a following cancel point', () => {
  const menu = freshConfirmation();
  menu.touch(147, 264);
  menu.touch(213, 383);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.paintState.view, 'confirm');
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.state.newSelected, 0);
});

test('a stored NO point selects NO when an intervening key has selected YES', () => {
  const menu = freshConfirmation();
  menu.touch(147, 264);
  const stale = { ...menu.paintIdentity(), view: 'confirm' };
  menu.pressKey('left');
  assert.equal(menu.state.confirm.sel, 0);
  assert.equal(menu.paintState.confirm.sel, 0, 'selection stays unchanged until Render');
  menu.commitPaint(stale);
  assert.equal(menu.state.confirm.sel, 0);
  const painted = paintConfirmation(menu);
  assert.equal(painted.confirm.sel, 1);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.confirm.sel, 1);
});

function mainMenu() {
  const menu = createNativeTitleMenu({ deferMainMenuTouch: true });
  menu.skipTitleGate();
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'main');
  return menu;
}

// MenuFrame_SetElementFunc 0x51f3c -> MainFrame_ElementPointXY 0x4df7c ->
// MainFrame_setTouchPoint 0x4df20/0x4df24 protects only X>0, while
// MenuFrame_Render 0x520a8 (MainFrame_isTouchState 0x4e028) consumes X>=0.
// Approved ROP1-B20 (S06-07): pendingMainTouch keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): main-menu X=0 is not replaced before MenuFrame_Render', () => {
  const menu = createNativeTitleMenu({ deferMainMenuTouch: true });
  menu.skipTitleGate();
  menu.completeTitleDismiss();
  assert.equal(menu.state.view, 'main');
  const beforeAnim = menu.state.anim;
  menu.touch(0, 105);
  menu.touch(120, 180);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.mainSelected, 0);
  assert.equal(menu.state.view, 'new', 'painting X=0 activates row 0; row 2 did not replace it');
  assert.equal(menu.state.anim, beforeAnim + 1);

  const neg = createNativeTitleMenu({ deferMainMenuTouch: true });
  neg.skipTitleGate();
  neg.completeTitleDismiss();
  neg.touch(-1, 105);
  neg.touch(120, 180);
  neg.commitPaint({ ...neg.paintIdentity(), view: 'main' });
  assert.equal(neg.state.mainSelected, 2, 'negative X remains replaceable');
  assert.equal(neg.state.view, 'main');
});

test('two main-menu points select once and a later point opens Help after the main paint', () => {
  const menu = mainMenu();
  menu.touch(120, 184);
  menu.touch(120, 184);
  assert.equal(menu.state.mainSelected, 0);
  assert.equal(menu.paintState.mainSelected, 2);
  assert.equal(menu.consumePaintIntent(), null);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.mainSelected, 2);
  assert.equal(menu.consumePaintIntent(), null);
  const before = menu.state.anim;
  menu.touch(120, 184);
  assert.equal(menu.consumePaintIntent(), null);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.anim, before + 1);
  assert.deepEqual(menu.consumePaintIntent(), { type: 'open-help' });
  assert.equal(menu.consumePaintIntent(), null);
});

test('main-menu direction keys retain the point and reject an older paint', () => {
  const menu = mainMenu();
  menu.touch(120, 184);
  const stale = { ...menu.paintIdentity(), view: 'main' };
  menu.pressKey('up');
  assert.equal(menu.state.mainSelected, 4);
  assert.equal(menu.paintState.mainSelected, 2);
  menu.commitPaint(stale);
  assert.equal(menu.state.mainSelected, 4);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.mainSelected, 2);
  assert.equal(menu.consumePaintIntent(), null);
});

test('keyboard activation clears the main-menu point before opening a secondary owner', () => {
  const menu = mainMenu();
  menu.pressKey('down');
  menu.touch(120, 184);
  assert.deepEqual(menu.pressKey('ok').intent, { type: 'open-options' });
  assert.equal(menu.paintState.mainSelected, 1);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.mainSelected, 1);
  assert.equal(menu.consumePaintIntent(), null);
});

function endingMenu(deferEndingMenuTouch = true) {
  const menu = createNativeTitleMenu({ endings: [1], deferEndingMenuTouch });
  menu.skipTitleGate();
  menu.pressKey('ok');
  menu.pressKey('ok');
  menu.pressKey('up');
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'endings');
  return menu;
}

// EndMenu_Render 0x4c468 (MainFrame_isTouchState 0x4e028) -> EndMenu_checkTouchPoint
// 0x4c07c consumes X>=0, while MainFrame_setTouchPoint 0x4df20/0x4df24 protects only X>0.
// Approved ROP1-B20 (S06-07): pendingEndingTouch keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): ending-menu X=0 is not replaced before EndMenu_Render', () => {
  const menu = endingMenu();
  menu.touch(0, 127);
  menu.touch(93, 127);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 0, 'X=0 stays pending until paint instead of being replaced by cell 1');
  assert.equal(menu.state.view, 'endings');
  menu.touch(93, 127);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 1, 'the next frame selects cell 1 after X=0 was consumed');

  const neg = endingMenu();
  neg.touch(-1, 127);
  neg.touch(93, 127);
  neg.commitPaint({ ...neg.paintIdentity(), view: 'endings' });
  assert.equal(neg.state.endingSelected, 1, 'negative X remains replaceable');
});

test('ending point followed by locked-cell OK selects only when the grid paints', () => {
  const menu = endingMenu();
  menu.touch(93, 127);
  assert.equal(menu.state.endingSelected, 0);
  assert.equal(menu.paintState.endingSelected, 1);
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'endings');
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 1);
  assert.equal(menu.state.view, 'endings');
  assert.equal(menu.consumePaintIntent(), null);
  // A later touch activates ID 1, retaining the grid for the entered Render.
  menu.touch(93, 127);
  assert.equal(menu.paintState.view, 'endings');
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.view, 'ending-detail');
  assert.deepEqual(menu.consumePaintIntent(), { type: 'open-ending-detail', id: 1 });
});

test('ending direction keys retain the first point while stale paints cannot consume it', () => {
  const menu = endingMenu();
  menu.touch(93, 127);
  const stale = { ...menu.paintIdentity(), view: 'endings' };
  menu.touch(115, 127);
  menu.pressKey('down');
  assert.equal(menu.state.endingSelected, 5);
  assert.equal(menu.paintState.endingSelected, 1);
  menu.commitPaint(stale);
  assert.equal(menu.state.endingSelected, 5);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 1);
});

test('ending detail inherits a stored grid point without changing its text ID', () => {
  const menu = endingMenu();
  menu.pressKey('right');
  menu.touch(115, 127);
  menu.pressKey('ok');
  assert.equal(menu.state.endingDetail.id, 1);
  assert.equal(menu.state.endingSelected, 1);
  assert.equal(menu.paintState.endingSelected, 2);
  assert.equal(menu.paintState.endingDetail.id, 1);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'ending-detail' });
  assert.equal(menu.state.view, 'ending-detail');
  assert.equal(menu.state.endingSelected, 2);
  assert.equal(menu.state.endingDetail.id, 1);
});

test('returning from ending detail clears an unpainted stored point', () => {
  const menu = endingMenu();
  menu.pressKey('right');
  menu.touch(115, 127);
  menu.pressKey('ok');
  assert.equal(menu.state.endingDetail.id, 1);
  menu.pressKey('back');
  assert.equal(menu.paintState.endingSelected, 1);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 1);
});

test('other ending-menu callers retain immediate touch selection', () => {
  const menu = endingMenu(false);
  menu.touch(93, 127);
  assert.equal(menu.state.endingSelected, 1);
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'ending-detail');
});
});

// --- tests/rop1-title-cpu-evidence.test.js ---
await __suiteDescribe("rop1-title-cpu-evidence", async () => {
test('title parent/native evidence hashes the exact bytes that were parsed, with one read',()=>{
  const first=Buffer.from('{"counter":1}\n'),second=Buffer.from('{"counter":2}\n');let reads=0;
  const r=readTitleEvidence('fixture',()=>++reads===1?first:second);
  assert.equal(reads,1);assert.deepEqual(r.value,{counter:1});
  assert.equal(r.sha256,createHash('sha256').update(first).digest('hex'));
  assert.notEqual(r.sha256,createHash('sha256').update(second).digest('hex'));
});
test('invalid or interrupted title evidence is not replaced by a later valid read',()=>{
  let reads=0;
  assert.throws(()=>readTitleEvidence('fixture',()=>++reads===1?Buffer.from('{'):Buffer.from('{}')));
  assert.equal(reads,1);
});
});

// --- tests/rop1-use-data-lifecycle.test.js ---
await __suiteDescribe("rop1-use-data-lifecycle", async () => {
// VM lifecycle regression for the original Pack1 process-global _useData.
// Empty synthetic maps isolate lifecycle operations; these are not route proofs.

function map(id, gameOver = false) {
  return { id, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: gameOver ? '01' : '' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: gameOver ? '1201' : '' }] },
    strings: { entries: [] } };
}
const deps = { mapsJson: { maps: [map(105), map(900), map(901, true)] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } };
const fresh = options => new GameSession({ ...deps, ...options });
function arm(session) {
  insertItem(session.game, 7);
  setUseItemSlot(session.game, 0);
  setUseChar(session.game, 3);
  assert.deepEqual(session.game.useData, [7, 0, 3]);
}

test('Pack1 cold tuple starts at [-1, -1, -1], map transition resets it', () => {
  const s = fresh();
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  s.loadMap(900);
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  arm(s);
  assert.deepEqual(s.game.useData, [7, 0, 3]);
  s.loadMap(901);
  assert.deepEqual(s.game.useData, [-1, -1, -1], 'room change resets useData');
  s.startNewGame();
  assert.deepEqual(s.game.useData, [-1, -1, -1], 'new game starts from reset tuple');
  assert.deepEqual(createGameState().useData, [-1, -1, -1], 'shared state factory stays unchanged');
});

test('Pack1 host tuple option validates three signed bytes and makes a defensive copy', () => {
  const tuple = [-128, 0, 127], s = fresh({ nativeUseData: tuple });
  assert.deepEqual(s.game.useData, tuple);
  assert.notEqual(s.game.useData, tuple);
  tuple[0] = 4;
  assert.equal(s.game.useData[0], -128);
  s.game.useData[2] = 2;
  assert.equal(tuple[2], 127);
  for (const invalid of [null, {}, [], [0, 0], [0, 0, 0, 0]]) {
    assert.throws(() => fresh({ nativeUseData: invalid }), /nativeUseData must be a 3-tuple/);
  }
  for (const invalid of [[-129, 0, 0], [128, 0, 0], [0, 1.5, 0], [0, NaN, 0], [0, '1', 0], new Array(3)]) {
    assert.throws(() => fresh({ nativeUseData: invalid }), /nativeUseData must hold signed bytes/);
  }
});

for (const route of [0, 1]) test(`Pack1 new-game route${route} resets inventory and resets process tuple to [-1, -1, -1]`, () => {
  const s = fresh(); arm(s);
  s.startNewGame({ route });
  assert.equal(s.game.clearCount, route);
  assert.deepEqual(s.game.itemSlots, []);
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
});

test('Pack1 GO1 reaches loader6 new-cycle semantics with useData reset to [-1, -1, -1]', () => {
  const s = fresh(); arm(s);
  s.loadMap(901); s.tick();
  assert.equal(s.wait, 'gameover');
  assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 1 });
  s.resolveGameOver();
  assert.equal(s.mapId, 901); assert.equal(s.game.clearCount, 0); assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 901, targetMapId: 105, route: 1 });
  assert.deepEqual(s.game.itemSlots, [7]); assert.deepEqual(s.game.useData, [7, 0, 3]);
  s.tick();
  assert.equal(s.mapId, 105);
  assert.equal(s.game.clearCount, 1);
  assert.deepEqual(s.game.itemSlots, []);
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
});

test('Pack1 full deserialize preserves the serialized tuple rather than cold defaults', () => {
  const s = fresh({ nativeUseData: [-1, -1, 3] });
  s.loadMap(900);
  const saved = s.serialize(), restored = GameSession.deserialize(saved, deps);
  assert.deepEqual(restored.game.useData, [-1, -1, 3]);
  saved.game.useData[2] = 4;
  assert.equal(restored.game.useData[2], 3);
});

test('Pack1 checkpoint excludes useData and Continue starts with reset tuple [-1, -1, -1]', () => {
  const s = fresh({ nativeUseData: [29, 0, 0] });
  s.loadMap(900);
  const checkpoint = s.exportCheckpoint();
  assert.equal(Object.hasOwn(checkpoint, 'useData'), false);
  s.selectUseChar(-1);
  const liveTuple = s.game.useData;
  const restored = GameSession.importCheckpoint(checkpoint, { ...deps, nativeUseData: liveTuple });
  assert.deepEqual(restored.game.useData, [-1, -1, -1]);
  assert.equal(Object.hasOwn(restored.exportCheckpoint(), 'useData'), false);
  assert.deepEqual(GameSession.importCheckpoint(checkpoint, deps).game.useData, [-1, -1, -1], 'cold load has reset defaults');
});

test('Pack1 checkpoint validates the supplied process tuple before map entry', () => {
  const s = fresh(); s.loadMap(900);
  const checkpoint = s.exportCheckpoint();
  assert.throws(() => GameSession.importCheckpoint(checkpoint, { ...deps, nativeUseData: [0, 0] }), /3-tuple/);
  assert.throws(() => GameSession.importCheckpoint(checkpoint, { ...deps, nativeUseData: [128, 0, 0] }), /signed bytes/);
});

for (const id of [2, 3, 4, 5, 6]) test(`shared VM Pack${id} constructor/newgame tuple behavior is unchanged`, () => {
  const s = fresh({ gamePack: { id }, nativeUseData: [7, 0, 3] });
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  arm(s);
  s.startNewGame();
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
});
});

// --- tests/rop1-world-cursor-owner.test.js ---
await __suiteDescribe("rop1-world-cursor-owner", async () => {
// Unit contracts for the actual transient input owner, not an original-game
// replay or rendered-pixel proof. Native anchors: MainFrame_setTouchPoint
// 0x4df20..34 (positive-X latch), Cursor_pressOkKey 0x2fe98..2fec0
// (duplicate OK inert), Cursor_drawCursor 0x30be4..30c08 (paint completion).
// The saved worldtouch-menu-original-26dc1dd probe additionally confirms that
// an in-flight OK survives menu entry and completes from real menu renders.
// Scene ownership, visibility, map bounds and authenticity of paint receipts
// are app-level policies; this class does not decide them.

const receiptOf = owner => ({ ...owner.snapshot().confirmation });

test('idle cursor input owner has no pending state', () => {
  const owner = new NativeCursorInput();
  assert.equal(owner.pending, false);
  assert.equal(owner.snapshot(), null);
  assert.equal(owner.takePoint(), null);
  assert.equal(owner.takeKey(), null);
  assert.equal(owner.painted(null), false);
  owner.releaseKey();
  assert.equal(owner.snapshot(), null);
});

test('first positive X is retained until Render consumes its point', () => {
  const owner = new NativeCursorInput();
  const input = { x: 94, y: 207 };
  assert.equal(owner.queuePoint(input), true);
  input.x = 200;
  input.y = 300;
  assert.equal(owner.queuePoint({ x: 120, y: 180 }), false);
  assert.deepEqual(owner.snapshot().point, { x: 94, y: 207 });
  assert.deepEqual(owner.takePoint(), { x: 94, y: 207 });
  assert.equal(owner.pending, false);
  assert.equal(owner.queuePoint({ x: 120, y: 180 }), true);
  assert.deepEqual(owner.takePoint(), { x: 120, y: 180 });
});

// Approved ROP1-B20 (S06-07): MainFrame_setTouchPoint 0x4df20 protects only
// X>0. NativeCursorInput.queuePoint keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): X zero locks the touch slot against replacement', () => {
  const owner = new NativeCursorInput();
  assert.equal(owner.queuePoint({ x: 0, y: 100 }), true);
  assert.equal(owner.queuePoint({ x: 0, y: 150 }), false);
  assert.deepEqual(owner.snapshot().point, { x: 0, y: 100 });
  assert.equal(owner.queuePoint({ x: 1, y: 200 }), false);
  assert.equal(owner.queuePoint({ x: 0, y: 250 }), false);
  assert.deepEqual(owner.takePoint(), { x: 0, y: 100 });
});

test('malformed points cannot replace a pending point', () => {
  const owner = new NativeCursorInput();
  for (const point of [null, {}, { x: 1.5, y: 2 }, { x: 1, y: NaN }, { x: '1', y: 2 }]) {
    assert.equal(owner.queuePoint(point), false);
    assert.equal(owner.snapshot(), null);
  }
  owner.queuePoint({ x: 0, y: 100 });
  assert.equal(owner.queuePoint({ x: 10, y: Infinity }), false);
  assert.deepEqual(owner.takePoint(), { x: 0, y: 100 });
});

test('negative X is retained but inactive until a nonnegative point replaces it', () => {
  const owner = new NativeCursorInput();
  assert.equal(owner.queuePoint({ x: -1, y: 200 }), true);
  assert.equal(owner.pending, false);
  assert.equal(owner.snapshot(), null);
  assert.equal(owner.takePoint(), null);
  owner.queueKey({ action: 'confirm', nativeKey: -5 });
  assert.deepEqual(owner.snapshot().point, { x: -1, y: 200 }, 'inactive raw point was not consumed');
  assert.equal(owner.takePoint(), null);
  assert.deepEqual(owner.snapshot().point, { x: -1, y: 200 });
  owner.releaseKey();
  // Approved ROP1-B90 (S05-12): the stored confirm was never seen by the next
  // KeyProcess, so the port keeps it latched instead of clearing it.
  assert.equal(owner.pending, true);
  owner.takeKey();
  assert.equal(owner.pending, false);
  assert.equal(owner.queuePoint({ x: 0, y: 210 }), true);
  assert.equal(owner.pending, true);
  assert.deepEqual(owner.takePoint(), { x: 0, y: 210 });
  assert.equal(owner.snapshot(), null);
});

test('stored keys are single-consumption copies and do not start OK by themselves', () => {
  const owner = new NativeCursorInput();
  const key = { action: 'confirm', nativeKey: -5 };
  assert.equal(owner.queueKey(key), true);
  key.nativeKey = 53;
  // Approved ROP1-B88 (S05-01): a later key replaces the stored copy. The caller's object stays independent.
  const cancel = { action: 'cancel', nativeKey: -16 };
  assert.equal(owner.queueKey(cancel), true);
  cancel.nativeKey = 99;
  assert.equal(owner.snapshot().confirmation, null);
  assert.deepEqual(owner.takeKey(), { action: 'cancel', nativeKey: -16 });
  assert.equal(owner.takeKey(), null);
  assert.equal(owner.pending, false);
});

test('release never clears an already-started OK or the stored point', () => {
  const owner = new NativeCursorInput();
  owner.queuePoint({ x: 94, y: 207 });
  owner.queueKey({ action: 'confirm', nativeKey: -5 });
  owner.pressOk('examine', 4);
  owner.painted(receiptOf(owner));
  const prior = owner.snapshot().confirmation;
  owner.releaseKey();
  // Approved ROP1-B90 (S05-12): the confirm was never seen by KeyProcess, so it
  // stays latched; the OK motion and the stored point are untouched either way.
  assert.equal(owner.takeKey().nativeKey, -5);
  assert.deepEqual(owner.snapshot().point, { x: 94, y: 207 });
  assert.deepEqual(owner.snapshot().confirmation, prior);
  assert.equal(owner.pending, true);
});

test('duplicate OK cannot restart or replace the active motion', () => {
  const owner = new NativeCursorInput();
  assert.equal(owner.pressOk('examine', 4), true);
  assert.equal(owner.painted(receiptOf(owner)), false);
  const before = owner.snapshot();
  assert.equal(owner.pressOk('examine', 4), false);
  assert.equal(owner.pressOk('foot', 8), false);
  assert.equal(owner.pressOk('item', 1), false);
  assert.deepEqual(owner.snapshot(), before);
});

for (const [mode, frameCount] of [['examine', 4], ['foot', 8], ['item', 1]]) {
  test(`${mode} completes once, only after exactly ${frameCount} accepted paint receipts`, () => {
    const owner = new NativeCursorInput();
    assert.equal(owner.pressOk(mode, frameCount), true);
    const sequence = receiptOf(owner).sequence;
    for (let frame = 0; frame < frameCount; frame++) {
      assert.deepEqual(owner.snapshot().confirmation, { sequence, mode, frame, frameCount });
      const receipt = receiptOf(owner);
      assert.equal(owner.painted(receipt), frame === frameCount - 1);
      assert.equal(owner.painted(receipt), false, 'same paint cannot advance or finish twice');
    }
    assert.equal(owner.pending, false);
    assert.equal(owner.snapshot(), null);
    assert.equal(owner.pressOk(mode, frameCount), true);
    assert.ok(receiptOf(owner).sequence > sequence, 'next motion has a distinct sequence');
  });
}

test('null, stale sequence, wrong frame or wrong mode never advances confirmation', () => {
  const owner = new NativeCursorInput();
  owner.pressOk('examine', 4);
  const valid = receiptOf(owner);
  const before = owner.snapshot();
  for (const bad of [null, {}, { ...valid, sequence: valid.sequence - 1 },
    { ...valid, sequence: valid.sequence + 1 }, { ...valid, frame: -1 },
    { ...valid, frame: 1 }, { ...valid, mode: 'foot' }]) {
    assert.equal(owner.painted(bad), false);
    assert.deepEqual(owner.snapshot(), before);
  }
  assert.equal(owner.painted(valid), false);
  const advanced = owner.snapshot();
  assert.equal(advanced.confirmation.frame, 1);
  assert.equal(owner.painted(valid), false);
  assert.deepEqual(owner.snapshot(), advanced);
  while (owner.pending) owner.painted(receiptOf(owner));
  owner.pressOk('examine', 4);
  const next = owner.snapshot();
  assert.equal(owner.painted(valid), false);
  assert.deepEqual(owner.snapshot(), next);
});

test('snapshot copies every nested record of the supported scalar input schema', () => {
  const owner = new NativeCursorInput();
  owner.queuePoint({ x: 94, y: 207 });
  owner.queueKey({ action: 'confirm', nativeKey: -5 });
  owner.pressOk('examine', 4);
  const expected = structuredClone(owner.snapshot());
  const snapshot = owner.snapshot();
  snapshot.point.x = 200;
  snapshot.point.y = 350;
  snapshot.key.action = 'cancel';
  snapshot.key.nativeKey = -16;
  snapshot.confirmation.sequence = 999;
  snapshot.confirmation.frame = 3;
  snapshot.confirmation.mode = 'item';
  snapshot.confirmation.frameCount = 1;
  assert.deepEqual(owner.snapshot(), expected);
  assert.notEqual(owner.snapshot().point, snapshot.point);
  assert.notEqual(owner.snapshot().key, snapshot.key);
  assert.notEqual(owner.snapshot().confirmation, snapshot.confirmation);
});

test('unsupported motion specifications are rejected without reserving a sequence', () => {
  const owner = new NativeCursorInput();
  for (const [mode, count] of [['unknown', 4], ['examine', 0], ['foot', 1.5], ['item', Infinity]]) {
    assert.throws(() => owner.pressOk(mode, count), TypeError);
    assert.equal(owner.snapshot(), null);
  }
  owner.pressOk('examine', 4);
  assert.equal(owner.snapshot().confirmation.sequence, 1);
});
});

// --- tests/vm-core.test.js ---
await __suiteDescribe("vm-core", async () => {
/** Generic VM tests over actual map bytecode (src/game/vm.js). No invented scenes. */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));

/** Character catalog wiring from the real loader (RDI5 links, RDI4 names). */
const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (profile) => getProfileName(catalogs, profile),
};

const mapById = (id) => mapsJson.maps.find((m) => m.id === id);
const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

/** Map-image dims from manifest mt/_IMG_M_XX records (first image). */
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

const fresh = (overrides = {}) => new GameSession({ mapsJson, spritesJson, imageDimensions, characterData, ...overrides });

// EventMgr_setScreenEffect 0x3827c..0x38288 returns on _bSkipEvent != 0 before Map_SetEffCoverOut; Approved ROP1-B346 (S04-V01) applies its OUT arm (0x4e90c), covering the room behind the keyword popup.
test('real map115 newly skipped cover-out covers its keyword popup room', () => {
  const s = fresh();
  s.loadMap(115);
  for (let ticks = 0; s.wait !== 'dialogue'; ticks += 1) {
    assert.ok(ticks < 100, 'map115 entry must reach its authored first dialogue');
    s.tick(); s.didRender();
  }
  assert.equal(s.dialogue.textId, 12);
  assert.equal(s.game.covered, false);
  s.drainEffects();
  s.setSkipEvent(true); s.tick();
  assert.equal(s.wait, 'popup');
  assert.equal(s.popup.keywordId, 68);
  assert.equal(s.skipping, false);
  assert.equal(s.game.covered, true);
  assert.equal(s.game.cover, null);
  assert.equal(s.drainEffects().some(e => e.type === 'cover'), false);
});

function decodeFunc(mapId, chunkId) {
  const chunk = mapById(mapId).functions.chunks.find((c) => c.id === chunkId);
  return decodeFunctionChunk(hex(chunk.hex), { mapId, chunkId });
}

/** Drive every wait with explicit host responses; never autoselects select (picks 0 openly). */
function driveToIdle(session, { selectIndex = 0, limit = 300000 } = {}) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return v;
    if (n++ > limit) throw new Error(`drive stall wait=${v.wait} func=${v.funcId} pc=${v.pc} map=${v.mapId}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(selectIndex);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
}

/** Collect dialogue text ids (and popups) while driving one event to idle. */
function runEvent(session, { selectIndex = 0 } = {}) {
  const texts = [];
  const popups = [];
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return { texts, popups, end: v };
    if (n++ > 300000) throw new Error(`event stall wait=${v.wait} func=${v.funcId} pc=${v.pc}`);
    if (v.wait === 'dialogue') { texts.push(v.dialogue.textId); session.advanceDialogue(); }
    else if (v.wait === 'popup') { popups.push({ ...v.popup }); session.dismissPopup(); }
    else if (v.wait === 'select') session.respondSelect(selectIndex);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
}

const dialogueIds = (instructions) => instructions
  .filter((i) => i.opcode === 34 || i.opcode === 35 || i.opcode === 37 || i.opcode === 39)
  .map((i) => (i.opcode === 34 ? i.operands[0]
    : i.opcode === 35 ? i.operands[2]
      : i.opcode === 37 ? i.operands[1] : i.operands[0]));

/** Minimal synthetic map builder: conditions/funcs as decoded-script hex. */
function synthMap({ id = 900, conds = ['01'], funcs = ['0e01'], imageId = 0, strings = [] } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map, overrides = {}) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
  ...overrides,
});

// ---------- real NEW GAME path ----------

test('fresh NEW GAME 105->106->map0: entry queue [1,2], door, zones, cursor, title', () => {
  const session = fresh();
  session.startNewGame();
  const end = driveToIdle(session);
  assert.equal(end.mapId, 0);
  assert.equal(end.status, 'done');
  // Door 0 configured by cond2 (29x48, state 1) then fn1 opcode32 -> state 0.
  assert.deepEqual(end.doors, [{ x: 69, y: 84, eventId: 2, imageIndex: -1, w: 29, h: 48, state: 0, unconfigured: false }]);
  // Ten cond3 hotspots, events 3..12.
  assert.equal(end.zones.length, 10);
  assert.deepEqual(end.zones.map((z) => z.eventId), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(end.zones[0], { x: 2, y: 144, w: 32, h: 49, eventId: 3, enabled: true });
  // Entry cursor from fn2 opcode6; title completed via 24 render acks.
  assert.deepEqual([end.cursor.x, end.cursor.y], [80, 103]);
  assert.equal(end.titleCounter, null);
  // Carried state: event bit 1 from map 106, clearCount 0.
  assert.equal((end.switches.events[0] ?? 0) & 0b10, 0b10);
  assert.equal(end.clearCount, 0);
  // FIFO order: fn1's door write precedes fn2's cursor move in effects.
  const fx = session.drainEffects().map((e) => e.type);
  assert.ok(fx.indexOf('door') !== -1 && fx.indexOf('cursorMove') !== -1);
  assert.ok(fx.indexOf('door') < fx.indexOf('cursorMove'));
  assert.ok(fx.includes('title'));
});

test('first door inspection runs function 10 end to end', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 10);
  const { texts, popups, end } = runEvent(session);
  assert.deepEqual(texts, [13, 14, 15, 16, 17, 18, 19, 20, 30, 31, 32, 33, 34, 35, 36]);
  assert.deepEqual(popups.map((p) => `${p.type}:${p.characterRow ?? p.keywordId}`),
    ['1:0', '1:2', '1:6', '1:8', '1:13', '1:15', '1:19', '2:3', '2:4']);
  // Verified profile names ride the popups; keyword subjects stay null.
  assert.equal(popups[0].title, '김주환');
  assert.equal(popups[7].title, null);
  assert.equal(end.mapId, 0);
  assert.equal(end.status, 'done');
  const bits = end.switches.events[0] ?? 0;
  assert.equal(bits & 0b100, 0b100); // event 2 set
  assert.equal(bits & 0b10000, 0); // event 4 stays clear
  assert.equal(end.doors[0].state, 0); // door stays closed
  // Second confirmation now selects the repeat function 8 (text 12 only).
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 8);
  const again = runEvent(session);
  assert.deepEqual(again.texts, [12]);
});

test('alternate first interaction: sealed box runs function 27 with no state change', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 27);
  const { texts, end } = runEvent(session);
  assert.deepEqual(texts, [87, 88]);
  assert.deepEqual(end.inventory, []);
  assert.deepEqual(end.switches.events, [0b10]);
  assert.equal(end.mapId, 0);
});

test('full room-0 solve reaches map 1 through generic dispatch', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  runEvent(session); // F10 sets event 2
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 26); // event2 set -> F26, not F27
  runEvent(session);
  assert.deepEqual(session.snapshot().inventory, [13]); // cutter granted
  session.setCursorType(1);
  session.selectUseSlot(session.snapshot().inventory.indexOf(13));
  // ItemPopupList_setUseItem 0x4b3e0/0x4b3ec writes only slot/type;
  // Approved ROP1-B129: actor retains initial -1 until an explicit actor select.
  assert.deepEqual(session.snapshot().useData, [13, 0, -1]);
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 22); // cutter use -> F22
  runEvent(session);
  assert.ok(session.snapshot().inventory.includes(0)); // item 0 granted
  assert.ok(!session.snapshot().inventory.includes(13)); // cutter consumed
  session.setCursorType(1);
  session.selectUseSlot(session.snapshot().inventory.indexOf(0));
  session.selectUseChar(1);
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 5); // item0 + character1 -> F5 unlock
  runEvent(session);
  assert.ok(!session.snapshot().inventory.includes(0));
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 4); // event 4 -> F4 exit
  const end = runEvent(session).end;
  assert.equal(end.mapId, 1);
  assert.equal(end.status, 'done');
});

test('cleared door inspection runs function 9 with catalog popup identities', () => {
  const session = fresh({ clearCount: 1 });
  session.startNewGame();
  driveToIdle(session);
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 9);
  const { popups, end } = runEvent(session);
  const row23 = popups.find((p) => p.type === 1 && p.characterRow === 23);
  assert.ok(row23);
  assert.equal(row23.title, '하무열'); // RDI5 row 23 -> profile 8 -> RDI4 name
  assert.equal(end.mapId, 0);
  assert.equal(end.status, 'done');
});

test('same-profile rows clear before a new registration (native initSwitchCharOff)', () => {
  // Profile 2 owns rows 2,3,4,5. Preset rows 2 and 4, then register row 3.
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '350301'] });
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    characterData,
  });
  s.game.charBytes = [0x04, 0x40]; // row2 = 1, row4 = 1
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'popup');
  assert.equal(s.snapshot().popup.title, '임선호'); // profile 2 name
  s.dismissPopup();
  const end = driveToIdle(s);
  const char = end.switches.char;
  const rowOf = (id) => (char[id >> 2] >>> (6 - 2 * (id & 3))) & 3;
  assert.equal(rowOf(2), 0); // cleared: same profile as row 3
  assert.equal(rowOf(3), 1); // newly registered
  assert.equal(rowOf(4), 0); // cleared: same profile as row 3
  assert.ok(s.drainEffects().some((e) => e.type === 'charReg' && e.clearedByProfile === 3));
});

test('unresolvable character rows get null titles and no cross-clearing', () => {
  // Row 27 is outside the 25-row RDI5 table: catalog lookups fail honestly.
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '351b01'] });
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    characterData,
  });
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'popup');
  assert.equal(s.snapshot().popup.title, null);
  s.dismissPopup();
  assert.equal(s.snapshot().status, 'done');
  // Without injected character data the degraded mode also yields null titles.
  const plain = synthSession(map);
  plain.loadMap(105);
  assert.equal(plain.snapshot().popup.title, null);
});

test('cleared box path: choice sets quest, opcode 20 redispatches, map110 game-over waits', () => {
  const session = fresh({ clearCount: 1 });
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  runEvent(session); // F9 sets event 2
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 25); // cleared + event2 -> F25 grants 13
  runEvent(session);
  assert.deepEqual(session.snapshot().inventory, [13]);
  session.setCursorType(1);
  session.selectUseSlot(session.snapshot().inventory.indexOf(13));
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 21); // cleared cutter use -> F21 choice
  let guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'select' || v.status !== 'waiting') break;
    if (guard++ > 200000) throw new Error('F21 never reached its choice');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  const sel = session.snapshot();
  assert.equal(sel.select.bodyTextId, 64);
  assert.deepEqual(sel.select.options.map((o) => o.questId), [1, 2]);
  assert.ok(sel.select.options[0].labelText.length > 0); // exact map strings, kept verbatim
  session.respondSelect(0); // quest 1 -> chunk 14 -> F28 -> transition to map 110
  guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'gameover' || v.status !== 'waiting') break;
    if (guard++ > 300000) throw new Error('never reached the map110 game-over request');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
  const end = session.snapshot();
  assert.equal(end.mapId, 110);
  assert.equal(end.wait, 'gameover');
  assert.equal(end.pendingRequest.type, 'gameover');
});

test('map50 entry blocks on a typed game-over request, never auto-resolves', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.loadMap(50);
  let guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'gameover' || v.status !== 'waiting') break;
    if (guard++ > 200000) throw new Error('map50 did not reach gameover');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
  assert.equal(session.snapshot().wait, 'gameover');
  const v = session.snapshot();
  assert.equal(v.status, 'waiting');
  assert.deepEqual(v.pendingRequest, { type: 'gameover', id: 3 });
  const before = session.drainEffects().length;
  session.tick(); // ticks must not advance past the request
  assert.equal(session.snapshot().wait, 'gameover');
  assert.equal(session.drainEffects().length, 0);
  assert.ok(before > 0);
});

test('map23 entry halts explicitly: background record absent from recovery', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  assert.throws(() => session.loadMap(23), GameHaltError);
  assert.match(session.snapshot().error.message, /unknown image dimensions/);
});

test('map102 entry skips the unloaded door slot and reaches idle', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.loadMap(102);
  for (let i = 0; i < 20 && session.snapshot().wait !== 'dialogue'; i++) session.tick();
  const at = session.snapshot();
  assert.equal(at.mapId, 102);
  // Approved ROP1-B150 (S01-V01): the APK's unchecked slot-5 store lands in
  // an unused _cEvtObj record (EvtObject_SetDoorState 0x3a1f4); the port
  // skips the out-of-range write instead of fabricating an inert slot.
  assert.deepEqual(at.doors, []);
  const end = driveToIdle(session);
  assert.equal(end.status, 'done');
  // The chain wanders 102->102->103 via deferred transitions; no diagnostic
  // for the skipped unloaded slot.
  const fx = session.drainEffects();
  assert.equal(fx.some((e) => e.type === 'doorUnconfigured'), false);
  assert.ok(fx.some((e) => e.type === 'mapLoad'));
});

// ---------- condition matrix (synthetic, per-code true/false) ----------

test('conditions 0/1/4/15 are entry commands that always succeed', () => {
  // C0[1,5] C1[2,1] C4[14,6] C15, then F1. Event 14 is clear: no image swap.
  const map = synthMap({
    id: 105,
    conds: ['fe0105' + 'fd0201' + 'fa0e06' + 'ef' + '01'],
    funcs: ['', '0e01'],
  });
  const session = synthSession(map);
  session.loadMap(105);
  const v = session.snapshot();
  assert.deepEqual(v.edgeMap, [-1, 5, -1, -1]);
  assert.deepEqual(v.bgm, { id: 2, enabled: 1, selected: 2 });
  assert.equal(v.bgImageId, null); // event 14 clear: no image change
  assert.equal(v.titleCounter, -1); // cond15 suppresses the title counter
  assert.ok(session.drainEffects().some((e) => e.type === 'titleSuppress'));
  // With event 14 set before entry, cond4 swaps to raw image 6 (resource mt/_IMG_M_06).
  const s2 = synthSession(map);
  s2.game.eventBytes = [0, 0b01000000]; // bit 14
  s2.loadMap(105);
  assert.equal(s2.snapshot().bgImageId, 6);
  const fx = s2.drainEffects().find((e) => e.type === 'bgImage');
  assert.deepEqual(fx, { type: 'bgImage', mapId: 105, imageId: 6, resource: 'mt/_IMG_M_06' });
  // BGM stop: enabled 0 selects 255 explicitly, never dropped.
  const s3 = synthSession(synthMap({ id: 105, conds: ['fd0500' + '01'], funcs: ['', '0e01'] }));
  s3.loadMap(105);
  assert.deepEqual(s3.snapshot().bgm, { id: 5, enabled: 0, selected: 255 });
});

test('condition predicates gate branches exactly (5,6,7,8,9,10,11,12,13,14)', () => {
  // Chunk1 per predicate: { PRED F1 | F2 }; fresh state picks F2 everywhere,
  // then targeted setup flips each to F1.
  const cases = [
    { name: 'c5 char', pred: 'f90002', setup: (s) => { s.game.charBytes = [0b10000000]; } }, // row0 = 2
    { name: 'c6 cursor', pred: 'f801', setup: (s) => { s.game.cursorType = 1; } },
    { name: 'c7 clear', pred: 'f701', setup: (s) => { s.game.clearCount = 2; } },
    { name: 'c8 have', pred: 'f60c', setup: (s) => { s.game.itemSlots = [12]; } },
    { name: 'c9 usechar', pred: 'f503', setup: (s) => { s.game.useData = [-1, -1, 3]; } },
    { name: 'c10 quest', pred: 'f40901', setup: (s) => { s.game.questBytes = [0, 0, 0x10]; } }, // quest9 = 1
    { name: 'c11 events', pred: 'f30102ff', setup: (s) => { s.game.eventBytes = [0b00000110]; } },
    { name: 'c12 under', pred: 'f204ffff', setup: (s) => { s.game.underBytes = [0b00010000]; } },
    { name: 'c13 trigger', pred: 'f101', setup: () => {} }, // entry trigger is 255 -> false
    { name: 'c14 useitem', pred: 'f006', setup: (s) => { s.game.cursorType = 1; s.game.useData = [6, 0, -1]; } },
  ];
  for (const c of cases) {
    // Branch table: alt0 = pred + F1 (length pred+1), alt1 = F2 (length 1).
    const chunkHex = `ff02${(c.pred.length / 2 + 1).toString(16).padStart(2, '0')}01${c.pred}0102`;
    const map = synthMap({ id: 105, conds: [chunkHex], funcs: ['', '0e01', '0e02'] });
    const s = synthSession(map);
    s.loadMap(105);
    assert.equal(s.snapshot().funcId, 2, `${c.name}: fresh state must pick F2`);
    const s2 = synthSession(map);
    c.setup(s2);
    s2.loadMap(105);
    const want = c.name === 'c13 trigger' ? 2 : 1;
    assert.equal(s2.snapshot().funcId, want, `${c.name}: setup must select F${want}`);
  }
});

test('condition 13 matches inspect trigger; condition 14 needs cursor type 1', () => {
  const map = synthMap({ id: 105, conds: ['01', 'ff020301f1010102'], funcs: ['', '0e01', '0e02'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 1); // entry chunk 0 -> F1, fine
  driveToIdle(s);
  assert.equal(s.dispatchEvent(1, 1), true);
  assert.equal(s.snapshot().funcId, 1); // trigger-1 chunk selects F1
  driveToIdle(s);
  // Condition 14 with cursor 0 fails even when useData matches.
  const m14 = synthMap({ id: 105, conds: ['ff020301f0060102'], funcs: ['', '0e01', '0e02'] });
  const t = synthSession(m14);
  t.game.useData = [6, 0, -1];
  t.loadMap(105);
  assert.equal(t.snapshot().funcId, 2);
});

// ---------- queue / branch execution semantics ----------

test('false stops the stream but queued functions and side effects survive', () => {
  // C1[9,1](bgm side effect) F1 C11[77](false) F2 -> queue [1], bgm applied, F2 never runs.
  const map = synthMap({ id: 105, conds: ['fd0901' + '01' + 'f34dffff' + '02'], funcs: ['', '0e01', '371b01'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 1);
  assert.deepEqual(s.snapshot().bgm, { id: 9, enabled: 1, selected: 9 });
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[3] ?? 0) & 0b00001000, 0); // bit 27 (F2) never set
});

test('enqueue-based branch win: function then false still wins the branch', () => {
  // { F1 C11[77](false) | F2 } -> F1 wins despite the later false.
  const map = synthMap({ id: 105, conds: ['ff02050101f34dffff02'], funcs: ['', '0e01', '0e02'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 1);
});

test('side-effect-only branch does not win; next alternative runs', () => {
  // { C1[5,1](no func) | F2 } -> F2.
  const map = synthMap({ id: 105, conds: ['ff020301fd050102'], funcs: ['', '0e01', '0e02'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 2);
  assert.deepEqual(s.snapshot().bgm, { id: 5, enabled: 1, selected: 5 }); // prior change preserved
});

test('FIFO runs multiple functions in order across an intervening wait', () => {
  // F1 = delay then set bit 21; F2 = set bit 22. Queue [1,2].
  const map = synthMap({ id: 105, conds: ['0102'], funcs: ['', '0e02371501', '371601'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.deepEqual(s.snapshot().queue.map((q) => q.id), [1, 2]);
  assert.equal(s.snapshot().wait, 'delay');
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[2] ?? 0) & 0b01100000, 0b01100000); // bits 21,22
});

test('empty functions are consumed; repeated references are not deduplicated', () => {
  const map = synthMap({ id: 105, conds: ['010102'], funcs: ['', '', '0e02371901'] });
  const s = synthSession(map);
  s.loadMap(105);
  // Empty functions are consumed in the same pump: only F2 (delay) remains.
  assert.deepEqual(s.snapshot().queue.map((q) => q.id), [2]);
  assert.equal(s.snapshot().wait, 'delay');
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[3] ?? 0) & 0b10, 0b10); // bit 25 from F2
});

// ---------- status latch / deferred map / event replacement ----------

test('switch writes never auto-recheck chunk 1; the latch runs it once', () => {
  // Entry F1 sets bit 30 (no recheck). Chunk 1 enqueues F2, which sets bit 31.
  const map = synthMap({
    id: 105,
    conds: ['01', '02'],
    funcs: ['', '371e01', '371f01'],
  });
  const s = synthSession(map);
  s.loadMap(105);
  const end = driveToIdle(s);
  assert.equal((end.switches.events[3] ?? 0) & 0b01000000, 0b01000000); // bit 30
  assert.equal((end.switches.events[3] ?? 0) & 0b10000000, 0); // bit 31 untouched
  s.notifyStatusChanged();
  s.tick(); // idle tick pumps the drain lifecycle: chunk 1 runs once
  const after = driveToIdle(s);
  assert.equal((after.switches.events[3] ?? 0) & 0b10000000, 0b10000000); // chunk 1 ran
  assert.equal(s.snapshot().statusChanged, false);
  s.tick(); // and only once: no repeat
  assert.equal(s.snapshot().status, 'done');
  assert.equal((s.snapshot().switches.events[3] ?? 0) & 0b10000000, 0b10000000);
});

test('opcode 25 is deferred: trailing instructions finish before the map loads', () => {
  const mapA = synthMap({ id: 105, conds: ['01'], funcs: ['', '19020e02'] }); // 25[2],14[2]
  const mapB = synthMap({ id: 2, conds: ['01'], funcs: ['', '0e09'] });
  const s = new GameSession({
    mapsJson: { maps: [mapA, mapB] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(105);
  assert.equal(s.snapshot().pendingMapId, 2); // 25 stored, then yield
  assert.equal(s.snapshot().wait, 'yield');
  s.tick(); // resume into the trailing delay
  assert.equal(s.snapshot().wait, 'delay');
  s.tick();
  s.tick(); // delay drains: EventMgr retires into loader7 without loading yet
  assert.equal(s.snapshot().mapId, 105);
  assert.equal(s.snapshot().wait, 'loader');
  s.tick(); // next Process loads; destination Render services delay once
  const v = s.snapshot();
  assert.equal(v.mapId, 2);
  assert.equal(v.delayTicks, 8);
  const fx = s.drainEffects().map((e) => e.type);
  assert.ok(fx.indexOf('transition') < fx.indexOf('delay'));
  assert.ok(fx.indexOf('delay') < fx.lastIndexOf('mapLoad'));
  assert.ok(fx.lastIndexOf('mapLoad') < fx.lastIndexOf('mapEnter'));
});

test('opcode 20 replaces the event with trigger 255; no match returns to idle', () => {
  // F1 = 20[5]; chunk 5 enqueues F2 which sets bit 40. Next tick redispatches.
  const map = synthMap({
    id: 105,
    conds: ['01', '', '', '', '', '02'],
    funcs: ['', '1405', '372801'],
  });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'yieldTo');
  s.tick(); // fires the replacement
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[5] ?? 0) & 1, 1); // bit 40
  // Missing chunk: ends to idle without error.
  const map2 = synthMap({ id: 105, conds: ['01'], funcs: ['', '1409'] });
  const t = synthSession(map2);
  t.loadMap(105);
  t.tick();
  assert.equal(t.snapshot().status, 'done');
  assert.equal(t.snapshot().error, null);
});

test('select sets the chosen quest switch and rejects bad input', () => {
  // 51[body=7, labels 8,9, quests 3,4]; body/labels must exist as strings.
  const map = synthMap({
    id: 105,
    conds: ['01'],
    funcs: ['', '330708090304'],
    strings: [[7, 'go?'], [8, 'yes'], [9, 'no']],
  });
  const s = synthSession(map);
  s.loadMap(105);
  const v = s.snapshot();
  assert.equal(v.wait, 'select');
  assert.equal(v.dialogue.textId, 7);
  assert.deepEqual(v.select.options.map((o) => o.questId), [3, 4]);
  assert.throws(() => s.respondSelect(2), RangeError);
  assert.throws(() => s.advanceDialogue(), /select/);
  // Pin moved 2026-09-20: move-back-means native EventMgr_checkEvent 0x392ec returns 0 (false) on busy instead of throwing
  assert.equal(s.inspect(9), false);
  s.respondSelect(1);
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  // quest4 lives in byte 1, bits 6-7: must read exactly 1.
  assert.equal((end.switches.quest[1] >> 6) & 3, 1);
});

test('real choice layout decodes as body/labels/quests (map102 func0)', () => {
  const ins = decodeFunc(102, 0).filter((i) => i.opcode === 51);
  assert.equal(ins.length, 1);
  assert.deepEqual(Array.from(ins[0].operands), [19, 20, 21, 13, 14]);
});

// ---------- waits: shake / title / select ----------

test('shake count 3 emits four frames in native ranges, then resumes', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '31030e01'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'shake');
  const frames = [];
  for (let i = 0; i < 4; i++) {
    s.tick();
    assert.equal(s.snapshot().wait, 'shake');
    const fx = s.drainEffects();
    const frame = fx.find((e) => e.type === 'shakeFrame');
    assert.ok(frame);
    assert.ok(frame.dx >= -5 && frame.dx <= 5);
    assert.ok(frame.dy >= -5 && frame.dy <= 5);
    frames.push(frame);
  }
  assert.equal(frames.length, 4);
  s.tick(); // resume tick clears and continues into the delay
  assert.equal(s.snapshot().wait, 'delay');
  s.tick();
  assert.equal(s.snapshot().status, 'done');
});

test('title needs 24 render acks; ticks hold while counter >= 0', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '1c0e01'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'title');
  assert.equal(s.snapshot().titleCounter, TITLE_INITIAL);
  s.tick();
  assert.equal(s.snapshot().wait, 'title'); // ticks alone never finish
  for (let i = 0; i < 23; i++) {
    s.didRender();
    assert.equal(s.snapshot().wait, 'title');
  }
  s.didRender(); // 24th paint: counter 23 -> -1
  assert.equal(s.snapshot().titleCounter, -1);
  assert.equal(s.snapshot().wait, 'title'); // still held until a tick observes it
  s.tick();
  assert.equal(s.snapshot().wait, 'delay');
});

// ---------- items / switches / timer / edges ----------

test('acquire/remove/have round-trip through real item opcodes', () => {
  // F1: grant 41 (popup), then remove 41 in the same function.
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '17290c29'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'popup');
  assert.deepEqual(s.snapshot().popup, { type: 0, itemId: 41, arg: 0, title: null, text: null });
  assert.deepEqual(s.snapshot().inventory, [41]);
  // Pin moved 2026-09-20: move-back-means native EventMgr_checkEvent 0x392ec returns 0 (false) on busy instead of throwing
  assert.equal(s.inspect(1), false);
  s.dismissPopup();
  const end = driveToIdle(s);
  assert.deepEqual(end.inventory, []); // removed and compacted
  assert.equal(end.status, 'done');
});

test('profile/keyword acquisition popups and one-tick paths', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '350001380302'] });
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    characterData,
  });
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'popup');
  assert.equal(s.snapshot().popup.title, '김주환');
  s.dismissPopup();
  assert.equal(s.snapshot().wait, 'popup'); // keyword 3 -> 2 opens popup
  assert.equal(s.snapshot().popup.keywordId, 3);
  s.dismissPopup();
  assert.equal(s.snapshot().status, 'done');
  // Re-running the same writes with no change costs one tick each, no popup.
  const s2 = synthSession(map);
  s2.game.charBytes = [0b01000000]; // row 0 already 1
  s2.game.keywordBytes = [0x02]; // keyword 3 already 2
  s2.loadMap(105);
  assert.equal(s2.snapshot().wait, 'yield');
  s2.tick();
  assert.equal(s2.snapshot().wait, 'yield');
  s2.tick();
  assert.equal(s2.snapshot().status, 'done');
});

test('timer runs independently; expiry sets bit 110 and dispatches chunk 11', () => {
  // Chunk 11 enqueues F2, which sets bit 39.
  const map = synthMap({
    id: 105,
    conds: ['01', '', '', '', '', '', '', '', '', '', '', '02'],
    funcs: ['', '1605', '372701'],
  });
  const s = synthSession(map);
  s.loadMap(105);
  assert.deepEqual(s.snapshot().timer, { minutes: 5, running: true });
  assert.equal(s.fireTimerExpiry(), true);
  const end = driveToIdle(s);
  assert.deepEqual(end.timer, { minutes: 0, running: false });
  assert.equal((end.switches.events[13] ?? 0) & 0b01000000, 0b01000000); // bit 110
  assert.equal((end.switches.events[4] ?? 0) & 0b10000000, 0b10000000); // bit 39 from chunk 11
  // Missing chunk 11 -> false, timer still stopped, bit still set.
  const map2 = synthMap({ id: 105, conds: ['01'], funcs: ['', '1605'] });
  const t = synthSession(map2);
  t.loadMap(105);
  assert.equal(t.fireTimerExpiry(), false);
  assert.deepEqual(t.snapshot().timer, { minutes: 0, running: false });
  assert.equal((t.snapshot().switches.events[13] ?? 0) & 0b01000000, 0b01000000);
});

test('edge mapping gates movement (condition 0 + canMoveMap)', () => {
  // Entry maps edge slot 0 -> event 5; chunk 5 enqueues F2 which sets bit 33.
  const mapA = synthMap({ id: 105, conds: ['fe0005' + '01', '', '', '', '', '02'], funcs: ['', '0e01', '372101'] });
  const s = synthSession(mapA);
  s.loadMap(105);
  driveToIdle(s);
  assert.equal(s.moveEdge(0), false); // edge 0 never moves
  assert.equal(s.moveEdge(2), false); // unmapped edge
  assert.equal(s.moveEdge(1), true); // edge 1 -> event 5
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[4] ?? 0) & 0b10, 0b10); // bit 33
});

test('quest/under/minimap/ending setters and cursor/flash/timer visuals', () => {
  // 59[5,1] 58[6,0] 57[1,2] 54[2] 10[1] 11[2,3] 5[0] 27[] 22[1] 14[3]
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '3b05013a060039010236020a010b020305001b16010e03'] });
  const s = synthSession(map);
  s.game.questBytes = [0, 0x0c]; // quest6 preset to 3, cleared to 0 below
  s.loadMap(105);
  const end = driveToIdle(s);
  assert.equal((end.switches.under[0] ?? 0) & 0b00100000, 0b00100000); // under 5
  assert.equal((end.switches.quest[1] >> 2) & 3, 0); // quest 6 cleared
  assert.equal((end.switches.minimap[1] ?? 0) & 0b00010000, 0b00010000); // bit 12 (floor1*10+2)
  assert.equal(s.hasEnding(2), true); // opcode 54 unlocks profile bit 2
  assert.ok(s.drainEffects().some((e) => e.type === 'profileSave')); // first unlock persists immediately
  assert.equal(end.cursor.visible, true);
  assert.deepEqual(end.cursorSpeeds, { def: 2, fast: 3 });
  assert.equal(end.flashlight, false);
  assert.equal(end.mapInverted, true);
  assert.deepEqual(end.timer, { minutes: 1, running: true });
  assert.equal(end.status, 'done');
});

// ---------- errors / validation / serialization ----------

test('remaining opcode routes execute with exact operands (synthetic sweep)', () => {
  // 0[1,2] 3[0,10,20] 4[] 7[30,40] 8[] 9[] 13[5,6,207] 15[9,1] 21[0,1] 16[]
  // 17[4,1] 24[7,8,9] 26[3] 29[] 30[2,3] 31[1,0,50,60] 31[kind9/ignored]
  // 33[2,5,1] 38[12] 40[] 41[105] 42[] 43[] 44[1,255,0,0,7] 45[105,1]
  // 48[7] 50[20,21,22,23,5,6,7]
  const funcHex = '000102'
    + '03000a001400' + '04' + '071e002800' + '08' + '09' + '0d0506cf'
    + '0f0901' + '150001' + '10' + '110401' + '18070809' + '1a03' + '1d'
    + '1e0203' + '1f010032003c00' + '1f090000000000' + '21020501'
    + '260c' + '28' + '2969' + '2a' + '2b' + '2c01ff000007'
    + '2d6901' + '3007' + '3214151617050607';
  const map = synthMap({
    id: 105,
    conds: ['01'],
    funcs: ['', funcHex],
    strings: [[12, 'm3'], [20, 'pick'], [21, 'a'], [22, 'b'], [23, 'c']],
  });
  // Approved ROP1-B150 (S01-V01): op30 sprite 2 is in range only when the map
  // actually places three sprites (loadEvtObj 0x3a470 _iIDMap[0x18]).
  map.sprites = [{ resourceId: 0 }, { resourceId: 0 }, { resourceId: 0 }];
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [{ name: 's/RCES9', parsed: { sequences: [{ frameCount: 3 }] } }] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.game.itemSlots = [5, 6];
  s.game.cursorType = 1;
  s.game.useData = [5, 0, 2];
  s.loadMap(105);
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal(end.focus, null); // op4 cancelled the op0 focus
  assert.deepEqual(end.focusMove, { direct: 0, x: 10, y: 20 });
  // Approved ROP1-B15 (S05-02): op8 recenters at camera + displayed/2, without DPY 52.
  assert.deepEqual([end.cursor.x, end.cursor.y], [120, 103]);
  assert.deepEqual(end.inventory, [7]); // 13 removed preset 5,6; 24 appended 7 compactly
  // Approved ROP1-B12 (S03-05): SS_LoadSprite 0x5db50..0x5db78 installs _imgEffect
  // only when the image name is s/RMES0 (0x6e980). Opcode 15 sprite 9 keeps its own bank.
  assert.deepEqual(end.effectSprite, {
    id: 9, seq: 0, frame: 0, counter: 0, mode: 1, frameCount: 3,
    x: 120, y: 200, direction: 1, imageBankId: 9,
  });
  assert.deepEqual(end.effectImage, { id: 4, mode: 1, resource: 'u/RPE4' });
  assert.equal(end.bgImageId, 3);
  assert.deepEqual(end.spriteMotions, { 2: 3 });
  assert.deepEqual(end.objPos, { '1:0': { x: 50, y: 60 } });
  assert.deepEqual(end.objShow, { '2:5': true });
  assert.deepEqual(end.npcSwitches, { 105: { 2: 3 } });
  assert.deepEqual(end.doors, []);
  assert.deepEqual(end.blind, { mode: 1, type: 5 });
  assert.deepEqual(end.cover, { inward: false, type: 5, speed: 2 });
  assert.deepEqual(end.flash, { param: 7 });
  assert.equal(end.screenAlpha.alpha, 255);
  assert.equal(end.screenAlpha.phase, 'done');
  assert.equal((end.switches.quest[1] >> 4) & 3, 1); // select option 0 -> quest 5
  const fx = s.drainEffects();
  const types = fx.map((e) => e.type);
  for (const t of ['focus', 'focusMove', 'focusCancel', 'cursorMove', 'useClear', 'removeItem', 'loadSprite',
    'spriteSeq', 'releaseImage', 'loadImage', 'acquire', 'mapImage', 'spriteMotion',
    'objectMove', 'objectShow', 'screenAlpha', 'screenAlphaDone', 'blind', 'cover',
    'flash', 'select', 'selectResult']) {
    assert.ok(types.includes(t), `missing effect ${t}`);
  }
  assert.equal(end.cursor.type, 0); // op9 restored the inspect cursor
  assert.deepEqual(end.useData, [-1, -1, -1]); // op9 cleared the use triple
  assert.ok(fx.some((e) => e.type === 'textbox' && e.mode === 3 && e.textId === 12));
  assert.ok(fx.some((e) => e.type === 'objectMove' && e.ignored === true));
  assert.equal(fx.filter((e) => e.type === 'inert').length, 4); // ops 29, 40, 42, 43
});

test('opcode 24 acquires by clear-count capped at 2; negative clearCount halts', () => {
  // Absent from the corpus but fully specified: no lower clamp natively.
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '18070809'] });
  for (const [clear, want] of [[0, 7], [1, 8], [2, 9], [9, 9]]) {
    const s = synthSession(map, { clearCount: clear });
    s.loadMap(105);
    assert.equal(s.snapshot().wait, 'popup');
    assert.equal(s.snapshot().popup.itemId, want);
    s.dismissPopup();
    assert.equal(s.snapshot().status, 'done');
  }
  const bad = synthSession(map, { clearCount: -1 });
  // Pin moved 2026-09-20: move-back-means native EventMgr_setItemScript 0x365b4 clamps clearCount without halting
  bad.loadMap(105);
  assert.equal(bad.snapshot().wait, 'popup');
  assert.equal(bad.snapshot().popup.itemId, 7);
});

test('busy dispatch and bad responses throw; unknown events return false', () => {
  const map = synthMap({ id: 105, conds: ['01', ''], funcs: ['', '0e03'] });
  const s = synthSession(map);
  s.loadMap(105);
  // Pin moved 2026-09-20: move-back-means native EventMgr_checkEvent 0x392ec returns 0 (false) on busy instead of throwing
  assert.equal(s.inspect(9), false);
  assert.throws(() => s.loadMap(105), /busy/);
  assert.throws(() => s.advanceDialogue(), /not waiting for dialogue/);
  assert.throws(() => s.dismissPopup(), /not waiting for popup/);
  assert.throws(() => s.respondSelect(0), /not waiting for selection/);
  assert.throws(() => s.resolveMinigame(), /not waiting for minigame/);
  driveToIdle(s);
  assert.equal(s.dispatchEvent(1, 99), false); // missing chunk
  assert.equal(s.dispatchEvent(1, -1), false); // negative id
  assert.equal(s.dispatchEvent(1, 1), false); // empty chunk, no queue
  assert.throws(() => s.dispatchEvent(300, 1), RangeError);
  assert.throws(() => s.setCursorType(2), RangeError);
});

/** Minigame fixture: entry runs a delay; chunk 1 dispatches the handoff func. */
function miniMap(funcHex) {
  return synthMap({ id: 105, conds: ['02', '01'], funcs: ['', funcHex, '0e02'] });
}

function startHandoff(session, chunk = 1) {
  driveToIdle(session);
  assert.equal(session.dispatchEvent(255, chunk), true);
  assert.equal(session.snapshot().wait, 'yieldTo');
  session.tick();
  assert.equal(session.snapshot().wait, 'loader');
  assert.equal(session.snapshot().pendingRequest, null);
  session.tick();
  assert.equal(session.snapshot().wait, 'minigame');
}

test('minigame handoff blocks with a typed request; success sets only its flag and reloads origin', () => {
  // F1 = 19[0], 55[21,1]: the tail after opcode 19 must be discarded.
  const s = synthSession(miniMap('1300371501'));
  s.loadMap(105);
  startHandoff(s);
  assert.deepEqual(s.snapshot().pendingRequest, { type: 'minigame', id: 0 });
  assert.throws(() => s.resolveMinigame(), /pack/);
  assert.throws(() => s.resolveMinigame({ id: 1, outcome: 'success' }), /match/);
  assert.throws(() => s.resolveMinigame({ id: 0, outcome: 'maybe' }), /outcome/);
  s.resolveMinigame({ id: 0, outcome: 'success' });
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal(end.mapId, 105); // origin room reloaded through entry chunk 0
  assert.equal((end.switches.events[13] ?? 0) & 1, 1); // flag 104 only
  assert.equal((end.switches.events[2] ?? 0) & 0b00100000, 0); // F1 tail bit 21 discarded
  const fx = s.drainEffects().map((e) => e.type);
  assert.ok(fx.includes('minigameResult'));
  assert.ok(fx.includes('mapEnter'));
});

test('minigame failure/return preserve bits; timeout enters GameOver 0', () => {
  for (const outcome of ['failure', 'return']) {
    const s = synthSession(miniMap('1301'));
    s.game.eventBytes = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0b10]; // flag 105 preset
    s.loadMap(105);
    startHandoff(s);
    s.resolveMinigame({ id: 1, outcome });
    const end = driveToIdle(s);
    assert.equal(end.status, 'done');
    assert.equal((end.switches.events[13] ?? 0) & 0b10, 0b10); // preset 105 untouched
    assert.equal((end.switches.events[13] ?? 0) & 1, 0); // 104 never set here
  }
  const t = synthSession(miniMap('1301'));
  t.loadMap(105);
  startHandoff(t);
  t.resolveMinigame({ id: 1, outcome: 'timeout' });
  const v = t.snapshot();
  assert.equal(v.wait, 'gameover');
  assert.deepEqual(v.pendingRequest, { type: 'gameover', id: 0 });
  assert.equal((v.switches.events[13] ?? 0) & 0b01000000, 0b01000000); // bit 110 set
  assert.equal(v.timer.running, false);
});

test('minigame ID3 success latches 107 and out-of-range ids are rejected', () => {
  const s = synthSession(miniMap('1303'));
  s.loadMap(105);
  startHandoff(s);
  // FIXED: id 3 shares the uniform success writer and latches native SUC[3]=107
  // (the slate UI never reaches success itself). A move back to a throw fails
  // here and tests/rop1-minigame3-flag.test.js.
  s.resolveMinigame({ id: 3, outcome: 'success' });
  assert.equal(getSwitchEvent(s.game, 107), 1, 'bit 107 latched');
  assert.equal(driveToIdle(s).status, 'done');
  const r = synthSession(miniMap('1303'));
  r.loadMap(105);
  startHandoff(r);
  r.resolveMinigame({ id: 3, outcome: 'return' }); // clue viewed: no flag, origin reloaded
  assert.equal(driveToIdle(r).status, 'done');
  const t = synthSession(miniMap('1307'));
  t.loadMap(105);
  driveToIdle(t);
  assert.equal(t.dispatchEvent(255, 1), true);
  assert.equal(t.snapshot().wait, 'yieldTo');
  assert.throws(() => t.tick(), /minigame 7 outside 0\.\.6/);
  assert.equal(t.pendingLoader, null);
  assert.equal(t.pendingRequest, null);
});

test('serialize/deserialize resumes exactly at dialogue, queue, and title waits', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  // Advance to the second dialogue of F10, then snapshot mid-event.
  let guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'dialogue' && v.dialogue.textId === 14) break;
    if (guard++ > 100000) throw new Error('never reached text 14');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  const data = session.serialize();
  const copy = JSON.parse(JSON.stringify(data));
  const restored = GameSession.deserialize(copy, { mapsJson, spritesJson, imageDimensions });
  assert.deepEqual(restored.snapshot().dialogue, session.snapshot().dialogue);
  assert.deepEqual(restored.snapshot().queue, session.snapshot().queue);
  const a = runEvent(session);
  const b = runEvent(restored);
  assert.deepEqual(b.texts, a.texts);
  // Sparse byte arrays JSON-normalize holes to null; compare normalized copies.
  assert.deepEqual(JSON.parse(JSON.stringify(b.end.switches)), JSON.parse(JSON.stringify(a.end.switches)));
  assert.deepEqual(b.end.mapId, a.end.mapId);
  assert.throws(() => GameSession.deserialize({ version: 999 }, {}), TypeError);
});

test('conditions 7/9/14 compare against unsigned bytes (255 never matches fresh state)', () => {
  // Native script bytes stay unsigned; state sides stay signed.
  const chunkHex = 'ff020301f7ff01' + '02'; // { C7[255] F1 | F2 }, clearCount 0
  const map = synthMap({ id: 105, conds: [chunkHex], funcs: ['', '0e01', '0e02'] });
  const s = synthSession(map);
  s.game.cursorType = 1; // even with item-use cursor...
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 2); // ...C7[255] is false for clearCount 0
  const m9 = synthMap({ id: 105, conds: ['ff020301f5ff01' + '02'], funcs: ['', '0e01', '0e02'] });
  const t = synthSession(m9); // useData default [-1,-1,-1]
  t.loadMap(105);
  assert.equal(t.snapshot().funcId, 2); // C9[255] false: -1 !== 255 unsigned
  const m14 = synthMap({ id: 105, conds: ['ff020301f0ff01' + '02'], funcs: ['', '0e01', '0e02'] });
  const u = synthSession(m14);
  u.game.cursorType = 1;
  u.loadMap(105);
  assert.equal(u.snapshot().funcId, 2); // C14[255] false despite cursor 1
});

test('map entry resets edges, releases resources, and restores only own NPC motions', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.loadMap(11);
  driveToIdle(session);
  assert.equal(session.snapshot().edgeMap[1], 2); // map11 C0 maps slot 1
  session.loadMap(0);
  const v = driveToIdle(session);
  assert.deepEqual(v.edgeMap, [-1, -1, -1, -1]); // initEdgeMap before new C0
  assert.equal(v.alpha, 255); // map0 entry ends 47(0,5): _screenAlpha 255 (tickAlpha 0x352dc; drawAlpha fills at 255-255 = invisible)
  assert.equal(v.black, false);
  assert.equal(v.effectImage, null);
  assert.equal(v.effectSprite, null);
  assert.equal(v.statusChanged, false);
  assert.deepEqual([v.cursorSpeeds.def, v.cursorSpeeds.fast], [5, 9]);
});

test('opcode 20 never erases a pending opcode-25 map', () => {
  // F1 = 25[7], 20[5]; chunk 5 is empty -> idle, but pending map 7 survives.
  const map = synthMap({ id: 105, conds: ['01', '', '', '', '', ''], funcs: ['', '19071405'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().pendingMapId, 7);
  s.tick(); // resume into opcode 20
  assert.equal(s.snapshot().wait, 'yieldTo');
  s.tick(); // replacement finds no queue -> idle, pending map retained
  const v = s.snapshot();
  assert.equal(v.status, 'done');
  assert.equal(v.pendingMapId, 7);
});

test('input records are never mutated by any run', () => {
  const before = JSON.stringify(mapById(0));
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  runEvent(session);
  session.inspect(13);
  runEvent(session);
  assert.equal(JSON.stringify(mapById(0)), before);
});

test('snapshot is a deep copy; drainEffects clears the queue', () => {
  const session = fresh();
  session.startNewGame();
  const v = session.snapshot();
  v.camera.x = 9999;
  v.switches.events.push(99);
  v.doors.push({ fake: true });
  assert.notEqual(session.snapshot().camera.x, 9999);
  assert.ok(!session.snapshot().doors.some((d) => d.fake));
  const first = session.drainEffects();
  assert.ok(first.length > 0);
  assert.deepEqual(session.drainEffects(), []);
});
});

// --- tests/vm-map-effects.test.js ---
await __suiteDescribe("vm-map-effects", async () => {
/** Map effects, focus spotlight, shake offsets, cursor glide, camera recenter. */

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0, strings = [], sprites = [] } = {}) {
  return {
    id, imageId, doors: [], sprites,
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map, imageDimensions = { 0: { w: 275, h: 206 } }) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions,
});

/** Tick exactly while wait equals kind; returns tick count. */
function ticksWhile(session, kind, limit = 500) {
  let n = 0;
  while (session.snapshot().wait === kind) {
    if (n++ > limit) throw new Error(`${kind} stall`);
    session.tick();
  }
  return n;
}

// ---------- R10: blind / cover / flash ----------

// Pin moved 2026-09-20: move-back-means native Map_SetEffFlash 0x4e97c + procCamera 0x51060-0x51074
// (ends on reading 0, spanning count+1 = 4 ticks).
test('48(203) keeps mode 2, count 3, completes then resumes on the next owner tick', () => {
  const s = synthSession(synthMap({ funcs: ['', '30cb'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'mapEffect');
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'flash');
  assert.equal(fx.type, 3);
  assert.equal(fx.mode, 2);
  assert.equal(fx.counter, 3);
  assert.equal(fx.total, 3);
  assert.equal(ticksWhile(s, 'mapEffect'), 5);
  const end = s.snapshot();
  assert.equal(end.status, 'done');
  assert.equal(end.mapEffect, null);
  assert.deepEqual(end.flash, { param: 3 }); // persistent record shape kept
});

// Pin moved 2026-09-20: move-back-means native Map_setBlind 0x4e748 (counter = type, 0x4e794)
// and procCamera 0x51060 (type+1 = 11 ticks).
test('41(10) finishes in 11 ticks and resumes on tick 12', () => {
  const s = synthSession(synthMap({ funcs: ['', '290a'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'mapEffect');
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'blind');
  assert.equal(fx.type, 10);
  assert.equal(fx.mode, 0);
  assert.equal(fx.counter, 10);
  assert.equal(fx.total, 10);
  assert.equal(ticksWhile(s, 'mapEffect'), 12);
  const end = s.snapshot();
  assert.equal(end.status, 'done');
  assert.deepEqual(end.blind, { mode: 0, type: 10 });
});

// Pin moved 2026-09-20: move-back-means native Map_setBlind 0x4e748 (counter = type, 0x4e794)
// and procCamera 0x51060 (type+1 = 6 ticks).
test('41(105) is mode 1, finishes in 6 ticks and resumes on tick 7', () => {
  const s = synthSession(synthMap({ funcs: ['', '2969'] }));
  s.loadMap(900);
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'blind');
  assert.equal(fx.type, 5);
  assert.equal(fx.mode, 1);
  assert.equal(fx.counter, 5);
  assert.equal(fx.total, 5);
  assert.equal(ticksWhile(s, 'mapEffect'), 7);
  assert.deepEqual(s.snapshot().blind, { mode: 1, type: 5 });
});

// Pin moved 2026-09-20: move-back-means native Map_SetEffCoverIn 0x4e894 (counter = type = 80),
// 0x4e880-0x4e8c0 (dir 2 is bottom-up, vertical span = showH = 206), and step = 206/80 = 2.
test('45 cover uses direction speed and counter=type (80), step=span/type (2)', () => {
  const s = synthSession(synthMap({ funcs: ['', '2d5001'] }));
  s.loadMap(900);
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'coverIn');
  assert.equal(fx.type, 80);
  assert.equal(fx.mode, 0);
  assert.equal(fx.speed, 2);
  assert.equal(fx.counter, 80);
  assert.equal(fx.total, 80);
  assert.equal(fx.step, 2);
  assert.equal(ticksWhile(s, 'mapEffect'), 82);
  const end = s.snapshot();
  assert.deepEqual(end.cover, { inward: true, type: 80, speed: 2 });
});

test('45 packed > 99 is coverOut', () => {
  const s = synthSession(synthMap({ funcs: ['', '2d6901'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().mapEffect.kind, 'coverOut');
  ticksWhile(s, 'mapEffect');
  assert.equal(s.snapshot().status, 'done');
  assert.deepEqual(s.snapshot().cover, { inward: false, type: 5, speed: 2 });
});

// ---------- R11: focus ----------

test('op3 direct=0 glides, holds 10 ticks, then persists a spot', () => {
  // direct 0, x=100, y=60.
  const s = synthSession(synthMap({ funcs: ['', '030064003c00'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'focus');
  assert.equal(s.snapshot().focus.phase, 'move');
  const seen = new Set();
  let n = 0;
  while (s.snapshot().wait === 'focus') {
    if (n++ > 500) throw new Error('focus stall');
    seen.add(s.snapshot().focus.phase);
    s.tick();
  }
  assert.ok(seen.has('move') && seen.has('hold'), `phases: ${[...seen]}`);
  const end = s.snapshot();
  assert.equal(end.wait, 'yield'); // tickMovie observes cleared effOn on the next tick.
  assert.equal(end.status, 'waiting');
  assert.equal(end.focus.phase, 'spot');
  assert.deepEqual([end.focus.x, end.focus.y], [100, 60]);
  // Camera reached reviseCamera(100,60): targetScroll on 275x206.
  assert.deepEqual([end.camera.x, end.camera.y], [0, 0]);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
});

// Pin moved 2026-09-20: move-back-means native Map_setFoucsDirectMove 0x4f0f4-0x4f108
// (state 10, counter 2, phase 0) and procCamera 0x5109c (reloads counter 10, phase 1 -> 12 ticks total).
test('op3 direct!=0 applies immediately with a 2-tick direct delay + 10-tick closing iris', () => {
  const s = synthSession(synthMap({ funcs: ['', '030164003c00'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'focus');
  assert.equal(s.snapshot().focus.phase, 'direct');
  assert.equal(ticksWhile(s, 'focus'), 12);
  assert.equal(s.snapshot().focus.phase, 'spot');
});

test('op4 runs the 5-tick cancel counter 5..1 then clears', () => {
  const s = synthSession(synthMap({ funcs: ['', '04'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'focus');
  const counters = [];
  while (s.snapshot().wait === 'focus') {
    counters.push(s.snapshot().focus.counter);
    s.tick();
  }
  assert.deepEqual(counters, [5, 4, 3, 2, 1]);
  assert.equal(s.snapshot().focus, null);
});

// Pin moved 2026-09-20: move-back-means native Map_setFocusObject 0x4f3cc-0x4f46c
// (calls setSmoothCamera 0x4eab0, camera state 1 smooth scroll, wait is camera, NO iris).
test('op0 with invalid kind smooth-scrolls to the map origin via camera wait (no focus iris)', () => {
  // Map 12 fn19 case: 0(85,66).
  const s = synthSession(synthMap({ funcs: ['', '005542'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera');
  assert.equal(s.snapshot().focus, null);
  ticksWhile(s, 'camera');
  const end = s.snapshot();
  assert.deepEqual([end.camera.x, end.camera.y], [0, 0]);
  assert.equal(end.focus, null);
});

// Pin moved 2026-09-20: move-back-means native Map_setFocusObject 0x4f3cc (camera state 1 smooth scroll, wait is camera, NO iris).
test('op0 with valid kind resolves object and smooth-scrolls via camera wait (no focus iris)', () => {
  const s = synthSession(synthMap({
    funcs: ['', '000400'],
    sprites: [{ x: 100, y: 80 }],
  }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera');
  assert.equal(s.snapshot().focus, null);
  ticksWhile(s, 'camera');
  const end = s.snapshot();
  assert.equal(end.status, 'done');
  assert.equal(end.focus, null);
});

// ---------- R12: shake snapshot ----------

test('shake exposes current dx/dy/callsLeft and nulls on done', () => {
  const s = synthSession(synthMap({ funcs: ['', '31030e01'] }));
  s.loadMap(900);
  let v = s.snapshot();
  assert.equal(v.wait, 'shake');
  assert.equal(v.shake.callsLeft, 4);
  for (let i = 0; i < 4; i++) {
    s.tick();
    v = s.snapshot();
    assert.equal(v.wait, 'shake');
    assert.ok(v.shake.dx >= -5 && v.shake.dx <= 5, `dx ${v.shake.dx}`);
    assert.ok(v.shake.dy >= -5 && v.shake.dy <= 5, `dy ${v.shake.dy}`);
    assert.equal(v.shake.callsLeft, 3 - i);
  }
  s.tick();
  v = s.snapshot();
  assert.equal(v.shake, null);
  assert.equal(v.wait, 'delay');
});

// ---------- R45: cursor glide ----------

test('op7 glides 5px per tick and reserves camera until the room owner resumes', () => {
  const dims = { 0: { w: 350, h: 206 } };
  // Place at (50,100), then glide to (323,100).
  const s = synthSession(synthMap({ funcs: ['', '06320064000743016400'] }), dims);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'cursor');
  s.tick(); // op6 one-tick wait clears, op7 starts the glide
  assert.equal(s.snapshot().wait, 'cursor');
  const path = [];
  let n = 0;
  while (s.snapshot().wait === 'cursor') {
    if (n++ > 200) throw new Error('glide stall');
    path.push([s.snapshot().cursor.x, s.snapshot().camera.x]);
    s.tick();
  }
  const end = s.snapshot();
  assert.deepEqual([end.cursor.x, end.cursor.y], [323, 100]);
  assert.ok(path.length > 10, `glide takes many ticks, got ${path.length}`);
  // First glide step is exactly the 5px cursor speed.
  assert.equal(path[1][0] - path[0][0], 5);
  assert.equal(end.camera.x, 55, 'EventMgr cursor wait never calls procCamera');
  assert.deepEqual(end.cursorCameraTarget, { x: 110, y: 0 }, 'option 1 reserves a half-LCD pan');
  assert.equal(end.wait, 'yield', 'movement clear still belongs to tickMovie');
  s.tick();
  assert.equal(s.snapshot().status, 'done');
  assert.equal(s.snapshot().camera.x, 55, 'script resume does not also run an idle camera tick');
  s.tick();
  assert.equal(s.snapshot().camera.x, 60, 'next idle tick applies the first 5px camera step');
});

test('op6 places the cursor immediately, reserves camera and waits one tick', () => {
  const dims = { 0: { w: 350, h: 206 } };
  const s = synthSession(synthMap({ funcs: ['', '0643016400'] }), dims);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'cursor');
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [323, 100]);
  assert.equal(s.snapshot().camera.x, 55);
  assert.deepEqual(s.snapshot().cursorCameraTarget, { x: 110, y: 0 });
  s.tick();
  assert.equal(s.snapshot().status, 'done');
});

// ---------- R46: recenter ----------

test('scripted camera completion recenters an off-view cursor', () => {
  const dims = { 0: { w: 350, h: 206 } };
  // Direct camera to world (300,100) -> scroll (110,0). The loader now
  // centers; supply an explicitly off-view cursor AFTER loading.
  const s = synthSession(synthMap({ funcs: ['', '012c016400'] }), dims);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera');
  s.game.cursor = { x: 0, y: 0 };
  s.tick(); // apply
  s.tick(); // done + recenter
  const end = s.snapshot();
  assert.deepEqual([end.camera.x, end.camera.y], [110, 0]);
  // Approved ROP1-B15 (S05-02): camera 110 + showW/2, showH/2 without DPY 52.
  assert.deepEqual([end.cursor.x, end.cursor.y], [230, 103]);
});
});

// --- tests/vm-progression.test.js ---
await __suiteDescribe("vm-progression", async () => {
/** Progression tests: profile bank, route flag, GameOver kinds, checkpoint (src/game/vm.js + profile.js). */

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
const fresh = (overrides = {}) => new GameSession({ mapsJson, spritesJson, imageDimensions, ...overrides });

function driveToIdle(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return v;
    if (n++ > limit) throw new Error(`drive stall wait=${v.wait} func=${v.funcId} pc=${v.pc} map=${v.mapId}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
}

/** Drive until a typed handoff wait (gameover/minigame/credits) or idle. */
function driveToHandoff(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting' || v.wait === 'gameover' || v.wait === 'minigame' || v.wait === 'credits') return v;
    if (n++ > limit) throw new Error(`handoff stall wait=${v.wait} func=${v.funcId} pc=${v.pc} map=${v.mapId}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
}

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

// ---------- profile bank ----------

test('ending bank is multi-bit; unlock emits profileSave only when new', () => {
  const profile = createProfile();
  assert.equal(getSwitchEnd(profile, 1), 0);
  assert.equal(setSwitchEndOn(profile, 1), true);
  assert.equal(setSwitchEndOn(profile, 1), false); // already set: silent
  assert.equal(setSwitchEndOn(profile, 16), true);
  assert.deepEqual(profile.endings, [0b10, 0, 0b1]);
  assert.equal(canStartNewCycle(profile), true);
  assert.equal(canStartNewCycle(createProfile()), false);
  assert.throws(() => getSwitchEnd(profile, 24), RangeError);
  assert.throws(() => setSwitchEndOn(profile, -1), RangeError);
});

test('profile import/export/merge validated; older data never relocks', () => {
  const live = createProfile();
  setSwitchEndOn(live, 1);
  setSwitchEndOn(live, 5);
  const exported = exportProfile(live);
  // Pin moved 2026-09-20: move-back-means native ot record (5 option bytes, 3 ending bytes, 1 SMS agreement byte at 0x8f961)
  assert.deepEqual(exported, { version: 1, endings: [0b100010, 0, 0], options: [5, 0, 0, 3, 0], didAgreeSmsCnt: 0 });
  const back = importProfile(JSON.parse(JSON.stringify(exported)));
  assert.equal(getSwitchEnd(back, 5), 1);
  assert.throws(() => importProfile({ version: 999 }), TypeError);
  assert.throws(() => importProfile({ version: 1, endings: [1, 2] }), TypeError);
  assert.throws(() => importProfile({ version: 1, endings: [0, 0, 300] }), RangeError);
  // Older snapshot without bit 5 merges without clearing bit 1.
  const older = createProfile({ endings: [0b10, 0, 0] });
  assert.deepEqual(mergeProfileEndings(live, older), []);
  assert.equal(getSwitchEnd(live, 1), 1);
  assert.equal(getSwitchEnd(live, 5), 1);
  const newer = createProfile({ endings: [0, 0b100, 0] });
  assert.deepEqual(mergeProfileEndings(live, newer), [10]);
  assert.equal(getSwitchEnd(live, 10), 1);
});

test('opcode 54 unlocks profile bits on real data; repeat sets nothing new', () => {
  // Map109 F1 unlocks ending 1 then game-over kind 1 (verified corpus pair).
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.loadMap(109);
  let guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'gameover' || v.status !== 'waiting') break;
    if (guard++ > 300000) throw new Error('map109 never reached gameover');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  assert.equal(session.hasEnding(1), true);
  const saves = session.drainEffects().filter((e) => e.type === 'profileSave');
  assert.equal(saves.length, 1);
  assert.deepEqual(saves[0].endings, [0b10, 0, 0]);
  // Re-running the unlock in a session carrying the profile sets nothing new.
  const before = session.exportProfile();
  const again = fresh({ profile: before });
  again.startNewGame();
  driveToIdle(again);
  again.loadMap(109);
  guard = 0;
  for (;;) {
    const v = again.snapshot();
    if (v.wait === 'gameover' || v.status !== 'waiting') break;
    if (guard++ > 300000) throw new Error('map109 re-entry stalled');
    if (v.wait === 'dialogue') again.advanceDialogue();
    else if (v.wait === 'popup') again.dismissPopup();
    else again.tick();
  }
  assert.deepEqual(again.exportProfile(), before);
  assert.ok(!again.drainEffects().some((e) => e.type === 'profileSave'));
});

// ---------- route flag ----------

test('ordinary fresh game uses route 0 and preserves the profile', () => {
  const session = fresh({ profile: createProfile({ endings: [0b10, 0, 0] }) });
  session.startNewGame();
  assert.equal(session.snapshot().clearCount, 0);
  assert.equal(session.hasEnding(1), true);
  driveToIdle(session);
  session.startNewGame({ route: 1 });
  assert.equal(session.snapshot().clearCount, 1);
  assert.equal(session.hasEnding(1), true);
  assert.throws(() => session.startNewGame({ route: 2 }), RangeError);
});

// ---------- GameOver kinds ----------

test('GameOver kind 0 applies the exact partial reset then enters map 16', () => {
  const map16 = synthMap({ id: 16, conds: ['01'], funcs: ['', '0e01'] });
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '1200'] });
  const s = new GameSession({
    mapsJson: { maps: [map, map16] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  // Seed unrelated + reset-listed state.
  s.game.questBytes = [0xff, 0xff, 0xff, 0xff];
  s.game.eventBytes = new Array(20).fill(0xff);
  s.game.keywordBytes = new Array(12).fill(0xff);
  s.game.itemSlots = [10, 29, 30, 44];
  s.game.npcSwitches = { 17: { 0: 2, 3: 1 }, 4: { 0: 2 } };
  s.game.clearCount = 1;
  s.loadMap(105);
  s.tick();
  assert.deepEqual(s.snapshot().pendingRequest, { type: 'gameover', id: 0 });
  s.resolveGameOver();
  // d6e3840b2: loader7 reserves the retry map; its next outer tick enters it.
  assert.equal(s.snapshot().wait, 'loader');
  s.tick();
  const v = s.snapshot();
  assert.equal(v.mapId, 16); // retry map entered
  // Reset-listed fields cleared...
  assert.equal((v.switches.quest[0] >> 6) & 3, 0); // quest 0
  for (const bit of [70, 80, 97, 112, 128]) {
    assert.equal((v.switches.events[bit >> 3] >>> (bit & 7)) & 1, 0, `event ${bit} cleared`);
  }
  assert.ok(!v.inventory.includes(29) && !v.inventory.includes(43)); // types 29..43 gone
  assert.ok(v.inventory.includes(10) && v.inventory.includes(44)); // unrelated survive
  assert.equal(v.npcSwitches['17']['0'], 0);
  assert.equal(v.npcSwitches['4']['0'], 2); // other maps survive
  for (const bit of [37, 44]) {
    assert.equal((v.switches.keywords[bit >> 2] >>> (6 - 2 * (bit & 3))) & 3, 0, `keyword ${bit} cleared`);
  }
  // Route > 0 extras.
  for (const bit of [22, 25]) assert.equal((v.switches.quest[bit >> 2] >>> (6 - 2 * (bit & 3))) & 3, 0);
  for (const bit of [124, 127]) assert.equal((v.switches.events[bit >> 3] >>> (bit & 7)) & 1, 0);
  assert.equal((v.switches.keywords[69 >> 2] >>> (6 - 2 * (69 & 3))) & 3, 0);
  // Approved ROP1-B279 (S02-04): the second-cycle retry restores 정은영 to
  // row 11, not row 12.
  assert.equal((v.switches.char[11 >> 2] >>> (6 - 2 * (11 & 3))) & 3, 1);
  assert.equal((v.switches.char[12 >> 2] >>> (6 - 2 * (12 & 3))) & 3, 0);
  assert.equal((v.switches.char[21 >> 2] >>> (6 - 2 * (21 & 3))) & 3, 1);
  assert.equal(v.clearCount, 1); // route flag survives the retry
});

test('GameOver kind 1 restarts map 105 with route 1 and a reset run', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '1201', '0e01'] });
  const s = synthSession(map, { profile: createProfile({ endings: [0b10, 0, 0] }) });
  s.game.itemSlots = [41];
  s.game.clearCount = 0;
  s.loadMap(105);
  driveToHandoff(s); // entry chunk0 -> F1 = 18[1]
  assert.equal(s.snapshot().wait, 'gameover');
  s.resolveGameOver();
  assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 105, targetMapId: 105, route: 1 });
  assert.equal(s.game.clearCount, 0); assert.deepEqual(s.game.itemSlots, [41]);
  s.tick();
  const v = s.snapshot();
  assert.equal(v.mapId, 105);
  assert.equal(v.clearCount, 1);
  assert.deepEqual(v.inventory, []);
  assert.equal(s.hasEnding(1), true); // profile persists
});

test('GameOver kind 2 raises credits; kind 3 returns to menu without saving', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '1202', '0e01'] });
  const s = synthSession(map);
  s.loadMap(105);
  driveToHandoff(s);
  assert.equal(s.snapshot().wait, 'gameover');
  s.resolveGameOver();
  // 91c6e2c9 defers the credits request to the loader10 Process boundary.
  assert.equal(s.snapshot().wait, 'loader');
  s.tick();
  assert.equal(s.snapshot().wait, 'credits');
  assert.deepEqual(s.snapshot().pendingRequest, { type: 'credits', gameOverId: 2 });
  s.tick();
  assert.equal(s.snapshot().wait, 'credits'); // ticks never auto-finish credits
  s.returnToMenu();
  assert.equal(s.snapshot().mapId, null);
  assert.equal(s.snapshot().status, 'done');
  const map3 = synthMap({ id: 105, conds: ['01'], funcs: ['', '1203', '0e01'] });
  const t = synthSession(map3);
  t.loadMap(105);
  driveToHandoff(t);
  t.resolveGameOver();
  // d6e3840b2: kind 3 reserves loader5; the next Process installs the menu.
  assert.equal(t.snapshot().wait, 'loader');
  t.tick();
  assert.equal(t.snapshot().mapId, null);
  assert.equal(t.snapshot().status, 'done');
  assert.ok(!t.drainEffects().some((e) => e.type === 'profileSave'));
});

test('resolveGameOver validates state and kind; returnToMenu never aborts events', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '0e03'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.throws(() => s.resolveGameOver(), /not waiting for game over/);
  assert.throws(() => s.returnToMenu(), /busy/);
  driveToIdle(s);
  s.returnToMenu(); // clean idle is allowed
  assert.equal(s.snapshot().mapId, null);
  const bad = synthMap({ id: 105, conds: ['01'], funcs: ['', '1209', '0e01'] });
  const t = synthSession(bad);
  t.loadMap(105);
  driveToHandoff(t);
  assert.equal(t.snapshot().wait, 'gameover');
  assert.throws(() => t.resolveGameOver(), GameHaltError); // kind 9 outside 0..3
});

// ---------- room checkpoint ----------

test('checkpoint exports stable idle rooms and resumes through map entry', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  // Busy rooms refuse export.
  assert.throws(() => session.exportCheckpoint(), /not idle/);
  const end = driveToIdle(session);
  assert.equal(end.status, 'done');
  assert.throws(() => session.exportCheckpoint({ timerRemainingMs: -5 }), RangeError);
  const cp = session.exportCheckpoint({ timerRemainingMs: 60000 });
  assert.equal(cp.version, CHECKPOINT_VERSION);
  assert.equal(cp.mapId, 0);
  assert.equal(cp.route, 0);
  assert.equal(cp.timerRemainingMs, 60000);
  assert.ok(!('profile' in cp), 'profile excluded from run checkpoint');
  // Mutate live state, then restore: entry re-runs from checkpoint banks.
  session.inspect(13);
  const restored = GameSession.importCheckpoint(JSON.parse(JSON.stringify(cp)), { mapsJson, spritesJson, imageDimensions });
  assert.equal(restored.snapshot().mapId, 0);
  assert.deepEqual(restored.snapshot().switches.events, end.switches.events);
  assert.deepEqual(restored.snapshot().inventory, end.inventory);
  assert.equal(restored.hasEnding(1), false); // profile independent and excluded
});

test('checkpoint import validates strictly; older checkpoints keep profile bits', () => {
  const session = fresh({ profile: createProfile({ endings: [0b10, 0, 0] }) });
  session.startNewGame();
  driveToIdle(session);
  const cp = session.exportCheckpoint();
  const bad = JSON.parse(JSON.stringify(cp));
  bad.route = 7;
  assert.throws(() => GameSession.importCheckpoint(bad, { mapsJson, spritesJson, imageDimensions }), RangeError);
  const bad2 = JSON.parse(JSON.stringify(cp));
  bad2.inventory = new Array(16).fill(1);
  assert.throws(() => GameSession.importCheckpoint(bad2, { mapsJson, spritesJson, imageDimensions }), RangeError);
  const bad3 = JSON.parse(JSON.stringify(cp));
  bad3.mapId = 4242;
  assert.throws(() => GameSession.importCheckpoint(bad3, { mapsJson, spritesJson, imageDimensions }), GameHaltError);
  assert.throws(() => GameSession.importCheckpoint({ version: 999 }, {}), TypeError);
  // A restored checkpoint carries no profile: the host's own profile keeps
  // its bits regardless of what the older checkpoint contains.
  const older = JSON.parse(JSON.stringify(cp));
  const restored = GameSession.importCheckpoint(older, { mapsJson, spritesJson, imageDimensions });
  assert.equal(restored.hasEnding(1), false); // checkpoint carries no profile...
  const hostProfile = createProfile({ endings: [0b10, 0, 0] });
  assert.deepEqual(mergeProfileEndings(hostProfile, { endings: [0, 0, 0] }), []);
  assert.equal(getSwitchEnd(hostProfile, 1), 1); // ...so the host profile keeps bit 1
});

// ---------- cursor position ----------

test('setCursorPos keeps pointer and VM cursor in one state', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.setCursorPos(176, 152);
  assert.deepEqual([session.snapshot().cursor.x, session.snapshot().cursor.y], [176, 152]);
  assert.throws(() => session.setCursorPos(1.5, 2), TypeError);
});
});

// --- tests/vm-screen-alpha.test.js ---
await __suiteDescribe("vm-screen-alpha", async () => {
/** Unified screen-alpha regression (R02): opcodes 44/46/47 share one _screenAlpha slot. */

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0, strings = [] } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
});

/** Tick until the wait leaves 'fade'/'fade44' (cap prevents hangs). */
function runFade(session, limit = 40) {
  const alphas = [];
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait !== 'fade' && v.wait !== 'fade44') return { alphas, end: v, ticks: n };
    if (n++ > limit) throw new Error(`fade stall wait=${v.wait} alpha=${v.alpha}`);
    session.tick();
    alphas.push(session.snapshot().alpha);
  }
}

test('46(1) then 47(0,5) fades 1 -> 255 in ~9 ticks (native _screenAlpha)', () => {
  const s = synthSession(synthMap({ funcs: ['', '2e012f0005'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade');
  // Approved ROP1-B323 (S04-V02): fade-in keeps the native 1 start so drawMap still runs.
  assert.equal(s.snapshot().alpha, 1);
  const { alphas, end, ticks } = runFade(s);
  assert.ok(ticks <= 12, `fade took ${ticks} ticks`);
  for (let i = 1; i < alphas.length; i++) {
    assert.ok(alphas[i] >= alphas[i - 1], `alpha must rise: ${alphas}`);
  }
  assert.equal(end.alpha, 255);
  assert.deepEqual(end.screenColor, { r: 0, g: 0, b: 0 });
  assert.equal(end.status, 'done');
});

test('47(1,5) fades to opaque black 0 with black screenColor', () => {
  const s = synthSession(synthMap({ funcs: ['', '2e012f0105'] }));
  s.loadMap(900);
  // Approved ROP1-B323 (S04-V02): 47 from solid black starts at 0, not the native 254.
  assert.equal(s.snapshot().alpha, 0);
  const { end } = runFade(s);
  assert.equal(end.alpha, 0);
  assert.deepEqual(end.screenColor, { r: 0, g: 0, b: 0 });
});

test('47 kind 2 uses white screenColor and ends transparent', () => {
  const s = synthSession(synthMap({ funcs: ['', '2f0205'] }));
  s.loadMap(900);
  assert.deepEqual(s.snapshot().screenColor, { r: 255, g: 255, b: 255 });
  const { end } = runFade(s);
  assert.equal(end.alpha, 255);
});

// Pin moved 2026-09-20: move-back-means native EventMgr_setScreenEffect 0x383a8-0x383b4
// nudges _screenAlpha only when currently 0 (cmp r1, #0; moveq r1, #1); fade to scene
// requires black/opaque base (e.g. 46(1)).
test('44(1,160,0,0,190) from 46(1) ends at 255 with red screenColor, accelerated (~9 ticks)', () => {
  const s = synthSession(synthMap({ funcs: ['', '2e012c01a00000be'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade44');
  assert.equal(s.snapshot().alpha, 1);
  const { alphas, end, ticks } = runFade(s);
  assert.ok(ticks <= 14, `op44 took ${ticks} ticks (fixed +-5 would take ~51)`);
  assert.ok(alphas.length >= 3 && alphas[2] - alphas[0] > 10, `step accelerates: ${alphas}`);
  assert.equal(end.alpha, 255);
  assert.deepEqual(end.screenColor, { r: 160, g: 0, b: 0 });
});

// Pin moved 2026-09-20: move-back-means native EventMgr_setScreenEffect 0x38480-0x38488
// stores tail as _screenAlphaFloor. 44(0,...,0) fades to 0; 44(0,...,255) clamps at floor 255.
test('44(0,...,0) fades from the 254 start to opaque 0 with stored RGB', () => {
  const s = synthSession(synthMap({ funcs: ['', '2c0032373c00'] }));
  s.loadMap(900);
  // Approved ROP1-B251 (S09-01): direction 0 treats the disabled -1 like 255.
  assert.equal(s.snapshot().alpha, 254, 'disabled alpha starts the fade at 254');
  const { end } = runFade(s);
  assert.equal(end.alpha, 0);
  assert.deepEqual(end.screenColor, { r: 50, g: 55, b: 60 });
});

test('44(0,...,255) clamps at floor 255 per native EventMgr_tickAlpha 0x3532c', () => {
  const s = synthSession(synthMap({ funcs: ['', '2c0032373cff'] }));
  s.loadMap(900);
  // S04-01: B251's -1 -> 254 start applies only when floor < 255; at floor
  // 255 the APK keeps -1 (EventMgr_drawAlpha 0x35860 bhi, no fill) and the
  // first tick (-1 + -5 = -6) clamps to 255 in one step.
  assert.equal(s.snapshot().alpha, -1, 'disabled alpha stays -1 (no fill) at floor 255');
  const { end } = runFade(s);
  assert.equal(end.alpha, 255);
  assert.deepEqual(end.screenColor, { r: 50, g: 55, b: 60 });
});

test('46(0) releases the overlay to -1', () => {
  const s = synthSession(synthMap({ funcs: ['', '2e012e00'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().alpha, -1);
  assert.equal(s.snapshot().status, 'done');
});
});

// --- tests/vm-touch-move.test.js ---
await __suiteDescribe("vm-touch-move", async () => {
/** Touch camera scroll (R01) and cursor clamping / on-map predicate (R13). */

const WIDE = { 0: { w: 350, h: 206 } }; // map-7 geometry
const SMALL = { 0: { w: 275, h: 206 } };

function synthMap({ id = 900, conds = [''], funcs = [''], imageId = 0 } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}
const synthSession = (map, imageDimensions) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions,
});

test('Pack1 touchMoveTo reserves scrolling; later Process ticks bring map-7 x=323 into view', () => {
  const s = synthSession(synthMap({ funcs: [''] }), WIDE);
  s.loadMap(900);
  // Default camera centers the 350px map: (55, 0).
  assert.deepEqual([s.snapshot().camera.x, s.snapshot().camera.y], [55, 0]);
  s.setCursorPos(100, 100);
  const out = s.touchMoveTo(323, 100);
  assert.equal(out.moved, true);
  const v = s.snapshot();
  assert.deepEqual([v.cursor.x, v.cursor.y], [323, 100]);
  assert.equal(v.camera.x, 55, 'the touch Render retains its current camera');
  assert.deepEqual(v.cursorCameraTarget, { x: 110, y: 0 });
  for (let i = 0; i < 11; i++) s.tick();
  assert.equal(s.camera.x, 110);
  assert.ok(323 - s.camera.x <= 240, 'x=323 enters the 240px view after Process scrolling');
});

test('touchMoveTo reports no movement for the current point', () => {
  const s = synthSession(synthMap({ funcs: [''] }), WIDE);
  s.loadMap(900);
  s.setCursorPos(100, 100);
  const before = s.snapshot().camera.x;
  assert.deepEqual(s.touchMoveTo(100, 100), { moved: false });
  assert.equal(s.snapshot().camera.x, before);
});

test('touchMoveTo clamps to 4..size-10 and refuses while busy', () => {
  const s = synthSession(synthMap({ funcs: [''] }), SMALL);
  s.loadMap(900);
  // Approved ROP1-B160 (S05-01): Cursor_moveX 0x3131c left the raw sum
  // when camX != 0 (this 275px map starts at x=17). The port now clamps
  // that X arm to 4. High Y still clamps to size-10 because camera Y is 0.
  s.touchMoveTo(-500, 9999);
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [4, 196]);
  s.touchMoveTo(100.6, 100.4); // fractional taps round to integers
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [101, 100]);
  // The same tap at camera 0 still takes the native 4..size-10 low clamp.
  const centered = synthSession(synthMap({ funcs: [''] }), SMALL);
  centered.loadMap(900);
  centered.camera = { x: 0, y: 0 };
  centered.touchMoveTo(-500, 9999);
  assert.deepEqual([centered.snapshot().cursor.x, centered.snapshot().cursor.y], [4, 196]);
  assert.throws(() => s.touchMoveTo(NaN, 2), TypeError);
  assert.throws(() => s.touchMoveTo('x', 2), TypeError);
});

test('setCursorPos clamps into the native window and never leaves the map', () => {
  const s = synthSession(synthMap({ funcs: [''] }), SMALL);
  s.loadMap(900);
  s.setCursorPos(-50, 9999);
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [4, 196]);
  s.setCursorPos(500, 500);
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [265, 196]);
  assert.throws(() => s.setCursorPos(1.5, 2), TypeError);
});

test('isWorldPointOnMap gates taps to the native clamp window', () => {
  const s = synthSession(synthMap({ funcs: [''] }), SMALL);
  s.loadMap(900);
  const snap = s.snapshot();
  assert.equal(isWorldPointOnMap(snap, 100, 100), true);
  assert.equal(isWorldPointOnMap(snap, 4, 4), true);
  assert.equal(isWorldPointOnMap(snap, 265, 196), true);
  assert.equal(isWorldPointOnMap(snap, 0, 0), false);
  assert.equal(isWorldPointOnMap(snap, 266, 196), false);
  assert.equal(isWorldPointOnMap(snap, 100, 197), false);
  assert.equal(isWorldPointOnMap(null, 100, 100), false);
});

test('isWorldPointInDisplayedMap accepts the full tap strip incl. scroll corridor', () => {
  const s = synthSession(synthMap({ funcs: [''] }), WIDE);
  s.loadMap(900);
  const snap = s.snapshot();
  assert.deepEqual([snap.camera.x, snap.camera.y], [55, 0]);
  // fc-49 tap (map 7, world 262.5,152.6): inside world strip 55..295,
  // although past screen originX+displayedW = -55+240 = 185.
  assert.equal(isWorldPointInDisplayedMap(snap, 262.5, 152.6), true);
  assert.equal(isWorldPointInDisplayedMap(snap, 55, 0), true);
  assert.equal(isWorldPointInDisplayedMap(snap, 295, 206), true);
  assert.equal(isWorldPointInDisplayedMap(snap, 54.9, 100), false);
  assert.equal(isWorldPointInDisplayedMap(snap, 295.1, 100), false);
  assert.equal(isWorldPointInDisplayedMap(snap, 100, 206.1), false);
  assert.equal(isWorldPointInDisplayedMap(null, 100, 100), false);
});
});
