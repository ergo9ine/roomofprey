// S04-V01 / Approved ROP1-B228 (round 22): opening the reference notebook
// from a choice shown on a held black/white event screen must keep the
// held colour instead of revealing the dimmed room.
//
// Native rules re-derived from scratch/apk/assets/guest/libroomofprey1.arm32:
// - EventMgr_drawMap 0x3786c: 0x37888 cmp r1,#0 (earns _screenAlpha);
//   0x3788c beq 0x378a8 -> 0x378e0 DM_FillRectRGB(lcd,0,0,w,h,_screenColor)
//   with drawMap 0x4f71c only on the non-zero path (0x37890), and
//   GameFrame_drawGameOutUI 0x3c4fc only after drawMap (0x378a4).
// - GMenuFrame_drawMap 0x3afe0: 0x3b020 DM_FillRectRGB black clear,
//   0x3b030 drawMap, 0x3b038 GameFrame_drawGameOutUI, 0x3b054..0x3b068
//   DM_FillRectAlphaRGB black alpha 0xc8; it never loads _screenAlpha
//   (GOT slot 0x510) or _screenColor, so the APK always shows the room.
// - DM_FillRectAlphaRGB 0x32b0c: per RGB565 channel
//   dst = (src*alpha + dst565*(255-alpha)) >> 8 (0x32d00..0x32d48 mla/asr
//   #8), so black alpha 200 over held white 0xffff is 565(6,13,6) =
//   RGB(48,52,48).
// The approved correction keeps the held screen in the PORT's
// choice-reference underlay only: alpha 0 paints the held colour (no room,
// no outer HUD), 1..254 keep the colour overlay over the room, then the
// native alpha-200 dimmer and notebook paint as today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { parse } from 'espree';

import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { setSwitchEvent, setSwitchQuest } from '../src/game/state.js';
import { loadMaps, resolveInitialBg, backgroundName } from '../src/resources/maps.js';
import { loadManifest, groupChildren, singleImage } from '../src/resources/assets.js';
import { loadSprites } from '../src/resources/sprites.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import { viewportGeometry } from '../src/render/viewport.js';
import {
  overlayForSnapshot, dialogueLayout, effectImagePlacement,
  exactIconAdvances, STANDARD_BORDER, STANDARD_FILL_ALPHA,
} from '../src/render/scene.js';
import { planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { invertCountForSnapshot } from '../src/render/background.js';
import { resolveSceneLayout, isRoomIdle } from '../src/game/player-actions.js';
import { Renderer } from '../src/render/renderer.js';
import { describeNativeMenuDraw, paintNativeMenu } from '../src/render/native-menu.js';
import { createNativeMenu } from '../src/ui/native-menu.js';

const W = 240;
const H = 400;
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));

// ---------------------------------------------------------------- data ----
const mapsJson = await readJson(new URL('../public/assets/maps.json', import.meta.url));
const spritesJson = await readJson(new URL('../public/assets/sprites.json', import.meta.url));
const manifestJson = await readJson(new URL('../public/assets/manifest.json', import.meta.url));
const catalogJson = await readJson(new URL('../public/assets/catalogs.json', import.meta.url));
const fontJson = await readJson(new URL('../public/assets/font.json', import.meta.url));
const catalogs = loadCatalogs(catalogJson);
const manifest = loadManifest(manifestJson, { base: '' });
const maps = loadMaps(mapsJson);
const sprites = loadSprites(spritesJson);
const bitmapFont = createBitmapFont(fontJson);
const rpt1 = groupChildren(manifest, 'c/RPT1').slice(0, 9);
const iconAdvances = exactIconAdvances(rpt1.map((image) => image.width));

const imageDimensions = {};
for (const record of manifestJson.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name ?? '');
  if (!match) continue;
  const first = manifest.imageById.get(record.imageIds[0]);
  if (first) imageDimensions[Number(match[1])] = { w: first.width, h: first.height };
}
const characterData = {
  profileOfRow: (rowId) => getCharacterProfile(catalogs, rowId),
  profileName: (id) => getProfileName(catalogs, id),
};

