/**
 * Approved ROP1-B240 (S06-V01, round 22): Pack 1 does not paint the
 * bottom-left '*MAP' soft-key label while the current map has no minimap
 * floor.
 *
 * Native reference (libroomofprey1.arm32):
 * - GameFrame_drawGameLBack 0x3cbd8 paints p/_IMG_G_UI child 1 through
 *   MI_DrawImage (0x3ccd8) at (2,398) anchor 0xc unconditionally; it reads
 *   only _lcdG/_imgGameUi/_imgTouchUI, never the map id or _loadFloor.
 * - loadMiniMap 0x5bd34..0x5bd7c takes the getFloor path only for
 *   mapId < FLOOR_IDX[0] (0x6e460 = 34); for 34..99 it runs
 *   loadRoomFloor(0) and then `mvn r2,#0; strb r2,[_loadFloor]`
 *   (0x8bd75), so _loadFloor = -1.
 * - MiniMap_OnMsgMiniMap 0x56504..0x56564 compares _loadFloor with -1
 *   (`cmn r3,#1; beq`) and returns without MainFrame_ElementAt: the '*'
 *   key and the touch zone x0..40, y380..400 send key 42 (GameFrame_
 *   checkTouchPoint 0x3c700 -> nBASE_KeyPressed) but nothing opens.
 *
 * The APK therefore paints a control that does nothing on maps >= 34.
 * Owner decision 2026-11-13 (Approved ROP1-B240): hide the label there.
 * The bare soft-key strip background is what remains; maps 0..33 keep the
 * native label and the '*' key/touch stay without effect on >= 34 (no
 * notice, no other action). Packs 2-6 are untouched.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { Renderer } from '../src/render/renderer.js';
import {
  HUD_CHILD_DIMS,
  HUD_TOUCH_DIMS,
  hitTestHudBottom,
  planHudForSnapshot,
} from '../src/render/native-hud.js';
import { buildMinimapModel, minimapAddress } from '../src/game/minimap.js';
import { loadManifest } from '../src/resources/assets.js';
import { loadMaps } from '../src/resources/maps.js';
import { loadSprites } from '../src/resources/sprites.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const env = createSoftwareCanvas(process.cwd());
after(() => env.restore());

// p/_IMG_G_UI child 1 is the 36x9 '*MAP' raster: (2,398) anchor 0xc puts
// its top-left at (2,389).
const LABEL = { child: 1, x: 2, y: 389, w: 36, h: 9 };
const LABEL_PROBE = [10, 392];
// Same backing row, right of the label box but still inside the left
// rounded backing (x0..56 at y390..399): the bare strip background.
const STRIP_PROBE = [45, 392];
const RED = [255, 0, 0, 255];

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifestJson = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const imageDimensions = {};
for (const record of manifestJson.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifestJson.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}

const art = (() => {
  const ui = HUD_CHILD_DIMS.map((dims, index) => {
    const canvas = env.createCanvas(dims.w, dims.h);
    if (index === LABEL.child) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = `rgb(${RED[0]},${RED[1]},${RED[2]})`;
      ctx.fillRect(0, 0, dims.w, dims.h);
    }
    return canvas;
  });
  const touch = env.createCanvas(HUD_TOUCH_DIMS.w, HUD_TOUCH_DIMS.h);
  const background = env.createCanvas(100, 100);
  background.getContext('2d').fillStyle = 'rgb(0,0,0)';
  background.getContext('2d').fillRect(0, 0, 100, 100);
  return { ui, touch, background };
})();

function scene(mapId) {
  return {
    screen: 'scene',
    map: {
      background: { url: 'bg', format: 'png' }, mapW: 100, mapH: 100,
      camera: { x: 0, y: 0 }, sprites: [], markers: [], cursor: null, mapId,
    },
    overlay: null, effectSprite: null, effectImage: null, closeup: null,
    face: null, frame: null, name: null, text: null, popup: null, icons: null,
    hud: {
      outer: true, bottom: 'full', textRight: null, mapId,
      ui: [0, 1, 2, 3, 4, 5].map((index) => ({ url: `ui${index}`, format: 'png' })),
      touch: { url: 'touch', format: 'png' },
    },
  };
}

/** Real Renderer.render -> paintHudFullBottom with the scene's hud.mapId. */
async function renderRoomIdle(mapId) {
  const canvas = env.createCanvas(240, 400);
  const renderer = new Renderer(canvas);
  renderer.loadImage = async (url) => {
    if (url === 'bg') return art.background;
    if (url === 'touch') return art.touch;
    return art.ui[Number(url.slice(2))];
  };
  const anchored = [];
  const draw = renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored = (source, x, y, anchor, ...rest) => {
    anchored.push({ source, x, y, anchor });
    return draw(source, x, y, anchor, ...rest);
  };
  const result = await renderer.render(scene(mapId));
  assert.equal(result.status, 'painted', `map ${mapId} painted`);
  const ctx = canvas.getContext('2d');
  const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
  return {
    canvas,
    rgba: ctx.getImageData(0, 0, 240, 400).data,
    pixel,
    labelDrawn: anchored.some((entry) => entry.source === art.ui[LABEL.child]
      && entry.x === 2 && entry.y === 398 && entry.anchor === 0x0c),
  };
}

