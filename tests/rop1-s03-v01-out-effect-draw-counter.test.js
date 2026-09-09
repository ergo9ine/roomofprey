/**
 * S03-V01 (round 17): Pack-1 out-direction map effects (blind mode 1 / camera
 * state 7 and cover-out / camera state 5) read the drawMap paint counter
 * cam[0x49], not total - cam[0x47].
 *
 * Native evidence in assets/guest/libroomofprey1.arm32:
 * - Map_setBlind 0x4e748:
 *     0x4e78c: e3a03000 mov  r3, #0
 *     0x4e790: e5c43049 strb r3, [r4, #0x49]  ; cam[0x49] = 0
 *     0x4e794: e5c41047 strb r1, [r4, #0x47]  ; cam[0x47] = type
 * - Map_SetEffCoverOut 0x4e8d4:
 *     0x4e938: e5c46049 strb r6, [r4, #0x49]  ; cam[0x49] = 0
 *     0x4e93c: e5c45047 strb r5, [r4, #0x47]  ; cam[0x47] = type
 * - drawMap 0x4f71c:
 *   - Blind (0x4fd24):
 *       0x4fd24: e3520007 cmp    r2, #7
 *       0x4fd3c: 05d38049 ldrbeq r8, [r3, #0x49] ; state 7 (OUT) reads cam[0x49]
 *       0x4fd44: 15d3b047 ldrbne fp, [r3, #0x47] ; state 8 (IN) reads cam[0x47]
 *       0x4fde8..0x4fdf8: if state == 7, cam[0x49] = (cam[0x49] + 1) & 0xff
 *   - Cover (0x4fe00):
 *       0x4fe00: e3520005 cmp    r2, #5
 *       0x4fe18: 05d21049 ldrbeq r1, [r2, #0x49] ; state 5 (OUT) reads cam[0x49]
 *       0x4fe1c: 15d21047 ldrbne r1, [r2, #0x47] ; state 6 (IN) reads cam[0x47]
 *       0x4ffdc..0x4fff4: if state == 5, cam[0x49] = (cam[0x49] + 1) & 0xff
 * - EventMgr_tickMovie 0x37c28 (0x37e74..0x37e84) -> procCamera 0x50cd4
 *   decrements only cam[0x47], setting cam[0x4c] = 1 when cam[0x47] expires
 *   one frame after the last effect draw.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../src/game/registry.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import {
  eligibleRoomEdge,
  hitTest,
  inspectAt,
  isRoomIdle,
  resolveSceneLayout,
  tryRoomEdge,
  useTransferredItemOn,
} from '../src/game/player-actions.js';
import {
  loadManifest,
  groupChildren,
  singleImage,
  stripPngTrns,
  applyPngColorkey,
  restorePackedOpaqueBlack,
  rgb565Of,
} from '../src/resources/assets.js';
import { loadMaps, resolveInitialBg, INITIAL_BG_RESOLUTION } from '../src/resources/maps.js';
import { loadSprites, directionParts, safeDirectionParts } from '../src/resources/sprites.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { invertCountForSnapshot } from '../src/render/background.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { ROP1_HUD_DESCRIPTOR, planHudForSnapshot, hitTestHudBottom } from '../src/render/native-hud.js';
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

const ROOT = path.resolve(import.meta.dirname, '..');
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/manifest.json'), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/maps.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/sprites.json'), 'utf8'));
const catalogsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/catalogs.json'), 'utf8'));
const linkedTextJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/linked-text.json'), 'utf8'));

function readZipEntry(zipBytes, entryName) {
  let eocd = -1;
  for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65558); i -= 1) {
    if (zipBytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD present');
  const cdCount = zipBytes.readUInt16LE(eocd + 10);
  let ptr = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i += 1) {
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
      if (method === 8) return zlib.inflateRawSync(raw);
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
  for (let i = 0; i < phnum; i += 1) {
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

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function decodePngBytes(bytes) {
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let plte = null;
  let trns = null;
  const idats = [];
  while (off < bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + off, bytes.byteLength - off);
    const len = view.getUint32(0, false);
    const kind = Buffer.from(bytes.subarray(off + 4, off + 8)).toString('ascii');
    const chunk = bytes.subarray(off + 8, off + 8 + len);
    if (kind === 'IHDR') {
      const ih = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      width = ih.getUint32(0, false);
      height = ih.getUint32(4, false);
      bitDepth = chunk[8];
      colorType = chunk[9];
    } else if (kind === 'PLTE') plte = chunk;
    else if (kind === 'tRNS') trns = chunk;
    else if (kind === 'IDAT') idats.push(chunk);
    else if (kind === 'IEND') break;
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idats));
  if (colorType === 3 && bitDepth < 8) {
    const ppb = 8 / bitDepth;
    const mask = (1 << bitDepth) - 1;
    const stride = Math.ceil(width / ppb);
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      const rowOff = y * (1 + stride) + 1;
      for (let x = 0; x < width; x += 1) {
        const b = raw[rowOff + Math.floor(x / ppb)];
        const shift = 8 - bitDepth * ((x % ppb) + 1);
        const idx = (b >> shift) & mask;
        const j = (y * width + x) * 4;
        rgba[j] = plte[idx * 3];
        rgba[j + 1] = plte[idx * 3 + 1];
        rgba[j + 2] = plte[idx * 3 + 2];
        rgba[j + 3] = trns && idx < trns.length ? trns[idx] : 255;
      }
    }
    return { width, height, rgba };
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 3 ? 1 : 0;
  if (!bpp || bitDepth !== 8) throw new Error(`Unsupported PNG ct=${colorType} bd=${bitDepth}`);
  const stride = width * bpp;
  const scan = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (1 + stride)];
    for (let x = 0; x < stride; x += 1) {
      const v = raw[y * (1 + stride) + 1 + x];
      const a = x >= bpp ? scan[y * stride + x - bpp] : 0;
      const b = y > 0 ? scan[(y - 1) * stride + x] : 0;
      const c = (x >= bpp && y > 0) ? scan[(y - 1) * stride + x - bpp] : 0;
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? ((a + b) >> 1) : paeth(a, b, c);
      scan[y * stride + x] = (v + pred) & 255;
    }
  }
  const rgba = new Uint8ClampedArray(width * height * 4);
  if (colorType === 6) {
    rgba.set(scan);
  } else if (colorType === 2) {
    for (let i = 0, j = 0; i < scan.length; i += 3, j += 4) {
      rgba[j] = scan[i];
      rgba[j + 1] = scan[i + 1];
      rgba[j + 2] = scan[i + 2];
      rgba[j + 3] = 255;
    }
  } else if (colorType === 3) {
    for (let i = 0, j = 0; i < scan.length; i += 1, j += 4) {
      const idx = scan[i];
      rgba[j] = plte[idx * 3];
      rgba[j + 1] = plte[idx * 3 + 1];
      rgba[j + 2] = plte[idx * 3 + 2];
      rgba[j + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
  }
  return { width, height, rgba };
}

function createSoftwareCanvas(width = 240, height = 400) {
  const buf = new Uint8ClampedArray(width * height * 4);
  const stack = [];
  let clip = { x0: 0, y0: 0, x1: width, y1: height };
  let pendingClip = null;
  let tx = 0;
  let ty = 0;
  let sx = 1;
  let sy = 1;
  const parseStyle = (s) => {
    if (s === '#000' || s === '#000000') return [0, 0, 0, 255];
    if (s === '#fff' || s === '#ffffff') return [255, 255, 255, 255];
    const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(String(s));
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Math.round(Number(m[4]) * 255) : 255];
    return [0, 0, 0, 255];
  };
  const ctx = {
    canvas: null,
    imageSmoothingEnabled: false,
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    globalAlpha: 1,
    save() {
      stack.push({ clip: { ...clip }, fillStyle: ctx.fillStyle, globalAlpha: ctx.globalAlpha, tx, ty, sx, sy });
    },
    restore() {
      const s = stack.pop();
      if (s) ({ clip, fillStyle: ctx.fillStyle, globalAlpha: ctx.globalAlpha, tx, ty, sx, sy } = s);
    },
    beginPath() { pendingClip = null; },
    rect(x, y, w, h) {
      pendingClip = { x0: Math.round(x), y0: Math.round(y), x1: Math.round(x + w), y1: Math.round(y + h) };
    },
    clip() {
      if (!pendingClip) return;
      clip = {
        x0: Math.max(clip.x0, pendingClip.x0),
        y0: Math.max(clip.y0, pendingClip.y0),
        x1: Math.min(clip.x1, pendingClip.x1),
        y1: Math.min(clip.y1, pendingClip.y1),
      };
    },
    translate(dx, dy) { tx += sx * dx; ty += sy * dy; },
    scale(kx, ky) { sx *= kx; sy *= ky; },
    strokeRect() {},
    clearRect(x, y, w, h) {
      const x0 = Math.max(clip.x0, Math.round(x));
      const y0 = Math.max(clip.y0, Math.round(y));
      const x1 = Math.min(clip.x1, Math.round(x + w));
      const y1 = Math.min(clip.y1, Math.round(y + h));
      for (let py = y0; py < y1; py += 1) {
        for (let px = x0; px < x1; px += 1) {
          const i = (py * width + px) * 4;
          buf[i] = 0;
          buf[i + 1] = 0;
          buf[i + 2] = 0;
          buf[i + 3] = 0;
        }
      }
    },
    fillRect(x, y, w, h) {
      const [cr, cg, cb, ca] = parseStyle(ctx.fillStyle);
      const a = (ca / 255) * ctx.globalAlpha;
      const rx0 = tx + sx * x;
      const ry0 = ty + sy * y;
      const rx1 = tx + sx * (x + w);
      const ry1 = ty + sy * (y + h);
      const x0 = Math.max(clip.x0, Math.round(Math.min(rx0, rx1)));
      const y0 = Math.max(clip.y0, Math.round(Math.min(ry0, ry1)));
      const x1 = Math.min(clip.x1, Math.round(Math.max(rx0, rx1)));
      const y1 = Math.min(clip.y1, Math.round(Math.max(ry0, ry1)));
      for (let py = y0; py < y1; py += 1) {
        for (let px = x0; px < x1; px += 1) {
          const i = (py * width + px) * 4;
          if (a >= 1) {
            buf[i] = cr;
            buf[i + 1] = cg;
            buf[i + 2] = cb;
            buf[i + 3] = 255;
          } else if (a > 0) {
            buf[i] = Math.round(buf[i] * (1 - a) + cr * a);
            buf[i + 1] = Math.round(buf[i + 1] * (1 - a) + cg * a);
            buf[i + 2] = Math.round(buf[i + 2] * (1 - a) + cb * a);
            buf[i + 3] = 255;
          }
        }
      }
    },
    drawImage(img, ...args) {
      let sx0 = 0;
      let sy0 = 0;
      let sw = img.width;
      let sh = img.height;
      let dx = 0;
      let dy = 0;
      let dw = img.width;
      let dh = img.height;
      if (args.length === 2) [dx, dy] = args;
      else if (args.length === 4) [dx, dy, dw, dh] = args;
      else if (args.length === 8) [sx0, sy0, sw, sh, dx, dy, dw, dh] = args;
      const src = img.rgba;
      for (let row = 0; row < dh; row += 1) {
        const py = Math.round(ty + sy * (dy + (sy < 0 ? row + 1 : row)));
        if (py < clip.y0 || py >= clip.y1) continue;
        const sRow = sy0 + Math.floor((row * sh) / dh);
        if (sRow < 0 || sRow >= img.height) continue;
        for (let col = 0; col < dw; col += 1) {
          const px = Math.round(tx + sx * (dx + (sx < 0 ? col + 1 : col)));
          if (px < clip.x0 || px >= clip.x1) continue;
          const sCol = sx0 + Math.floor((col * sw) / dw);
          if (sCol < 0 || sCol >= img.width) continue;
          const si = (sRow * img.width + sCol) * 4;
          const sa = (src[si + 3] / 255) * ctx.globalAlpha;
          if (sa <= 0) continue;
          const di = (py * width + px) * 4;
          if (sa >= 1) {
            buf[di] = src[si];
            buf[di + 1] = src[si + 1];
            buf[di + 2] = src[si + 2];
            buf[di + 3] = 255;
          } else {
            buf[di] = Math.round(buf[di] * (1 - sa) + src[si] * sa);
            buf[di + 1] = Math.round(buf[di + 1] * (1 - sa) + src[si + 1] * sa);
            buf[di + 2] = Math.round(buf[di + 2] * (1 - sa) + src[si + 2] * sa);
            buf[di + 3] = 255;
          }
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let r = 0; r < h; r += 1) {
        const py = y + r;
        if (py < 0 || py >= height) continue;
        for (let c = 0; c < w; c += 1) {
          const px = x + c;
          if (px < 0 || px >= width) continue;
          const si = (py * width + px) * 4;
          const di = (r * w + c) * 4;
          data[di] = buf[si];
          data[di + 1] = buf[si + 1];
          data[di + 2] = buf[si + 2];
          data[di + 3] = buf[si + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let r = 0; r < image.height; r += 1) {
        const py = y + r;
        if (py < 0 || py >= height) continue;
        for (let c = 0; c < image.width; c += 1) {
          const px = x + c;
          if (px < 0 || px >= width) continue;
          const si = (r * image.width + c) * 4;
          const di = (py * width + px) * 4;
          buf[di] = image.data[si];
          buf[di + 1] = image.data[si + 1];
          buf[di + 2] = image.data[si + 2];
          buf[di + 3] = image.data[si + 3];
        }
      }
    },
  };
  const canvas = { width, height, getContext: () => ctx };
  ctx.canvas = canvas;
  return { canvas, ctx, buf };
}

function buildImageDimensions(manifest) {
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
  return imageDimensions;
}

const sharedManifest = loadManifest(manifestJson);
const sharedSprites = loadSprites(spritesJson);
const sharedCatalogs = loadCatalogs(catalogsJson, linkedTextJson);
const sharedImageDimensions = buildImageDimensions(sharedManifest);
const decodedAssetCache = new Map();

function loadDecodedAsset(url, format, { discardGamma = false, nativeRgb565 = false } = {}) {
  const key = `${url}|${format}|${discardGamma}|${nativeRgb565}`;
  if (decodedAssetCache.has(key)) return decodedAssetCache.get(key);
  const rel = url.replace(/^\.?\/?/, '');
  const filePath = path.join(ROOT, 'public', rel);
  let raw = new Uint8Array(fs.readFileSync(filePath));
  if (format === 'png') {
    raw = stripPngTrns(raw, { discardGamma, keepTrns: true }).bytes;
    const decoded = decodePngBytes(raw);
    applyPngColorkey(decoded.rgba, { nativeRgb565, preserveAlpha: true });
    const img = {
      ...decoded,
      getContext: () => ({ getImageData: () => ({ width: decoded.width, height: decoded.height, data: decoded.rgba }) }),
    };
    decodedAssetCache.set(key, img);
    return img;
  }
  if (format === 'rgb565-indexed') {
    raw = restorePackedOpaqueBlack(raw).bytes;
  }
  const decoded = decodePngBytes(raw);
  const img = {
    ...decoded,
    getContext: () => ({ getImageData: () => ({ width: decoded.width, height: decoded.height, data: decoded.rgba }) }),
  };
  decodedAssetCache.set(key, img);
  return img;
}

function countRoomBlack565(buf, { x0 = 0, y0 = 97, w = 240, h = 206 } = {}) {
  let black = 0;
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const i = (y * 240 + x) * 4;
      if (rgb565Of(buf[i], buf[i + 1], buf[i + 2]) === 0) black += 1;
    }
  }
  return black;
}

function makeRoomRenderHarness(customMapsJson = mapsJson) {
  const maps = loadMaps(customMapsJson);
  const session = new GameSession({
    mapsJson: customMapsJson,
    spritesJson,
    catalogsJson,
    linkedTextJson,
    imageDimensions: sharedImageDimensions,
    gamePack: ROP1_PACK,
    nativeRandom: createPack1NativeRandom(),
  });
  let menuOpen = false;
  let minimapOpen = false;
  const fb = createSoftwareCanvas(240, 400);
  const renderer = new Renderer(fb.canvas);
  renderer.loadImage = async (url, format, opts) => loadDecodedAsset(url, format, opts);
  renderer.renderMinimapOverlay = async () => 'painted';
  const c = vm.createContext({
    GAME_PACK: ROP1_PACK,
    INSPECT: false,
    ROP1_HUD_DESCRIPTOR,
    STANDARD_BORDER,
    STANDARD_FILL_ALPHA,
    session,
    maps,
    sprites: sharedSprites,
    manifest: sharedManifest,
    catalogs: sharedCatalogs,
    imageDimensions: sharedImageDimensions,
    iconItems: [],
    renderer,
    canvas: fb.canvas,
    request: 1,
    gameFrame: 0,
    pageIndex: 0,
    revealShown: 0,
    choiceOwner: null,
    acquireOwner: null,
    mg: null,
    paused: false,
    halt: null,
    armedUseSlot: null,
    useCursorArmed: false,
    lastDialogueKey: null,
    lastSnap: null,
    lastGeometry: null,
    lastPanelSig: null,
    menuReturnPaint: null,
    menuRepaintWanted: null,
    quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    quickSaveGen: 0,
    QUICKSAVE_PHASE_DONE: 2,
    QUICKSAVE_NOTICE_WIDTH: 140,
    QUICKSAVE_DONE_TEXT_ID: 28,
    QUICKSAVE_SAVING_TEXT_ID: 27,
    nativeCursorOwner: null,
    pendingActions: [],
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuitSave: null,
    pagesCache: { textbox: null, nativeTextboxRetired: false, nativeRawOffset: 0, nativePagePending: false },
    nativeMenu: {
      isOpen: () => menuOpen,
      snapshot: () => ({ open: menuOpen, epoch: 1, rev: 0 }),
    },
    minimapController: {
      isOpen: () => minimapOpen,
      forceClose: () => { minimapOpen = false; },
    },
    gate: { isCurrent: (token) => token === c.request },
    portraits: { step: () => {} },
    timerRun: { running: false, minutes: 0, remainingMs: 0, expiredWhilePaused: false },
    resolveInitialBg,
    resolveSceneLayout,
    viewportGeometry,
    dialogueLayout,
    planHudForSnapshot,
    hitTestHudBottom,
    groupChildren,
    singleImage,
    directionParts,
    safeDirectionParts,
    effectImagePlacement,
    portraitPlacement,
    describeCursor,
    flashlightRadiusFor,
    eligibleRoomEdge,
    hitTest,
    inspectAt,
    isRoomIdle,
    tryRoomEdge,
    useTransferredItemOn,
    invertCountForSnapshot,
    overlayForSnapshot,
    syncChoiceOwner: () => null,
    acquireModelForPopup: () => null,
    popupForSnapshot: () => null,
    timerRemainingMs: () => 0,
    getProfileName: () => null,
    roomFloorForMap: () => null,
    mapTitleText: () => '',
    quickSaveOwnsInput: () => Boolean(c.quickSaveState),
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    frameErrorOwnsGameplay: () => false,
    tapUsesItem: () => false,
    consumeEntryEffects: () => {},
    dialogueKeyOf: () => null,
    syncPlacedBank: () => {},
    ensureTrack: () => {},
    trackKeyFor: () => null,
    nativeMenuArtAvailable: () => true,
    nativeTitleReturnOwnsInput: () => false,
    processNativeQuitSaveRender: () => true,
    beginOverviewMenuRender: () => true,
    preflightMenuComposition: async () => ({ status: 'ready', prepared: {} }),
    commitMenuComposition: () => true,
    composeMenuFrame: async ({ renderRoom }) => ((await renderRoom({})) ? 'painted' : 'stale'),
    closeNativeMenuSilent: () => { menuOpen = false; },
    syncChrome: () => {},
    notify: () => {},
    pauseWithBoundary: (err) => { throw err; },
    wrapHalt: (err) => new Error(err?.message ?? String(err)),
    takeOwnedAction: (a) => a,
    shouldPauseTimerOnConfirm: () => false,
    pauseTimer: () => {},
    runAction: (_name, fn) => fn(c.request),
  });
  loadFunctions(c, [
    'createPaintOwner',
    'createPlacedSpriteTracker',
    'normalizePlacedFrame',
    'childItems',
    'bgRecordName',
    'mapSpriteDraws',
    'cursorForSnapshot',
    'placedDrawsForScene',
    'buildSceneState',
    'currentNativeCursorOwner',
    'queueNativeWorldPoint',
    'consumeNativeWorldPoint',
    'processNativeCursorInput',
    'syncNativeCursorMovementMode',
    'nativeCursorPaintReceipt',
    'finishNativeCursorPaint',
    'confirmAt',
    'paintNativeMinimap',
    'renderGame',
  ]);
  c.paintOwner = c.createPaintOwner();
  c.placedSprites = c.createPlacedSpriteTracker();
  return {
    session,
    c,
    renderer,
    fb,
    setMenuOpen: (v) => { menuOpen = v; },
    setMinimapOpen: (v) => { minimapOpen = v; },
  };
}

function drainRoomEntryToIdle(session) {
  let guard = 0;
  while (session.snapshot().status === 'waiting') {
    guard += 1;
    assert.ok(guard < 500, `entry event did not settle on map ${session.mapId}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'title') {
      for (let i = 0; i < 24; i += 1) session.didRender();
      session.tick();
    } else if (session.wait === 'animation') {
      const sp = session.snapshot().effectSprite;
      if (sp && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else {
      session.tick();
    }
  }
}

test('S03-V01 native binary proof: OUT camera states 7 and 5 read/increment cam[0x49] while IN states 8 and 6 read cam[0x47]', () => {
  const apk = fs.readFileSync(path.join(ROOT, 'roomofprey1_64bit_v6.apk'));
  const elf = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const word = createElfWordReader(elf);

  // Map_setBlind 0x4e748: cam[0x49] = 0, cam[0x47] = type
  assert.equal(word(0x4e78c), 0xe3a03000, '0x4e78c: mov r3, #0');
  assert.equal(word(0x4e790), 0xe5c43049, '0x4e790: strb r3, [r4, #0x49]');
  assert.equal(word(0x4e794), 0xe5c41047, '0x4e794: strb r1, [r4, #0x47]');

  // Map_SetEffCoverOut 0x4e8d4: cam[0x49] = 0, cam[0x47] = type
  assert.equal(word(0x4e938), 0xe5c46049, '0x4e938: strb r6, [r4, #0x49]');
  assert.equal(word(0x4e93c), 0xe5c45047, '0x4e93c: strb r5, [r4, #0x47]');

  // drawMap blind states 7/8 (0x4fd24): state 7 reads cam[0x49] and post-increments it
  assert.equal(word(0x4fd24), 0xe3520007, '0x4fd24: cmp r2, #7');
  assert.equal(word(0x4fd3c), 0x05d38049, '0x4fd3c: ldrbeq r8, [r3, #0x49]');
  assert.equal(word(0x4fd44), 0x15d3b047, '0x4fd44: ldrbne fp, [r3, #0x47]');
  assert.equal(word(0x4fde8), 0xe3520007, '0x4fde8: cmp r2, #7');
  assert.equal(word(0x4fdf0), 0xe5d63049, '0x4fdf0: ldrb r3, [r6, #0x49]');
  assert.equal(word(0x4fdf4), 0xe2833001, '0x4fdf4: add r3, r3, #1');
  assert.equal(word(0x4fdf8), 0xe5c63049, '0x4fdf8: strb r3, [r6, #0x49]');

  // drawMap cover states 5/6 (0x4fe00): state 5 reads cam[0x49] and post-increments it
  assert.equal(word(0x4fe00), 0xe3520005, '0x4fe00: cmp r2, #5');
  assert.equal(word(0x4fe18), 0x05d21049, '0x4fe18: ldrbeq r1, [r2, #0x49]');
  assert.equal(word(0x4fe1c), 0x15d21047, '0x4fe1c: ldrbne r1, [r2, #0x47]');
  assert.equal(word(0x4ffdc), 0xe3530005, '0x4ffdc: cmp r3, #5');
  assert.equal(word(0x4ffec), 0xe5d63049, '0x4ffec: ldrb r3, [r6, #0x49]');
  assert.equal(word(0x4fff0), 0xe2833001, '0x4fff0: add r3, r3, #1');
  assert.equal(word(0x4fff4), 0xe5c63049, '0x4fff4: strb r3, [r6, #0x49]');
});

test('S03-V01 Map 4 per-frame room black-pixel counts match APK cam[0x49] sequences for 41(105) and 45(106,0)', async () => {
  const runMap4Script = async (scriptHex) => {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    m4.functions.chunks.find((f) => f.id === 6).hex = scriptHex;
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);

    const full206 = [];
    const tenStripesThenCovered = [];
    const remainderB13 = [];
    for (let k = 0; k < 10; k += 1) {
      h.session.tick();
      h.c.lastSnap = h.session.snapshot();
      await h.c.renderGame(h.c.request, null, true);
      const totalBlack = countRoomBlack565(h.fb.buf, { x0: 0, y0: 97, w: 240, h: 206 });
      const stripeBlack = countRoomBlack565(h.fb.buf, { x0: 0, y0: 97, w: 240, h: 200 });
      const remBlack = countRoomBlack565(h.fb.buf, { x0: 0, y0: 297, w: 240, h: 6 });
      full206.push(totalBlack);
      tenStripesThenCovered.push(h.c.lastSnap.covered ? totalBlack : stripeBlack);
      remainderB13.push(remBlack);
      if (h.c.lastSnap.covered) break;
    }
    return { full206, tenStripesThenCovered, remainderB13 };
  };

  // 41(105) -> 29 69: APK sequence on the 10 native stripes is 2149 11251 20485 29671 38820 then 49440;
  // Approved ROP1-B13 adds min(h, 6) * 240 = 0, 960, 1440, 1440, 1440 across y=297..302 on frames 0..4.
  const blindOut = await runMap4Script('2969');
  assert.deepEqual(blindOut.tenStripesThenCovered, [2149, 11251, 20485, 29671, 38820, 49440]);
  assert.deepEqual(blindOut.remainderB13, [0, 960, 1440, 1440, 1440, 1440]);
  assert.deepEqual(blindOut.full206, [2149, 12211, 21925, 31111, 40260, 49440]);

  // 45(106,0) -> 2d 6a 00: APK sequence is 4040 12366 18656 25988 33993 42361 then 49440.
  // Approved ROP1-B156 (S04-V02): the pack-1 body is floor(span*k/total), so the
  // count-6 wipe on the 206-row room grows 34/68/103/137/171 and the final
  // effect frame covers the whole room (native step 34*5 = 170).
  const coverOut = await runMap4Script('2d6a00');
  assert.deepEqual(coverOut.full206, [4040, 12366, 18656, 26201, 34239, 42561, 49440]);
});

test('S03-V01 real shipped room-exit chunks match APK frame-by-frame through moveEdge + renderGame', async () => {
  const cases = [
    // Map 1 chunk 6: 45(105,0), 25(0) via bottom edge 2
    { mapId: 1, edge: 2, expected: [4680, 15004, 24423, 33351, 40942, 49440] },
    // Map 4 chunk 6: 45(105,0), 25(3) via bottom edge 2
    { mapId: 4, edge: 2, expected: [4040, 14401, 21561, 30784, 41369, 49440] },
    // Map 2 chunk 6: 45(105,3), 25(1) right-to-left wipe via left edge 3
    // (174-wide room): Approved ROP1-B156 spreads the body over floor(174*k/5).
    { mapId: 2, edge: 3, expected: [39910, 40612, 43093, 47279, 49434, 49440] },
    // Map 7 chunk 9: 41(105), 25(2) blind-out via bottom edge 2
    { mapId: 7, edge: 2, expected: [4508, 14088, 23151, 31959, 40699, 49440] },
  ];

  for (const { mapId, edge, expected } of cases) {
    const h = makeRoomRenderHarness();
    h.session.enterMap(mapId);
    drainRoomEntryToIdle(h.session);
    assert.equal(h.session.moveEdge(edge), true, `Map ${mapId} edge ${edge} dispatches exit event`);

    const counts = [];
    for (let frame = 0; frame < 10; frame += 1) {
      h.session.tick();
      h.c.lastSnap = h.session.snapshot();
      await h.c.renderGame(h.c.request, null, true);
      counts.push(countRoomBlack565(h.fb.buf));
      if (h.c.lastSnap.covered) break;
    }
    assert.deepEqual(counts, expected, `Map ${mapId} exit black-pixel sequence`);
  }
});

test('S03-V01 renderGame host paths: mid-event, cursor-dispatched suffix, stale/menu/minimap drawMap paints', async () => {
  // 1. Mid-event out-effect (after dialogue retirement inside EventMgr_tick):
  //    tick 0 sets counter = 5, drawCount = 0 AFTER tickMovie, so frame 0 paints
  //    drawCount = 0 (counter = 5) and frames 1..5 paint drawCount = 1..5 (counter = 4..0)
  //    before frame 6 sets covered = true.
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    // 39(0) caption dialogue -> 41(105) blind-out
    m4.functions.chunks.find((f) => f.id === 6).hex = '27002969';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    assert.equal(h.session.snapshot().wait, 'dialogue');

    // Retire dialogue inside tick path (simulating EventMgr_tick advancing past text into 41(105))
    h.session.dialogue = null;
    h.session.wait = null;
    h.session.pump();
    assert.equal(h.session.snapshot().mapEffect.counter, 5);
    assert.equal(h.session.snapshot().mapEffect.drawCount, 0);

    const drawCountsSeen = [];
    const blackCounts = [];
    // Frame 0: render before next tickMovie (counter = 5, drawCount = 0 -> 1)
    h.c.lastSnap = h.session.snapshot();
    drawCountsSeen.push(h.c.lastSnap.mapEffect.drawCount);
    await h.c.renderGame(h.c.request, null, true);
    blackCounts.push(countRoomBlack565(h.fb.buf));

    // Subsequent EventMgr_Render frames (counter = 4..0 -> covered)
    for (let k = 0; k < 6; k += 1) {
      h.session.tick();
      h.c.lastSnap = h.session.snapshot();
      drawCountsSeen.push(h.c.lastSnap.mapEffect?.drawCount ?? 'covered');
      await h.c.renderGame(h.c.request, null, true);
      blackCounts.push(countRoomBlack565(h.fb.buf));
      if (h.c.lastSnap.covered) break;
    }
    assert.deepEqual(drawCountsSeen, [0, 1, 2, 3, 4, 5, 'covered']);
    // Frame 0: h=0 (2149); Frames 1..4: h=4,8,12,16; Frame 5: h=20 (49440); Frame 6: covered (49440)
    assert.deepEqual(blackCounts, [2149, 12211, 21925, 31111, 40260, 49440, 49440]);
  }

  // 2. Cursor-dispatched out-effect inside drawMap (Cursor_doingOkKey via nativeCursorPaint):
  //    suffix paints drawCount = 0 in that same drawMap, commitMapEffectDraw advances
  //    drawCount to 1 even though !cursorDispatchedInMap skips didRender(), and next
  //    EventMgr_Render paints drawCount = 1.
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [
      { id: 0, hex: 'fb50006400141406' },
      { id: 6, hex: '06' },
    ];
    m4.zones = [{ x: 80, y: 100, w: 20, h: 20, eventId: 6 }];
    m4.functions.chunks.find((f) => f.id === 6).hex = '2969';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    h.session.touchMoveTo(89, 110);
    h.c.lastSnap = h.session.snapshot();
    h.c.confirmAt(h.c.lastSnap.cursor);
    h.c.processNativeCursorInput(h.c.request);

    // Advance cursor confirmation frames 0..3; frame 4 dispatches inside drawMap
    for (let i = 0; i < 4; i += 1) {
      h.c.lastSnap = h.session.snapshot();
      await h.c.renderGame(h.c.request, null, true);
    }
    assert.equal(h.session.wait, 'mapEffect', '4th confirmation frame dispatched 41(105) inside drawMap');
    assert.equal(h.session.snapshot().mapEffect.counter, 5, 'EventMgr_tickEvent has not decremented counter yet');
    assert.equal(h.session.snapshot().mapEffect.drawCount, 1, 'suffix drawMap paint incremented cam[0x49] from 0 to 1');
    // 2149 background black + 47 black outline pixels on the confirmation cursor sprite = 2196 (0 blind stripes).
    assert.equal(countRoomBlack565(h.fb.buf), 2196, 'dispatch frame painted drawCount=0 (no blind stripes)');

    // Next scheduled EventMgr_Render: tick decrements counter 5->4, paints drawCount=1 (h=4 -> 12211)
    h.session.tick();
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 12211);
    assert.equal(h.session.snapshot().mapEffect.drawCount, 2);
  }

  // 3. Stale render does NOT advance drawCount; notebook GMenuFrame_drawMap and
  //    MiniMap drawMap DO advance drawCount once per owned room paint.
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    m4.functions.chunks.find((f) => f.id === 6).hex = '2969';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    h.session.tick();
    h.c.lastSnap = h.session.snapshot();
    assert.equal(h.session.snapshot().mapEffect.drawCount, 0);

    // Stale render returns non-painted -> drawCount stays 0
    const realRender = h.renderer.render.bind(h.renderer);
    h.renderer.render = async () => ({ status: 'stale' });
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(h.session.snapshot().mapEffect.drawCount, 0, 'stale render must not advance cam[0x49]');
    h.renderer.render = realRender;

    // Notebook GMenuFrame_drawMap paint -> drawCount 0 -> 1
    h.setMenuOpen(true);
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(h.session.snapshot().mapEffect.drawCount, 1, 'GMenuFrame_drawMap advances cam[0x49] once');
    h.setMenuOpen(false);

    // MiniMap drawMap paint -> drawCount 1 -> 2
    h.setMinimapOpen(true);
    const mmStatus = await h.c.paintNativeMinimap({ rooms: [] }, {});
    assert.equal(mmStatus, 'painted');
    assert.equal(h.session.snapshot().mapEffect.drawCount, 2, 'MiniMap drawMap advances cam[0x49] once');
    h.setMinimapOpen(false);
  }
});

test('S03-V01 preservation: IN states, flash, shake, Approved ROP1-B138, serialize/deserialize, and Packs 2-6 stay unchanged', async () => {
  // 1. IN states (41(5) blind mode 0 / state 8 and 45(6,0) coverIn / state 6), flash (48(5)), and shake (49(3))
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    m4.functions.chunks.find((f) => f.id === 6).hex = '2905';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    assert.equal(h.session.snapshot().mapEffect.drawCount, undefined, 'IN blind does not attach drawCount');
    h.session.tick(); // counter 5 -> 4, h = 4 * 4 = 16
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 40260, 'IN blind frame 0 paints counter(4)*step(4)=16px');
  }
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    m4.functions.chunks.find((f) => f.id === 6).hex = '2d0600';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    assert.equal(h.session.snapshot().mapEffect.drawCount, undefined, 'coverIn does not attach drawCount');
    h.session.tick(); // counter 6 -> 5, L = floor(206*5/6) = 171 (Approved ROP1-B156)
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 42561, 'coverIn frame 0 paints floor(206*5/6)=171px + 3 soft bands');
  }
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    // 48(3) flash (30 03) -> 49(2) shake (31 02)
    m4.functions.chunks.find((f) => f.id === 6).hex = '30033102';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    assert.equal(h.session.snapshot().mapEffect.kind, 'flash');
    assert.equal(h.session.snapshot().mapEffect.drawCount, undefined);
    h.session.tick(); // counter 3 -> 2 (even -> fills black)
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 49440, 'even flash counter fills show box');
    h.session.tick(); // counter 2 -> 1 (odd -> skips flash fill)
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 2149, 'odd flash counter leaves room uncovered');
    h.session.tick(); // counter 1 -> 0
    h.session.tick(); // settle
    h.session.tick(); // advances to 49(2) shake
    assert.equal(h.session.snapshot().wait, 'shake');
    h.session.tick();
    assert.equal(h.session.snapshot().shake.callsLeft, 2);
  }

  // 2. Mid-effect serialize() / deserialize() preserves drawCount
  {
    const opts = {
      mapsJson: {
        maps: [{
          id: 900,
          imageId: 0,
          doors: [],
          sprites: [],
          conditions: { chunks: [{ id: 0, hex: '01' }] },
          functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2d6900' }] },
          strings: { entries: [] },
        }],
      },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack: ROP1_PACK,
    };
    const s = new GameSession(opts);
    s.enterMap(900);
    s.tick();
    s.didRender();
    s.tick();
    s.didRender();
    assert.equal(s.snapshot().mapEffect.drawCount, 2);
    const restored = GameSession.deserialize(s.serialize(), opts);
    assert.equal(restored.snapshot().mapEffect.drawCount, 2);
  }

  // 3. Approved ROP1-B138: skipped cover-out / cover-in pair clears covered without painting
  {
    const s = new GameSession({
      mapsJson: {
        maps: [{
          id: 900,
          imageId: 0,
          doors: [],
          sprites: [],
          conditions: { chunks: [{ id: 0, hex: '01' }] },
          functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2d69002d0500' }] },
          strings: { entries: [] },
        }],
      },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack: ROP1_PACK,
    });
    s.enterMap(900);
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.snapshot().covered, false);
    assert.equal(s.snapshot().mapEffect, null);
  }

  // 4. Packs 2-6 keep drawCount undefined and paint progress * step
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const s = new GameSession({
      mapsJson: {
        maps: [{
          id: 900,
          imageId: 0,
          doors: [],
          sprites: [],
          conditions: { chunks: [{ id: 0, hex: '' }] },
          functions: { chunks: [{ id: 0, hex: '' }] },
          strings: { entries: [] },
        }],
      },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack: pack,
    });
    s.enterMap(900);
    s.funcQueue.push({ id: 1, pc: 0, instructions: [{ opcode: 41, operands: [105] }] });
    s.pump(true);
    s.tick(); // counter 5 -> 4 -> progress = 1 -> h = 4
    const fx = s.snapshot().mapEffect;
    assert.equal(fx.drawCount, undefined, `Pack ${pack.id} must not attach Pack-1 drawCount`);
    const fills = [];
    const host = Object.create(Renderer.prototype);
    host.ctx = { fillStyle: '#000', fillRect: (...r) => fills.push(r) };
    host.paintMapEffect(fx);
    assert.equal(fills[0][3], 4, `Pack ${pack.id} retains progress(1)*step(4)=4px on first frame`);
  }
});