// ------------------------------------------------- minimal 2D context ----
function parseColor(style, alpha) {
  if (typeof style !== 'string') return [0, 0, 0, alpha];
  let m = /^#([0-9a-f]{3})$/i.exec(style);
  if (m) {
    return [parseInt(m[1][0] + m[1][0], 16), parseInt(m[1][1] + m[1][1], 16),
      parseInt(m[1][2] + m[1][2], 16), alpha];
  }
  m = /^#([0-9a-f]{6})$/i.exec(style);
  if (m) {
    return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16),
      parseInt(m[1].slice(4, 6), 16), alpha];
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(style);
  if (m) {
    const p = m[1].split(',').map((value) => Number(value.trim()));
    return [p[0], p[1], p[2], p.length > 3 ? alpha * p[3] : alpha];
  }
  return [0, 0, 0, alpha];
}

class FakeCanvas {
  constructor(width = W, height = H) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }
  getContext() { return new FakeCtx(this); }
}

class FakeCtx {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = '#000';
    this.strokeStyle = '#000';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.imageSmoothingEnabled = false;
    this._state = [];
    this._clip = { x0: 0, y0: 0, x1: canvas.width, y1: canvas.height };
    this._path = null;
  }
  save() {
    this._state.push({ fillStyle: this.fillStyle, strokeStyle: this.strokeStyle,
      globalAlpha: this.globalAlpha, lineWidth: this.lineWidth, clip: { ...this._clip } });
  }
  restore() {
    const s = this._state.pop();
    if (!s) return;
    this.fillStyle = s.fillStyle;
    this.strokeStyle = s.strokeStyle;
    this.globalAlpha = s.globalAlpha;
    this.lineWidth = s.lineWidth;
    this._clip = s.clip;
  }
  beginPath() { this._path = null; }
  rect(x, y, w, h) { this._path = { x0: x, y0: y, x1: x + w, y1: y + h }; }
  clip() {
    if (!this._path) return;
    const c = this._clip, p = this._path;
    this._clip = { x0: Math.max(c.x0, p.x0), y0: Math.max(c.y0, p.y0),
      x1: Math.min(c.x1, p.x1), y1: Math.min(c.y1, p.y1) };
  }
  translate() {}
  scale() {}
  _blendPx(x, y, r, g, b, a) {
    if (x < this._clip.x0 || x >= this._clip.x1 || y < this._clip.y0 || y >= this._clip.y1) return;
    if (x < 0 || y < 0 || x >= this.canvas.width || y >= this.canvas.height) return;
    const d = this.canvas.data, p = (y * this.canvas.width + x) * 4;
    if (a >= 1) { d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255; return; }
    d[p] = Math.round(r * a + d[p] * (1 - a));
    d[p + 1] = Math.round(g * a + d[p + 1] * (1 - a));
    d[p + 2] = Math.round(b * a + d[p + 2] * (1 - a));
    d[p + 3] = 255;
  }
  fillRect(x, y, w, h) {
    const [r, g, b, a] = parseColor(this.fillStyle, this.globalAlpha);
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.canvas.width, Math.ceil(x + w));
    const y1 = Math.min(this.canvas.height, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this._blendPx(xx, yy, r, g, b, a);
  }
  strokeRect(x, y, w, h) {
    const lw = this.lineWidth || 1;
    const [r, g, b, a] = parseColor(this.strokeStyle, this.globalAlpha);
    for (let xx = Math.round(x); xx < Math.round(x + w); xx++) {
      for (let k = 0; k < lw; k++) {
        this._blendPx(xx, Math.round(y) + k, r, g, b, a);
        this._blendPx(xx, Math.round(y + h) - 1 - k, r, g, b, a);
      }
    }
    for (let yy = Math.round(y); yy < Math.round(y + h); yy++) {
      for (let k = 0; k < lw; k++) {
        this._blendPx(Math.round(x) + k, yy, r, g, b, a);
        this._blendPx(Math.round(x + w) - 1 - k, yy, r, g, b, a);
      }
    }
  }
  drawImage(source, dx, dy, dw, dh) {
    if (!source || !source.data) return;
    const sw = source.width, sh = source.height;
    const tw = dw === undefined ? sw : dw, th = dh === undefined ? sh : dh;
    const a = this.globalAlpha;
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const s = (Math.min(sh - 1, Math.max(0, Math.floor((y * sh) / th))) * sw
          + Math.min(sw - 1, Math.max(0, Math.floor((x * sw) / tw)))) * 4;
        const sa = (source.data[s + 3] / 255) * a;
        if (sa <= 0) continue;
        this._blendPx(Math.round(dx) + x, Math.round(dy) + y,
          source.data[s], source.data[s + 1], source.data[s + 2], sa);
      }
    }
  }
  getImageData(x, y, w, h) {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const s = ((y + yy) * this.canvas.width + (x + xx)) * 4, d = (yy * w + xx) * 4;
        out[d] = this.canvas.data[s];
        out[d + 1] = this.canvas.data[s + 1];
        out[d + 2] = this.canvas.data[s + 2];
        out[d + 3] = this.canvas.data[s + 3];
      }
    }
    return { data: out, width: w, height: h };
  }
  putImageData(image, x, y) {
    for (let yy = 0; yy < image.height; yy++) {
      for (let xx = 0; xx < image.width; xx++) {
        const s = (yy * image.width + xx) * 4, d = ((y + yy) * this.canvas.width + (x + xx)) * 4;
        this.canvas.data[d] = image.data[s];
        this.canvas.data[d + 1] = image.data[s + 1];
        this.canvas.data[d + 2] = image.data[s + 2];
        this.canvas.data[d + 3] = image.data[s + 3];
      }
    }
  }
}