function labelBoxPixels(shot) {
  const pixels = [];
  for (let y = LABEL.y; y < LABEL.y + LABEL.h; y += 1) {
    for (let x = LABEL.x; x < LABEL.x + LABEL.w; x += 1) pixels.push(shot.pixel(x, y));
  }
  return pixels;
}

test('map 34 and map 50 paint the bare soft-key strip, not the *MAP label', async () => {
  for (const mapId of [34, 50]) {
    assert.equal(minimapAddress(mapId), null, `map ${mapId} has no minimap floor`);
    const shot = await renderRoomIdle(mapId);
    assert.equal(shot.labelDrawn, false, `map ${mapId} does not draw child 1`);
    const strip = shot.pixel(...STRIP_PROBE);
    const box = labelBoxPixels(shot);
    assert.equal(box.length, LABEL.w * LABEL.h);
    for (const [index, pixel] of box.entries()) {
      assert.deepEqual(pixel, strip, `map ${mapId} label pixel ${index} is the strip background`);
    }
    assert.notDeepEqual(strip, RED);
    // The rest of the full bottom HUD is still painted: the left, center
    // and right backings and the five center touch-strip clips.
    assert.notDeepEqual(shot.pixel(120, 395), [255, 0, 0, 255]);
    assert.notDeepEqual(shot.pixel(220, 395), [255, 0, 0, 255]);
  }
});

test('map 0 and map 33 keep the native *MAP label, unchanged', async () => {
  const zero = await renderRoomIdle(0);
  const thirtyThree = await renderRoomIdle(33);
  for (const [mapId, shot] of [[0, zero], [33, thirtyThree]]) {
    assert.notEqual(minimapAddress(mapId), null, `map ${mapId} has a minimap floor`);
    assert.equal(shot.labelDrawn, true, `map ${mapId} draws child 1`);
    assert.deepEqual(shot.pixel(...LABEL_PROBE), RED, `map ${mapId} label pixel`);
    for (const pixel of labelBoxPixels(shot)) assert.deepEqual(pixel, RED);
  }
  assert.deepEqual(zero.rgba, thirtyThree.rgba, 'maps 0 and 33 are pixel-identical');
});

test('only the label box differs between a minimap floor and the basement', async () => {
  const above = await renderRoomIdle(33);
  const basement = await renderRoomIdle(34);
  for (let y = 0; y < 400; y += 1) {
    for (let x = 0; x < 240; x += 1) {
      const inLabel = x >= LABEL.x && x < LABEL.x + LABEL.w && y >= LABEL.y && y < LABEL.y + LABEL.h;
      if (inLabel) continue;
      const offset = (y * 240 + x) * 4;
      assert.deepEqual(
        Array.from(basement.rgba.slice(offset, offset + 4)),
        Array.from(above.rgba.slice(offset, offset + 4)),
        `pixel ${x},${y} outside the label box is unchanged`,
      );
    }
  }
});

test('entering map 34 from map 31 and returning to a floor toggles the label', async () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  const driveIdle = (want) => {
    for (let steps = 0; steps < 60000; steps += 1) {
      const snap = session.snapshot();
      if (snap.error) throw new Error(`map ${want} halted: ${snap.error.message}`);
      if (isRoomIdle(snap) && snap.mapId === want) return snap;
      if (snap.wait === 'dialogue') session.advanceDialogue();
      else if (snap.wait === 'popup') session.dismissPopup();
      else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
      else session.tick();
    }
    throw new Error(`map ${want} drive budget`);
  };
  driveIdle(0);
  session.loadMap(31);
  const at31 = driveIdle(31);
  assert.notEqual(minimapAddress(at31.mapId), null);
  assert.equal((await renderRoomIdle(at31.mapId)).labelDrawn, true);

  session.loadMap(34);
  const at34 = driveIdle(34);
  assert.equal(minimapAddress(at34.mapId), null);
  assert.equal((await renderRoomIdle(at34.mapId)).labelDrawn, false);

  session.loadMap(33);
  const back = driveIdle(33);
  assert.notEqual(minimapAddress(back.mapId), null);
  assert.equal((await renderRoomIdle(back.mapId)).labelDrawn, true);
});

test('* and the (20,390) tap keep their native mapping and stay without effect', async () => {
  // GameFrame_checkTouchPoint 0x3c700 still emits key 42 in the zone; the
  // gate is minimap availability, not input removal (Approved ROP1-B240).
  assert.deepEqual(hitTestHudBottom(20, 390), { key: '*', action: 'minimap' });
  assert.deepEqual(hitTestHudBottom(20, 390, undefined, { packId: 2 }), { key: '*', action: 'minimap' });
  // Room idle keeps the full bottom HUD owner (only the label child is
  // skipped); MiniMap_OnMsgMiniMap 0x56504 has no content for maps >= 34.
  assert.deepEqual(
    planHudForSnapshot({ error: null, wait: null, queue: [], mapId: 34, alpha: -1 }),
    { outer: true, bottom: 'full', textRight: null },
  );
  const maps = loadMaps(mapsJson);
  const sprites = loadSprites(spritesJson);
  const manifest = loadManifest(manifestJson, { base: 'http://127.0.0.1/' });
  const model = buildMinimapModel({
    mapId: 34, mapsById: maps, minimapBytes: [], spriteDefinitions: sprites, manifest,
  });
  assert.equal(model.available, false);
  assert.equal(model.floor, -1);
});
