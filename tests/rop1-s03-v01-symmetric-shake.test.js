/**
 * Approved ROP1-B99 (S03-V01, round 9): symmetric Pack-1 screen-shake X jitter.
 *
 * Native evidence in libroomofprey1.arm32:
 * - Map_SetEffShake 0x4f560: sets camera state 4 (0x4f584..0x4f588), calls
 *   SM_Vibrator(500) (0x4f58c..0x4f590), stores count at [camera,#0x47] and 1
 *   at [camera,#0x4b] (0x4f5a4..0x4f5a8); skipped when _bSkipEvent != 0.
 * - procCamera 0x50cd4 state 4 (0x50ee4..0x50f58) & active-skip branch
 *   (0x51078..0x5108c -> 0x50f04):
 *     0x50f04: mov r1, #0; 0x50f08: mvn r0, #4 (-5); 0x50f0c: bl UM_Rand 0x5e4f8
 *     0x50f14: strb r0, [camera,#0x42] (shakeX)
 *     0x50f18: mov r1, #5; 0x50f1c: mvn r0, #4 (-5); 0x50f24: bl UM_Rand 0x5e4f8
 *     0x50f28: strb r0, [camera,#0x43] (shakeY)
 *     0x50f30..0x50f54: decrements [camera,#0x47] and, when pre-decrement value
 *     was 0, clears [camera,#0x42] and [camera,#0x43] before paint.
 * - drawMap 0x4f71c (0x4f7b4..0x4f808, 0x50278, 0x4fe58..0x4fe98, 0x503c8):
 *   already implements symmetric positive-shakeX clipping and left-edge black
 *   bar fill (cmp shakeX,#0; ble 0x5032c; subs cameraX,shakeX; bmi 0x503c8),
 *   confirming [-5,0] at 0x50f04 was an asymmetric typo for [-5,5].
 *
 * Approved ROP1-B99 replaces Pack-1 shakeX's [-5,0] range with [-5,5] in both
 * progressShake and tickSkipping while keeping packs 2-6 unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { isRoomIdle, resolveSceneLayout } from '../src/game/player-actions.js';
import { loadManifest, groupChildren, singleImage } from '../src/resources/assets.js';
import { loadMaps, resolveInitialBg, INITIAL_BG_RESOLUTION } from '../src/resources/maps.js';
import { loadSprites, directionParts, safeDirectionParts } from '../src/resources/sprites.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { invertCountForSnapshot } from '../src/render/background.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { ROP1_HUD_DESCRIPTOR, planHudForSnapshot } from '../src/render/native-hud.js';
import { Renderer, flashlightRadiusFor } from '../src/render/renderer.js';
import {
  STANDARD_BORDER,
  STANDARD_FILL_ALPHA,
  dialogueLayout,
  effectImagePlacement,
  overlayForSnapshot,
  portraitPlacement,
} from '../src/render/scene.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { loadFunctions } from './helpers/host-input-source.js';

function readZipEntry(zipBytes, entryName) {
  let eocd = -1;
  for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65558); i--) {
    if (zipBytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD present');
  const cdCount = zipBytes.readUInt16LE(eocd + 10);
  let ptr = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i++) {
    assert.equal(zipBytes.readUInt32LE(ptr), 0x02014b50);
    const method = zipBytes.readUInt16LE(ptr + 10);
    const compSize = zipBytes.readUInt32LE(ptr + 20);
    const nameLen = zipBytes.readUInt16LE(ptr + 28);
    const extraLen = zipBytes.readUInt16LE(ptr + 30);
    const commentLen = zipBytes.readUInt16LE(ptr + 32);
    const localOffset = zipBytes.readUInt32LE(ptr + 42);
    const name = zipBytes.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      assert.equal(zipBytes.readUInt32LE(localOffset), 0x04034b50);
      const localNameLen = zipBytes.readUInt16LE(localOffset + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) return Buffer.from(raw);
      if (method === 8) return inflateRawSync(raw);
      throw new Error(`Unsupported ZIP method ${method}`);
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing ZIP entry ${entryName}`);
}

function createElfWordReader(elf) {
  assert.equal(elf.readUInt32LE(0), 0x464c457f, 'ELF magic');
  const phoff = elf.readUInt32LE(28);
  const phentsize = elf.readUInt16LE(42);
  const phnum = elf.readUInt16LE(44);
  const segments = [];
  for (let i = 0; i < phnum; i++) {
    const base = phoff + i * phentsize;
    if (elf.readUInt32LE(base) === 1) {
      segments.push({
        offset: elf.readUInt32LE(base + 4),
        vaddr: elf.readUInt32LE(base + 8),
        filesz: elf.readUInt32LE(base + 16),
      });
    }
  }
  return (va) => {
    for (const seg of segments) {
      if (va >= seg.vaddr && va + 4 <= seg.vaddr + seg.filesz) {
        return elf.readUInt32LE(seg.offset + (va - seg.vaddr));
      }
    }
    throw new Error(`Unmapped VA 0x${va.toString(16)}`);
  };
}

function createSoftwareFramebuffer(width = 240, height = 400) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const parseRgb = (style) => {
    if (style === '#000' || style === '#000000') return [0, 0, 0];
    if (style === '#fff' || style === '#ffffff') return [255, 255, 255];
    const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(String(style));
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
  };
  let clip = { x0: 0, y0: 0, x1: width, y1: height };
  let pendingRect = null;
  const stack = [];
  const ctx = {
    canvas: null,
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    globalAlpha: 1,
    imageSmoothingEnabled: false,
    save() {
      stack.push({ clip: { ...clip }, fillStyle: this.fillStyle, globalAlpha: this.globalAlpha });
    },
    restore() {
      const prev = stack.pop();
      if (prev) {
        clip = prev.clip;
        this.fillStyle = prev.fillStyle;
        this.globalAlpha = prev.globalAlpha;
      }
    },
    beginPath() { pendingRect = null; },
    rect(x, y, w, h) { pendingRect = { x0: x, y0: y, x1: x + w, y1: y + h }; },
    clip() {
      if (!pendingRect) return;
      clip = {
        x0: Math.max(clip.x0, pendingRect.x0),
        y0: Math.max(clip.y0, pendingRect.y0),
        x1: Math.min(clip.x1, pendingRect.x1),
        y1: Math.min(clip.y1, pendingRect.y1),
      };
    },
    fillRect(x, y, w, h) {
      const [r, g, b] = parseRgb(this.fillStyle);
      const x0 = Math.max(clip.x0, Math.round(x));
      const y0 = Math.max(clip.y0, Math.round(y));
      const x1 = Math.min(clip.x1, Math.round(x + w));
      const y1 = Math.min(clip.y1, Math.round(y + h));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const at = (py * width + px) * 4;
          pixels[at] = r;
          pixels[at + 1] = g;
          pixels[at + 2] = b;
          pixels[at + 3] = 255;
        }
      }
    },
    strokeRect() {},
    drawImage(img, dx, dy, dw = img.width, dh = img.height) {
      if (!img?.rgba) return;
      const ox = Math.round(dx);
      const oy = Math.round(dy);
      const x0 = Math.max(clip.x0, ox);
      const y0 = Math.max(clip.y0, oy);
      const x1 = Math.min(clip.x1, ox + Math.min(dw, img.width));
      const y1 = Math.min(clip.y1, oy + Math.min(dh, img.height));
      for (let py = y0; py < y1; py++) {
        const sy = py - oy;
        for (let px = x0; px < x1; px++) {
          const sx = px - ox;
          const si = (sy * img.width + sx) * 4;
          if (img.rgba[si + 3] === 0) continue;
          const di = (py * width + px) * 4;
          pixels[di] = img.rgba[si];
          pixels[di + 1] = img.rgba[si + 1];
          pixels[di + 2] = img.rgba[si + 2];
          pixels[di + 3] = 255;
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) {
        const srcRow = (y + row) * width * 4 + x * 4;
        data.set(pixels.subarray(srcRow, srcRow + w * 4), row * w * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) {
        const dstRow = (y + row) * width * 4 + x * 4;
        pixels.set(
          image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          dstRow,
        );
      }
    },
  };
  const canvas = { width, height, getContext: () => ctx };
  ctx.canvas = canvas;
  return {
    canvas,
    ctx,
    pixel(x, y) {
      const at = (y * width + x) * 4;
      return [pixels[at], pixels[at + 1], pixels[at + 2], pixels[at + 3]];
    },
  };
}

function makeProductionRoomHost() {
  const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
  const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
  const manifestJson = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
  const catalogsJson = JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8'));
  const linkedTextJson = JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', import.meta.url), 'utf8'));

  const manifest = loadManifest(manifestJson);
  const maps = loadMaps(mapsJson);
  const sprites = loadSprites(spritesJson);
  const catalogs = loadCatalogs(catalogsJson);

  const imageDimensions = {};
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get(record.imageIds[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (imageDimensions[initialId] === undefined && imageDimensions[rule.raw] !== undefined) {
      imageDimensions[initialId] = { ...imageDimensions[rule.raw] };
    }
  }

  const rng = createPack1NativeRandom();
  const session = new GameSession({
    mapsJson,
    spritesJson,
    catalogsJson,
    linkedTextJson,
    imageDimensions,
    gamePack: ROP1_PACK,
    nativeRandom: rng,
  });

  const c = vm.createContext({
    GAME_PACK: ROP1_PACK,
    INSPECT: false,
    ROP1_HUD_DESCRIPTOR,
    STANDARD_BORDER,
    STANDARD_FILL_ALPHA,
    session,
    maps,
    sprites,
    manifest,
    catalogs,
    imageDimensions,
    iconItems: [],
    gameFrame: 0,
    pageIndex: 0,
    revealShown: 0,
    choiceOwner: null,
    mg: null,
    pagesCache: { textbox: null, nativeTextboxRetired: false, nativeRawOffset: 0, nativePagePending: false },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    timerRun: { running: false, remainingMs: 0, expiredWhilePaused: false },
    resolveInitialBg,
    resolveSceneLayout,
    viewportGeometry,
    dialogueLayout,
    planHudForSnapshot,
    groupChildren,
    singleImage,
    directionParts,
    safeDirectionParts,
    effectImagePlacement,
    portraitPlacement,
    describeCursor,
    flashlightRadiusFor,
    isRoomIdle,
    invertCountForSnapshot,
    overlayForSnapshot,
    syncChoiceOwner: () => null,
    acquireModelForPopup: () => null,
    popupForSnapshot: () => null,
    timerRemainingMs: () => 0,
    getProfileName: () => null,
    roomFloorForMap: () => null,
    mapTitleText: () => '',
  });
  loadFunctions(c, [
    'normalizePlacedFrame',
    'createPlacedSpriteTracker',
    'childItems',
    'bgRecordName',
    'mapSpriteDraws',
    'cursorForSnapshot',
    'placedDrawsForScene',
    'buildSceneState',
  ]);
  c.placedSprites = c.createPlacedSpriteTracker();

  const fb = createSoftwareFramebuffer(240, 400);
  const renderer = new Renderer(fb.canvas);
  const dimsByUrl = new Map(
    manifestJson.images.map((img) => [
      manifest.imageById.get(img.id).src,
      { w: img.width, h: img.height },
    ]),
  );
  const bgUrlRoom0 = manifest.imageById.get(manifest.recordByName.get('mt/_IMG_M_00').imageIds[0]).src;
  const cachedImages = new Map();
  renderer.loadImage = async (url) => {
    if (cachedImages.has(url)) return cachedImages.get(url);
    const dims = dimsByUrl.get(url);
    assert.ok(dims, `known manifest asset ${url}`);
    const rgba = new Uint8ClampedArray(dims.w * dims.h * 4);
    // Paint the Room 0 background solid opaque white and sprites/UI transparent
    // so state-4 shake origin shifts and black edge-strip fills are unambiguous.
    const fill = url === bgUrlRoom0 ? [255, 255, 255, 255] : [0, 0, 0, 0];
    for (let i = 0; i < rgba.length; i += 4) rgba.set(fill, i);
    const img = {
      width: dims.w,
      height: dims.h,
      rgba,
      getContext: () => ({ getImageData: () => ({ width: dims.w, height: dims.h, data: rgba }) }),
    };
    cachedImages.set(url, img);
    return img;
  };

  return { session, rng, c, renderer, fb };
}

function driveUntilIdle(session, limit = 50000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.status !== 'waiting') return snap;
    if (steps++ > limit) {
      throw new Error(`driveUntilIdle stalled at wait=${snap.wait} map=${snap.mapId}`);
    }
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else if (snap.wait === 'animation') {
      const sp = snap.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else {
      session.tick();
    }
  }
}

test('ROP1-B99 (S03-V01): ELF pins original procCamera [-5,0]/[-5,5] typo and drawMap positive-X branch', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const word = createElfWordReader(guest);

  // procCamera 0x50f04..0x50f28: UM_Rand(-5, 0) for +0x42, UM_Rand(-5, 5) for +0x43.
  assert.equal(word(0x50f04), 0xe3a01000, '0x50f04: mov r1, #0 (APK upper bound 0)');
  assert.equal(word(0x50f08), 0xe3e00004, '0x50f08: mvn r0, #4 (-5)');
  assert.equal(0x50f0c + 8 + ((word(0x50f0c) << 8) >> 8) * 4, 0x5e4f8, '0x50f0c: bl UM_Rand');
  assert.equal(word(0x50f14), 0xe5c60042, '0x50f14: strb r0, [r6, #0x42]');
  assert.equal(word(0x50f18), 0xe3a01005, '0x50f18: mov r1, #5');
  assert.equal(word(0x50f1c), 0xe3e00004, '0x50f1c: mvn r0, #4 (-5)');
  assert.equal(0x50f24 + 8 + ((word(0x50f24) << 8) >> 8) * 4, 0x5e4f8, '0x50f24: bl UM_Rand');
  assert.equal(word(0x50f28), 0xe5c50043, '0x50f28: strb r0, [r5, #0x43]');

  // Active skip at 0x51078 zeroes counter (+0x47) and branches to 0x50f04.
  assert.equal(word(0x51088), 0xe5c63047, '0x51088: strb r3, [r6, #0x47]');
  assert.equal(0x5108c + 8 + ((word(0x5108c) << 8) >> 8) * 4, 0x50f04, '0x5108c: b 0x50f04');

  // drawMap state 4 (0x4fe74..0x4fe84) checks shakeX > 0 and fills left strip at 0x503c8.
  assert.equal(word(0x4fe74), 0xe3530000, '0x4fe74: cmp r3, #0');
  assert.equal(0x4fe84 + 8 + ((word(0x4fe84) << 8) >> 8) * 4, 0x503c8, '0x4fe84: bmi 0x503c8');
});

test('ROP1-B99 (S03-V01): shipped Room 0 door inspection drives symmetric [-5,5] shake through host and renderer', async () => {
  const { session, rng, c, renderer, fb } = makeProductionRoomHost();
  const witness = createPack1NativeRandom();

  session.startNewGame();
  const idle0 = driveUntilIdle(session);
  assert.equal(idle0.mapId, 0);
  assert.equal(rng.snapshot().draws, 0);

  // Inspect the locked Room 0 door (event 2 -> function 10, containing 49(3) then 49(5)).
  assert.equal(session.inspect(2), true);

  const activeOffsets = [];
  const terminalOffsets = [];
  let positiveSceneChecked = false;

  for (let guard = 0; guard < 500; guard++) {
    const pre = session.snapshot();
    if (pre.status !== 'waiting') break;
    if (pre.wait === 'dialogue') {
      session.advanceDialogue();
    } else if (pre.wait === 'popup') {
      session.dismissPopup();
    } else if (pre.wait === 'shake' && pre.shake.settle) {
      session.tick();
      assert.equal(session.snapshot().shake, null);
      session.didRender();
    } else if (pre.wait === 'shake') {
      const expected = [witness.range(-5, 5), witness.range(-5, 5)];
      session.tick();
      const snap = session.snapshot();
      assert.equal(snap.wait, 'shake');
      if (snap.shake.callsLeft === 0) {
        assert.deepEqual([snap.shake.dx, snap.shake.dy], [0, 0]);
        terminalOffsets.push([snap.shake.dx, snap.shake.dy]);
      } else {
        assert.deepEqual([snap.shake.dx, snap.shake.dy], expected);
        activeOffsets.push([snap.shake.dx, snap.shake.dy]);

        if (snap.shake.dx > 0 && !positiveSceneChecked) {
          const unshaken = c.buildSceneState({ ...snap, shake: { ...snap.shake, dx: 0, dy: 0 } });
          const baseResolved = await renderer.resolveSceneAssets(unshaken);

          const shakenScene = c.buildSceneState(snap);
          // Approved ROP1-B325 (S04-01): the pack-1 builder now carries the uncovered-columns flag.
          assert.deepEqual({ ...shakenScene.map.nativeShake }, { dx: snap.shake.dx, dy: snap.shake.dy, approvedB325: true });
          const rendered = await renderer.render(shakenScene);
          assert.equal(rendered.status, 'painted');
          assert.equal(rendered.geometry.originX, baseResolved.geometry.originX + snap.shake.dx);
          assert.equal(rendered.geometry.originY, baseResolved.geometry.originY + snap.shake.dy);

          // Room 0 (240x206, camera.x = 0): cameraX - dx < 0 fills left strip [0, dx) black (drawMap 0x503c8)
          // while background shifts rightward starting at x = dx.
          const midY = baseResolved.geometry.originY + 100;
          for (let x = 0; x < snap.shake.dx; x++) {
            assert.deepEqual(fb.pixel(x, midY), [0, 0, 0, 255], `left black strip at x=${x}`);
          }
          assert.deepEqual(fb.pixel(snap.shake.dx, midY), [255, 255, 255, 255], 'shifted background starts at x=dx');
          positiveSceneChecked = true;
        }
      }
      session.didRender();
    } else {
      session.tick();
      session.didRender();
    }
  }

  // Function 10 runs 49(3) (3 active + 1 terminal) and 49(5) (5 active + 1 terminal).
  assert.deepEqual(activeOffsets, [
    [-1, 2], [0, 5], [-5, 4],
    [-5, 1], [-3, 3], [-1, -1], [-1, -4], [2, -1],
  ]);
  assert.equal(terminalOffsets.length, 2);
  assert.ok(activeOffsets.some(([dx]) => dx > 0), 'Pack-1 shake produces positive rightward dx');
  assert.ok(activeOffsets.some(([dx]) => dx < 0), 'Pack-1 shake produces negative leftward dx');
  assert.equal(positiveSceneChecked, true, 'host buildSceneState + Renderer.render exercised on dx > 0');
  assert.deepEqual(rng.snapshot(), witness.snapshot());
});

test('ROP1-B99 (S03-V01): Pack-1 active skip draws [-5,5] pairs and Packs 2-6 keep their LCG [-5,0] dx', () => {
  const ranges = [];
  const baseRng = createPack1NativeRandom();
  const recordingRng = Object.freeze({
    next: () => baseRng.next(),
    range(lo, hi) {
      ranges.push([lo, hi]);
      return baseRng.range(lo, hi);
    },
    snapshot: () => baseRng.snapshot(),
    clone: () => baseRng.clone(),
  });

  const makeShakeSession = (gamePack, nativeRandom = recordingRng) => {
    const map = {
      id: 900,
      imageId: 0,
      doors: [],
      sprites: [],
      zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '31020e01' }] },
      strings: { entries: [] },
    };
    const s = new GameSession({
      mapsJson: { maps: [map] },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack,
      nativeRandom,
    });
    s.loadMap(900);
    return s;
  };

  // Pack 1: 1 normal shake tick + active skip -> all four range() calls use [-5, 5].
  const p1 = makeShakeSession(ROP1_PACK);
  p1.tick();
  assert.deepEqual(ranges, [[-5, 5], [-5, 5]]);
  p1.setSkipEvent(true);
  p1.tick();
  assert.equal(p1.snapshot().shake, null);
  assert.deepEqual(ranges, [[-5, 5], [-5, 5], [-5, 5], [-5, 5]]);

  // Packs 2..6: LCG shake.dx stays -5 + (seed % 6) in [-5, 0], nativeRandom untouched.
  const drawsBefore = baseRng.snapshot().draws;
  for (const id of [2, 3, 4, 5, 6]) {
    const other = makeShakeSession({ ...ROP1_PACK, id });
    let seed = ((2 * 2654435761 + 1) >>> 0);
    for (let i = 0; i < 3; i++) {
      seed = ((seed * 1664525 + 1013904223) >>> 0);
      other.tick();
      assert.deepEqual(
        [other.game.shake.dx, other.game.shake.dy],
        [-5 + (seed % 6), -5 + ((seed >>> 3) % 11)],
      );
    }
    assert.equal(baseRng.snapshot().draws, drawsBefore);
  }
});