// ---------------------------------------- real source lifted from app.js ----
const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });
function functionSource(name) {
  const node = ast.body.map((n) => (n.type === 'ExportNamedDeclaration' && n.declaration) || n)
    .find((n) => n.type === 'FunctionDeclaration' && n.id.name === name);
  if (!node) throw new Error(`function ${name} not found in src/app.js`);
  return appSource.slice(...node.range);
}
const extracted = ['buildSceneState', 'pagesForDialogue', 'flatPageItems', 'slicePageForReveal']
  .map(functionSource).join('\n');

const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => null });
const pagesCache = {};
const context = vm.createContext({
  GAME_PACK: ROP1_PACK,
  session: null,
  maps,
  imageDimensions,
  manifest,
  sprites,
  catalogs,
  bitmapFont,
  iconAdvances,
  layoutText,
  resolveInitialBg,
  bgRecordName: (imageId) => `mt/_IMG_M_${String(imageId).padStart(2, '0')}`,
  resolveSceneLayout,
  viewportGeometry,
  overlayForSnapshot,
  dialogueLayout,
  effectImagePlacement,
  planHudForSnapshot,
  ROP1_HUD_DESCRIPTOR,
  invertCountForSnapshot,
  isRoomIdle,
  childItems: (name) => groupChildren(manifest, name)
    .map((image) => ({ url: image.src, format: image.format })),
  groupChildren: (m, name) => groupChildren(manifest, name),
  singleImage: (m, name) => singleImage(manifest, name),
  nativeMenu: menu,
  mg: null,
  minimapController: { isOpen: () => false },
  choiceOwner: null,
  syncChoiceOwner: () => {},
  placedDrawsForScene: () => ({ draws: [], placedAdvances: [] }),
  placedSprites: {},
  cursorForSnapshot: () => null,
  INSPECT: false,
  gameFrame: 0,
  timerRun: {},
  iconItems: null,
  pagesCache,
  pageIndex: 0,
  revealShown: 0,
  getProfileName,
  acquireModelForPopup: () => null,
  popupForSnapshot: () => null,
  portraits: { expressionFor: () => ({ seq: 0, frame: 0 }) },
  portraitPlacement: () => ({ x: 0, y: 301 }),
  dialogueKeyOf: () => 'key',
  flashlightRadiusFor: () => 10,
  timerRemainingMs: () => 0,
  roomFloorForMap: () => null,
  mapTitleText: () => '',
  STANDARD_BORDER,
  STANDARD_FILL_ALPHA,
  console,
});
vm.runInContext(extracted, context);
const buildSceneState = vm.runInContext('buildSceneState', context);

