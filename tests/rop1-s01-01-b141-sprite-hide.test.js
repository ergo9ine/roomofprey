/**
 * Approved ROP1-B141 (S01-01, round 16): eight shipped Map 4 / Map 14 opcode-33
 * kind-4 hide commands address animated sprites (kind 5) instead of unused
 * _cEvtObj door slots (kind 4), while Packs 2-6 stay native. Map 7 F22@39's
 * opcode-33 kind-4 show is corrected by Approved ROP1-B247 (S03-01) to
 * animated sprite 0 (kind 5).
 *
 * Native evidence in libroomofprey1.arm32 and assets/data.vfs.mp3:
 * - EventMgr_setObjScript 0x384ac (opcode 33 arm at 0x384d4..0x3850c):
 *     0x384e0: mov r2, #3             (reads 3 operand bytes via Token_get 0x5e338)
 *     0x384f0: ldrb r2, [r4, #2]      (visible byte)
 *     0x384f4: ldrb r1, [r4, #1]      (index)
 *     0x384f8: ldrb r0, [r4]          (kind)
 *     0x384fc..0x38504: r2 = (r2 == 1 ? 1 : 0)
 *     0x3850c: b 0x5a5d4              (tail branch to Objects_setShow)
 * - Objects_setShow 0x5a5d4:
 *     0x5a5d8..0x5a5e4: sub r0, r0, #1; cmp r0, #5; addls pc, pc, r0, lsl #2
 *     0x5a5f8 -> 0x5a664..0x5a678 (kind=4): stride 0x28, GOT+0x1ec -> _cEvtObj
 *       (0x8f9ac, 30 door slots), strb r2, [r1, #0x10] at 0x5a674.
 *     0x5a5fc -> 0x5a67c..0x5a690 (kind=5): stride 0x2c, GOT+0xa48 -> _cAniObj
 *       (0x9099c, 30 animated-sprite slots), strb r2, [r1, #0x10] at 0x5a68c.
 *     0x5a600 -> 0x5a604..0x5a618 (kind=6): stride 0x28, GOT+0x5f8 -> _cEvtZone
 *       (0x8fe5c, 30 zone slots), strb r2, [r1, #0x10] at 0x5a614.
 * - drawAniObj 0x3a21c (0x3a23c: ldrb r4, [r3, #0x10]; 0x3a244: cmp r4, #0;
 *   0x3a248: beq 0x3a328) and Cursor_CheckObject 0x30510 (door loop stops at
 *   map+0x17 at 0x30638; sprite loop tests ldrb r3, [r6, #0x10] == 0 at
 *   0x306c4..0x306d4) read _cAniObj+0x10, initialized to 1 by loadEvtObj 0x3a744.
 * - Nine shipped opcode-33 kind-4 sites across all 71 maps:
 *   - Map 4 (mf/_FILE_M_04, VFS 0x2973f, 1 door, 7 sprites):
 *       0x29939 (F0@0,   rec+0x1fa): 21 04 05 00 -> 33(4, 5, 0) [live]
 *       0x29976 (F3@0,   rec+0x237): 21 04 04 00 -> 33(4, 4, 0) [proved safe]
 *       0x2997a (F3@4,   rec+0x23b): 21 04 01 00 -> 33(4, 1, 0) [proved safe]
 *       0x29984 (F4@0,   rec+0x245): 21 04 04 00 -> 33(4, 4, 0) [proved safe]
 *       0x29988 (F4@4,   rec+0x249): 21 04 01 00 -> 33(4, 1, 0) [proved safe]
 *       0x29a69 (F17@18, rec+0x32a): 21 04 04 00 -> 33(4, 4, 0) [live]
 *   - Map 7 (mf/_FILE_M_07, VFS 0x2c9ea, 6 doors):
 *       0x2cce3 (F22@39, rec+0x2f9): 21 04 00 01 -> 33(4, 0, 1) [corrected by Approved ROP1-B247 to kind 5]
 *   - Map 14 (mf/_FILE_M_14, VFS 0x42753, 0 doors, 1 sprite):
 *       0x427f8 (F0@0,   rec+0x0a5): 21 04 00 00 -> 33(4, 0, 0) [live]
 *       0x428b2 (F11@22, rec+0x15f): 21 04 00 00 -> 33(4, 0, 0) [live]
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { decodeFunctionChunk, parseConditionChunk } from '../src/game/script.js';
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
  tryRoomEdge,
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

function createElfReader(elf) {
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
        flags: elf.readUInt32LE(base + 24),
      });
    }
  }
  const word = (va) => {
    for (const seg of segments) {
      if (va >= seg.vaddr && va + 4 <= seg.vaddr + seg.filesz) {
        return elf.readUInt32LE(seg.offset + (va - seg.vaddr));
      }
    }
    throw new Error(`Unmapped VA 0x${va.toString(16)}`);
  };
  return { word, segments };
}

function branchTarget(va, insnWord) {
  return va + 8 + ((insnWord << 8) >> 8) * 4;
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
      let dstW = img.width;
      let dstH = img.height;
      if (args.length === 5) {
        dstW = args[3];
        dstH = args[4];
      } else if (args.length === 9) {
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
    pixels,
    countColor(r, g, b) {
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === r && pixels[i + 1] === g && pixels[i + 2] === b && pixels[i + 3] === 255) {
          count += 1;
        }
      }
      return count;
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
  const urlColorByRecord = new Map();
  const markAtlas = (recordName, rgb) => {
    for (const id of manifest.recordByName.get(recordName)?.imageIds ?? []) {
      urlColorByRecord.set(manifest.imageById.get(id).src, [...rgb, 255]);
    }
  };
  // Distinct non-black opaque colors for the target sprite atlases and room backgrounds.
  markAtlas('o/_IMG_ANI_13', [30, 210, 90]);   // Map 4 sprite 5 (wedged box)
  markAtlas('o/_IMG_ANI_14', [230, 140, 20]);  // Map 4 sprite 4 (cutter pickup)
  markAtlas('o/_IMG_ANI_19', [60, 150, 240]);  // Map 4 sprite 1 (cut portrait)
  markAtlas('o/_IMG_ANI_38', [210, 50, 200]);  // Map 14 sprite 0 (pickup)
  markAtlas('mt/_IMG_M_04', [20, 20, 20]);
  markAtlas('mt/_IMG_M_14', [24, 24, 24]);

  const cachedImages = new Map();
  renderer.loadImage = async (url) => {
    if (cachedImages.has(url)) return cachedImages.get(url);
    const dims = dimsByUrl.get(url);
    assert.ok(dims, `known manifest asset ${url}`);
    const rgba = new Uint8ClampedArray(dims.w * dims.h * 4);
    const fill = urlColorByRecord.get(url) ?? [0, 0, 0, 0];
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

  return { session, maps, sprites, catalogs, imageDimensions, c, renderer, fb };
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

function stepDownEdge(host) {
  const snap = host.session.snapshot();
  const dims = host.imageDimensions[ host.maps.get(snap.mapId).imageId ];
  host.session.setCursorPos(dims.w >> 1, dims.h - 10);
  const res = tryRoomEdge(host.session);
  assert.equal(res.edge, 2);
  assert.equal(res.dispatched, true);
  return driveUntilIdleOrSelect(host.session);
}

function executeEarnedStep(host, step) {
  const { session, maps, sprites, catalogs } = host;
  const snap = session.snapshot();
  assert.equal(snap.mapId, step.mapId, `step ${step.n} expected map ${step.mapId}`);
  const mapRecord = maps.get(snap.mapId);
  const act = step.action;
  if (act.combine) {
    const slotA = snap.inventory.indexOf(act.combine[0]);
    const slotB = snap.inventory.indexOf(act.combine[1]);
    combineItems(session, catalogs, slotA, slotB);
  } else if (act.disassemble !== undefined) {
    const slot = snap.inventory.indexOf(act.disassemble);
    disassembleItem(session, catalogs, slot);
  } else if (act.transfer) {
    const slot = snap.inventory.indexOf(act.transfer.item);
    transferItemTo(session, snap, catalogs, slot, act.transfer.row);
  } else if (act.edge !== undefined) {
    assert.equal(act.edge, 2);
    return stepDownEdge(host);
  } else if (act.use !== undefined && act.transferRow !== undefined) {
    const slot = snap.inventory.indexOf(act.use);
    transferItemTo(session, snap, catalogs, slot, act.transferRow);
    const afterSnap = session.snapshot();
    // Approved ROP1-B342 (S05-03): the route point (118.8,146.3) is already corrected in the shared route data for the icon rect; use it directly.
    const hit = hitTest(step.world, afterSnap, mapRecord, sprites);
    assert.equal(hit?.eventId, step.eventId, `step ${step.n} transferred hit`);
    useTransferredItemOn(session, hit.eventId);
  } else if (act.use !== undefined && act.transferred) {
    const hit = hitTest(step.world, snap, mapRecord, sprites);
    assert.equal(hit?.eventId, step.eventId, `step ${step.n} transferred hit`);
    useTransferredItemOn(session, hit.eventId);
  } else if (act.use !== undefined) {
    const slot = snap.inventory.indexOf(act.use);
    const hit = hitTest(step.world, snap, mapRecord, sprites);
    assert.equal(hit?.eventId, step.eventId, `step ${step.n} use hit`);
    useItemOn(session, slot, hit.eventId);
  } else if (act.inspect !== undefined) {
    const res = inspectAt(session, step.world, snap, mapRecord, sprites);
    assert.equal(res.hit?.eventId, step.eventId, `step ${step.n} inspect hit`);
  } else {
    throw new Error(`Unhandled route step ${step.n}`);
  }
  return driveUntilIdleOrSelect(session);
}

function getEventBit(snap, bit) {
  return ((snap.switches.events[bit >> 3] ?? 0) >>> (bit & 7)) & 1;
}

test('ROP1-B141 (S01-01): ELF and raw data.vfs.mp3 pin opcode-33 Objects_setShow tables, draw/hit-test gates, and all nine kind-4 sites', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const vfs = readZipEntry(apk, 'assets/data.vfs.mp3');
  const { word } = createElfReader(guest);

  // EventMgr_setObjScript 0x384ac -> opcode 33 arm at 0x384d4..0x3850c.
  assert.equal(word(0x384e0), 0xe3a02003, '0x384e0: mov r2, #3 (3 operand bytes)');
  assert.equal(branchTarget(0x384ec, word(0x384ec)), 0x5e338, '0x384ec: bl Token_get');
  assert.equal(word(0x384f0), 0xe5d42002, '0x384f0: ldrb r2, [r4, #2] (visible)');
  assert.equal(word(0x384f4), 0xe5d41001, '0x384f4: ldrb r1, [r4, #1] (index)');
  assert.equal(word(0x384f8), 0xe5d40000, '0x384f8: ldrb r0, [r4] (kind)');
  assert.equal(word(0x384fc), 0xe3520001, '0x384fc: cmp r2, #1');
  assert.equal(word(0x38500), 0x13a02000, '0x38500: movne r2, #0');
  assert.equal(word(0x38504), 0x03a02001, '0x38504: moveq r2, #1');
  assert.equal(branchTarget(0x3850c, word(0x3850c)), 0x5a5d4, '0x3850c: tail branch to Objects_setShow');

  // Objects_setShow 0x5a5d4: kind 1..6 dispatch writing [elem + 0x10].
  const gotBase = 0x5a5dc + 8 + word(0x5a694);
  assert.equal(gotBase, 0x766b0);
  assert.equal(word(0x5a5d8), 0xe2400001, '0x5a5d8: sub r0, r0, #1');
  assert.equal(word(0x5a5e0), 0xe3500005, '0x5a5e0: cmp r0, #5');
  assert.equal(word(0x5a5e4), 0x908ff100, '0x5a5e4: addls pc, pc, r0, lsl #2');
  assert.equal(branchTarget(0x5a5f8, word(0x5a5f8)), 0x5a664, 'kind=4 jump -> 0x5a664 (_cEvtObj)');
  assert.equal(branchTarget(0x5a5fc, word(0x5a5fc)), 0x5a67c, 'kind=5 jump -> 0x5a67c (_cAniObj)');
  assert.equal(branchTarget(0x5a600, word(0x5a600)), 0x5a604, 'kind=6 jump -> 0x5a604 (_cEvtZone)');
  assert.equal(word(0x5a66c), 0xe3a00028, 'kind=4 stride 0x28 (40)');
  assert.equal(word(0x5a674), 0xe5c12010, 'kind=4 strb r2, [r1, #0x10]');
  assert.equal(word(gotBase + word(0x5a6a8)), 0x8f9ac, 'GOT+0x1ec -> _cEvtObj 0x8f9ac');
  assert.equal(word(0x5a684), 0xe3a0002c, 'kind=5 stride 0x2c (44)');
  assert.equal(word(0x5a68c), 0xe5c12010, 'kind=5 strb r2, [r1, #0x10]');
  assert.equal(word(gotBase + word(0x5a6ac)), 0x9099c, 'GOT+0xa48 -> _cAniObj 0x9099c');
  assert.equal(word(0x5a60c), 0xe3a00028, 'kind=6 stride 0x28 (40)');
  assert.equal(word(0x5a614), 0xe5c12010, 'kind=6 strb r2, [r1, #0x10]');
  assert.equal(word(gotBase + word(0x5a698)), 0x8fe5c, 'GOT+0x5f8 -> _cEvtZone 0x8fe5c');

  // drawAniObj 0x3a21c, Cursor_CheckObject 0x30510, and loadEvtObj 0x3a470 gates on +0x10.
  assert.equal(word(0x3a23c), 0xe5d34010, 'drawAniObj 0x3a23c: ldrb r4, [r3, #0x10]');
  assert.equal(word(0x3a244), 0xe3540000, 'drawAniObj 0x3a244: cmp r4, #0');
  assert.equal(branchTarget(0x3a248, word(0x3a248)), 0x3a328, 'drawAniObj 0x3a248: beq skip draw');
  assert.equal(word(0x30638), 0xe1d321d7, 'Cursor_CheckObject 0x30638: ldrsb r2, [r3, #0x17] (door count)');
  assert.equal(word(0x306c4), 0xe5d63010, 'Cursor_CheckObject 0x306c4: ldrb r3, [r6, #0x10]');
  assert.equal(branchTarget(0x306d4, word(0x306d4)), 0x30670, 'Cursor_CheckObject 0x306d4: beq next sprite');
  assert.equal(word(0x3a508), 0xe547100c, 'loadEvtObj 0x3a508: strb #1, [door+0x1c, #-0xc] (+0x10 := 1)');
  assert.equal(word(0x3a744), 0xe5461014, 'loadEvtObj 0x3a744: strb #1, [sprite+0x24, #-0x14] (+0x10 := 1)');

  // Raw VFS door/sprite counts and all nine opcode-33 kind-4 byte sequences.
  assert.equal(vfs[0x2973f + 0x10], 1, 'mf/_FILE_M_04 door count = 1');
  assert.equal(vfs[0x2973f + 0x1f], 7, 'mf/_FILE_M_04 placed sprite count = 7');
  assert.equal(vfs[0x2c9ea + 0x0e], 6, 'mf/_FILE_M_07 door count = 6');
  assert.equal(vfs[0x42753 + 0x0f], 0, 'mf/_FILE_M_14 door count = 0');
  assert.equal(vfs[0x42753 + 0x12], 1, 'mf/_FILE_M_14 placed sprite count = 1');

  const expectedRawKind4Sites = [
    [0x2973f, 0x29939, 0x1fa, '21040500'],
    [0x2973f, 0x29976, 0x237, '21040400'],
    [0x2973f, 0x2997a, 0x23b, '21040100'],
    [0x2973f, 0x29984, 0x245, '21040400'],
    [0x2973f, 0x29988, 0x249, '21040100'],
    [0x2973f, 0x29a69, 0x32a, '21040400'],
    [0x2c9ea, 0x2cce3, 0x2f9, '21040001'],
    [0x42753, 0x427f8, 0x0a5, '21040000'],
    [0x42753, 0x428b2, 0x15f, '21040000'],
  ];
  for (const [recBase, vfsOff, relOff, hex] of expectedRawKind4Sites) {
    assert.equal(vfsOff - recBase, relOff);
    assert.equal(vfs.subarray(vfsOff, vfsOff + 4).toString('hex'), hex);
  }

  // Whole-corpus opcode-33 histogram across all 71 shipped maps: { 4: 9, 5: 1, 6: 67 }.
  const kindHist = {};
  const decodedKind4Sites = [];
  for (const map of mapsJson.maps) {
    for (const ch of map.functions.chunks) {
      for (const ins of decodeFunctionChunk(Buffer.from(ch.hex, 'hex'))) {
        if (ins.opcode === 33) {
          const k = ins.operands[0];
          kindHist[k] = (kindHist[k] ?? 0) + 1;
          if (k === 4) {
            decodedKind4Sites.push([map.id, ch.id, ins.offset, ...ins.operands]);
          }
        }
      }
    }
  }
  assert.deepEqual(kindHist, { 4: 9, 5: 1, 6: 67 });
  assert.deepEqual(decodedKind4Sites, [
    [4, 0, 0, 4, 5, 0],
    [4, 3, 0, 4, 4, 0],
    [4, 3, 4, 4, 1, 0],
    [4, 4, 0, 4, 4, 0],
    [4, 4, 4, 4, 1, 0],
    [4, 17, 18, 4, 4, 0],
    [7, 22, 39, 4, 0, 1],
    [14, 0, 0, 4, 0, 0],
    [14, 11, 22, 4, 0, 0],
  ]);
});

test('ROP1-B141 (S01-01): machine-checked safety proof that Map 4 F3 and F4 can never run before F17 pickup of item 13', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const { word, segments } = createElfReader(guest);

  // 1. EventMgr_onCondDefaultSw 0x386d8 calls getSwitchEvent 0x3b858 at 0x38710 directly on each non-255 operand.
  assert.equal(branchTarget(0x386f8, word(0x386f8)), 0x5e338, 'onCondDefaultSw 0x386f8 -> Token_get');
  assert.equal(branchTarget(0x38710, word(0x38710)), 0x3b858, 'onCondDefaultSw 0x38710 -> getSwitchEvent');
  const map4 = mapsJson.maps.find((m) => m.id === 4);
  const map4C0 = parseConditionChunk(Buffer.from(map4.conditions.chunks[0].hex, 'hex'), map4.functions.chunks.length);
  const entryBranches = map4C0[0].branches;
  // Branch 0 -> F0 (bit 38), Branch 1 -> F1 (bit 37), Branch 2 -> F2 (bit 26), Branch 3 -> F3 (bit 25), Branch 4 -> F4 (bit 28).
  assert.deepEqual(entryBranches[0].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 38], ['func', 0, undefined]]);
  assert.deepEqual(entryBranches[1].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 37], ['cond', 1, 3], ['func', 1, undefined]]);
  assert.deepEqual(entryBranches[2].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 26], ['func', 2, undefined]]);
  assert.deepEqual(entryBranches[3].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 25], ['func', 3, undefined]]);
  assert.deepEqual(entryBranches[4].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 28], ['func', 4, undefined]]);

  // 2. Scan the executable PT_LOAD segment for all direct ARM b/bl callers of setSwitchEvent (0x3b884)
  // and Item_insertItem (0x4a3b8).
  const execSeg = segments.find((s) => (s.flags & 1) !== 0);
  const setSwitchEventCallers = [];
  const insertItemCallers = [];
  for (let va = execSeg.vaddr; va + 4 <= execSeg.vaddr + execSeg.filesz; va += 4) {
    const insn = word(va);
    const top = (insn >>> 24) & 0x0f;
    if (top === 0x0a || top === 0x0b) {
      const target = branchTarget(va, insn);
      if (target === 0x3b884) setSwitchEventCallers.push(va);
      if (target === 0x4a3b8) insertItemCallers.push(va);
    }
  }
  // Only EventMgr_setSwitch (0x381ac, op 55), GameFrame_drawTimer (0x3d628, bit 110),
  // GameOver_initGame (0x3e29c..0x3e36c, clearing >=70), and MiniGame_ExitMiniGame (0x54264, bits 104..109).
  assert.deepEqual(setSwitchEventCallers, [0x381ac, 0x3d628, 0x3e29c, 0x3e31c, 0x3e328, 0x3e36c, 0x54264]);
  // Only EventMgr_increaseItem (0x36514, ops 23/24), processItemMerge (0x4b5ac), processItemDisAsm (0x4b6e0).
  assert.deepEqual(insertItemCallers, [0x36514, 0x4b5ac, 0x4b6e0]);

  // 3. Whole-corpus scan of event-bit writes to 25/28 and item grants for 0/13/14/15.
  const bit25Setters = [];
  const bit28Setters = [];
  const itemGrants = { 0: [], 13: [], 14: [], 15: [] };
  for (const map of mapsJson.maps) {
    for (const ch of map.functions.chunks) {
      for (const ins of decodeFunctionChunk(Buffer.from(ch.hex, 'hex'))) {
        if (ins.opcode === 55) {
          const val = (ins.operands[1] << 24) >> 24;
          if (val === 1 && ins.operands[0] === 25) bit25Setters.push(`${map.id}:F${ch.id}@${ins.offset}`);
          if (val === 1 && ins.operands[0] === 28) bit28Setters.push(`${map.id}:F${ch.id}@${ins.offset}`);
        }
        assert.notEqual(ins.opcode, 24, 'opcode 24 absent across all 71 maps');
        if (ins.opcode === 23 && ins.operands[0] <= 99) {
          const id = ins.operands[0];
          if (Object.hasOwn(itemGrants, id)) itemGrants[id].push(`${map.id}:F${ch.id}@${ins.offset}`);
        }
      }
    }
  }
  assert.deepEqual(bit28Setters, ['4:F18@68', '4:F19@70']);
  assert.deepEqual(bit25Setters, ['4:F31@124']);
  assert.deepEqual(itemGrants[15], [], 'item 15 has zero script op23 grants');
  assert.deepEqual(itemGrants[14], ['4:F18@63', '4:F19@65']);
  assert.deepEqual(itemGrants[13], ['0:F25@25', '0:F26@25', '4:F17@16']);
  assert.deepEqual(itemGrants[0], ['0:F22@87', '0:F29@49']);

  // 4. Catalog merge (i/RDI2) and disassemble (i/RDI3) outputs for items 0, 13, 14, 15.
  //    Zero merges produce 0, 13, or 15; the sole merge row naming result 14 requires inputs 15 + 16,
  //    while 15 comes solely from disassembling disAsmIdx-0 item 14, so {14, 15} can only enter via F18/F19.
  const mixRows = catalogsJson.groups['2'].rows;
  const disRows = catalogsJson.groups['3'].rows;
  assert.deepEqual(mixRows.filter((r) => [0, 13, 15].includes(r.result)), []);
  assert.deepEqual(
    mixRows.filter((r) => r.result === 14).map((r) => [r.in0, r.in1, r.result]),
    [[15, 16, 14]],
  );
  assert.deepEqual(
    disRows
      .filter((r) => [r.slot0, r.slot1, r.raw2].some((v) => [0, 13, 14, 15].includes(v)))
      .map((r) => [r.id, r.slot0, r.slot1, r.raw2]),
    [[0, 15, 16, -1]],
    'item 15 comes solely from disassembling disAsmIdx-0 item 14 (row 0)',
  );
  assert.deepEqual(
    catalogsJson.groups['0'].rows.filter((r) => r.disAsmIdx === 0).map((r) => r.id),
    [14],
    'item 14 is the sole item referencing disAsmIdx 0',
  );

  // 5. Map 4 C8 -> F18/F19 require C14(13) and remove item 13; Map 4 C16 -> F31 requires C14(15).
  const map4C8 = parseConditionChunk(Buffer.from(map4.conditions.chunks[8].hex, 'hex'), map4.functions.chunks.length);
  for (const br of map4C8[0].branches.slice(0, 2)) {
    assert.ok(br.some((n) => n.kind === 'cond' && n.code === 14 && n.operands[0] === 13));
  }
  const map4C16 = parseConditionChunk(Buffer.from(map4.conditions.chunks[16].hex, 'hex'), map4.functions.chunks.length);
  assert.ok(map4C16[0].branches[4].some((n) => n.kind === 'cond' && n.code === 14 && n.operands[0] === 15));

  // 6. Map 0 item 13 cannot leave {0, 105, 106, 110} to reach Map 4:
  //    Map 0's op25 transitions are F3@2->105 (prologue 105->106->0), F4@3->1, and F28@21->110;
  //    Map 110 C0 gates F0 (0@90->21) on bit 127 (set solely at 21:F27@25) and otherwise runs F1@85 op18(3);
  //    thus from startNewGame (bit 127 == 0) the sole exit out of {0, 105, 106, 110} is Map 0 F4@3 -> Map 1
  //    (requires bit 4, set only in F5@29 with C11(1,2,3)+C14(0)), and both item-0/bit-3 producers (F22, F29)
  //    execute op12(13) removing item 13 while C13 branch 3 shadows F25/F26.
  const exitsFrom = (id) => {
    const m = mapsJson.maps.find((x) => x.id === id);
    const out = [];
    for (const ch of m.functions.chunks) {
      for (const ins of decodeFunctionChunk(Buffer.from(ch.hex, 'hex'))) {
        if (ins.opcode === 25) out.push(`${ch.id}@${ins.offset}->${ins.operands[0]}`);
      }
    }
    return out;
  };
  assert.deepEqual(exitsFrom(0), ['3@2->105', '4@3->1', '28@21->110']);
  assert.deepEqual(exitsFrom(105), ['0@98->106', '1@88->106']);
  assert.deepEqual(exitsFrom(106), ['0@198->0', '1@152->0']);
  assert.deepEqual(exitsFrom(110), ['0@90->21']);
  const map110 = mapsJson.maps.find((m) => m.id === 110);
  const map110C0 = parseConditionChunk(Buffer.from(map110.conditions.chunks[0].hex, 'hex'), map110.functions.chunks.length);
  assert.deepEqual(map110C0[0].branches[0].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 127], ['func', 0, undefined]]);
  const map110F1 = decodeFunctionChunk(Buffer.from(map110.functions.chunks[1].hex, 'hex'));
  assert.ok(map110F1.some((i) => i.opcode === 18 && i.operands[0] === 3), 'Map 110 F1 ends in GameOver(3)');
  const map0 = mapsJson.maps.find((m) => m.id === 0);
  for (const fid of [22, 29]) {
    const fn = decodeFunctionChunk(Buffer.from(map0.functions.chunks.find((c) => c.id === fid).hex, 'hex'));
    assert.ok(fn.some((i) => i.opcode === 12 && i.operands[0] === 13), `Map 0 F${fid} removes item 13`);
  }

  // 7. Zone 1 on Map 4 C0@56 covers (44, 113) 50x53 -> eventId 8, preserving post-cut examine/use when sprite 1 is hidden.
  const zone1Node = map4C0.find((n) => n.kind === 'cond' && n.code === 3 && n.offset === 56);
  assert.deepEqual(Array.from(zone1Node.operands), [44, 0, 113, 0, 50, 53, 8]);
});

test('ROP1-B141 (S01-01): four live sites (Map 4 f17@18, Map 4 f0@0, Map 14 f11@22, Map 14 f0@0) hide animated sprites from Renderer draw and hitTest', async () => {
  const host = makeProductionRoomHost();
  const { session, maps, sprites, c, renderer, fb } = host;
  const map4 = maps.get(4);
  const map14 = maps.get(14);

  session.startNewGame({ route: 0 });
  driveUntilIdleOrSelect(session);

  // Play earned steps 1..28 into Map 4 before F17 pickup.
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 28)) {
    executeEarnedStep(host, step);
  }
  const preF17 = session.snapshot();
  assert.equal(preF17.mapId, 4);
  assert.equal(preF17.objShow['5:4'], undefined);
  assert.equal(resolveSceneLayout(map4, preF17).sprites[4].visible, true);
  assert.deepEqual(hitTest({ x: 103.9, y: 188.5 }, preF17, map4, sprites), {
    kind: 'sprite',
    index: 4,
    eventId: 7,
  });
  await renderer.render(c.buildSceneState(preF17));
  assert.ok(fb.countColor(230, 140, 20) > 0, 'sprite 4 (o/_IMG_ANI_14) draws pixels before F17');

  // --- Live Site 1: Map 4 F17@18 33(4, 4, 0) ---
  session.effects = [];
  executeEarnedStep(host, FIRST_CHAPTER_ROUTE[28]); // step 29: inspect event 7 -> F17
  const postF17 = session.snapshot();
  assert.equal(postF17.objShow['5:4'], false, 'Map 4 F17@18 hides animated sprite 4');
  assert.equal(postF17.objShow['4:4'], undefined, 'unused door 4 is not written');
  assert.ok(
    session.effects.some((e) => e.type === 'objectShow' && e.mapId === 4 && e.kind === 5 && e.index === 4 && e.visible === false),
  );
  // Even with seq 0 (visible art + active collider), objShow['5:4'] === false suppresses both draw and hitTest.
  const postF17Seq0Probe = { ...postF17, spriteMotions: { ...postF17.spriteMotions, '4': 0 } };
  assert.equal(resolveSceneLayout(map4, postF17Seq0Probe).sprites[4].visible, false);
  assert.equal(hitTest({ x: 103.9, y: 188.5 }, postF17Seq0Probe, map4, sprites), null);
  await renderer.render(c.buildSceneState(postF17Seq0Probe));
  assert.equal(fb.countColor(230, 140, 20), 0, 'hidden sprite 4 draws zero pixels even on seq 0');

  // Play earned steps 30..35 (step 35 dispatches F24, setting sprite 5 os/_SPR_ANI_13 motion = 1).
  for (const step of FIRST_CHAPTER_ROUTE.slice(29, 35)) {
    executeEarnedStep(host, step);
  }
  const postF24 = session.snapshot();
  assert.equal(postF24.mapId, 4);
  assert.equal(postF24.spriteMotions['5'], 1, 'F24 sets sprite 5 (os/_SPR_ANI_13) motion 1');
  await renderer.render(c.buildSceneState(postF24));
  const unhiddenSprite5Pixels = fb.countColor(30, 210, 90);
  assert.ok(unhiddenSprite5Pixels > 0, 'sprite 5 seq 1 (o/_IMG_ANI_13) draws visible wedged-box pixels when unhidden');

  // Play earned steps 36..45 (visits Map 5 setting bit 22, returns to Map 4 running F1 setting bit 38 = 1).
  for (const step of FIRST_CHAPTER_ROUTE.slice(35, 45)) {
    executeEarnedStep(host, step);
  }
  const afterF1 = session.snapshot();
  assert.equal(afterF1.mapId, 4);
  assert.equal(getEventBit(afterF1, 38), 1);

  // --- Live Site 2: Map 4 F0@0 33(4, 5, 0) on re-entry once bit 38 == 1 ---
  stepDownEdge(host); // Map 4 -> Map 3
  assert.equal(session.snapshot().mapId, 3);
  session.effects = [];
  inspectAt(session, { x: 193.2, y: 69.1 }, session.snapshot(), maps.get(3), sprites);
  const postMap4F0 = driveUntilIdleOrSelect(session);
  assert.equal(postMap4F0.mapId, 4);
  assert.equal(postMap4F0.objShow['5:5'], false, 'Map 4 F0@0 hides animated sprite 5');
  assert.equal(postMap4F0.objShow['4:5'], undefined);
  assert.ok(
    session.effects.some((e) => e.type === 'objectShow' && e.mapId === 4 && e.kind === 5 && e.index === 5 && e.visible === false),
  );
  const postMap4F0Seq1Probe = { ...postMap4F0, spriteMotions: { ...postMap4F0.spriteMotions, '5': 1 } };
  assert.equal(resolveSceneLayout(map4, postMap4F0Seq1Probe).sprites[5].visible, false);
  await renderer.render(c.buildSceneState(postMap4F0Seq1Probe));
  assert.equal(fb.countColor(30, 210, 90), 0, 'Map 4 F0@0 suppresses sprite 5 wedged-box pixels on framebuffer');

  // Continue earned steps 46..85 into Map 14 before F11 pickup.
  for (const step of FIRST_CHAPTER_ROUTE.slice(45, 85)) {
    executeEarnedStep(host, step);
  }
  const preMap14F11 = session.snapshot();
  assert.equal(preMap14F11.mapId, 14);
  assert.equal(preMap14F11.objShow['5:0'], undefined);
  assert.deepEqual(hitTest({ x: 117.9, y: 98.2 }, preMap14F11, map14, sprites), {
    kind: 'sprite',
    index: 0,
    eventId: 7,
  });
  await renderer.render(c.buildSceneState(preMap14F11));
  assert.ok(fb.countColor(210, 50, 200) > 0, 'Map 14 sprite 0 (o/_IMG_ANI_38) draws pixels before F11');

  // --- Live Site 3: Map 14 F11@22 33(4, 0, 0) ---
  session.effects = [];
  executeEarnedStep(host, FIRST_CHAPTER_ROUTE[85]); // step 86: inspect event 7 -> F11
  const postMap14F11 = session.snapshot();
  assert.equal(getEventBit(postMap14F11, 59), 1);
  assert.equal(postMap14F11.objShow['5:0'], false, 'Map 14 F11@22 hides animated sprite 0');
  assert.equal(postMap14F11.objShow['4:0'], undefined);
  assert.ok(
    session.effects.some((e) => e.type === 'objectShow' && e.mapId === 14 && e.kind === 5 && e.index === 0 && e.visible === false),
  );
  const postMap14Seq0Probe = { ...postMap14F11, spriteMotions: { ...postMap14F11.spriteMotions, '0': 0 } };
  assert.equal(resolveSceneLayout(map14, postMap14Seq0Probe).sprites[0].visible, false);
  assert.equal(hitTest({ x: 117.9, y: 98.2 }, postMap14Seq0Probe, map14, sprites), null);
  await renderer.render(c.buildSceneState(postMap14Seq0Probe));
  assert.equal(fb.countColor(210, 50, 200), 0, 'Map 14 F11@22 suppresses sprite 0 pixels even on seq 0');

  // --- Live Site 4: Map 14 F0@0 33(4, 0, 0) on re-entry with bit 59 == 1 ---
  stepDownEdge(host); // Map 14 -> Map 13
  assert.equal(session.snapshot().mapId, 13);
  session.effects = [];
  inspectAt(session, { x: 185, y: 166.1 }, session.snapshot(), maps.get(13), sprites);
  const postMap14F0 = driveUntilIdleOrSelect(session);
  assert.equal(postMap14F0.mapId, 14);
  assert.equal(postMap14F0.objShow['5:0'], false, 'Map 14 F0@0 hides animated sprite 0');
  assert.equal(postMap14F0.objShow['4:0'], undefined);
  assert.ok(
    session.effects.some((e) => e.type === 'objectShow' && e.mapId === 14 && e.kind === 5 && e.index === 0 && e.visible === false),
  );
  const postMap14F0Seq0Probe = { ...postMap14F0, spriteMotions: { ...postMap14F0.spriteMotions, '0': 0 } };
  assert.equal(resolveSceneLayout(map14, postMap14F0Seq0Probe).sprites[0].visible, false);
  assert.equal(hitTest({ x: 117.9, y: 98.2 }, postMap14F0Seq0Probe, map14, sprites), null);
  await renderer.render(c.buildSceneState(postMap14F0Seq0Probe));
  assert.equal(fb.countColor(210, 50, 200), 0, 'Map 14 F0@0 suppresses sprite 0 pixels even on seq 0');
});

test('ROP1-B141 (S01-01): Map 4 F4 and F3 earned re-entry routes (bit 38 clear) hide sprites 4 and 1 while preserving Zone 1 event-8 inspection', async () => {
  const host = makeProductionRoomHost();
  const { session, maps, sprites, c, renderer, fb } = host;
  const map4 = maps.get(4);

  session.startNewGame({ route: 0 });
  driveUntilIdleOrSelect(session);

  // Play earned steps 1..30 (picks up item 13 in F17 and cuts portrait in F18, setting bit 28 = 1 while bit 38 == 0 and bit 25 == 0).
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 30)) {
    executeEarnedStep(host, step);
  }
  const afterF18 = session.snapshot();
  assert.equal(getEventBit(afterF18, 38), 0);
  assert.equal(getEventBit(afterF18, 25), 0);
  assert.equal(getEventBit(afterF18, 28), 1);
  // Before leaving Map 4, sprite 1 (o/_IMG_ANI_19 seq 2) is visible on the framebuffer.
  await renderer.render(c.buildSceneState(afterF18));
  assert.ok(fb.countColor(60, 150, 240) > 0, 'sprite 1 seq 2 (o/_IMG_ANI_19) draws pixels before F4 hide');

  // Step out to Map 3 and re-enter Map 4 via door 3 -> C0 dispatches F4 (F4@0 and F4@4).
  stepDownEdge(host);
  assert.equal(session.snapshot().mapId, 3);
  session.effects = [];
  inspectAt(session, { x: 193.2, y: 69.1 }, session.snapshot(), maps.get(3), sprites);
  const postF4 = driveUntilIdleOrSelect(session);
  assert.equal(postF4.mapId, 4);
  assert.equal(postF4.objShow['5:4'], false, 'Map 4 F4@0 hides sprite 4');
  assert.equal(postF4.objShow['5:1'], false, 'Map 4 F4@4 hides sprite 1');
  assert.equal(postF4.objShow['4:4'], undefined);
  assert.equal(postF4.objShow['4:1'], undefined);
  await renderer.render(c.buildSceneState(postF4));
  assert.equal(fb.countColor(60, 150, 240), 0, 'Map 4 F4@4 suppresses sprite 1 pixels on framebuffer');
  assert.equal(fb.countColor(230, 140, 20), 0, 'Map 4 F4@0 keeps sprite 4 hidden on framebuffer');

  // Zone 1 (eventId 8) remains hit-testable and interactive (C8 -> F20 dialogue).
  const zoneHitF4 = hitTest({ x: 89, y: 160.7 }, postF4, map4, sprites);
  assert.deepEqual(zoneHitF4, { kind: 'zone', index: 1, eventId: 8 });
  const inspectResF4 = inspectAt(session, { x: 89, y: 160.7 }, postF4, map4, sprites);
  assert.equal(inspectResF4.dispatched, true);
  driveUntilIdleOrSelect(session);

  // Play earned steps 31..34 (disassemble 14 -> 15+16, use transferred 15 on 16 -> F31 sets bit 25 = 1 while bit 38 == 0).
  for (const step of FIRST_CHAPTER_ROUTE.slice(30, 34)) {
    executeEarnedStep(host, step);
  }
  const afterF31 = session.snapshot();
  assert.equal(getEventBit(afterF31, 38), 0);
  assert.equal(getEventBit(afterF31, 25), 1);

  // Step out to Map 3 and re-enter Map 4 via door 3 -> C0 dispatches F3 (F3@0 and F3@4).
  stepDownEdge(host);
  assert.equal(session.snapshot().mapId, 3);
  session.effects = [];
  inspectAt(session, { x: 193.2, y: 69.1 }, session.snapshot(), maps.get(3), sprites);
  const postF3 = driveUntilIdleOrSelect(session);
  assert.equal(postF3.mapId, 4);
  assert.equal(postF3.objShow['5:4'], false, 'Map 4 F3@0 hides sprite 4');
  assert.equal(postF3.objShow['5:1'], false, 'Map 4 F3@4 hides sprite 1');
  assert.equal(postF3.objShow['4:4'], undefined);
  assert.equal(postF3.objShow['4:1'], undefined);
  await renderer.render(c.buildSceneState(postF3));
  assert.equal(fb.countColor(60, 150, 240), 0, 'Map 4 F3@4 suppresses sprite 1 pixels on framebuffer');
  assert.equal(fb.countColor(230, 140, 20), 0, 'Map 4 F3@0 keeps sprite 4 hidden on framebuffer');
  assert.deepEqual(hitTest({ x: 89, y: 160.7 }, postF3, map4, sprites), {
    kind: 'zone',
    index: 1,
    eventId: 8,
  });
});

test('ROP1-B141 (S01-01) + ROP1-B247 (S03-01): Map 7 f22@39 sprite show, non-matching Pack-1 instructions, and Packs 2-6 keep native kind=4', () => {
  // 1. Earned playthrough through Map 7 step 49 (C10 -> F22@39 33(4, 0, 1), corrected to kind 5 by ROP1-B247).
  const host = makeProductionRoomHost();
  host.session.startNewGame({ route: 0 });
  driveUntilIdleOrSelect(host.session);
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 48)) {
    executeEarnedStep(host, step);
  }
  assert.equal(host.session.snapshot().mapId, 7);
  host.session.effects = [];
  executeEarnedStep(host, FIRST_CHAPTER_ROUTE[48]); // step 49: use item 12 on event 10 -> Map 7 F22
  const postMap7F22 = host.session.snapshot();
  assert.equal(postMap7F22.objShow['5:0'], true, 'Map 7 F22@39 shows sprite 0 (Approved ROP1-B247)');
  assert.equal(postMap7F22.objShow['4:0'], undefined, 'Map 7 door 0 is not written (Approved ROP1-B247)');
  assert.ok(
    host.session.effects.some((e) => e.type === 'objectShow' && e.mapId === 7 && e.kind === 5 && e.index === 0 && e.visible === true),
  );

  // 2. Non-matching Pack-1 instructions keep native kind=4.
  const runEntryChunk = (mapId, funcId, funcHex, gamePack = ROP1_PACK) => {
    const customMap = {
      id: mapId,
      imageId: mapId,
      doors: [{ x: 10, y: 10, w: 20, h: 20, eventId: 3, imageIndex: 0, state: 1 }],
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
      gamePack,
    });
    s.loadMap(mapId);
    driveUntilIdleOrSelect(s);
    return s.snapshot();
  };

  // Map 4 F0@0 with door 0 (21 04 00 00) and F0@4 with index 5 visible=1 (21 04 05 01).
  const snapMap4Door0AndVis1 = runEntryChunk(4, 0, '2104000021040501');
  assert.equal(snapMap4Door0AndVis1.objShow['4:0'], false);
  assert.equal(snapMap4Door0AndVis1.objShow['4:5'], true);
  assert.equal(snapMap4Door0AndVis1.objShow['5:0'], undefined);
  assert.equal(snapMap4Door0AndVis1.objShow['5:5'], undefined);

  // Map 4 wrong chunk F1@0: 33(4, 5, 0).
  const snapMap4WrongChunk = runEntryChunk(4, 1, '21040500');
  assert.equal(snapMap4WrongChunk.objShow['4:5'], false);
  assert.equal(snapMap4WrongChunk.objShow['5:5'], undefined);

  // Map 5 F0@0: 33(4, 5, 0) and Map 14 F0@0 with index=1: 33(4, 1, 0).
  const snapMap5 = runEntryChunk(5, 0, '21040500');
  assert.equal(snapMap5.objShow['4:5'], false);
  assert.equal(snapMap5.objShow['5:5'], undefined);
  const snapMap14Idx1 = runEntryChunk(14, 0, '21040100');
  assert.equal(snapMap14Idx1.objShow['4:1'], false);
  assert.equal(snapMap14Idx1.objShow['5:1'], undefined);

  // 3. Packs 2..6 executing the exact shipped Map 4 and Map 14 byte offsets keep native kind=4.
  for (const id of [2, 3, 4, 5, 6]) {
    const pack = { ...ROP1_PACK, id };
    const pMap4F0 = runEntryChunk(4, 0, '21040500', pack);
    assert.equal(pMap4F0.objShow['4:5'], false, `Pack ${id} Map 4 F0@0 keeps kind=4`);
    assert.equal(pMap4F0.objShow['5:5'], undefined);

    const pMap4F3 = runEntryChunk(4, 3, '2104040021040100', pack);
    assert.equal(pMap4F3.objShow['4:4'], false, `Pack ${id} Map 4 F3@0 keeps kind=4`);
    assert.equal(pMap4F3.objShow['4:1'], false, `Pack ${id} Map 4 F3@4 keeps kind=4`);
    assert.equal(pMap4F3.objShow['5:4'], undefined);
    assert.equal(pMap4F3.objShow['5:1'], undefined);

    const pMap14F0 = runEntryChunk(14, 0, '21040000', pack);
    assert.equal(pMap14F0.objShow['4:0'], false, `Pack ${id} Map 14 F0@0 keeps kind=4`);
    assert.equal(pMap14F0.objShow['5:0'], undefined);
  }
});
