/**
 * Approved ROP1-B115 (S03-01, round 10): five shipped Map 4 opcode-31
 * reposition commands address animated object 6 instead of unused door 6.
 *
 * Native evidence in libroomofprey1.arm32 and assets/data.vfs.mp3:
 * - EventMgr_setObjScript 0x384ac (opcode 31 at 0x3855c..0x385b0):
 *     0x38560: mov r2, #6 (reads 6 operand bytes: kind, index, x_lo, x_hi, y_lo, y_hi)
 *     0x3859c: ldrb r1, [r4, #1] (index)
 *     0x385a0: ldrb r0, [r4]     (kind)
 *     0x385a4: asr r2, r2, #16   (sign-extended x)
 *     0x385a8: asr r3, r3, #16   (sign-extended y)
 *     0x385b0: b 0x5a6b0         (tail branch to Objects_moveXY)
 * - Objects_moveXY 0x5a6b0:
 *     0x5a6d4 -> 0x5a760..0x5a77c (kind=4): stride 0x28 (40), GOT+0x1ec -> _cEvtObj
 *       (0x8f9ac), writing door 6 at 0x8fa9c.
 *     0x5a6d8 -> 0x5a780..0x5a79c (kind=5): stride 0x2c (44), GOT+0xa48 -> _cAniObj
 *       (0x9099c), writing animated object 6 at 0x90aa4.
 * - loadEvtObj 0x3a470 on mf/_FILE_M_04 (VFS 0x2973f):
 *     1 door (door 0 at (182, 92), event 3) and 7 placed sprites; sprite 6
 *     (VFS 0x29782: 12 78 80 93 00 09) is resource 18 (os/_SPR_ANI_18) at
 *     (120, 147), event 9.
 * - Five raw opcode-31 byte sequences in mf/_FILE_M_04:
 *     0x29b3d (F23+21, record+0x3fe): 1f 04 06 75 00 8e 00 -> (4, 6, 117, 142)
 *     0x29b96 (F24+17, record+0x457): 1f 04 06 75 00 8e 00 -> (4, 6, 117, 142)
 *     0x29c06 (F31+0,  record+0x4c7): 1f 04 06 75 00 95 00 -> (4, 6, 117, 149)
 *     0x29c2e (F31+40, record+0x4ef): 1f 04 06 75 00 8e 00 -> (4, 6, 117, 142)
 *     0x29c50 (F31+74, record+0x511): 1f 04 06 75 00 95 00 -> (4, 6, 117, 149)
 *
 * Approved ROP1-B115 remaps only those five Pack-1 Map-4 instructions from
 * kind=4 to kind=5, leaving every other instruction, map, and Packs 2-6 native.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import {
  combineItems,
  disassembleItem,
  hitTest,
  inspectAt,
  isRoomIdle,
  resolveSceneLayout,
  transferItemTo,
  useItemOn,
  useTransferredItemOn,
} from '../src/game/player-actions.js';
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
import { FIRST_CHAPTER_ROUTE } from './headless/first-chapter-data.mjs';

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
    drawImage(...args) {
      const img = args[0];
      if (!img?.rgba) return;
      let sx0 = 0;
      let sy0 = 0;
      let sw = img.width;
      let sh = img.height;
      let dstX = args[1];
      let dstY = args[2];
      let dstW = args[3] ?? img.width;
      let dstH = args[4] ?? img.height;
      if (args.length === 9) {
        sx0 = Math.round(args[1]);
        sy0 = Math.round(args[2]);
        sw = Math.round(args[3]);
        sh = Math.round(args[4]);
        dstX = args[5];
        dstY = args[6];
        dstW = args[7];
        dstH = args[8];
      }
      const ox = Math.round(dstX);
      const oy = Math.round(dstY);
      const wClip = Math.min(Math.round(dstW), sw);
      const hClip = Math.min(Math.round(dstH), sh);
      const x0 = Math.max(clip.x0, ox);
      const y0 = Math.max(clip.y0, oy);
      const x1 = Math.min(clip.x1, ox + wClip);
      const y1 = Math.min(clip.y1, oy + hClip);
      for (let py = y0; py < y1; py++) {
        const sy = sy0 + (py - oy);
        if (sy < 0 || sy >= img.height) continue;
        for (let px = x0; px < x1; px++) {
          const sx = sx0 + (px - ox);
          if (sx < 0 || sx >= img.width) continue;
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
    pixels,
    findMarkedBounds(r, g, b) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let count = 0;
      for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
          const at = (py * width + px) * 4;
          if (pixels[at] === r && pixels[at + 1] === g && pixels[at + 2] === b && pixels[at + 3] === 255) {
            if (px < minX) minX = px;
            if (py < minY) minY = py;
            if (px > maxX) maxX = px;
            if (py > maxY) maxY = py;
            count++;
          }
        }
      }
      return count > 0 ? { minX, minY, maxX, maxY, count } : null;
    },
  };
}

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifestJson = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const catalogsJson = JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8'));
const linkedTextJson = JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', import.meta.url), 'utf8'));

function makeProductionRoomHost(gamePack = ROP1_PACK) {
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
    gamePack,
    nativeRandom: rng,
  });

  const c = vm.createContext({
    GAME_PACK: gamePack,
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
  const sprite18AtlasUrls = new Set(
    (manifest.recordByName.get('o/_IMG_ANI_18')?.imageIds ?? []).map((id) => manifest.imageById.get(id).src),
  );
  const bgUrlMap4 = manifest.imageById.get(manifest.recordByName.get('mt/_IMG_M_04').imageIds[0]).src;
  const cachedImages = new Map();
  renderer.loadImage = async (url) => {
    if (cachedImages.has(url)) return cachedImages.get(url);
    const dims = dimsByUrl.get(url);
    assert.ok(dims, `known manifest asset ${url}`);
    const rgba = new Uint8ClampedArray(dims.w * dims.h * 4);
    const fill = sprite18AtlasUrls.has(url)
      ? [220, 40, 180, 255]
      : url === bgUrlMap4
        ? [20, 20, 20, 255]
        : [0, 0, 0, 0];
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

  return { session, maps, sprites, catalogs, c, renderer, fb };
}

function advanceOneWait(session) {
  const snap = session.snapshot();
  if (snap.status !== 'waiting' || snap.wait === 'select') return false;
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
    session.didRender();
  }
  return true;
}

function driveUntilIdleOrSelect(session, limit = 50000) {
  for (let steps = 0; steps < limit; steps++) {
    const snap = session.snapshot();
    if (snap.status !== 'waiting' || snap.wait === 'select') return snap;
    advanceOneWait(session);
  }
  throw new Error('driveUntilIdleOrSelect exceeded step limit');
}

function playEarnedPrefixToMap4Ready(host, route = 0) {
  const { session, maps, sprites, catalogs } = host;
  session.startNewGame({ route });
  driveUntilIdleOrSelect(session);

  // Play the real earned route steps 1..32 (Rooms 0 -> 1 -> 2 -> 3 -> 4 up to
  // disassembling box 14 into rod 15 + emptybox 16 and inspecting zone 16).
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 32)) {
    const snap = session.snapshot();
    assert.equal(snap.mapId, step.mapId);
    const mapRecord = maps.get(snap.mapId);
    const act = step.action;
    if (act.combine) {
      const slotA = snap.inventory.indexOf(act.combine[0]);
      const slotB = snap.inventory.indexOf(act.combine[1]);
      combineItems(session, catalogs, slotA, slotB);
    } else if (act.disassemble !== undefined) {
      const slot = snap.inventory.indexOf(act.disassemble);
      const dis = disassembleItem(session, catalogs, slot);
      if (act.disassemble === 14) {
        assert.deepEqual(dis.outputs.map((o) => o.type), [15, 16]);
      }
    } else if (act.transfer) {
      const slot = snap.inventory.indexOf(act.transfer.item);
      transferItemTo(session, snap, catalogs, slot, act.transfer.row);
    } else if (act.use !== undefined && act.transferred) {
      const hit = hitTest(step.world, snap, mapRecord, sprites);
      assert.equal(hit?.eventId, step.eventId);
      useTransferredItemOn(session, hit.eventId);
    } else if (act.use !== undefined) {
      const slot = snap.inventory.indexOf(act.use);
      const hit = hitTest(step.world, snap, mapRecord, sprites);
      assert.equal(hit?.eventId, step.eventId);
      useItemOn(session, slot, hit.eventId);
    } else if (act.inspect !== undefined) {
      const res = inspectAt(session, step.world, snap, mapRecord, sprites);
      assert.equal(res.hit?.eventId, step.eventId);
    } else {
      throw new Error(`Unexpected step ${step.n}`);
    }
    const paused = driveUntilIdleOrSelect(session);
    if (route === 1 && paused.wait === 'select') {
      session.respondSelect(step.n === 3 ? 1 : 0);
      driveUntilIdleOrSelect(session);
    }
  }
}

test('ROP1-B115 (S03-01): ELF and raw data.vfs.mp3 pin opcode-31 door-vs-sprite tables and the five Map-4 instructions', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const vfs = readZipEntry(apk, 'assets/data.vfs.mp3');
  const word = createElfWordReader(guest);

  // EventMgr_setObjScript 0x384ac -> opcode 31 at 0x3855c..0x385b0.
  assert.equal(word(0x38560), 0xe3a02006, '0x38560: mov r2, #6 (6 operand bytes)');
  assert.equal(word(0x3859c), 0xe5d41001, '0x3859c: ldrb r1, [r4, #1] (index)');
  assert.equal(word(0x385a0), 0xe5d40000, '0x385a0: ldrb r0, [r4] (kind)');
  assert.equal(word(0x385a4), 0xe1a02842, '0x385a4: asr r2, r2, #16 (signed x)');
  assert.equal(word(0x385a8), 0xe1a03843, '0x385a8: asr r3, r3, #16 (signed y)');
  assert.equal(0x385b0 + 8 + ((word(0x385b0) << 8) >> 8) * 4, 0x5a6b0, '0x385b0: tail branch to Objects_moveXY');

  // Objects_moveXY 0x5a6b0: kind=4 -> _cEvtObj (stride 40, 0x8f9ac); kind=5 -> _cAniObj (stride 44, 0x9099c).
  const gotBase = 0x5a6b8 + 8 + word(0x5a7a0);
  assert.equal(gotBase, 0x766b0);
  assert.equal(0x5a6d4 + 8 + ((word(0x5a6d4) << 8) >> 8) * 4, 0x5a760, 'kind=4 jump target');
  assert.equal(0x5a6d8 + 8 + ((word(0x5a6d8) << 8) >> 8) * 4, 0x5a780, 'kind=5 jump target');
  assert.equal(word(0x5a760), 0xe3a00028, 'kind=4 stride 40');
  assert.equal(word(gotBase + word(0x5a7b4)), 0x8f9ac, 'GOT+0x1ec -> _cEvtObj 0x8f9ac');
  assert.equal(word(0x5a780), 0xe3a0002c, 'kind=5 stride 44');
  assert.equal(word(gotBase + word(0x5a7b8)), 0x9099c, 'GOT+0xa48 -> _cAniObj 0x9099c');

  // Raw mf/_FILE_M_04 record (VFS 0x2973f): 1 door, 7 placed sprites; sprite 6 = resource 18 at (120, 147), event 9.
  const map4RecordOffset = 0x2973f;
  assert.equal(vfs[map4RecordOffset + 0x10], 1, 'mf/_FILE_M_04 door count = 1');
  assert.equal(vfs[map4RecordOffset + 0x1f], 7, 'mf/_FILE_M_04 placed sprite count = 7');
  assert.equal(
    vfs.subarray(0x29782, 0x29788).toString('hex'),
    '127880930009',
    'placed sprite 6: resource 18, visible x=120 (0x8078), y=147 (0x0093), event 9',
  );

  // Raw VFS bytes at the five shipped Map 4 opcode-31 sites.
  const expectedRawSites = [
    [0x29b3d, 0x3fe, '1f040675008e00'],
    [0x29b96, 0x457, '1f040675008e00'],
    [0x29c06, 0x4c7, '1f040675009500'],
    [0x29c2e, 0x4ef, '1f040675008e00'],
    [0x29c50, 0x511, '1f040675009500'],
  ];
  for (const [vfsOff, recRel, hex] of expectedRawSites) {
    assert.equal(vfsOff - map4RecordOffset, recRel);
    assert.equal(vfs.subarray(vfsOff, vfsOff + 7).toString('hex'), hex);
  }

  // Across all 71 shipped maps, those five Map-4 sites are the only opcode-31 instructions.
  const corpusOp31 = [];
  for (const map of mapsJson.maps) {
    for (const ch of map.functions.chunks) {
      for (const ins of decodeFunctionChunk(Buffer.from(ch.hex, 'hex'))) {
        if (ins.opcode === 31) {
          corpusOp31.push([map.id, ch.id, ins.offset, ...ins.operands]);
        }
      }
    }
  }
  assert.deepEqual(corpusOp31, [
    [4, 23, 21, 4, 6, 117, 0, 142, 0],
    [4, 24, 17, 4, 6, 117, 0, 142, 0],
    [4, 31, 0, 4, 6, 117, 0, 149, 0],
    [4, 31, 40, 4, 6, 117, 0, 142, 0],
    [4, 31, 74, 4, 6, 117, 0, 149, 0],
  ]);
});

test('ROP1-B115 (S03-01): shipped Map 4 first-play F31 and F24 move animated object 6 through host layout, hitTest, and Renderer', async () => {
  const host = makeProductionRoomHost();
  const { session, maps, sprites, catalogs, c, renderer, fb } = host;
  const map4 = maps.get(4);
  assert.equal(map4.doors.length, 1);
  assert.equal(map4.sprites.length, 7);

  playEarnedPrefixToMap4Ready(host, 0);

  // Before F31: sprite 6 is at (120, 147) with motion 0 (empty collision), so zone 16 wins.
  const preSnap = session.snapshot();
  const preLayout = resolveSceneLayout(map4, preSnap);
  assert.equal(preLayout.sprites[6].x, 120);
  assert.equal(preLayout.sprites[6].y, 147);
  assert.equal(preLayout.sprites[6].seq, 0);
  const initialDrawOrder = preLayout.spriteDrawOrder.map((s) => s.index);
  assert.equal(initialDrawOrder[0], 6, 'sprite 6 (initial y=147) leads initial-Y draw order');
  assert.deepEqual(hitTest({ x: 122.8, y: 150.3 }, preSnap, map4, sprites), {
    kind: 'zone',
    index: 7,
    eventId: 16,
  });

  // Render an unimproved reference at (120, 147) for motion 1 and motion 2 so we
  // can prove the exact pixel shift (-3, +2) and (-3, -5) on the framebuffer.
  await renderer.render(c.buildSceneState({
    ...preSnap,
    spriteMotions: { ...preSnap.spriteMotions, '6': 1 },
    objPos: {},
  }));
  const refMotion1Bounds = fb.findMarkedBounds(220, 40, 180);
  assert.ok(refMotion1Bounds, 'os/_SPR_ANI_18 motion 1 renders visible pixels');

  await renderer.render(c.buildSceneState({
    ...preSnap,
    spriteMotions: { ...preSnap.spriteMotions, '6': 2 },
    objPos: {},
  }));
  const refMotion2Bounds = fb.findMarkedBounds(220, 40, 180);
  assert.ok(refMotion2Bounds, 'os/_SPR_ANI_18 motion 2 renders visible pixels');

  // Step 33 + 34: transfer rod 15 via row 20 (profile 7 허강민) and trigger C16 -> F31.
  const slot15 = preSnap.inventory.indexOf(15);
  const tx15 = transferItemTo(session, preSnap, catalogs, slot15, 20);
  assert.equal(tx15.profile, 7);
  session.effects = [];
  useTransferredItemOn(session, 16);

  const observedPositions = [];
  const renderedBoundsByPos = new Map();
  for (let guard = 0; guard < 5000; guard++) {
    const snap = session.snapshot();
    const pos56 = snap.objPos['5:6'];
    if (pos56) {
      const key = `${pos56.x},${pos56.y}`;
      if (observedPositions.at(-1) !== key) observedPositions.push(key);
      const motion6 = snap.spriteMotions['6'] ?? 0;
      if (!renderedBoundsByPos.has(key) && (motion6 === 1 || motion6 === 2)) {
        const layout = resolveSceneLayout(map4, snap);
        assert.deepEqual(
          layout.spriteDrawOrder.map((s) => s.index),
          initialDrawOrder,
          'Objects_moveXY does not re-sort loadEvtObj initial-Y draw order',
        );
        const scene = c.buildSceneState(snap);
        await renderer.render(scene);
        renderedBoundsByPos.set(key, fb.findMarkedBounds(220, 40, 180));
      }
    }
    assert.equal(snap.objPos['4:6'], undefined, 'unused door 6 is never written by Map-4 F31');
    if (snap.status !== 'waiting') break;
    advanceOneWait(session);
  }

  // F31+0 -> (117, 149), F31+40 -> (117, 142), F31+74 -> (117, 149).
  assert.deepEqual(observedPositions, ['117,149', '117,142', '117,149']);
  const bounds149 = renderedBoundsByPos.get('117,149');
  const bounds142 = renderedBoundsByPos.get('117,142');
  assert.ok(bounds149 && bounds142, 'both F31 target coordinates rendered during cutscene');
  assert.equal(bounds149.minX - refMotion1Bounds.minX, -3);
  assert.equal(bounds149.minY - refMotion1Bounds.minY, 2);
  assert.equal(bounds142.minX - refMotion2Bounds.minX, -3);
  assert.equal(bounds142.minY - refMotion2Bounds.minY, -5);

  const objectMoveEffectsF31 = session.effects.filter((e) => e.type === 'objectMove');
  assert.equal(objectMoveEffectsF31.length, 3);
  assert.ok(objectMoveEffectsF31.every((e) => e.kind === 5 && e.index === 6));

  // After F31: event bit 25 is set, sprite 6 sits at (117, 149) in motion 1, and cursor
  // inspection at the puzzle hotspot now hits animated sprite 6 (event 9).
  const postF31 = session.snapshot();
  assert.equal(((postF31.switches.events[25 >> 3] ?? 0) >>> (25 & 7)) & 1, 1);
  assert.deepEqual(postF31.objPos['5:6'], { x: 117, y: 149 });
  assert.equal(postF31.objPos['4:6'], undefined);
  for (const pt of [{ x: 122.8, y: 150.3 }, { x: 123, y: 151 }, { x: 105, y: 143.5 }]) {
    assert.deepEqual(hitTest(pt, postF31, map4, sprites), {
      kind: 'sprite',
      index: 6,
      eventId: 9,
    });
  }

  // Step 35: transfer emptybox 16 via row 20 (profile 7) and use it on hit-tested sprite 6 (event 9 -> C9 -> F24).
  // Approved ROP1-B342 (S05-03): the shared route point is (118.8,146.3) for the icon rect (14x13); hitTest uses it directly from the shared route data with no shift.
  const slot16 = postF31.inventory.indexOf(16);
  transferItemTo(session, postF31, catalogs, slot16, 20);
  const step35 = FIRST_CHAPTER_ROUTE.find(s => s.n === 35);
  const targetHit = hitTest(step35.world, session.snapshot(), map4, sprites);
  assert.equal(targetHit.eventId, 9);
  useTransferredItemOn(session, targetHit.eventId);
  const postF24 = driveUntilIdleOrSelect(session);

  assert.deepEqual(postF24.objPos['5:6'], { x: 117, y: 142 }, 'F24+17 moves sprite 6 to (117, 142)');
  assert.equal(postF24.objPos['4:6'], undefined);
  assert.equal(postF24.spriteMotions['6'], 2, 'F24 sets sprite 6 motion 2');

  await renderer.render(c.buildSceneState(postF24));
  const postF24Bounds = fb.findMarkedBounds(220, 40, 180);
  assert.equal(postF24Bounds.minX - refMotion2Bounds.minX, -3);
  assert.equal(postF24Bounds.minY - refMotion2Bounds.minY, -5);
});

test('ROP1-B115 (S03-01): shipped Map 4 replay branch (clearCount >= 1, F23+21) moves animated object 6 to (117, 142)', () => {
  const host = makeProductionRoomHost();
  const { session, maps, sprites, catalogs } = host;
  const map4 = maps.get(4);

  playEarnedPrefixToMap4Ready(host, 1);

  const preSnap = session.snapshot();
  assert.equal(preSnap.clearCount, 1);
  transferItemTo(session, preSnap, catalogs, preSnap.inventory.indexOf(15), 20);
  useTransferredItemOn(session, 16);
  driveUntilIdleOrSelect(session);
  assert.deepEqual(session.snapshot().objPos['5:6'], { x: 117, y: 149 });

  const midSnap = session.snapshot();
  transferItemTo(session, midSnap, catalogs, midSnap.inventory.indexOf(16), 20);
  const hit = hitTest({ x: 105, y: 143.5 }, session.snapshot(), map4, sprites);
  assert.deepEqual(hit, { kind: 'sprite', index: 6, eventId: 9 });
  useTransferredItemOn(session, hit.eventId);

  // Replay branch dispatches F23, executing F23+21 31(4, 6, 117, 142) before waiting at choice pc 28.
  const atSelect = driveUntilIdleOrSelect(session);
  assert.equal(atSelect.wait, 'select');
  assert.deepEqual(atSelect.objPos['5:6'], { x: 117, y: 142 });
  assert.equal(atSelect.objPos['4:6'], undefined);
  assert.equal(resolveSceneLayout(map4, atSelect).sprites[6].y, 142);
});

test('ROP1-B115 (S03-01): non-matching Map/chunk/operand instructions and Packs 2-6 keep native kind=4 door moves', () => {
  // 1. Pack 1 non-matching instructions (door 0 on Map 4, non-matching chunk/coords on Map 4, and Map 5).
  const makeEntryMapSession = (mapId, funcId, funcHex) => {
    const customMap = {
      id: mapId,
      imageId: mapId,
      doors: [{ x: 182, y: 92, w: 20, h: 40, eventId: 3, imageIndex: 0, state: 0 }],
      sprites: [],
      zones: [],
      conditions: { chunks: [{ id: 0, hex: Buffer.from([funcId]).toString('hex') }] },
      functions: {
        chunks: Array.from({ length: funcId + 1 }, (_, i) => ({
          id: i,
          hex: i === funcId ? funcHex : '',
        })),
      },
      strings: { entries: [] },
    };
    const s = new GameSession({
      mapsJson: { maps: [customMap] },
      spritesJson: { sprites: [] },
      imageDimensions: { [mapId]: { w: 240, h: 206 } },
      gamePack: ROP1_PACK,
    });
    s.loadMap(mapId);
    driveUntilIdleOrSelect(s);
    return s;
  };

  // F1+0: 31(4, 0, 100, 110) then F1+7: 31(4, 6, 117, 142) (wrong function id on Map 4)
  const sMap4F1 = makeEntryMapSession(4, 1, '1f040064006e001f040675008e00');
  assert.deepEqual(sMap4F1.snapshot().objPos['4:0'], { x: 100, y: 110 }, 'Map 4 door 0 move stays kind=4');
  assert.deepEqual(sMap4F1.snapshot().objPos['4:6'], { x: 117, y: 142 }, 'Map 4 F1+7 stays kind=4');
  assert.equal(sMap4F1.snapshot().objPos['5:6'], undefined);

  // F24+17: 31(4, 6, 118, 142) (5x 2-byte delay(1) + 7-byte op31 = offset 17, non-shipped x=118)
  const sMap4F24OtherX = makeEntryMapSession(4, 24, '0e010e010e010e010e011f0100000000001f040676008e00');
  assert.deepEqual(sMap4F24OtherX.snapshot().objPos['4:6'], { x: 118, y: 142 }, 'Map 4 F24+17 with non-shipped x=118 stays kind=4');
  assert.equal(sMap4F24OtherX.snapshot().objPos['5:6'], undefined);

  // Map 5 F31+0: 31(4, 6, 117, 149) (exact F31+0 bytes on another map)
  const sMap5F31 = makeEntryMapSession(5, 31, '1f040675009500');
  assert.deepEqual(sMap5F31.snapshot().objPos['4:6'], { x: 117, y: 149 }, 'Map 5 F31+0 stays kind=4');
  assert.equal(sMap5F31.snapshot().objPos['5:6'], undefined);

  // 2. Packs 2..6 executing the exact shipped Map 4 F31, F24, and F23 chunks keep native kind=4.
  for (const id of [2, 3, 4, 5, 6]) {
    const otherHost = makeProductionRoomHost({ ...ROP1_PACK, id });
    playEarnedPrefixToMap4Ready(otherHost, 0);
    const snap = otherHost.session.snapshot();
    transferItemTo(otherHost.session, snap, otherHost.catalogs, snap.inventory.indexOf(15), 20);
    useTransferredItemOn(otherHost.session, 16);
    driveUntilIdleOrSelect(otherHost.session);
    const post = otherHost.session.snapshot();
    assert.deepEqual(post.objPos['4:6'], { x: 117, y: 149 }, `Pack ${id} keeps native objPos['4:6']`);
    assert.equal(post.objPos['5:6'], undefined, `Pack ${id} never remaps to objPos['5:6']`);
  }
});