// --------------------------------------------------------- VM driver ----
function driveToChoice({ mapId, trigger, eventId, setup }) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions,
    profile: undefined, characterData, gamePack: ROP1_PACK });
  session.loadMap(mapId);
  session.endEventToIdle();
  if (setup) setup(session);
  const fired = session.dispatchEvent(trigger, eventId);
  let snap = session.snapshot();
  for (let i = 0; i < 5000 && snap.wait !== 'select' && !snap.error
    && snap.wait !== 'gameover'; i++) {
    if (snap.wait === 'dialogue') snap = session.advanceDialogue();
    else if (snap.wait === 'popup') snap = session.dismissPopup();
    else snap = session.tick();
  }
  context.session = session;
  return { session, snap, fired };
}

// -------------------------------------------------------- composition ----
const imageBySrc = new Map();
for (const image of manifest.imageById.values()) {
  if (image?.src) imageBySrc.set(image.src, { width: image.width, height: image.height });
}

function makeRenderer(canvas) {
  const images = new Map();
  const loadImage = async (url) => {
    const meta = imageBySrc.get(url) ?? { width: W, height: 206 };
    const key = `${meta.width}x${meta.height}`;
    let image = images.get(key);
    if (!image) {
      const data = new Uint8ClampedArray(meta.width * meta.height * 4);
      for (let p = 0; p < data.length; p += 4) {
        data[p] = 255;
        data[p + 1] = 0;
        data[p + 2] = 255;
        data[p + 3] = 255;
      }
      image = { width: meta.width, height: meta.height, data };
      images.set(key, image);
    }
    return image;
  };
  const renderer = Object.create(Renderer.prototype);
  renderer.canvas = canvas;
  renderer.rasterCanvas = canvas;
  renderer.ctx = canvas.getContext('2d');
  renderer.font = bitmapFont;
  renderer.presentation = null;
  renderer.cache = new Map();
  renderer.nativeImagePixels = new WeakMap();
  renderer.bgDerived = new Map();
  renderer.generation = 1;
  renderer.current = () => true;
  renderer.derivedBackground = (bg) => bg;
  renderer.invertCountOf = () => 0;
  renderer.loadImage = loadImage;
  return renderer;
}

async function compose(scene) {
  const canvas = new FakeCanvas();
  const renderer = makeRenderer(canvas);
  const prepared = await renderer.prepareScene(scene);
  assert.equal(prepared.status, 'ready');
  const result = renderer.paintComposedScene(prepared.resolved);
  assert.equal(result.status, 'painted');
  return { canvas, renderer };
}

function pixel(canvas, x, y) {
  const p = (y * W + x) * 4;
  return [canvas.data[p], canvas.data[p + 1], canvas.data[p + 2]];
}

