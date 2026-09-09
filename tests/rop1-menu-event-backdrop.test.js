import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { viewportGeometry } from '../src/render/viewport.js';
import { overlayForSnapshot } from '../src/render/scene.js';
import { planHudForSnapshot } from '../src/render/native-hud.js';
import { Renderer } from '../src/render/renderer.js';
import { paintNativeMenu } from '../src/render/native-menu.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const start = source.indexOf('function buildSceneState(');
assert.ok(start >= 0);
const builder = source.slice(start, source.indexOf('\n}\n', start) + 2);

function host(pack = 1) {
  let open = true;
  const background = { src: 'room.png', format: 'png' };
  const context = vm.createContext({
    GAME_PACK: { id: pack }, session: { gamePack: { id: pack } },
    maps: new Map([[900, { imageId: 0 }]]),
    resolveInitialBg: () => ({ raw: 0, flipH: false, flipV: false }),
    bgRecordName: () => 'room',
    manifest: { recordByName: new Map([['room', { imageIds: [0] }]]), imageById: new Map([[0, background]]) },
    imageDimensions: { 0: { w: 206, h: 206 } },
    resolveSceneLayout: () => ({ zones: [], doors: [], sprites: [] }), viewportGeometry,
    nativeMenu: { isOpen: () => open, snapshot: () => ({ choiceRef: true }) },
    mg: null, minimapController: { isOpen: () => false },
    choiceOwner: null, pagesCache: {},
    // A centered EventMgr textbox would suppress drawMap in the event owner.
    dialogueLayout: snap => snap.dialogue ? { skipMap: true } : null,
    planHudForSnapshot, ROP1_HUD_DESCRIPTOR: {}, childItems: () => [],
    placedDrawsForScene: () => ({ draws: [], placedAdvances: [] }), placedSprites: {},
    sprites: new Map(), INSPECT: false, cursorForSnapshot: () => null,
    gameFrame: 0, isRoomIdle: () => false, timerRun: {},
    overlayForSnapshot, invertCountForSnapshot: () => 0, iconItems: null,
  });
  vm.runInContext(builder, context);
  return { build: snap => context.buildSceneState(snap), close: () => { open = false; } };
}

function snapshot(extra = {}) {
  return { mapId: 900, bgImageId: null, camera: { x: 0, y: 0 },
    alpha: 0, screenColor: { r: 255, g: 255, b: 255 },
    dialogue: null, effectSprite: null, effectImage: null, ...extra };
}

// GMenuFrame_drawMap 0x3afe0..0x3b070 calls drawMap (0x3b030), outer
// HUD (0x3b038), then black alpha200 (0x3b068). EventMgr_drawScreenEffect
// 0x370e8 calls drawAlpha at 0x370ec and is absent from that menu path.
// Approved ROP1-B228 (S04-V01): the APK therefore reveals the room while
// the event holds _screenAlpha == 0; the port's choice-reference underlay
// keeps the held colour instead and restores it on return.
test('S04-03: the choice-reference notebook keeps and restores the held EventMgr colour', () => {
  for (const screenColor of [{ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 }, { r: 160, g: 40, b: 80 }]) {
    const h = host(), snap = Object.freeze(snapshot({ screenColor }));
    const scene = h.build(snap);
    assert.equal(scene.overlay.storedAlpha, 0);
    assert.deepEqual([...scene.overlay.nativeRgb565], Object.values(screenColor));
    assert.equal(scene.map, null, 'the held alpha-0 screen has no room under the notebook');
    assert.equal(scene.hud, null);
    assert.equal(snap.alpha, 0, 'the suspended EventMgr alpha remains stored');
    h.close();
    assert.deepEqual([...h.build(snap).overlay.nativeRgb565], Object.values(screenColor));
  }
});

test('S04-03: menu map ownership excludes suspended event art, text and title resources', () => {
  const h = host();
  const snap = Object.freeze(snapshot({
    // A fully visible screen keeps the map/HUD owner (alpha 0 is the held
    // colour case covered above; see Approved ROP1-B228).
    alpha: 255,
    effectSprite: { id: 999 }, effectImage: { id: 999 },
    dialogue: { mode: 2, face: { faceId: 999 }, closeup: { resource: 'missing' } },
    popup: { type: 9 }, titleCounter: 12,
    mapEffect: { kind: 'blind', counter: 1 }, covered: true,
  }));
  const scene = h.build(snap);
  assert.ok(scene.map, 'the EventMgr centered-text map gate does not apply');
  assert.equal(scene.map.covered, true, 'drawMap camera effects remain owned by the map');
  assert.strictEqual(scene.map.mapEffect, snap.mapEffect);
  for (const field of ['overlay', 'effectSprite', 'effectImage', 'closeup', 'face', 'frame', 'name', 'text', 'arrow', 'title', 'popup']) {
    assert.equal(scene[field], null, field);
  }
  assert.equal(snap.titleCounter, 12);
  assert.equal(snap.effectSprite.id, 999);
  assert.equal(snap.dialogue.face.faceId, 999);
});

test('S04-03: the composed notebook dims the held white screen, not a room pixel', () => {
  const scene = host().build(snapshot());
  let pixel = [80, 120, 160, 255];
  const ctx = { canvas: { width: 240, height: 400 }, save() {}, restore() {},
    getImageData(_x, _y, width, height) {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < data.length; i += 4) data.set(pixel, i);
      return { width, height, data };
    },
    putImageData(image) { pixel = [...image.data.slice(0, 4)]; },
  };
  const renderer = Object.assign(Object.create(Renderer.prototype), { ctx,
    clear() {}, derivedBackground: () => ({}), invertCountOf: () => 0,
    paintMap() {}, paintHudOuter() {}, drawSpriteParts() {}, drawAnchored() {},
  });
  renderer.paintComposedScene({ state: scene, showMap: scene.map, geometry: {}, background: {} });
  const image = {};
  paintNativeMenu(renderer, { tab: 0, draws: [{ op: 'cancel', child: 0 }] }, {
    noteImages: [image], noteParts: Array(81).fill({}),
    rmni: Array(10).fill(image), rmnt: [image], rpt1: Array(10).fill(image),
  }, {}, { nativeAlpha: true });
  // Held white 0xffff -> black alpha200 (DM_FillRectAlphaRGB 0x32b0c
  // /256 at RGB565 precision) = 565(6,13,6) = RGB(48,52,48).
  assert.deepEqual(pixel, [48, 52, 48, 255]);
});

test('S04-03: shared builder preserves other packs held overlay behavior', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const scene = host(pack).build(snapshot());
    assert.deepEqual([...scene.overlay.nativeRgb565], [255, 255, 255]);
  }
});