function histogram(canvas, box) {
  const counts = new Map();
  for (let y = box.y0; y < box.y0 + box.h; y++) {
    for (let x = box.x0; x < box.x0 + box.w; x++) {
      const key = pixel(canvas, x, y).join(',');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return counts;
}

// Exact RGB565 truncation used by the held-colour fill (Approved ROP1-B161).
function exact565([r, g, b]) {
  return [(r >> 3) << 3, (g >> 2) << 2, (b >> 3) << 3];
}

// DM_FillRectAlphaRGB 0x32b0c integer blend at RGB565 precision.
function dim565([r, g, b], alpha = 200) {
  const inverse = 255 - alpha;
  const [dr, dg, db] = exact565([r, g, b]);
  return [((dr * inverse) >> 11) << 3,
    ((dg * inverse) >> 10) << 2,
    ((db * inverse) >> 11) << 3];
}

function roomBox(mapId) {
  const map = maps.get(mapId);
  const dims = imageDimensions[map.imageId];
  const w = Math.min(dims.w, W);
  const h = Math.min(dims.h, 296);
  return { x0: (W - w) >> 1, y0: 52 + ((296 - h) >> 1), w, h };
}

// The three shipped phase-9 choices reachable on a held (alpha 0) screen:
// map 116 ev0 f2 (47(1,5) black @9, choice @15), map 31 ev10 f24
// (47(3,5) white @8, choice @23), map 109 ev0 f0 (46(1) black @87,
// choice @94).
const HELD_SITES = [
  { name: 'map109-e0-f0', mapId: 109, trigger: 1, eventId: 0,
    setup: (s) => { s.game.clearCount = 1; setSwitchEvent(s.game, 3, 1); },
    color: [0, 0, 0] },
  { name: 'map116-e0-f2', mapId: 116, trigger: 1, eventId: 0, setup: null,
    color: [0, 0, 0] },
  { name: 'map31-e10-f24', mapId: 31, trigger: 1, eventId: 10,
    setup: (s) => setSwitchQuest(s.game, 35, 1), color: [255, 255, 255] },
];

// Stub notebook art: opaque 4x4 blocks so "the notebook still paints over
// the dimmer" is observable without decoding the s/RMNO/s/RCNO banks.
function artImage(r, g, b) {
  const data = new Uint8ClampedArray(4 * 4 * 4);
  for (let p = 0; p < data.length; p += 4) {
    data[p] = r;
    data[p + 1] = g;
    data[p + 2] = b;
    data[p + 3] = 255;
  }
  return { width: 4, height: 4, data };
}
const noteArt = artImage(0, 0, 255);
const NOTEBOOK_ASSETS = {
  noteImages: [noteArt],
  noteParts: Array.from({ length: 81 }, () => ({ image: 0, x: 0, y: 0 })),
  rmni: Array(10).fill(artImage(255, 0, 0)),
  rmgm: Array(7).fill(artImage(0, 255, 0)),
  rmnt: Array(6).fill(artImage(255, 255, 0)),
  rpt1: Array(10).fill(artImage(0, 255, 255)),
};

for (const site of HELD_SITES) {
  test(`ROP1-B228 ${site.name}: held event screen survives the choice notebook underlay`, async () => {
    const { session, snap } = driveToChoice(site);
    assert.equal(snap.wait, 'select', `${site.name} reaches the shipped choice`);
    assert.equal(snap.alpha, 0, 'the event holds the screen at _screenAlpha == 0');
    assert.deepEqual(Object.values(snap.screenColor), site.color);

    // The scene itself (notebook closed, EventMgr_drawMap 0x37884 owner) is
    // untouched: the held colour already replaces the room and outer HUD.
    const closedScene = buildSceneState(snap, { nativeEventMap: true });
    assert.equal(closedScene.map, null);
    assert.equal(closedScene.hud.outer, false);
    assert.deepEqual([...closedScene.overlay.nativeRgb565], site.color);

    menu.open(1, { choiceRef: true });
    try {
      const scene = buildSceneState(snap);
      // At the base the notebook branch forces alpha -1: the map is built
      // and the held colour is dropped. The improved underlay is the
      // EventMgr_drawMap alpha-0 path: held colour only, no room, no outer.
      assert.equal(scene.map, null);
      assert.equal(scene.hud, null);
      assert.equal(scene.overlay.storedAlpha, 0);
      assert.deepEqual([...scene.overlay.nativeRgb565], site.color);

      const { canvas, renderer } = await compose(scene);
      // Held colour only: the whole frame is one flat RGB565 colour, so no
      // room pixel (objects/cursor/flashlight/outer HUD) is visible.
      const box = roomBox(site.mapId);
      const held = histogram(canvas, { x0: 0, y0: 0, w: W, h: H });
      assert.equal(held.size, 1, `${site.name}: underlay must be flat`);
      const heldColour = [...held.keys()][0].split(',').map(Number);
      assert.deepEqual(heldColour, exact565(site.color));

      // GMenuFrame_drawMap 0x3b054..0x3b068 then black alpha 200, and
      // GMenuFrame_Render 0x3b49c paints the notebook after it.
      const plan = describeNativeMenuDraw(menu.snapshot(), snap, catalogs);
      const dimmer = plan.draws.find((draw) => draw.op === 'dimmer');
      const notebook = plan.draws.find((draw) => draw.op === 'notebook');
      assert.equal(Math.round(dimmer.alpha * 255), 200);
      assert.deepEqual([notebook.x, notebook.y, notebook.parts], [82, 166, 81]);
      paintNativeMenu(renderer, plan, NOTEBOOK_ASSETS, {}, { nativeAlpha: true });

      const expected = dim565(site.color);
      for (const [x, y] of [[220, 200], [box.x0 + 2, box.y0 + 2],
        [box.x0 + box.w - 3, box.y0 + box.h - 3], [120, 330]]) {
        assert.deepEqual(pixel(canvas, x, y), expected,
          `${site.name}: no room pixel at ${x},${y}`);
      }
      // Notebook art is drawn unchanged at its native origin over the dimmer.
      assert.deepEqual(pixel(canvas, 82, 166), [0, 0, 255]);
    } finally {
      menu.close(false);
    }
  });
}

test('ROP1-B228 controls: idle and fully visible choice notebooks are unchanged', async () => {
  // Idle room notebook: openNativeMenu(0) is not a choice reference, so the
  // base menu underlay (alpha -1, room + outer HUD) still applies.
  const idleSession = new GameSession({ mapsJson, spritesJson, imageDimensions,
    profile: undefined, characterData, gamePack: ROP1_PACK });
  idleSession.loadMap(50);
  idleSession.endEventToIdle();
  const idleSnap = idleSession.snapshot();
  context.session = idleSession;
  assert.equal(idleSnap.alpha, -1);
  menu.open(0);
  let idleScene;
  try {
    idleScene = buildSceneState(idleSnap);
  } finally {
    menu.close(false);
  }
  assert.ok(idleScene.map);
  assert.equal(idleScene.hud.outer, true);
  assert.equal(idleScene.overlay, null);

  // A shipped choice shown on a fully visible screen (map 112 ev0 f0,
  // alpha 255): the base forced alpha -1; keeping 255 must not change a
  // single composed pixel because overlayForSnapshot 255 is already null.
  const visible = driveToChoice({ mapId: 112, trigger: 1, eventId: 0, setup: null });
  assert.equal(visible.snap.wait, 'select');
  assert.equal(visible.snap.alpha, 255);
  menu.open(1, { choiceRef: true });
  let visibleScene, baseEquivalentScene;
  try {
    visibleScene = buildSceneState(visible.snap);
    baseEquivalentScene = buildSceneState({ ...visible.snap, alpha: -1 });
  } finally {
    menu.close(false);
  }
  assert.ok(visibleScene.map);
  assert.equal(visibleScene.hud.outer, true);
  assert.equal(visibleScene.overlay, null);
  const visibleCanvas = (await compose(visibleScene)).canvas;
  const baseCanvas = (await compose(baseEquivalentScene)).canvas;
  assert.deepEqual(Buffer.from(visibleCanvas.data), Buffer.from(baseCanvas.data));

  // A held mid-fade screen (1..254) keeps the colour overlay over the room
  // before the notebook dimmer, as EventMgr_drawAlpha 0x35844 does.
  menu.open(1, { choiceRef: true });
  let midFadeScene;
  try {
    midFadeScene = buildSceneState({ ...visible.snap, alpha: 128,
      screenColor: { r: 255, g: 0, b: 0 } });
  } finally {
    menu.close(false);
  }
  assert.ok(midFadeScene.map);
  assert.equal(midFadeScene.hud.outer, true);
  assert.equal(midFadeScene.overlay.storedAlpha, 128);
  assert.deepEqual([...midFadeScene.overlay.nativeRgb565], [255, 0, 0]);
});
