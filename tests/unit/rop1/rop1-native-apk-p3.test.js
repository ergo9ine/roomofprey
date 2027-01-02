// Consolidated unit suite (8 source files): tests/unit/rop1/rop1-native-apk-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { createPack1NativeRandom, PACK1_NATIVE_RANDOM_INITIAL, pack1NativeRandom } from '../../../src/packs/rop1/domain/native-random.js';
import { isRoomIdle, movePlayerCursor, NativeCursorInput, resolveSceneLayout } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../../../src/game/registry.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { miniSurfaceFbOf } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { ASCII_ADVANCE, ASCII_BASELINE_SHIFT, ASCII_COLS, ASCII_EXTENT, ASCII_ROWS, createBitmapFont, KOREAN_COLS, KOREAN_ROWS } from '../../../src/platform/classic/font.js';
import { describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { hitTestHudBottom } from '../../../src/platform/classic/native-hud.js';
import { native565SurfaceFor } from '../../../src/packs/rop1/presentation/render/native-presentation.js';
import { confirmationPlan } from '../../../src/packs/rop1/presentation/render/native-title-menu.js';
import { dialogueLayout, exactIconAdvances } from '../../../src/platform/classic/scene.js';
import * as textModule from '../../../src/platform/classic/text.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { groupChildren, loadManifest, singleImage } from '../../../src/resources/assets.js';
import { getKeywordDsc, loadCatalogs } from '../../../src/resources/catalogs.js';
import { getLinkedText } from '../../../src/resources/linked-text.js';
import * as linkedTextModule from '../../../src/resources/linked-text.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { indexNamedResources, parseVfs, resourceHash } from '../../../scripts/lib/vfs.js';
import { keywordDetailPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { createKeywordDetail } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { createMiniExitHost, loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readReviewedNative } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { readPack1ApkMember } from '../../../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { createAudioOwner } from '../../../src/packs/rop1/adapters/audio.js';
import { createRop1HostContext, makeStubCtx, readRop1HostFile, readRop1HostSources } from '../../helpers/rop1-host-test-harness.js';
import { miniHost } from '../../helpers/s21-mini-host.js';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs, { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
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

// --- tests/rop1-s09-v01-studio-romanised-dialogue.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s09-v01-studio-romanised-dialogue", async () => {
/**
 * Approved ROP1-B119 (S09-V01, round 10): map-51 studio romanised dialogue lines
 * draw lowercase a-i as t/RFTE Latin glyphs instead of c/RPT1 UI help icons,
 * while help pages and every other string retain the native icon mapping.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_DrawTextAnchorH3 (0x47b1c): 0x47e20..0x47e2c (`sub r2, r3, #0x61;
 *   and r1, r2, #0xff; cmp r1, #8; bls 0x48480`) sends 'a'..'i' (0x61..0x69)
 *   into 0x48480..0x484ec (`Gbm_DrawGbmImg(_imgHelpIcon, char - 0x61,
 *   pixelPen - 3, y, 9)` + `Gbm_getWidth`), whereas non-icon ASCII
 *   (0x47e30..0x47ed0) reads `_fontEnglish[(char - 32) * 11 + row]` (`t/RFTE`,
 *   loaded by HF_Initialize 0x47520 at 0x475d4..0x47600), draws at `y + 2`,
 *   and advances logical/pixel pens by +7 (wrap extent +6 at 0x47e0c).
 * - HF_GetByteLenPrintable (0x4732c): counts every non-escape ASCII byte as +7
 *   (0x47404) with wrap extent +6 (0x473f0).
 * - EventMgr_setTextScript (0x37584): op37 arm at 0x37718..0x3773c stores the
 *   speaker byte into `_evtPfIdx` and calls `EventMgr_setTextBox(textId, 0)`
 *   (0x36b9c) with no icon-disable switch in the APK.
 */

const { drawLaidOutPage, layoutText } = textModule;
const STUDIO_MAP_ID = 51;
const STUDIO_TEXT_IDS = [196, 197, 200, 201];

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);

const fontJson = readAssetJson('font');
const font = createBitmapFont(fontJson);
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const catalogs = readAssetJson('catalogs');

const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const iconAdvances = exactIconAdvances(rpt1Icons.map((img) => img.width));

const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}

function readZipEntry(zipBytes, entryName) {
  let eocd = zipBytes.length - 22;
  while (eocd >= 0 && zipBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  const total = zipBytes.readUInt16LE(eocd + 10);
  let pos = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < total; i += 1) {
    assert.equal(zipBytes.readUInt32LE(pos), 0x02014b50);
    const method = zipBytes.readUInt16LE(pos + 10);
    const compSize = zipBytes.readUInt32LE(pos + 20);
    const nameLen = zipBytes.readUInt16LE(pos + 28);
    const extraLen = zipBytes.readUInt16LE(pos + 30);
    const commentLen = zipBytes.readUInt16LE(pos + 32);
    const localOff = zipBytes.readUInt32LE(pos + 42);
    const name = zipBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      const localNameLen = zipBytes.readUInt16LE(localOff + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(start, start + compSize);
      return method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing APK entry: ${entryName}`);
}

/** Software 240x400 pixel raster + icon call recorder. */
function createSoftwareFrame(w = 240, h = 400) {
  const glyphMask = new Uint8Array(w * h);
  const iconMask = new Uint8Array(w * h);
  const iconDraws = [];
  const ctx = {
    fillStyle: '#ffffff',
    fillRect(x, y, rw, rh) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y), 'glyph pixel coordinates must be integers');
      for (let yy = y; yy < y + rh; yy += 1) {
        if (yy < 0 || yy >= h) continue;
        for (let xx = x; xx < x + rw; xx += 1) {
          if (xx >= 0 && xx < w) glyphMask[yy * w + xx] = 1;
        }
      }
    },
    drawImage(art, x, y) {
      iconDraws.push({ index: art.index, x, y, width: art.width, height: art.height });
      for (let yy = y; yy < y + art.height; yy += 1) {
        if (yy < 0 || yy >= h) continue;
        for (let xx = x; xx < x + art.width; xx += 1) {
          if (xx >= 0 && xx < w) iconMask[yy * w + xx] = 1;
        }
      }
    },
  };
  return { ctx, glyphMask, iconMask, iconDraws, w, h };
}

/** Independent t/RFTE + Korean pixel oracle for a revealed page at (originX, originY). */
function expectedGlyphMaskForPage(page, originX, originY, w = 240, h = 400) {
  const mask = new Uint8Array(w * h);
  for (const line of page.lines) {
    for (const item of line.items) {
      if (item.kind !== 'glyph') continue;
      const g = font.glyphForChar(item.char);
      assert.notEqual(g.kind, 'missing', `unexpected missing glyph for ${JSON.stringify(item.char)}`);
      const px = originX + (item.drawX ?? item.x);
      const py = originY + (item.y ?? 0);
      if (g.kind === 'ascii') {
        for (let row = 0; row < ASCII_ROWS; row += 1) {
          const bits = g.rowBytes[row];
          for (let col = 0; col < ASCII_COLS; col += 1) {
            if ((bits & (0x80 >> col)) !== 0) {
              const xx = px + col;
              const yy = py + ASCII_BASELINE_SHIFT + row;
              if (xx >= 0 && xx < w && yy >= 0 && yy < h) mask[yy * w + xx] = 1;
            }
          }
        }
      } else {
        for (let row = 0; row < KOREAN_ROWS; row += 1) {
          const bits = (g.bytes[2 * row] << 8) | g.bytes[2 * row + 1];
          for (let col = 0; col < KOREAN_COLS; col += 1) {
            if ((bits & (0x8000 >> col)) !== 0) {
              const xx = px + col;
              const yy = py + row;
              if (xx >= 0 && xx < w && yy >= 0 && yy < h) mask[yy * w + xx] = 1;
            }
          }
        }
      }
    }
  }
  return mask;
}

/** Build a live host dialogue harness on the real modular dialogue lane. */
function createDialogueHost(session, { textRevealMode = 'basic' } = {}) {
  const ctx = createRop1HostContext({
    session,
    bitmapFont: font,
    iconAdvances,
    textRevealMode,
    pagesCache: { key: null, pages: [], textbox: null, nativeTextboxRetired: false, nativeRawOffset: 0, nativePagePending: false },
    pageIndex: 0,
    revealShown: 0,
    gameFrame: 0,
    choiceOwner: null,
  });

  return {
    ctx,
    renderCurrentFrame() {
      const snap = session.snapshot();
      const layout = dialogueLayout(snap, snap.effectSprite !== null);
      assert.ok(layout, 'dialogue layout must exist while waiting on dialogue');
      const pages = ctx.pagesForDialogue(snap, layout);
      const page = pages[Math.min(ctx.pageIndex, pages.length - 1)];
      const sliced = ctx.slicePageForReveal(page, ctx.revealShown, layout);
      const frame = createSoftwareFrame();
      const drawResult = drawLaidOutPage(frame.ctx, font, sliced, layout.origin.x, layout.origin.y, {
        drawIcon: (c, index, x, y) => c.drawImage(rpt1Icons[index], Math.round(x), Math.round(y)),
      });
      // S06-02 (r36 S06): pack-1 mirror carries the page's own characters
      // (no icon word, no soft-wrap space); packs 2-6 keep the port text.
      const srText = ctx.laidOutPageText(sliced, 1);
      return { snap, layout, pages, page, sliced, frame, drawResult, srText };
    },
    stepTypewriter(dialogueAtTickStart = session.dialogue) {
      const snap = session.snapshot();
      return ctx.tickDialogueReveal(snap, dialogueAtTickStart, null);
    },
  };
}

function drainSessionUntilIdle(session) {
  for (let guard = 0; guard < 1000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else {
      session.tick();
    }
  }
  assert.equal(session.snapshot().status, 'done');
}

test('APK binary and VFS pin HF_DrawTextAnchorH3 icon branch and t/RFTE a-i glyph bitmaps', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  const elf = readZipEntry(apkBytes, 'assets/guest/libroomofprey1.arm32');
  // HF_DrawTextAnchorH3 0x47e20..0x47e2c: 'a'..'i' -> 0x48480 icon branch.
  assert.equal(elf.readUInt32LE(0x47e20), 0xe2432061, 'sub r2, r3, #0x61');
  assert.equal(elf.readUInt32LE(0x47e24), 0xe20210ff, 'and r1, r2, #0xff');
  assert.equal(elf.readUInt32LE(0x47e28), 0xe3510008, 'cmp r1, #8');
  assert.equal(elf.readUInt32LE(0x47e2c), 0x9a000193, 'bls 0x48480');
  // HF_GetByteLenPrintable 0x473f0 / 0x47404: ASCII wrap extent +6, printable advance +7.
  assert.equal(elf.readUInt32LE(0x473f0), 0xe2843006, 'add r3, r4, #6');
  assert.equal(elf.readUInt32LE(0x47404), 0xe2844007, 'add r4, r4, #7');
  // EventMgr_setTextScript op37 arm 0x37718..0x37738 -> EventMgr_setTextBox(textId, 0) 0x36b9c.
  const blSetTextBox = elf.readUInt32LE(0x37738);
  assert.equal(blSetTextBox >>> 24, 0xeb);
  assert.equal(0x37738 + 8 + ((blSetTextBox << 8) >> 8) * 4, 0x36b9c);

  // VFS t/RFTE holds non-empty 8x11 Latin glyphs for 'a'..'i' matching font.json asciiBytes.
  const vfs = parseVfs(readZipEntry(apkBytes, 'assets/data.vfs.mp3'));
  const rfte = vfs.byHash.get(resourceHash('t/RFTE')).payload;
  assert.equal(rfte.length, 95 * 11);
  assert.deepEqual([...fontJson.asciiBytes], [...rfte]);
  for (const ch of 'abcdefghi') {
    const off = (ch.charCodeAt(0) - 32) * 11;
    const rows = [...rfte.subarray(off, off + 11)];
    assert.ok(rows.some((b) => b !== 0), `t/RFTE glyph '${ch}' must contain ink`);
    assert.ok(rows.every((b) => (b & 0x03) === 0), `t/RFTE glyph '${ch}' fits advance 7 / extent 6`);
  }
});

test('Approved ROP1-B119 marker is present at the port text and dialogue sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'domain', 'patches', 'dialogue-overlay.js'), 'utf8');
  const appSrc = readRop1HostSources();
  assert.match(textSrc, /Approved ROP1-B119 \(S09-V01, round 10\):/);
  assert.match(appSrc, /Approved ROP1-B119 \(S09-V01, round 10\):/);
});

for (const textRevealMode of ['basic', 'word']) {
  test(`map 51 studio hotspot 12 renders lines 196/197/200/201 as t/RFTE Latin glyphs across all ${textRevealMode} typewriter prefixes`, () => {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
    session.loadMap(STUDIO_MAP_ID);
    drainSessionUntilIdle(session);

    // Hotspot 12 (violin examine -> condition chunk 12 default -> function chunk 22)
    // reaches op37 studio lines 196, 197, 200, 201 in normal story play.
    session.inspect(12);
    const host = createDialogueHost(session, { textRevealMode });

    const expectedLines = new Map([
      [196, { profileId: 108, rawText: 'aaabb aabb abd sefg?', lineCount: 1 }],
      [197, { profileId: 105, rawText: 'eeee sdhiwq  dswerls wtrh!!!', lineCount: 1 }],
      [200, { profileId: 0, rawText: 'anyo seng gak he bo ni al gut do gatayo?!?!', lineCount: 2, line1FirstChar: 'o', line1RawIndex: 31 }],
      [201, { profileId: 108, rawText: '...molla boa juesong hap ni da..', lineCount: 2, line1FirstChar: '.', line1RawIndex: 31 }],
    ]);
    const visited = [];

    for (let guard = 0; guard < 500 && session.snapshot().status === 'waiting'; guard += 1) {
      const snap = session.snapshot();
      if (snap.wait !== 'dialogue') {
        if (snap.wait === 'popup') session.dismissPopup();
        else if (snap.wait === 'animation' || snap.wait === 'title') {
          session.didRender();
          session.tick();
        } else {
          session.tick();
        }
        continue;
      }

      const { textId, profileId, mode, face, rawText } = snap.dialogue;
      if (!expectedLines.has(textId)) {
        session.advanceDialogue();
        continue;
      }

      const spec = expectedLines.get(textId);
      visited.push(textId);
      assert.equal(mode, 0);
      assert.equal(profileId, spec.profileId);
      assert.equal(face, null);
      assert.equal(rawText, spec.rawText);

      // Birth frame (0 revealed glyphs): primes pagesCache via real pagesForDialogue.
      const birth = host.renderCurrentFrame();
      assert.equal(birth.pages.length, 1);
      assert.equal(birth.page.lines.length, spec.lineCount);
      assert.equal(birth.drawResult.drawn, 0);
      assert.equal(birth.drawResult.icons, 0);
      assert.equal(birth.frame.iconDraws.length, 0);

      const allItems = host.ctx.flatPageItems(birth.page);
      assert.ok(allItems.length > 0);
      assert.ok(allItems.every((it) => it.kind === 'glyph'), `textId ${textId} must contain only glyph items`);
      assert.ok(
        allItems.some((it) => it.char >= 'a' && it.char <= 'i'),
        `textId ${textId} must contain lowercase a-i glyphs`,
      );
      for (const it of allItems) {
        assert.equal(it.advance, ASCII_ADVANCE);
        assert.equal(it.printableAdvance, ASCII_ADVANCE);
        assert.equal(it.extent, ASCII_EXTENT);
        assert.equal(it.drawX, it.x);
      }

      if (spec.lineCount === 2) {
        assert.equal(birth.page.lines[0].items.length, 31);
        const wrappedFirst = birth.page.lines[1].items[0];
        assert.equal(wrappedFirst.rawIndex, spec.line1RawIndex);
        assert.equal(wrappedFirst.char, spec.line1FirstChar);
        assert.equal(wrappedFirst.x, 0);
        assert.equal(wrappedFirst.drawX, 0);
        assert.equal(wrappedFirst.y, 15);
      }

      // Step through EVERY typewriter prefix to full reveal and verify pixel-exact t/RFTE rendering.
      let prefixSteps = 0;
      const seenCounts = [0];
      while (host.stepTypewriter(session.dialogue)) {
        prefixSteps += 1;
        assert.ok(prefixSteps <= rawText.length + 4, 'typewriter loop must terminate');
        const stepRender = host.renderCurrentFrame();
        seenCounts.push(host.ctx.revealShown);

        // Zero icons on every partial and full typewriter prefix.
        assert.equal(stepRender.drawResult.icons, 0);
        assert.equal(stepRender.frame.iconDraws.length, 0);
        assert.ok(!stepRender.srText.includes('［그림］'), `screen-reader text must not contain icon placeholder: ${stepRender.srText}`);

        // Every pixel on the 240x400 canvas must match the independent t/RFTE glyph oracle.
        const wantMask = expectedGlyphMaskForPage(
          stepRender.sliced,
          stepRender.layout.origin.x,
          stepRender.layout.origin.y,
        );
        assert.deepEqual(stepRender.frame.glyphMask, wantMask, `textId ${textId} prefix step ${prefixSteps} pixel mismatch`);
      }

      assert.ok(prefixSteps >= 4, `expected multiple typewriter prefixes for textId ${textId}`);
      assert.equal(seenCounts.at(-1), allItems.length, `full reveal reached for textId ${textId}`);

      const finalRender = host.renderCurrentFrame();
      // S06-02 (r36 S06): pack-1 soft wraps add no space; only a literal
      // ';' hard break becomes one space. These studio lines have no ';'.
      const expectedSr = (() => {
        let out = '';
        finalRender.page.lines.forEach((line, i) => {
          const text = line.items.map((it) => it.char).join('');
          out += (i === 0 ? '' : (finalRender.page.lines[i - 1].hardBreak === true ? ' ' : '')) + text;
        });
        return finalRender.page.lines.length === 0 ? '' : out;
      })();
      assert.equal(finalRender.srText, expectedSr);
      // At least 50 lit Latin glyph pixels must be painted on the final frame.
      const totalLitPixels = finalRender.frame.glyphMask.reduce((acc, v) => acc + v, 0);
      assert.ok(totalLitPixels >= 50, `expected lit glyph pixels for textId ${textId}, got ${totalLitPixels}`);

      session.advanceDialogue();
    }

    assert.deepEqual(visited, STUDIO_TEXT_IDS);
  });
}

test('in-game SYSTEM help pages and notebook keyword help pages still render c/RPT1 help icons', () => {
  // 1. In-game tutorial dialogue help pages (map 0 entry: textId 62 & 63) via GameSession + host dialogue path.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(0);
  const host = createDialogueHost(session, { textRevealMode: 'basic' });
  const helpDialogues = new Map();

  for (let guard = 0; guard < 500 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait !== 'dialogue') {
      if (snap.wait === 'popup') session.dismissPopup();
      else if (snap.wait === 'animation' || snap.wait === 'title') {
        session.didRender();
        session.tick();
      } else {
        session.tick();
      }
      continue;
    }
    const { textId } = snap.dialogue;
    if (textId === 62 || textId === 63) {
      host.renderCurrentFrame();
      while (host.stepTypewriter(session.dialogue)) {
        // Reveal full page through production tickDialogueReveal.
      }
      const full = host.renderCurrentFrame();
      helpDialogues.set(textId, full);
    }
    session.advanceDialogue();
  }

  // Map 0 textId 62 ('...[SYSTEM : 키워드 파일(2/2)]... 단축아이콘 b로 ... 단축아이콘 g...') draws icons 1 ('b') and 6 ('g').
  const help62 = helpDialogues.get(62);
  assert.ok(help62, 'map 0 tutorial help textId 62 must be reached');
  assert.equal(help62.drawResult.icons, 2);
  assert.deepEqual(
    help62.frame.iconDraws.map((d) => [d.index, d.width]),
    [[1, 30], [6, 8]],
  );
  // S06-02 (r36 S06): pack-1 icons draw c/RPT1 pictures with no added
  // characters (HF_DrawTextAnchorH3 0x48480), so the mirror has no word.
  assert.ok(!help62.srText.includes('［그림］'), `pack1 mirror has no icon word: ${help62.srText}`);

  // Map 0 textId 63 ('...[SYSTEM : 퀵 세이브]... 단축아이콘 h...') draws icon 7 ('h').
  const help63 = helpDialogues.get(63);
  assert.ok(help63, 'map 0 tutorial help textId 63 must be reached');
  assert.equal(help63.drawResult.icons, 1);
  assert.deepEqual(
    help63.frame.iconDraws.map((d) => [d.index, d.width]),
    [[7, 10]],
  );

  // 2. Notebook keyword description help page (i/RDI6_touch keyword 2 & 3) via production secondaryCanvasAdapter.
  const renderKeywordHelp = (id) => {
    const frame = createSoftwareFrame();
    frame.ctx.canvas = { width: frame.w, height: frame.h };
    frame.ctx.getImageData = (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
    frame.ctx.putImageData = () => {};
    frame.ctx.strokeRect = () => {};
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs: loadCatalogs(catalogs) });
    const plan = keywordDetailPlan(detail);
    const c = createRop1HostContext({
      GAME_PACK: { id: 1 },
      renderer: { ctx: frame.ctx, font, drawAnchored() {}, drawRunText() {} },
    });
    const fullRpt1 = rpt1Record.imageIds.map((imageId, index) => ({ ...imageById.get(imageId), index }));
    c.commitSecondaryOverlay({ plan, groups: { rpt1: rpt1Icons, 'c/RPT1': fullRpt1 }, live: 0 });
    return frame.iconDraws;
  };
  assert.deepEqual(
    renderKeywordHelp(2).map(({ index, x, y }) => [index, x, y]),
    [[1, 26, 74], [6, 88, 104]],
  );
  assert.deepEqual(
    renderKeywordHelp(3).map(({ index, x, y }) => [index, x, y]),
    [[1, 26, 74], [5, 88, 119]],
  );
});

test('icon opt-out is strictly scoped to Pack 1 map-51 op37 text ids 196, 197, 200, 201', () => {
  assert.equal(typeof textModule.isDialogueIconsEnabled, 'function');
  assert.equal(textModule.STUDIO_ROMANISED_MAP_ID, 51);
  assert.deepEqual([...textModule.STUDIO_ROMANISED_TEXT_IDS], [196, 197, 200, 201]);
  const { isDialogueIconsEnabled } = textModule;
  for (const textId of [196, 197, 200, 201]) {
    assert.equal(isDialogueIconsEnabled({ packId: 1, mapId: 51, textId, mode: 0, profileId: 108 }), false);
    // Pack 2+ untouched.
    assert.equal(isDialogueIconsEnabled({ packId: 2, mapId: 51, textId, mode: 0, profileId: 108 }), true);
    // Other maps untouched.
    assert.equal(isDialogueIconsEnabled({ packId: 1, mapId: 0, textId, mode: 0, profileId: 108 }), true);
    // Non-op37 modes, portraits (op35), closeups (op36), and choice bodies (profileId: null) keep native icons.
    assert.equal(isDialogueIconsEnabled({ packId: 1, mapId: 51, textId, mode: 1, profileId: null }), true);
    assert.equal(isDialogueIconsEnabled({ packId: 1, mapId: 51, textId, mode: 2, profileId: null }), true);
    assert.equal(isDialogueIconsEnabled({ packId: 1, mapId: 51, textId, mode: 3, profileId: null }), true);
    assert.equal(isDialogueIconsEnabled({ packId: 1, mapId: 51, textId, mode: 0, profileId: 6, face: { a: 6, faceId: 6, motion: 2 } }), true);
    assert.equal(isDialogueIconsEnabled({ packId: 1, mapId: 51, textId, mode: 0, profileId: null, closeup: { id: 1 } }), true);
    assert.equal(isDialogueIconsEnabled({ packId: 1, mapId: 51, textId, mode: 0, profileId: null }), true);
  }
  // Neighbouring text ids on map 51 keep native icon mapping.
  for (const textId of [195, 198, 199, 202]) {
    assert.equal(isDialogueIconsEnabled({ packId: 1, mapId: 51, textId, mode: 0, profileId: 108 }), true);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-r9-01-dry-fractional-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-r9-01-dry-fractional-clock", async () => {
// S13-R9-01: Dry uses integer millisecond samples for both input callbacks and
// render frames.
// Native evidence (libroomofprey1.arm32):
// - MIDASKernelManager::currentTime (0x690b8) / MC_knlCurrentTime (0x620bc):
//   0x690c8 loads uint16 millitm; 0x690cc..0x690e0 returns seconds*1000 + millitm (int64).
// - MiniGame_KeyPressed (0x53ff0): 0x54020 samples MC_knlCurrentTime, 0x5403c stores
//   _lMouseCTime, and 0x54080..0x5408c subtracts integer heat[sel].
// - MiniGame_KeyReleased (0x53f20): 0x53f88..0x53f94 stamps integer releaseTime[sel].
// - MiniGame_KeyProc (0x542ac): 0x543ac..0x543c0 (>400 gate at 0x54d18) and
//   0x543dc..0x54424 sample MC_knlCurrentTime and write integer heat[sel].
// - MiniGame_Dry_getBackMotion (0x5288c, DRY_RELEASE_TIME 0x6e620): returns
//   motions 1/2/3 (stages 0/1/2) at exact integer thresholds 500/1000/1500ms.

const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const ALL_SPRITES = JSON.parse(
  readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'),
).sprites;

function runNativeDryClockOracle() {
  const py = [
    'import io, json, struct, sys, zipfile',
    'from pathlib import Path',
    'root = Path.cwd()',
    "sys.path[:0] = [str(root / '.analysis/native-audit/deps'), str(root / '.analysis/rop1/unicorn-runtime')]",
    'from elftools.elf.elffile import ELFFile',
    'from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE',
    'from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_LR, UC_ARM_REG_PC, UC_ARM_REG_SP',
    "with zipfile.ZipFile(root / 'roomofprey1_64bit_v6.apk') as apk:",
    "    elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))",
    'u = Uc(UC_ARCH_ARM, UC_MODE_ARM)',
    'u.mem_map(0, 0x100000); u.mem_map(0x1000000, 0x200000); u.mem_map(0x3000000, 0x10000)',
    'for seg in elf.iter_segments():',
    "    if seg['p_type'] == 'PT_LOAD': u.mem_write(seg['p_vaddr'], seg.data())",
    "syms = {s.name: s['st_value'] for s in elf.get_section_by_name('.symtab').iter_symbols() if s.name}",
    'def rd(a, fmt="I"): return struct.unpack("<" + fmt, u.mem_read(a, struct.calcsize(fmt)))[0]',
    'def wr(a, v, fmt="I"):',
    '    n = struct.calcsize(fmt)',
    '    u.mem_write(a, struct.pack("<" + fmt, (v & ((1 << (8 * n)) - 1)) if fmt.isupper() else v))',
    'ext = {}',
    'for sec in elf.iter_sections():',
    "    if sec['sh_type'] != 'SHT_REL': continue",
    "    st = elf.get_section(sec['sh_link'])",
    '    for rel in sec.iter_relocations():',
    "        k = rel['r_info_type']",
    '        if k not in (2, 21, 22): continue',
    "        s = st.get_symbol(rel['r_info_sym']); addr = s['st_value']",
    '        if not addr:',
    '            if s.name not in ext: ext[s.name] = 0x3001000 + len(ext) * 4',
    '            addr = ext[s.name]',
    "        if k == 2: addr += rd(rel['r_offset'])",
    "        wr(rel['r_offset'], addr)",
    'ftime_queue = [(100, 100), (100, 600), (100, 600), (100, 600), (101, 100), (101, 100), (101, 100), (101, 600), (101, 600), (101, 600), (101, 601)]',
    'def on_ftime():',
    '    tp = u.reg_read(UC_ARM_REG_R0); sec, ms = ftime_queue.pop(0)',
    '    wr(tp, sec, "i"); wr(tp + 4, ms, "H"); return 0',
    'hooks = {ext["ftime"]: on_ftime}',
    'def hook(uc, addr, size, _):',
    '    if addr in hooks:',
    '        res = hooks[addr]()',
    '        if res is not None:',
    '            uc.reg_write(UC_ARM_REG_R0, res & 0xffffffff)',
    '            uc.reg_write(UC_ARM_REG_R1, (res >> 32) & 0xffffffff)',
    '        uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))',
    'u.hook_add(UC_HOOK_CODE, hook)',
    'def call(name, *args):',
    '    u.reg_write(UC_ARM_REG_SP, 0x11fff00); u.reg_write(UC_ARM_REG_LR, 0x3000000)',
    '    for r, a in zip((UC_ARM_REG_R0, UC_ARM_REG_R1), args): u.reg_write(r, a & 0xffffffff)',
    '    u.emu_start(syms[name], 0x3000000, timeout=2000000, count=100000)',
    '    return u.reg_read(UC_ARM_REG_R0) | (u.reg_read(UC_ARM_REG_R1) << 32)',
    'dry = 0x1000000; info = 0x1001000',
    'wr(syms["_iIDMiniDry"], dry); wr(syms["_iIDMiniInfo"], info)',
    'wr(info + 12, 255, "B"); wr(syms["_iCurMiniIdx"], 1, "B")',
    'got = 0x54000 + 8 + rd(0x54094); wr(rd(got + rd(0x54098)), -9999, "i")',
    'call("MiniGame_KeyPressed", -5)',
    'stages = []',
    'for _ in range(3):',
    '    call("MiniGame_KeyProc")',
    '    h = rd(dry + 8, "q")',
    '    m = call("MiniGame_Dry_getBackMotion", h & 0xffffffff, (h >> 32) & 0xffffffff) & 0xffffffff',
    '    wr(dry + 0x9e, (m - 1) & 0xff, "B")',
    '    stages.append({"heat": h, "stage": m - 1})',
    'call("MiniGame_KeyReleased", -5)',
    'print(json.dumps({"stages": stages, "releasedAt": rd(dry + 0x68, "q"), "delay": rd(dry + 0x38, "q")}))',
  ].join('\n');
  const env = { ...process.env, PYTHONIOENCODING: 'utf-8' };
  delete env.PYTHONPATH;
  const res = spawnSync(process.execPath, ['scripts/run-python.mjs', '-c', py], {
    cwd: ROOT, env, encoding: 'utf8', timeout: 30000, windowsHide: true,
  });
  assert.equal(res.status, 0, `${res.error ?? ''}\n${res.stderr}`);
  return JSON.parse(res.stdout);
}

test('S13-R9-01: production Dry mount with fractional performance.now() matches native stage thresholds and steam draw', async (t) => {
  const native = runNativeDryClockOracle();
  assert.deepEqual(native, {
    stages: [
      { heat: 500, stage: 0 },
      { heat: 1000, stage: 1 },
      { heat: 1500, stage: 2 },
    ],
    releasedAt: 101601,
    delay: 10000,
  });

  const perfDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let perfNow = 100005.9;
  Object.defineProperty(globalThis, 'performance', {
    configurable: true,
    value: { now: () => perfNow },
  });
  t.after(() => {
    if (perfDescriptor) Object.defineProperty(globalThis, 'performance', perfDescriptor);
    else delete globalThis.performance;
  });

  const h = await miniHost(t, 1);
  h.c.state.assets.sprites = new Map(ALL_SPRITES.map((entry) => [entry.name, entry]));

  const loading = h.c.mountMinigame(1);
  // Publish art/resources at a fractional timestamp so setReady() anchors on performance.now().
  perfNow = 100010.8;
  await h.release();
  await loading;

  const ctl = h.c.mg.controller;
  const session = h.c.mg.session;
  const frameCanvas = h.c.mg.view.currentCanvas();
  const ctx = native565SurfaceFor(frameCanvas, { enabled: true })?.ctx ?? frameCanvas.getContext('2d');
  const steamDraws = [];
  const fb = miniSurfaceFbOf(frameCanvas);
  if (fb && typeof fb.blitImage === 'function') {
    const origBlit = fb.blitImage.bind(fb);
    fb.blitImage = (img, x, y, opts) => {
      if (opts?.nativeAlpha === true && x > 0) steamDraws.push({ x, y });
      return origBlit(img, x, y, opts);
    };
  } else {
    const origPutImageData = ctx.putImageData.bind(ctx);
    ctx.putImageData = (img, x, y) => {
      if (x > 0) steamDraws.push({ x, y });
      return origPutImageData(img, x, y);
    };
  }

  // Dismiss instruction popup with fractional key/render timestamps.
  perfNow = 100020.4;
  ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  perfNow = 100050.9;
  ctl.step();
  ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(session.popup, -1);

  // Hold OK at 100100.75ms -> native integer sample 100100ms.
  perfNow = 100100.75;
  ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });

  // Examine frames at 100600.1ms, 101100.1ms, and 101600.1ms -> exact 500/1000/1500ms thresholds.
  const expectedCoords = [
    { x: 80, y: 134 },
    { x: 71, y: 127 },
    { x: 62, y: 127 },
  ];
  const frameTimes = [100600.1, 101100.1, 101600.1];
  for (let i = 0; i < frameTimes.length; i += 1) {
    steamDraws.length = 0;
    perfNow = frameTimes[i];
    ctl.step();
    assert.equal(session.heat[0], native.stages[i].heat, `frame ${i} heat must match native`);
    assert.equal(session.stages[0], native.stages[i].stage, `frame ${i} stage must match native`);
    assert.deepEqual(
      steamDraws,
      [expectedCoords[i]],
      `frame ${i} must draw the visible steam sprite on the exact threshold frame`,
    );
  }
  assert.equal(Number.isInteger(session.holding.startMs), true, 'hold anchor must be quantized to integer ms');

  // Release at 101601.75ms -> integer release timestamp and hot 10000ms grace.
  perfNow = 101601.75;
  ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(Number.isInteger(session.releasedAt[0]), true, 'release timestamp must be integer ms');
  assert.equal(session.releasedAt[0], 101601 - 100050);
  assert.equal(session.decayDelay[0], native.delay);
});

test('S13-R9-01: initial, hide and resume anchors quantize fractional clocks while preserving monotonic guards', () => {
  const scheduler = { requestFrame: () => 1, cancelFrame() {} };

  // 1. Initial ready anchor before any scheduled render step.
  {
    let clock = 100.9;
    const s = new MiniGameSession({ id: 1 });
    s.dispatch({ type: 'confirm' });
    const ctl = createMiniGameController(s, {
      nativeDryerInput: true, autoStart: false, now: () => clock, scheduler,
    });
    try {
      clock = 150.75;
      ctl.press(0);
      assert.equal(s.holding.startMs, 50);
      clock = 650.1;
      ctl.step();
      assert.equal(s.heat[0], 500);
      assert.equal(s.stages[0], 0);
    } finally {
      ctl.destroy();
    }
  }

  // 2. Deferred setReady() + first render anchor, ordinary pause/resume and app hide/show.
  {
    let clock = 10.9;
    const s = new MiniGameSession({ id: 1 });
    s.dispatch({ type: 'confirm' });
    const ctl = createMiniGameController(s, {
      nativeDryerInput: true, ready: false, autoStart: false, now: () => clock, scheduler,
    });
    try {
      clock = 100.9;
      ctl.setReady();
      clock = 120.9;
      ctl.step();
      clock = 150.75;
      ctl.press(0);
      clock = 650.1;
      ctl.step();
      assert.equal(s.heat[0], 500);
      assert.equal(s.stages[0], 0);

      // Release at fractional time, then app-hide and app-resume across fractional timestamps.
      clock = 651.8;
      ctl.release();
      assert.equal(s.releasedAt[0], 531);
      clock = 700.9;
      ctl.setActive(false, { appNotification: true });
      assert.equal(ctl.now(), 580);
      clock = 1700.4;
      ctl.setActive(true, { appNotification: true });
      ctl.step();
      // Approved ROP1-B379 (S18-01): app Show re-anchors the frame clock, so the 1000ms hidden span (700->1700) never enters nowMs.
      assert.equal(ctl.now(), 580);

      // Monotonic guard: backward clock sample during cooling adds 0 elapsed and never increases heat.
      clock = 1650.9;
      ctl.step();
      assert.equal(ctl.now(), 580);
      assert.equal(s.heat[0], 500);

      // Ordinary pause/resume re-anchors with integer ms and charges exact post-resume threshold.
      clock = 1800.7;
      ctl.pause();
      assert.equal(ctl.now(), 680);
      clock = 5000.9;
      ctl.resume();
      clock = 5100.75;
      ctl.press(1);
      clock = 5600.1;
      ctl.step();
      assert.equal(s.heat[1], 500);
      assert.equal(s.stages[1], 0);
    } finally {
      ctl.destroy();
    }
  }

  // 3. Non-native (semantic) Dry adapter stays unchanged.
  {
    let clock = 100.5;
    const s = new MiniGameSession({ id: 1 });
    s.dispatch({ type: 'confirm' });
    const ctl = createMiniGameController(s, {
      nativeDryerInput: false, autoStart: false, now: () => clock, scheduler,
    });
    try {
      ctl.step();
      ctl.press(0);
      for (let i = 0; i < 3; i += 1) {
        clock += 200.25;
        ctl.step();
      }
      assert.equal(s.heat[0], 600.75);
    } finally {
      ctl.destroy();
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-bgm-ownership.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-bgm-ownership", async () => {
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

/** Minimal fake DOM element for the real minigame view mount. */
class FakeElement extends EventTarget {
  constructor(tag) {
    super();
    this.nodeType = 1;
    this.tagName = String(tag).toUpperCase();
    this.style = {};
    this.dataset = {};
    this.children = [];
    this.parentNode = null;
    this.className = '';
    this.textContent = '';
    this.disabled = false;
    this.width = this.tagName === 'CANVAS' ? 240 : 0;
    this.height = this.tagName === 'CANVAS' ? 400 : 0;
    this._ctx = null;
  }
  append(...nodes) { for (const n of nodes) { n.parentNode = this; this.children.push(n); } }
  appendChild(node) { this.append(node); return node; }
  set innerHTML(_v) { this.children = []; }
  get innerHTML() { return ''; }
  setAttribute() {}
  getAttribute() { return null; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  contains(node) { return node === this || this.children.some((ch) => ch.contains?.(node)); }
  focus() {}
  blur() {}
  scrollIntoView() {}
  closest() { return null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400, right: 240, bottom: 400 }; }
  getContext() {
    if (!this._ctx) { this._ctx = makeStubCtx(); this._ctx.canvas = this; }
    return this._ctx;
  }
}

function fixture(pack = 1) {
  const events = [], players = [];
  const noop = () => {};
  const doc = new FakeElement('document');
  doc.hidden = false;
  doc.activeElement = null;
  doc.createElement = (tag) => new FakeElement(tag);
  globalThis.document = doc;
  if (typeof globalThis.window?.addEventListener !== 'function') globalThis.window = new EventTarget();
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  const panel = doc.createElement('div');
  const fallbackSprite = { parsed: { sequences: [{ frameCount: 1, frames: [] }, { frameCount: 1, frames: [] }] } };
  const spritesMap = new Map();
  spritesMap.get = () => fallbackSprite;
  const manifestStub = {
    audioByName: new Map(Array.from({ length: 100 }, (_, i) => [
      `snd/_S_BG_${String(i).padStart(2, '0')}.ogg`, { src: `bg-${i}.ogg` },
    ])),
  };
  const owner = createAudioOwner({ nativeSoundPool: pack === 1, createPlayer(src) {
    const el = { src, currentTime: src.startsWith('eff-') ? 0 : 42, loop: false, paused: true, readyState: 4,
      play() { this.paused = false; events.push(['play', src, this.loop, this.currentTime]); return Promise.resolve(); },
      pause() { this.paused = true; events.push(['stop', src]); },
      removeAttribute() { this.src = ''; events.push(['free', src]); }, load: noop,
    };
    events.push(['load', src]); players.push(el); return el;
  } });
  const holder = { current: null };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 1, token: 1,
    gate: { issue: () => 1, current: () => 1, isCurrent: (token) => token === holder.current?.request },
    playingBgmKey: null, bgmPlayOk: true,
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    session: { gamePack: { id: pack }, wait: 'minigame' }, mg: null,
    manifest: manifestStub, sprites: spritesMap, catalogs: {},
    dom: { panelMinigame: panel, soundBtn: { textContent: '', setAttribute: noop } },
    doc,
    muted: false, bgmEnabled: true,
    notify: noop,
    pauseTimer: noop, syncChrome: noop,
    timerRun: { minutes: 0 }, lastPanelSig: null,
    pauseWithBoundary: error => { throw error; },
  });
  holder.current = c;
  c.api.audioOwner = owner;
  c.runtime.audioOwner = owner;
  c.audioOwner = owner;
  return { c, events, players };
}

const readAsset = name => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
function shippedSession() {
  const imageDimensions = {};
  for (const image of readAsset('manifest').images) for (const at of image.occurrences) {
    const match = /^mt\/_IMG_M_(\d+)$/.exec(at.recordName ?? '');
    if (match) imageDimensions[Number(match[1])] = { w: image.width, h: image.height };
  }
  return new GameSession({ mapsJson: readAsset('maps'), spritesJson: readAsset('sprites'), imageDimensions });
}

// loadResource 0x5061c/0x5062c selects header BG04 for map110;
// opcode18/loader9 never changes that clip (GameOver_load 0x3e644).
test('S16-V01 shipped map110 keeps header BG04 and its playhead through GameOver', async () => {
  const session = shippedSession();
  session.startNewGame({ route: 1, clearCount: 1 });
  let steps = 0;
  while (session.mapId !== 0 || session.wait === 'loader') {
    assert.ok(++steps < 600);
    if (session.wait === 'dialogue') session.advanceDialogue();
    if (session.wait === 'popup') session.dismissPopup();
    session.tick(); session.didRender(); session.drainEffects();
  }
  assert.equal(session.snapshot().bgm.id, 2, 'opening really selected BG02');
  session.enterMap(110);
  const entry = session.drainEffects();
  assert.equal(entry.some(e => e.type === 'bgm'), false, 'map110 C0 has no script BGM selection');
  const f = fixture(), noop = () => {};
  Object.assign(f.c, {
    session, pendingScriptBgm: null, portraits: { reset: noop }, placedSprites: { reset: noop },
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    timerExpired: false, lastPlacedMapId: 0,
  });
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.processEffects(entry, 1);
  await flush();
  const clip = f.players.at(-1);
  assert.equal(clip.src, 'bg-4.ogg');
  clip.currentTime = 19;
  f.events.length = 0;
  steps = 0;
  while (session.wait !== 'gameover') {
    assert.ok(++steps < 500);
    if (session.wait === 'dialogue') session.advanceDialogue();
    if (session.wait === 'popup') session.dismissPopup();
    session.tick(); session.didRender(); session.drainEffects();
    f.c.lastSnap = session.snapshot();
    f.c.serviceNativeMapBgm(1);
    f.c.ensureTrack(f.c.trackKeyFor(f.c.lastSnap), 1);
  }
  await flush();
  assert.equal(session.snapshot().bgm.id, 2, 'script selection is a separate retained value');
  assert.equal(f.c.desiredTrackKey(), 'bgm:4', 'requests use the native clip owner');
  assert.deepEqual(f.events, []);
  assert.equal(f.players.at(-1), clip);
  assert.equal(clip.currentTime, 19);
});

// MiniGame_LoadRes 0x561d0 dispatch: ID4 selects 0x5623c, which calls
// SM_loadBgSoundClip(2) at 0x56268/0x5626c and SM_PlayBg(1) at 0x56274/
// 0x56278 (the index SM_PlayBg reads back from _iBgIdx). MiniGame_ShowNotify
// 0x53b40/0x53b44 replays that same retained index; no minigame callback
// selects the room/script track. A shell mute/unmute retry must keep the
// mounted minigame's own selection (map22 lock puzzle ID4 = BG02) instead of
// falling back to the stale VM script selection.
test('S16-R11-V01 unmuting during the map22 ID4 lock puzzle retries its own BG02, not the stale script BG03', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.lastSnap = { bgm: { id: 3, enabled: 1 } };
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.c.session.wait = 'minigame';
  f.c.mountMinigame(4);
  await flush();
  assert.equal(f.c.mg?.id, 4);
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  f.events.length = 0;
  assert.equal(f.c.toggleSoundMuted(), true, 'first M mutes');
  assert.equal(f.c.toggleSoundMuted(), false, 'second M unmutes and retries');
  await flush();
  assert.deepEqual(f.events, [
    ['stop', 'bg-2.ogg'],
    ['free', 'bg-2.ogg'],
    ['load', 'bg-2.ogg'],
    ['play', 'bg-2.ogg', true, 0],
  ], 'the retry restarts BG02; the stale script BG03 is never requested');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.equal(f.c.desiredTrackKey(), 'bgm:2', 'the mounted ID4 owns BG02 before the room/VM fallback');
});

test('S16-V01 native loader9 preserves playing index, backup, loop and clip identity', {
  skip: !fs.existsSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL)) && 'original pack-1 APK unavailable',
}, () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const r = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-s16-bgm-native.py', 'gameover-playing'],
    { cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  const native = JSON.parse(r.stdout);
  assert.equal(native.before.index, 4); assert.equal(native.before.playing, 1);
  assert.equal(native.before.backup, 4); assert.notEqual(native.before.clip, 0);
  assert.equal(native.before_loop, 1); assert.equal(native.after_loop, 1);
  assert.deepEqual(native.after, native.before); assert.deepEqual(native.events, []);
});

// EventMgr_onMsgMapEvent 0x397d0 runs C0's first tick BEFORE load/play
// 0x3980c/0x39814. Shipped 117/F0 starts 52(6),49(6): setParam1
// 0x38888 submits EFF06; Map_SetEffShake 0x4f590 vibrates for 500ms.
test('S16-05 shipped final117 dispatches impact and vibration before entry BG07', async () => {
  const session = shippedSession(), entries = [];
  session.enterMap(117);
  let final;
  for (let i = 0; i < 500; i++) {
    const effects = session.drainEffects();
    if (effects.some(e => e.type === 'mapEnter')) entries.push(effects);
    if (effects.some(e => e.type === 'mapEnter') && effects.some(e => e.type === 'sound' && e.soundId === 6)) {
      final = effects; break;
    }
    if (session.wait === 'dialogue') session.advanceDialogue();
    if (session.wait === 'popup') session.dismissPopup();
    session.tick(); session.didRender();
    assert.equal(session.error, null);
  }
  assert.ok(final, 'unmodified F3/F2/F1 scripts reach final F0 without injected flags');
  assert.equal(entries.length, 4);
  const f = fixture(), noop = () => {};
  Object.assign(f.c, {
    session, pendingScriptBgm: null, portraits: { reset: noop }, placedSprites: { reset: noop },
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    timerExpired: false, lastPlacedMapId: 117,
    playEffectSound: id => f.c.audioOwner.playSfx(`eff-${id}.ogg`),
    navigator: { vibrate: ms => f.events.push(['vibrate', ms]) },
  });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: f.c.navigator });
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.events.length = 0;
  f.c.processEffects(final, 1);
  await flush();
  assert.deepEqual(f.events.filter(e => e[0] === 'play' || e[0] === 'vibrate'), [
    ['play', 'eff-6.ogg', false, 0], ['vibrate', 500], ['play', 'bg-7.ogg', true, 0],
  ]);
  assert.deepEqual(f.events.slice(0, 2), [['stop', 'bg-3.ogg'], ['free', 'bg-3.ogg']], 'entry release remains before C0');
});

test('S16 relevant map headers and complete scripts equal the APK VFS', {
  skip: !fs.existsSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL)) && 'original pack-1 APK unavailable',
}, () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const r = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-s16-bgm-native.py', 'corpus'],
    { cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  const corpus = JSON.parse(r.stdout);
  assert.equal(corpus.header110, 4); assert.equal(corpus.final117, '34063106');
  assert.equal(corpus.ids.length, 9);
});

function installLifecycle(f) {
  const { c } = f, noop = () => {};
  Object.assign(c, {
    paused: false,
    pauseTimerForAppHide: noop, resumeTimerAfterAppShow: noop,
    pack1HostBoundary: { flush: noop }, isOptionsAudioHeld: () => false,
    lastSnap: { wait: 'dialogue', bgm: { id: 7, enabled: 1 } },
  });
  // The legacy fixture had no busy-frame delivery, so Hide/Show delivered
  // synchronously; clear the installer-created delivery cells to match.
  c.runtime.pack1FrameDelivery = null;
  if (c.ports && typeof c.ports === 'object') c.ports.pack1FrameDelivery = null;
  if (c.api && typeof c.api === 'object') c.api.pack1FrameDelivery = null;
  c.pack1FrameDelivery = null;
  return hidden => {
    c.doc.hidden = hidden;
    c.doc.dispatchEvent(new Event('visibilitychange'));
  };
}

// releaseMap 0x50bdc + EventMgr_onMsgMapEvent 0x397f4 skip a same index.
// Opcode18 0x39600 -> loader9 0x3dee4; GameOver_load 0x3e644 and its
// Null callbacks at 0x3e5c8 do not request music or run room firstDraw.
test('ROP1-B58 same-track ending keeps music through loader9 and GameOver', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  f.c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  await flush();
  assert.equal(f.players.length, 2, 'the released destination clip is reloaded');
  assert.equal(f.players.at(-1).paused, false);
  f.events.length = 0;
  f.c.session.wait = 'loader';
  f.c.ensureTrack('bgm:2', 1);
  f.c.session.wait = 'gameover';
  f.c.ensureTrack('bgm:2', 1);
  for (let i = 0; i < 4; i++) f.c.serviceNativeMapBgm(1);
  await flush();
  assert.deepEqual(f.events, []);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
});

test('ROP1-B58 EventMgr Show preserves restored ending music and GameOver keeps that clip', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  f.c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  f.c.ensureTrack('bgm:2', 1, { retry: true, nativeShow: true });
  f.c.serviceNativeMapBgm(1); f.c.serviceNativeMapBgm(1);
  await flush();
  const clip = f.players.at(-1);
  clip.currentTime = 31;
  f.events.length = 0;
  f.c.session.wait = 'gameover';
  f.c.ensureTrack('bgm:2', 1);
  assert.deepEqual(f.events, []);
  assert.equal(f.players.at(-1), clip);
  assert.equal(clip.currentTime, 31);
});

test('S16-04 native GameOver loader9 never reserves a silent clip', {
  skip: !fs.existsSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL)) && 'original pack-1 APK unavailable',
}, () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const r = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-s16-bgm-native.py', 'gameover'],
    { cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  const native = JSON.parse(r.stdout);
  assert.deepEqual(native.after, native.before);
  assert.deepEqual(native.events, []);
});

// EventMgr_OnMsgEvent 0x3781c/0x37828 installs ShowNotifySM/HideNotifySM.
// MainFrame_ShowNotifySM 0x4e228 reserves PlayBg(1) even with a null clip;
// EventMgr_Render 0x39690 reloads and timerCB 0x568c8 plays in the same frame.
test('S16-03 real visibility Show reserves the silent cutscene independently of firstDraw', async () => {
  const f = fixture();
  const frame = installFramePump(f);
  const visible = installLifecycle(f);
  f.c.session.wait = 'dialogue';
  f.c.renderGame = () => { f.events.push(['event-render']); return 'painted'; };
  f.c.audioOwner.startBgm('bgm:7', 'bg-7.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  f.c.ensureTrack('bgm:7', 1, { nativeMapLoad: true });
  // The monolith snapshot kept ok=true through the room-transition release,
  // so Hide recorded a live intent and ShowNotifySM reserved at Show; the
  // modular snapshot reports the released clip blocked instead, so establish
  // the same live render intent explicitly for the Show reserve path.
  f.c.audioOwner.deferBgmToRender();
  visible(true); visible(false);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested');
  f.events.length = 0;
  frame();
  await flush();
  assert.deepEqual(f.events, [['load', 'bg-7.ogg'], ['event-render'], ['play', 'bg-7.ogg', true, 0]]);
});

for (const id of [0, 2]) test(`S16-03 mini${id} Null Show resumes its retained clip inside ShowNotify`, async () => {
  const f = fixture();
  const frame = installFramePump(f);
  const visible = installLifecycle(f);
  f.c.session.wait = 'minigame';
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.c.mountMinigame(id);
  f.c.serviceNativeMapBgm(1); f.c.serviceNativeMapBgm(1);
  await flush();
  const clip = f.players.at(-1);
  clip.currentTime = 29;
  visible(true);
  f.events.length = 0;
  visible(false);
  await flush();
  await flush();
  await flush();
  // MainFrame_ShowNotify 0x4e234..0x4e280 unconditionally tail-calls ResumeSound 0x5c3c8.
  // Under Approved ROP1-B95, the retained player resumes inside Show, not at the frame tail.
  assert.deepEqual(f.events, [['play', 'bg-3.ogg', true, 29]], 'MainFrame_ShowNotify 0x4e280 ResumeSound resumes retained clip');
  f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
  frame();
  await flush();
  assert.deepEqual(f.events, [['play', 'bg-3.ogg', true, 29], ['mini-render']]);
  assert.equal(f.players.at(-1), clip, 'the paused native clip is the same element');
  assert.equal(clip.currentTime, 29);
});

function installFramePump(f) {
  const { c } = f;
  const noop = () => {};
  let now = 1000;
  const pumpSession = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, sprites: [], doors: [],
      conditions: { chunks: [{ id: 0, hex: '' }] },
      functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 301, h: 176 } },
  });
  pumpSession.enterMap(900);
  pumpSession.drainEffects();
  // The pump drives Process/tail owners only; the synthetic session tick is
  // inert (tests steer waits through the writable `wait` field + snapshots).
  pumpSession.tick = () => pumpSession.snapshot();
  Object.assign(c, {
    requestAnimationFrame: noop, gameTickMs: 55, lastTick: now, lastPlaytimeTick: 0,
    lastMenuTick: 0, lastQuickRetry: 0, gameFrame: 0, paused: false, halt: null,
    appHidden: false, lastSnap: null, secondary: null,
    quickSaveState: null,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false, epoch: 1, rev: 0 }) },
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, pendingRoomTimerResume: null,
    processNativeTitleReturn: () => false, tickTimer: noop, checkMiniRoomExpiry: noop,
    // MIDASKernelManager::currentTime 0x690b8 reads ftime for timer samples.
    Date: { now: () => now },
    gameTouchClock: () => now,
    session: pumpSession,
    renderGame: () => { f.events.push(['render']); return 'painted'; },
  });
  return () => { now += 60; c.frameLoop(now); };
}

// GameFrame_Process 0x3dd94/0x3ddb0, followed by timerCB 0x568c8:
// frame1 reserves then reloads; frame2 Process plays the inherited clip.
test('S16-02 the completed room frame tail loads before the second Process', async () => {
  const f = fixture();
  const frame = installFramePump(f);
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  f.c.audioOwner.markNativeRoomReturn();
  f.c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  f.events.length = 0;
  frame();
  assert.deepEqual(f.events, [['render'], ['load', 'bg-2.ogg']]);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  frame();
  await flush();
  assert.deepEqual(f.events.slice(2), [['play', 'bg-2.ogg', true, 0], ['render']]);
});

test('S16-01 admitted mini frame tails restore a released reserved clip without a room Process', async () => {
  const f = fixture();
  const frame = installFramePump(f);
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  // Release the room clip before mini entry so no live clip exists to preserve under ROP1-B110.
  f.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  f.c.mountMinigame(2);
  f.events.length = 0;
  f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
  frame();
  assert.deepEqual(f.events, [['mini-render'], ['load', 'bg-3.ogg']]);
  f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
  frame();
  await flush();
  assert.deepEqual(f.events.slice(2), [['mini-render'], ['play', 'bg-3.ogg', true, 0]]);
});

test('S16-02 a held event never fabricates firstDraw, and stale async tails cannot load', async () => {
  const f = fixture();
  const frame = installFramePump(f);
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  f.c.audioOwner.markNativeRoomReturn();
  f.c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  f.events.length = 0;
  f.c.session.wait = 'dialogue';
  f.c.renderGame = () => 'painted';
  frame(); frame();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released');
  assert.deepEqual(f.events, []);
  let finish;
  f.c.session.wait = null;
  f.c.api.nativeFrameLoadBarrier = () => null;
  f.c.renderGame = () => new Promise(resolve => { finish = resolve; });
  frame();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested');
  assert.deepEqual(f.events, [], 'tail waits for this render transaction');
  f.c.request = 2;
  finish('painted');
  await flush();
  assert.deepEqual(f.events, [], 'old frame cannot service the new token');
});

// Approved ROP1-B110 (S16-04, round 9): MiniGame_LoadRes 0x561d8 -> releaseMap
// 0x50b70 -> SM_ReleaseBgSnd 0x50bdc freed the room clip and SM_PlayBg(1) at
// 0x56274/0x56278 + CheckAndPlayBGM 0x5c9f0 (0x5ca8c/0x5ca54) restarted it from
// 0:00 for IDs 0/2. Pack 1 preserves a live room clip across mountMinigame(0/2).
for (const [id, track] of [[0, 2], [0, 3], [2, 3]]) {
  test(`Approved ROP1-B110 (S16-04, round 9): mini${id} preserves live inherited BG0${track}`, async () => {
    const { c, events, players } = fixture();
    c.audioOwner.startBgm(`bgm:${track}`, `bg-${track}.ogg`);
    await flush();
    players[0].currentTime = 17.5;
    c.mountMinigame(id);
    assert.deepEqual(events.slice(2), []);
    assert.equal(c.audioOwner.snapshot().nativeRoomKey, `bgm:${track}`);
    assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'playing');
    assert.equal(c.pack1MinigameTrackKey(id), `bgm:${track}`);
    c.serviceNativeMapBgm(1);
    c.serviceNativeMapBgm(1);
    await flush();
    assert.deepEqual(events.slice(2), []);
    assert.equal(players.length, 1);
    assert.equal(players[0].paused, false);
    assert.equal(players[0].currentTime, 17.5);
    c.ensureTrack(`bgm:${track}`, 1);
    assert.equal(players.length, 1, 'snapshot requests retain the same live native clip');
    assert.equal(players[0].currentTime, 17.5);
  });
}

// Production-path regression for Approved ROP1-B110 (S16-04, round 9):
// Native MiniGame_LoadRes 0x561d0 (0x561d8 bl releaseMap 0x50b70 -> 0x50bdc
// SM_ReleaseBgSnd) freed the room clip and CheckAndPlayBGM 0x5c9f0 (0x5ca8c
// reload, 0x5ca54 PlayBgmSound) restarted it from 0:00 for IDs 0 and 2, while
// MiniGame_ShowNotify 0x53b08 (0x53b1c..0x53b3c) and MiniGame_Render 0x54d88
// (0x55064..0x5506c) leave IDs 0/2 on the inherited room selection.
test('Approved ROP1-B110 (S16-04, round 9): shipped Map 17 mini0 and Map 20 mini2 keep live room BGM across loader 8, Hide/Show and exit while IDs 1/3..6 and Packs 2..6 stay unchanged', async () => {
  async function runProductionRoute(mapId, expectedTrack, expectedMiniId, driveToLoader) {
    const f = fixture();
    const frame = installFramePump(f);
    const visible = installLifecycle(f);
    const session = shippedSession();
    const noop = () => {};
    Object.assign(f.c, {
      session, isRoomIdle, pendingScriptBgm: null, miniLoaderOwner: null,
      portraits: { reset: noop }, placedSprites: { reset: noop }, syncPlacedBank: noop,
      armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
      timerExpired: false, lastPlacedMapId: null, lastMapId: null, lastDialogueKey: null,
      pageIndex: 0, revealShown: 0, pagesCache: { key: null, pages: [] },
      retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, playtimeMs: 0,
      pendingCheckpointPlaytimeResume: null, pendingNativeQuickSave: null,
      pendingNativeMenuOpen: null, pendingQuickSaveIsCurrent: () => false,
      consumeNativeChoicePoint: noop, dialogueKeyOf: () => null,
      tickDialogueReveal: () => false, mapTitleText: () => null,
      playEffectSound: id => f.c.audioOwner.playSfx(`eff-${id}.ogg`),
      navigator: { vibrate: noop }, profile: null, localStorage: {},
      mergeProfile: (_p, x) => x, loadProfile: () => ({}), storeProfile: noop,
      startTimer: noop, stopTimer: noop, resumeTimer: noop,
      renderGame() { session.didRender(); }, wrapHalt: e => e,
      INSPECT: false,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => null, setItem() {}, removeItem() {} },
    });
    f.c.frameLoop.nativeTimer = { period: 55, deadline: 0, epoch: 0, busy: false };
    const bgmEvents = () => f.events.filter(e => typeof e[1] === 'string' && e[1].startsWith('bg-'));

    session.enterMap(mapId);
    f.c.processEffects(session.drainEffects(), 1);
    await flush();
    const advanceToIdleOrLoader = async () => {
      for (let i = 0; i < 250 && (session.wait !== null || session.snapshot().popup) && session.wait !== 'loader'; i++) {
        if (session.wait === 'dialogue') session.advanceDialogue();
        if (session.wait === 'popup') session.dismissPopup();
        frame();
        await flush();
        const held = session.takeHeldAcquisition?.();
        if (held) {
          session.openAcquisitionPopup(held);
          session.dismissPopup();
          frame();
          await flush();
        }
      }
    };
    await advanceToIdleOrLoader();
    assert.equal(session.wait, null);
    const roomClip = f.players.findLast(p => p.src === `bg-${expectedTrack}.ogg`);
    assert.ok(roomClip);
    assert.equal(roomClip.paused, false);
    const heldTime = expectedMiniId === 0 ? 24.75 : 31.25;
    roomClip.currentTime = heldTime;

    await driveToLoader(session, advanceToIdleOrLoader);
    assert.equal(session.wait, 'loader');
    assert.deepEqual(session.pendingLoader, {
      kind: 8, reason: 'event-minigame', originMapId: mapId, miniId: expectedMiniId,
    });
    assert.equal(roomClip.paused, false);
    assert.equal(roomClip.currentTime, heldTime);
    f.events.length = 0;

    // Pump loader 8 through real frameLoop -> gameStep -> mountMinigame(expectedMiniId).
    frame();
    await flush();
    assert.equal(session.wait, 'minigame');
    assert.equal(f.c.mg?.id, expectedMiniId);
    assert.equal(f.players.findLast(p => p.src.startsWith('bg-')), roomClip,
      `mini${expectedMiniId} keeps the live room player instance`);
    assert.equal(roomClip.paused, false);
    assert.equal(roomClip.currentTime, heldTime, `mini${expectedMiniId} does not seek room BGM back to 0`);
    assert.equal(f.c.desiredTrackKey(), `bgm:${expectedTrack}`);
    assert.equal(f.c.pack1MinigameTrackKey(expectedMiniId), `bgm:${expectedTrack}`);
    assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
    assert.deepEqual(bgmEvents(), []);

    // Two regular minigame frame tails keep the same live clip untouched.
    f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
    frame();
    f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
    frame();
    await flush();
    assert.deepEqual(bgmEvents(), []);
    assert.equal(roomClip.currentTime, heldTime);

    // Hide/Show inside mini0/mini2 hold-pauses and resumes at heldTime (ROP1-B95 + ResumeSound 0x5c3c8).
    visible(true);
    assert.equal(roomClip.paused, true);
    f.events.length = 0;
    visible(false);
    await flush();
    assert.deepEqual(f.events, [['play', `bg-${expectedTrack}.ogg`, true, heldTime]],
      'MainFrame_ShowNotify 0x4e280 ResumeSound resumes retained clip');
    f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
    frame();
    await flush();
    assert.deepEqual(f.events, [['play', `bg-${expectedTrack}.ogg`, true, heldTime], ['mini-render']]);
    assert.equal(f.players.findLast(p => p.src.startsWith('bg-')), roomClip);
    assert.equal(roomClip.currentTime, heldTime);

    // Exiting the minigame reserves loader 7 (0x54274..0x5428c) and runs destination mapEnter/C0.
    // Map 17 C0 selects BG03 once flag 73 is set; Map 20 has no C0 BGM override, so its
    // destination index is the same BG03 the minigame kept (Approved ROP1-B245: the live clip
    // continues instead of restarting at 0:00; a different index still reloads at entry).
    f.events.length = 0;
    f.c.mg = null;
    session.resolveMinigame({ id: expectedMiniId, outcome: 'return' });
    f.c.processEffects(session.drainEffects(), 1);
    assert.equal(session.wait, 'loader');
    frame();
    await flush();
    if (mapId === 20) {
      assert.equal(f.players.findLast(p => p.src === `bg-${expectedTrack}.ogg`), roomClip,
        'loader 7 same-index mapEnter keeps the minigame room clip');
      assert.equal(roomClip.currentTime, heldTime);
    } else {
      const exitTrack = 3;
      const reloadedClip = f.players.findLast(p => p.src === `bg-${exitTrack}.ogg`);
      assert.ok(reloadedClip && reloadedClip !== roomClip, 'loader 7 mapEnter loads a different destination room BGM from 0');
      assert.equal(reloadedClip.currentTime, 0);
    }
  }

  // Shipped Map 17 (BG02): F22 -> F21 (item 29) -> F14 -> F11 (flag 73) -> use item 29 on C2 -> F7 opcode 19(0).
  await runProductionRoute(17, 2, 0, async (session, advance) => {
    session.inspect(5); await advance();
    session.inspect(5); await advance();
    session.inspect(2); await advance();
    session.inspect(2); await advance();
    session.selectUseSlot(0);
    session.setCursorType(1);
    session.inspect(2); await advance();
  });

  // Shipped Map 20 (BG03): C6 default branch -> F18 opcode 19(2).
  await runProductionRoute(20, 3, 2, async (session, advance) => {
    session.inspect(6); await advance();
  });

  // Non-inherited Pack 1 minigames (1 -> BG03, 3..6 -> BG02) still replace room BGM from 0:00.
  for (const [id, roomTrack, miniTrack] of [[1, 2, 3], [3, 3, 2], [4, 3, 2], [5, 3, 2], [6, 3, 2]]) {
    const f = fixture();
    f.c.audioOwner.startBgm(`bgm:${roomTrack}`, `bg-${roomTrack}.ogg`);
    await flush();
    f.players[0].currentTime = 15;
    f.events.length = 0;
    f.c.mountMinigame(id);
    await flush();
    assert.deepEqual(f.events, [
      ['stop', `bg-${roomTrack}.ogg`],
      ['free', `bg-${roomTrack}.ogg`],
      ['load', `bg-${miniTrack}.ogg`],
      ['play', `bg-${miniTrack}.ogg`, true, 0],
    ]);
  }

  // Packs 2..6 stay unchanged: mountMinigame(0/2) still stops the previous BGM.
  for (const pack of [2, 3, 4, 5, 6]) {
    for (const id of [0, 2]) {
      const f = fixture(pack);
      f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
      await flush();
      f.events.length = 0;
      f.c.mountMinigame(id);
      await flush();
      assert.deepEqual(f.events, [['stop', 'bg-2.ogg'], ['free', 'bg-2.ogg']]);
    }
  }
});

// Approved ROP1-B59 (S16-07): the APK's zero-initialized retained index is
// replaced by the latest request, so a cold session reserves nothing.
test('S16-01 cold session has no retained index to resolve before any clip existed', async () => {
  const f = fixture();
  f.c.mountMinigame(0);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, null);
  assert.deepEqual(f.events, []);
  f.c.serviceNativeMapBgm(1); f.c.serviceNativeMapBgm(1);
  await flush();
  assert.deepEqual(f.events, [], 'BG00 is not resurrected without a request');
});

test('S16-01 a disabled request supplies the retained index resolved before any clip existed', async () => {
  const f = fixture();
  f.c.bgmEnabled = false;
  f.c.ensureTrack('bgm:3', 1);
  f.c.bgmEnabled = true;
  f.c.mountMinigame(0);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.deepEqual(f.events, []);
  f.c.serviceNativeMapBgm(1); f.c.serviceNativeMapBgm(1);
  await flush();
  assert.deepEqual(f.events, [['load', 'bg-3.ogg'], ['play', 'bg-3.ogg', true, 0]]);
});

for (const mode of ['mini', 'room', 'show']) test(`S16 native ${mode} reservation executes from the APK without inherited PYTHONPATH`, {
  skip: !fs.existsSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL)) && 'original pack-1 APK unavailable',
}, () => {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const r = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-s16-bgm-native.py', mode],
    { cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  const native = JSON.parse(r.stdout);
  const index = mode === 'show' ? 7 : 2;
  assert.deepEqual(native.reservation, { index, clip: 0, playing: 1, backup: index });
  assert.equal(native.tail1.playing, 0);
  assert.notEqual(native.tail1.clip, 0);
  assert.equal(native.tail2.playing, 1);
  assert.deepEqual(native.events.filter(e => e[0] === 'play').map(e => e[2]), [1]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s19-01-first-load-preload.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s19-01-first-load-preload", async () => {
// S19-01: first-load stalls on p/_IMG_G_UI and p/RMGC in the opening.
// Native: LoadFrame_Process 0x4d6d4 state 2 (0x4d808) calls loadCommon 0x5bf24,
// which decodes the boot-resident banks; state 6 (0x4d774) calls
// MenuFrame_Finalize 0x4d790 then loadGameEtc 0x5bebc then Cursor_loadCursor
// 0x31bec before onMsgLoadMap 0x50bfc (0x4d73c). EventMgr_drawDnArrow 0x36114
// draws p/RMGC child 4 (mov r1, #4; bl Gbm_DrawGbmImg 0x3f094).
// Port: p/_IMG_G_UI is already preloaded by preflightNativeCursorLoad
// (S07-V01); p/RMGC must be resident at boot via preflightStartupCommon
// (the loadCommon counterpart), so no opening frame after the loader frame
// waits for a fetch. Both banks are requested with the plain loadImage keys
// their consumers use (legacy Canvas2D helper HUD/arrow, resolveAcquisitionArt).

const ROOT = path.resolve(__TESTS_DIR, '..');
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

function makeRenderer({ presentation = {} } = {}) {
  const cache = new Map();
  const fetches = [];
  const renderer = {
    cache,
    fetches,
    presentation,
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return Promise.resolve(cache.get(key));
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      const canvas = { width: 1, height: 1, __key: key };
      cache.set(key, canvas);
      return Promise.resolve(canvas);
    },
  };
  return renderer;
}

function bootContext({ pack = 1, renderer } = {}) {
  return createRop1HostContext({
    GAME_PACK: { id: pack },
    manifest,
    renderer,
    gate: { issue: () => 1, current: () => 1, isCurrent: () => true },
    splashLive: () => true,
  });
}

function consumerKeysForRecord(name) {
  const record = manifest.recordByName.get(name);
  assert.ok(record, `manifest record ${name} must exist`);
  return (record.imageIds ?? []).map((id) => {
    const img = manifest.imageById.get(id);
    assert.ok(img, `image ${id} for ${name} must exist`);
    return img.src; // consumers use plain loadImage(url, format): no options
  });
}

test('S19-01: pack-1 boot common preloads every p/RMGC child with consumer keys (loadCommon 0x5bf24)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = bootContext({ renderer });
  // Production path: real host preflight at boot.
  const value = await context.preflightStartupCommon('boot');
  assert.equal(value, true, 'pack-1 startup common must resolve true when the gate is current');
  // p/RMGC child 4 is the 9x7 page-end arrow (EventMgr_drawDnArrow 0x36114);
  // all 8 children must already be resident with plain consumer keys.
  const rmgcKeys = consumerKeysForRecord('p/RMGC');
  assert.equal(rmgcKeys.length, 8, 'p/RMGC has 8 children in the shipped manifest');
  for (const k of rmgcKeys) {
    assert.ok(renderer.cache.has(k), `cache must hold p/RMGC key ${k} after boot common preflight`);
  }
  // The first page-end arrow must hit the cache with no fetch.
  const before = renderer.fetches.length;
  const fourth = groupChildren(manifest, 'p/RMGC')[4];
  await renderer.loadImage(fourth.src, fourth.format);
  assert.equal(renderer.fetches.length, before, 'p/RMGC[4] arrow consumer must hit cache with no fetch');
  // cursor banks and HUD bank stay on their own barriers (S07-V01).
  const rmgcSrcs = new Set(groupChildren(manifest, 'p/RMGC').map((i) => i.src));
  assert.ok(renderer.fetches.some((f) => rmgcSrcs.has(f.url)), 'boot common must fetch p/RMGC');
});

test('S19-01: packs 2-6 stay inert (no p/RMGC preload, same barrier is inert)', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const renderer = makeRenderer({ presentation: {} });
    const context = bootContext({ pack, renderer });
    const r1 = await context.preflightStartupCommon('boot');
    assert.equal(r1, null, `pack ${pack} startup common must be inert`);
    const r2 = context.preflightNativeCursorLoad();
    assert.equal(r2, null, `pack ${pack} cursor preload must be inert`);
    assert.equal(renderer.cache.size, 0, `pack ${pack} must not populate cache`);
    assert.equal(renderer.fetches.length, 0, `pack ${pack} must not fetch`);
  }
});

test('S19-01: pack-1 loader-6 barrier preloads p/_IMG_G_UI (already resident at base)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = bootContext({ renderer });
  await context.preflightNativeCursorLoad();
  const uiKeys = consumerKeysForRecord('p/_IMG_G_UI');
  assert.equal(uiKeys.length, 6, 'p/_IMG_G_UI has 6 children in the shipped manifest');
  for (const k of uiKeys) {
    assert.ok(renderer.cache.has(k), `cache must hold p/_IMG_G_UI key ${k} after loader-6 barrier`);
  }
  const before = renderer.fetches.length;
  const ui = groupChildren(manifest, 'p/_IMG_G_UI')[5];
  await renderer.loadImage(ui.src, ui.format);
  assert.equal(renderer.fetches.length, before, 'p/_IMG_G_UI[5] SKIP-label consumer must hit cache with no fetch');
});

test('S19-01: APK pins loadCommon at boot and loadGameEtc in loader 6 (p/RMGC, p/_IMG_G_UI)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  // Uncompressed entry reader (zip local header walk).
  let eocd = apkBytes.length - 22;
  while (eocd >= 0 && apkBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  const total = apkBytes.readUInt16LE(eocd + 10);
  let pos = apkBytes.readUInt32LE(eocd + 16);
  let elf = null;
  for (let i = 0; i < total; i += 1) {
    assert.equal(apkBytes.readUInt32LE(pos), 0x02014b50);
    const compSize = apkBytes.readUInt32LE(pos + 20);
    const nameLen = apkBytes.readUInt16LE(pos + 28);
    const extraLen = apkBytes.readUInt16LE(pos + 30);
    const commentLen = apkBytes.readUInt16LE(pos + 32);
    const localOff = apkBytes.readUInt32LE(pos + 42);
    const name = apkBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === 'assets/guest/libroomofprey1.arm32') {
      const localNameLen = apkBytes.readUInt16LE(localOff + 26);
      const localExtraLen = apkBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      elf = apkBytes.subarray(start, start + compSize);
      break;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.ok(elf, 'guest ELF must exist');
  // LoadFrame_Process 0x4d6d4: state 2 -> loadCommon 0x5bf24 (bl at 0x4d808),
  // state 6 -> MenuFrame_Finalize 0x521b0 (0x4d790), loadGameEtc 0x5bebc
  // (0x4d794), Cursor_loadCursor 0x31bec (0x4d798).
  const blTo = (at) => {
    const w = elf.readUInt32LE(at);
    assert.equal(w >>> 24, 0xeb, `bl at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  assert.equal(blTo(0x4d808), 0x5bf24, 'loader state 2 must call loadCommon');
  assert.equal(blTo(0x4d790), 0x521b0, 'loader state 6 must call MenuFrame_Finalize');
  assert.equal(blTo(0x4d794), 0x5bebc, 'loader state 6 must call loadGameEtc');
  assert.equal(blTo(0x4d798), 0x31bec, 'loader state 6 must call Cursor_loadCursor');
  // EventMgr_drawDnArrow 0x36114: child 4 through Gbm_DrawGbmImg 0x3f094.
  assert.equal(elf.readUInt32LE(0x36168), 0xe3a01004, 'mov r1, #4 (p/RMGC child 4)');
  assert.equal(blTo(0x36170), 0x3f094, 'bl Gbm_DrawGbmImg');
  // The bank literals live beside the rodata: p/RMGC at 0x6e8b0.
  const readStr = (at) => {
    let e = at;
    while (e < at + 32 && elf[e] !== 0) e += 1;
    return elf.subarray(at, e).toString('latin1');
  };
  assert.equal(readStr(0x6e8b0), 'p/RMGC');
  assert.equal(readStr(0x6e850), 'p/_IMG_G_UI');
  // p/RMGC child 4 is the 9x7 arrow.
  const rmgc = groupChildren(manifest, 'p/RMGC');
  assert.deepEqual([rmgc[4].width, rmgc[4].height], [9, 7]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s19-approved-opening-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s19-approved-opening-text", async () => {
/**
 * Approved ROP1-B292 (S19-02): the second-cycle opening dialogue shows four
 * misspelled words of the shipped map text: '오랫만이다' (105:15), '낚시대'
 * (105:19, 105:21), '캥기는' (106:14), '폭싹' (105:10).
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - EventMgr_getString 0x35280 serves mf/_FILE_M_105 / mf/_FILE_M_106 strings
 *   verbatim (offset = index + sum of length bytes at 0x35218), so the APK
 *   prints the shipped words as-is. The strings below are the VFS copies.
 * - The port (src/render/text.js, APPROVED_OPENING_TEXT) serves the standard
 *   spellings '오랜만이다', '낚싯대를', '켕기는', '폭삭' for those map/text
 *   ids only; the same words elsewhere (e.g. map 112 string 2, map 50
 *   string 101) stay as shipped.
 */

const SERVED_TEXT_OVERRIDES = completeness.SERVED_TEXT_OVERRIDES ?? {};
// The production composition (tokenizeRawText): tutorial-icon corrections
// first, then opening-text corrections.
const serveApproved = (rawText, opts) => approvedOpeningText(textModule.approvedTutorialIconText(rawText, opts), opts);

const { layoutText } = textModule;
const approvedOpeningText = (rawText, opts) => {
  assert.equal(typeof textModule.approvedOpeningText, 'function', 'src/render/text.js must export approvedOpeningText');
  return textModule.approvedOpeningText(rawText, opts);
};

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);

const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');

const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const iconAdvances = exactIconAdvances(rpt1Icons.map((img) => img.width));

const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}

const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;

/** B292 entries: [mapId, textId, shipped word, standard word]. */
const B292 = [
  [105, 15, '오랫만이다', '오랜만이다'],
  [105, 19, '낚시대를', '낚싯대를'],
  [105, 21, '낚시대를', '낚싯대를'],
  [106, 14, '캥기는', '켕기는'],
  [105, 10, '폭싹', '폭삭'],
];

function layoutShape(rawText, mapId, textId) {
  const laid = layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId: 1,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    widths: laid.pages.map((p) => p.lines.map((l) => l.width)),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

function drainDialoguePairs(session) {
  const pairs = [];
  for (let guard = 0; guard < 6000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') {
      pairs.push(snap);
      session.advanceDialogue();
    } else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  assert.equal(session.snapshot().status, 'done');
  return pairs;
}

/** B292 expected corrected strings (105:10 also carries the B293 fix). */
const B292_EXPECTED = new Map([
  [15, '마음이 동한다.;이런 느낌은 오랜만이다.'],
  [19, '}낚싯대를 꺼내어 두 손으로 잡고 무릎으로 부러뜨려 버렸다.&'],
  [21, '}부러진 낚싯대를 던져버린 남자는 주머니에 손을 꽂고 휘파람을 불며 저택으로 향했다.&'],
  [10, '뭣하러 저런 폭삭 무너지려는 건물에 들어가는 거야.'],
]);
const B292_EXPECTED_106 = new Map([
  [14, '게다가 초대라는 것도 영 수상하고, 오란다고 다 온 댁들도 어딘가 켕기는 게 있겠지.'],
]);

test('ROP1-B292 correction is scoped to Pack 1 and the exact shipped map/text ids', () => {
  for (const [mapId, textId, oldWord] of B292.map(([m, t, o]) => [m, t, o])) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = (mapId === 105 ? B292_EXPECTED : B292_EXPECTED_106).get(textId);
    assert.ok(corrected, `map ${mapId}:${textId} has a pinned corrected string`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId }), corrected);
    // Omitted dialogue identity still matches by exact shipped text.
    assert.equal(approvedOpeningText(shipped), corrected);
    // Packs 2-6 keep the shipped spelling.
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped);
    // Wrong ids keep the shipped spelling.
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped);
  }
  // A different string under the same ids is never rewritten.
  assert.equal(approvedOpeningText('마음이 든다.;이런 느낌은 오랫만이다.', { packId: 1, mapId: 105, textId: 15 }),
    '마음이 든다.;이런 느낌은 오랫만이다.');
  // Approved ROP1-B302 (S20-03) now corrects map 112 string 2 as well
  // ('오랫만' -> '오랜만'); the B292 scoping note above is superseded there.
  const other = mapText(112, 2);
  assert.ok(other.includes('오랫만'), 'map 112 string 2 ships 오랫만');
  assert.equal(approvedOpeningText(other, { packId: 1, mapId: 112, textId: 2 }), '여러분 안녕! 오랜만입니다.');
});

test('ROP1-B292 layout serves the corrected words with identical page breaks', () => {
  for (const [mapId, textId, oldWord, newWord] of B292) {
    const shipped = mapText(mapId, textId);
    const corrected = shipped.replace(oldWord, newWord);
    const laid = layoutText(shipped, {
      font,
      width: 218,
      maxLines: 3,
      iconWidths: rpt1Icons.map((img) => img.width),
      packId: 1,
      mapId,
      textId,
    });
    const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
    assert.ok(glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    // Same-glyph-count swaps cannot move a wrap: compare before/after shape.
    // (layoutText always applies the pack-1 correction, so compare against a
    // pack-2 pass which keeps the shipped text.)
    const shippedShape = layoutText(shipped, {
      font,
      width: 218,
      maxLines: 3,
      iconWidths: rpt1Icons.map((img) => img.width),
      packId: 2,
      mapId,
      textId,
    });
    assert.equal(laid.pages.length, shippedShape.pages.length, `map ${mapId}:${textId} page count`);
    assert.deepEqual(laid.pages.map((p) => p.lines.length),
      shippedShape.pages.map((p) => p.lines.length), `map ${mapId}:${textId} lines per page`);
  }
});

test('ROP1-B292 production path: second-cycle opening dialogues lay out corrected words', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(105);
  const pairs = drainDialoguePairs(session);
  const reached = new Set(pairs.map((s) => `${s.mapId}:${s.dialogue?.textId}`));
  for (const [mapId, textId, oldWord, newWord] of B292) {
    const snap = pairs.find((s) => s.mapId === mapId && s.dialogue?.textId === textId);
    assert.ok(snap, `second-cycle opening must reach map ${mapId}:${textId}`);
    assert.equal(snap.dialogue.rawText, mapText(mapId, textId), 'session serves the shipped rawText');
    const shape = layoutShape(snap.dialogue.rawText, mapId, textId);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
  assert.ok(reached.size > 0);
});

/** B293 entries: [mapId, textId, shipped word, standard word] (106:17 has two). */
const B293 = [
  [106, 52, '아닌 듯 하다', '아닌 듯하다'],
  [106, 54, '알텐데요', '알 텐데요'],
  [106, 62, '세번째의', '세 번째의'],
  [106, 9, '불안해 하는', '불안해하는'],
  [105, 3, '인적없는', '인적 없는'],
  [105, 6, '안하던', '안 하던'],
  [105, 10, '들어가는거야', '들어가는 거야'],
  [105, 14, '한 두 녀석이', '한두 녀석이'],
  [106, 6, '듯 해.', '듯해.'],
  [106, 17, '듣자하니', '듣자 하니'],
  [106, 17, '아닌 듯 하다', '아닌 듯하다'],
  [106, 21, '짭새 뿐이었지', '짭새뿐이었지'],
  [106, 26, '수 밖엔', '수밖엔'],
  [106, 32, '몸쓰는', '몸 쓰는'],
  [106, 34, '이 곳에서', '이곳에서'],
  [106, 38, '이 때는', '이때는'],
];

/**
 * B293 strings whose +/- one-space edit moves a line break by exactly one
 * glyph (measured at production geometry, dialogueLayout wrapWidth 218).
 * Key: 'mapId:textId' -> per-page [corrected nospace lines, shipped nospace
 * lines]. All other B293 strings keep every break.
 */
const B293_MOVED = new Map([
  ['106:62', [[
    ['[SYSTEM:키워드파일(2/2)]', '', '단축아이콘로메뉴를연뒤세번', '째의[키워드파일]항목에서확인할수', '있다.', '단축아이콘', '-위내용은키워드로다시확인할수있', '습니다.'],
    ['[SYSTEM:키워드파일(2/2)]', '', '단축아이콘로메뉴를연뒤세번째', '의[키워드파일]항목에서확인할수', '있다.', '단축아이콘', '-위내용은키워드로다시확인할수있', '습니다.'],
  ]]],
  ['106:9', [[
    ['불안해하는승아를곁눈질하며몸을일으', '켰다.'],
    ['불안해하는승아를곁눈질하며몸을일', '으켰다.'],
  ]]],
  ['105:14', [[
    ['..한두녀석이들어가는게아니다이거', '지.'],
    ['..한두녀석이들어가는게아니다이', '거지.'],
  ]]],
  ['106:26', [[
    ['서로들도와가며헤쳐나가는수밖엔없겠', '군.'],
    ['서로들도와가며헤쳐나가는수밖엔없', '겠군.'],
  ]]],
  ['106:32', [[
    ['몸쓰는일은그쪽이하고,난머리를', '쓰겠다이거지.'],
    ['몸쓰는일은그쪽이하고,난머리를쓰', '겠다이거지.'],
  ]]],
  ['106:34', [[
    ['[SYSTEM:2회차이후(1/2)]', '', '새로운등장인물[하무열]이등장함.', '사건의진상을밝히고이곳에서빠져나갈', '수있음.', '바뀐대화내용과새로등장하는키워드', '에유념하며진행.'],
    ['[SYSTEM:2회차이후(1/2)]', '', '새로운등장인물[하무열]이등장함.', '사건의진상을밝히고이곳에서빠져나', '갈수있음.', '바뀐대화내용과새로등장하는키워드', '에유념하며진행.'],
  ]]],
  ['106:38', [[
    ['[SYSTEM:2회차키워드(2/3)]', '', '이때는키워드의제목만볼수있으며내', '용은[미입수키워드]로표시됨.', '키워드를입수하면내용확인이가능해지', '며선택지나진행에따라얻을수없는', '키워드도있음.'],
    ['[SYSTEM:2회차키워드(2/3)]', '', '이때는키워드의제목만볼수있으며', '내용은[미입수키워드]로표시됨.', '키워드를입수하면내용확인이가능해지', '며선택지나진행에따라얻을수없는', '키워드도있음.'],
  ]]],
]);

test('ROP1-B293 correction is scoped to Pack 1 and the exact shipped map/text ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B293) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong id keeps shipped spacing`);
  }
  // String 10 carries both B292 and B293 fixes on the same shipped string.
  const ten = mapText(105, 10);
  assert.equal(approvedOpeningText(ten, { packId: 1, mapId: 105, textId: 10 }),
    '뭣하러 저런 폭삭 무너지려는 건물에 들어가는 거야.');
  // String 17 carries two B293 fixes.
  const seventeen = mapText(106, 17);
  assert.equal(approvedOpeningText(seventeen, { packId: 1, mapId: 106, textId: 17 }),
    '}듣자 하니 초대를 받은 건 나와 승아만이 아닌 듯하다.&');
  // The same words elsewhere belong to other surfaces and stay as shipped.
  // Approved ROP1-B320 (S20-06) corrects map 50 #101 ('듯 하다') and
  // map 17 #67 ('듯 해.'), and ROP1-B321 corrects 24 #11 / 101 #32 /
  // 109 #33 ('이 곳'). Map 50 #31 ('두 개 뿐' / '수 밖') is corrected by
  // ROP1-B319 (both joins together, 3 -> 2 lines), so it does not stay
  // as shipped here.
  {
    const other = mapText(50, 31);
    assert.ok(other.includes('수 밖엔'), 'map 50:31 ships 수 밖엔');
    assert.ok(!approvedOpeningText(other, { packId: 1, mapId: 50, textId: 31 }).includes('수 밖엔'),
      'map 50:31 serves 수밖엔 (ROP1-B319)');
  }
});

test('ROP1-B293 production path: opening dialogues lay out corrected spacing with identical wraps', () => {
  const drain = (clearCount) => {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session.loadMap(105);
    return drainDialoguePairs(session);
  };
  const first = drain(0);
  const second = drain(1);
  const all = [...first, ...second];
  const reached = new Set(all.map((s) => `${s.mapId}:${s.dialogue?.textId}`));
  for (const [mapId, textId, oldWord, newWord] of B293) {
    const snap = all.find((s) => s.mapId === mapId && s.dialogue?.textId === textId);
    assert.ok(snap, `opening must reach map ${mapId}:${textId}`);
    assert.ok(reached.has(`${mapId}:${textId}`));
    assert.equal(snap.dialogue.rawText, mapText(mapId, textId), 'session serves the shipped rawText');
    // Production geometry (dialogueLayout) drives both layouts.
    const layout = dialogueLayout(snap, snap.effectSprite !== null);
    assert.ok(layout, `dialogue layout must exist for map ${mapId}:${textId}`);
    const opts = {
      font,
      width: layout.wrapWidth,
      maxLines: layout.maxLines,
      iconWidths: rpt1Icons.map((img) => img.width),
      mapId,
      textId,
    };
    const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
    const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
    assert.ok(glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
    // Wrap check at real production geometry. A +/- one-space edit only
    // shifts a line width by 7 px, but a line within 7 px of full moves its
    // break by exactly one glyph. Pages and line counts never change; pin
    // every moved break explicitly below (reported in result.json) and
    // require all other lines to keep the same non-space glyphs.
    const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
    assert.equal(laid.pages.length, shippedLaid.pages.length, `map ${mapId}:${textId} page count`);
    const nospace = (page) => {
      let lines = page.lines
        .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
      if (mapId === 105 && textId === 10) lines = lines.map((s) => s.replace(/폭삭/g, '폭싹'));
      return lines;
    };
    const moved = B293_MOVED.get(`${mapId}:${textId}`);
    laid.pages.forEach((page, pi) => {
      const mine = nospace(page);
      const theirs = nospace(shippedLaid.pages[pi]);
      if (moved && moved[pi]) {
        assert.deepEqual(mine, moved[pi][0], `map ${mapId}:${textId} page ${pi} corrected lines`);
        assert.deepEqual(theirs, moved[pi][1], `map ${mapId}:${textId} page ${pi} shipped lines`);
        assert.notDeepEqual(mine, theirs, `map ${mapId}:${textId} page ${pi} break moved`);
      } else {
        assert.deepEqual(mine, theirs, `map ${mapId}:${textId} page ${pi} line glyphs`);
      }
    });
    assert.deepEqual(laid.pages.map((p) => p.lines.length),
      shippedLaid.pages.map((p) => p.lines.length), `map ${mapId}:${textId} lines per page`);
  }
});

const catalogsRaw = readAssetJson('catalogs');
const catalogs = loadCatalogs(catalogsRaw);
const rawDsc = (id) => catalogsRaw.groups['6'].rows[id].dsc;

test('ROP1-B294: map 106 string 35 and keyword 47 use [2회차 재도전] like the drawn item', () => {
  const shipped = mapText(106, 35);
  assert.ok(shipped.includes('[2회차 재시작]'), 'map 106 string 35 ships [2회차 재시작]');
  const corrected = shipped.replace('[2회차 재시작]', '[2회차 재도전]');
  assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: 106, textId: 35 }), corrected);
  assert.equal(approvedOpeningText(shipped), corrected, 'omitted ids match by exact text');
  assert.equal(approvedOpeningText(shipped, { packId: 2, mapId: 106, textId: 35 }), shipped, 'pack 2 keeps shipped name');
  // Keyword 47 (same scene grants it with opcode 56 (47,2)).
  const before = rawDsc(47);
  assert.ok(before.includes('[2회차 재시작]'), 'keyword 47 ships [2회차 재시작]');
  const after = getKeywordDsc(catalogs, 47);
  assert.ok(after.includes('[2회차 재도전]'), 'keyword 47 serves [2회차 재도전]');
  assert.ok(!after.includes('[2회차 재시작]'), 'keyword 47 drops [2회차 재시작]');
  // Approved ROP1-B321 (S20-07) also joins '이 곳' here; the B294
  // rename alone would leave it split, so the differs-only pin is
  // retargeted below.
  assert.equal(after, before.replaceAll('[2회차 재시작]', '[2회차 재도전]').replaceAll('이 곳', '이곳'),
    'keyword 47 differs only by the rename and the ROP1-B321 join');
  assert.ok(after.includes('이곳에서'), 'keyword 47 serves the ROP1-B321 join');
  // Production path: the keyword page shows the corrected name.
  const detail = createKeywordDetail({ id: 47, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('[2회차 재도전]'), 'keyword page serves [2회차 재도전]');
  assert.ok(!detail.text.includes('[2회차 재시작]'), 'keyword page drops [2회차 재시작]');
  // The drawn option label stays as shipped ('2회차 재도전', t/_T_L load:7).
  assert.equal(readAssetJson('linked-text').banks.load.entries[7].text, '2회차 재도전');
});

test('ROP1-B294 production path: second-cycle tutorial page lays out the renamed item', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(106);
  let snap = null;
  for (let guard = 0; guard < 6000 && session.snapshot().status === 'waiting'; guard += 1) {
    const s = session.snapshot();
    if (s.wait === 'dialogue') {
      if (s.dialogue?.textId === 35) { snap = s; break; }
      session.advanceDialogue();
    } else if (s.wait === 'popup') session.dismissPopup();
    else if (s.wait === 'animation' || s.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  assert.ok(snap, 'second-cycle map 106 func[0] must open textId 35');
  assert.equal(snap.mapId, 106);
  assert.equal(snap.dialogue.rawText, mapText(106, 35), 'session serves the shipped rawText');
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const opts = {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    iconWidths: rpt1Icons.map((img) => img.width), mapId: 106, textId: 35,
  };
  const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
  const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '');
  assert.ok(glyphs.includes('[2회차재도전]'), 'production layout serves [2회차 재도전]');
  assert.ok(!glyphs.includes('[2회차재시작]'), 'production layout drops [2회차 재시작]');
  // Same-glyph-count rename (3 -> 3): no page break moves.
  const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
  assert.equal(laid.pages.length, shippedLaid.pages.length, 'page count');
  assert.deepEqual(laid.pages.map((p) => p.lines.length),
    shippedLaid.pages.map((p) => p.lines.length), 'lines per page');
  assert.deepEqual(laid.pages.map((p) => p.lines.map((l) => l.width)),
    shippedLaid.pages.map((p) => p.lines.map((l) => l.width)), 'line widths');
});

test('ROP1-B295: map 106 string 63 heads the quick-save tutorial with keyword 79\u2019s name', () => {
  const shipped = mapText(106, 63);
  assert.ok(shipped.includes('[SYSTEM : 퀵 세이브]'), 'map 106 string 63 ships [SYSTEM : 퀵 세이브]');
  const corrected = shipped.replace('퀵 세이브', '퀵세이브');
  assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: 106, textId: 63 }), corrected);
  assert.equal(approvedOpeningText(shipped), corrected, 'omitted ids match by exact text');
  assert.equal(approvedOpeningText(shipped, { packId: 2, mapId: 106, textId: 63 }), shipped, 'pack 2 keeps shipped name');
  // Keyword 79 (granted by opcode 56 (79,2) right after string 63) is titled
  // '퀵세이브' — the tutorial heading matches it now.
  assert.equal(catalogsRaw.groups['6'].rows[79].subject, '퀵세이브', 'keyword 79 subject is 퀵세이브');

  // Production path: first-cycle map 106 function 1 opens textId 63.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(106);
  let snap = null;
  for (let guard = 0; guard < 6000 && session.snapshot().status === 'waiting'; guard += 1) {
    const s = session.snapshot();
    if (s.wait === 'dialogue') {
      if (s.dialogue?.textId === 63) { snap = s; break; }
      session.advanceDialogue();
    } else if (s.wait === 'popup') session.dismissPopup();
    else if (s.wait === 'animation' || s.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  assert.ok(snap, 'first-cycle map 106 must open textId 63');
  assert.equal(snap.dialogue.rawText, shipped, 'session serves the shipped rawText');
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const opts = {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    iconWidths: rpt1Icons.map((img) => img.width), mapId: 106, textId: 63,
  };
  const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
  const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  assert.ok(glyphs.includes('[SYSTEM : 퀵세이브]'), 'production layout serves [SYSTEM : 퀵세이브]');
  assert.ok(!glyphs.includes('퀵 세이브'), 'production layout drops 퀵 세이브');
  // -7 px on the heading line: pages and line breaks unchanged.
  const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
  assert.equal(laid.pages.length, shippedLaid.pages.length, 'page count');
  const nospace = (page) => page.lines
    .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
  laid.pages.forEach((page, pi) => {
    assert.deepEqual(nospace(page), nospace(shippedLaid.pages[pi]),
      `page ${pi} line glyphs (no break moved)`);
  });
  assert.deepEqual(laid.pages.map((p) => p.lines.length),
    shippedLaid.pages.map((p) => p.lines.length), 'lines per page');
});

test('ROP1-B296: map 106 string 36 serves 단축아이콘 b나 like keyword 49 and string 62 do', () => {
  const shipped = mapText(106, 36);
  assert.ok(shipped.includes('단축아이콘 i 이나'), 'map 106 string 36 ships 단축아이콘 i 이나');
  const corrected = shipped.replace('단축아이콘 i 이나', '단축아이콘 b나');
  // Both approvals apply through the one combined entry.
  assert.equal(serveApproved(shipped, { packId: 1, mapId: 106, textId: 36 }), corrected);
  assert.equal(serveApproved(shipped), corrected, 'omitted ids match by exact text');
  assert.equal(serveApproved(shipped, { packId: 2, mapId: 106, textId: 36 }), shipped, 'pack 2 keeps shipped particle');
  assert.equal(textModule.approvedTutorialIconText(shipped, { packId: 1, mapId: 106, textId: 36 }), corrected);
  // The companion namings: keyword 49 writes 'b나', string 62 writes '단축아이콘 b로'.
  assert.ok(rawDsc(49).includes('선택 대기 중에는 b나'), 'keyword 49 writes b나');
  assert.ok(mapText(106, 62).includes('단축아이콘 b로'), 'map 106 string 62 writes 단축아이콘 b로');
  assert.ok(corrected.includes('단축아이콘 b나'), 'corrected string writes 단축아이콘 b나');

  // Production path: second-cycle map 106 function 0 opens textId 36.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(106);
  let snap = null;
  for (let guard = 0; guard < 6000 && session.snapshot().status === 'waiting'; guard += 1) {
    const s = session.snapshot();
    if (s.wait === 'dialogue') {
      if (s.dialogue?.textId === 36) { snap = s; break; }
      session.advanceDialogue();
    } else if (s.wait === 'popup') session.dismissPopup();
    else if (s.wait === 'animation' || s.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  assert.ok(snap, 'second-cycle map 106 func[0] must open textId 36');
  assert.equal(snap.dialogue.rawText, shipped, 'session serves the shipped rawText');
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const opts = {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    iconWidths: rpt1Icons.map((img) => img.width), mapId: 106, textId: 36,
  };
  const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
  const flat = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items);
  const icons = flat.filter((it) => it.kind === 'icon').map((it) => [it.iconIndex, it.letter]);
  assert.deepEqual(icons, [[1, 'b'], [5, 'f'], [6, 'g']], 'production layout emits c/RPT1 b, f, g');
  const glyphs = flat.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '');
  assert.ok(glyphs.includes('단축아이콘나'), 'production layout serves b나');
  assert.ok(!glyphs.includes('이나'), 'production layout drops 이나');
  // Wrap: the edit removes 20 px (' 이') and one line break moves by exactly
  // one glyph ('키' joins the previous line); pages and line count unchanged
  // (pinned in result.json).
  const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
  assert.equal(laid.pages.length, shippedLaid.pages.length, 'page count');
  assert.deepEqual(laid.pages.map((p) => p.lines.length),
    shippedLaid.pages.map((p) => p.lines.length), 'lines per page');
  const nospace = (page) => page.lines
    .map((l) => l.items.filter((it) => it.kind === 'glyph' || it.kind === 'icon')
      .map((it) => (it.kind === 'icon' ? `[${it.letter}]` : it.char)).join('').replace(/ /g, ''));
  // Pin the moved breaks exactly: B296 removed ' 이' so '키' joins
  // line 4; S09-V02 then wraps the 30px MENU icon to line 4, moving
  // '와키' to the start of line 5 (pages and line count unchanged).
  assert.deepEqual(nospace(laid.pages[0]), [
    '[SYSTEM:선택지]', '', '최대세가지의선택지중하나를골라',
    '진행.선택대기중에는단축아이콘', '[b]나[f],[g]단축아이콘을눌러캐릭터',
    '와키워드참고가능.', '-위내용은키워드로다시확인할수있', '습니다.',
  ], 'map 106:36 corrected lines (one-glyph break move)');
  assert.deepEqual(nospace(shippedLaid.pages[0]), [
    '[SYSTEM:선택지]', '', '최대세가지의선택지중하나를골라',
    '진행.선택대기중에는단축아이콘[i]', '이나[f],[g]단축아이콘을눌러캐릭터와',
    '키워드참고가능.', '-위내용은키워드로다시확인할수있', '습니다.',
  ], 'map 106:36 shipped lines');
});

/** B297 map entries: [mapId, textId, shipped word, standard word]. */
const B297 = [
  [105, 2, '잡아 넣는', '잡아넣는'],
  [105, 20, '개똥같은', '개똥 같은'],
  [105, 25, '시간낭비는', '시간 낭비는'],
  [105, 30, '살아있을', '살아 있을'],
  [106, 7, '차려보니', '차려 보니'],
  [106, 8, '사라져버렸어.', '사라져 버렸어.'],
  [106, 16, '소리죽여', '소리 죽여'],
  [106, 38, '표시됨.; 키워드를', '표시됨.;키워드를'],
];

/**
 * B297 strings whose +/- one-space edit moves a line break by exactly one
 * glyph (measured at production geometry, dialogueLayout wrapWidth 218).
 * Key: 'mapId:textId' -> per-page [corrected nospace lines, shipped nospace
 * lines]. All other B297 strings keep every break.
 */
const B297_MOVED = new Map([
  ['105:2', [[
    ['망할자식들잡아넣는게재밌지내팔자', '에무슨낚시냐고.'],
    ['망할자식들잡아넣는게재밌지내팔', '자에무슨낚시냐고.'],
  ]]],
  ['105:20', [[
    ['개똥같은낚시,내평생다시하나봐', '라.'],
    ['개똥같은낚시,내평생다시하나봐라', '.'],
  ]]],
  ['106:7', [[
    ['정신차려보니다죽은듯이자고있더', '라고.'],
    ['정신차려보니다죽은듯이자고있더라', '고.'],
  ]]],
]);

const linkedJson = readAssetJson('linked-text');
const loadRaw = (id) => linkedJson.banks.load.entries[id].text;

test('ROP1-B297: opening spacing and punctuation served for the exact map/text ids and t/_T_L prompts', () => {
  for (const [mapId, textId, oldWord, newWord] of B297) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = serveApproved(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    if (!(mapId === 106 && textId === 38)) {
      assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    } else {
      // 106:38 also carries the B293 fix (이때는).
      assert.ok(!corrected.includes('이 때는'), 'map 106:38 drops 이 때는');
      assert.ok(corrected.includes('이때는'), 'map 106:38 serves 이때는');
    }
    assert.equal(serveApproved(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(serveApproved(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(serveApproved(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong id keeps shipped spacing`);
  }
  // String 38 carries both B293 and B297 fixes.
  assert.equal(serveApproved(mapText(106, 38), { packId: 1, mapId: 106, textId: 38 }),
    '{[SYSTEM : 2회차 키워드(2/3)]&;;이때는 키워드의 제목만 볼 수 있으며 내용은 [미입수 키워드]로 표시됨.;키워드를 입수하면 내용 확인이 가능해지며 선택지나 진행에 따라 얻을 수 없는 키워드도 있음.');
  // t/_T_L prompts: served verbatim (the ROP1-B297 period additions were
  // reverted: they wrap a lone '.' onto line 2 / head line 2 in the 140px box).
  assert.equal(linkedTextModule.APPROVED_LOAD_TEXT, undefined, 'APPROVED_LOAD_TEXT removed');
  assert.equal(linkedTextModule.getLoadText, undefined, 'getLoadText removed (served verbatim)');
  assert.equal(loadRaw(0), '신규 데이터를 작성합니다');
  assert.equal(getLinkedText(linkedJson, 'load', 0), '신규 데이터를 작성합니다');
  assert.equal(loadRaw(5), '이전 데이터는 삭제됩니다 새로 하시겠습니까?');
  assert.equal(getLinkedText(linkedJson, 'load', 5), '이전 데이터는 삭제됩니다 새로 하시겠습니까?');
  for (const id of [1, 2, 3, 4, 6, 7, 8]) {
    assert.equal(getLinkedText(linkedJson, 'load', id), loadRaw(id), `load:${id} stays verbatim`);
  }
  // The JSON bank itself stays verbatim (completeness pins it against the VFS).
  assert.equal(loadRaw(0), '신규 데이터를 작성합니다');
  // 106:38 word-reveal: the stray space spent one empty tick; now the break
  // holds '키워드를' whole. The per-tick reveal (26 ticks, no zero-glyph
  // tick) is pinned in tests/rop1-s19-approved-opening-reveal.test.js.
});

test('ROP1-B297 production path: opening dialogues and new-game prompts lay out as approved', () => {
  const drain = (clearCount) => {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session.loadMap(105);
    return drainDialoguePairs(session);
  };
  const all = [...drain(0), ...drain(1)];
  for (const [mapId, textId, oldWord, newWord] of B297) {
    const snap = all.find((s) => s.mapId === mapId && s.dialogue?.textId === textId);
    assert.ok(snap, `opening must reach map ${mapId}:${textId}`);
    assert.equal(snap.dialogue.rawText, mapText(mapId, textId), 'session serves the shipped rawText');
    const layout = dialogueLayout(snap, snap.effectSprite !== null);
    const opts = {
      font, width: layout.wrapWidth, maxLines: layout.maxLines,
      iconWidths: rpt1Icons.map((img) => img.width), mapId, textId,
    };
    const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
    const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
    // 106:38's new word spans the ';' newline (not a glyph item); its served
    // form is pinned by the scoping test and the moved-break pins below.
    if (!(mapId === 106 && textId === 38)) {
      assert.ok(glyphs.replace(/ /g, '').includes(newWord.replace(/ /g, '')), `map ${mapId}:${textId} serves ${newWord}`);
      assert.ok(!glyphs.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    } else {
      assert.ok(glyphs.replace(/ /g, '').includes('키워드를'), 'map 106:38 serves 키워드를 after the break');
    }
    // Wrap check at production geometry. Three B297 strings move one line
    // break by exactly one glyph (pinned below; reported in result.json);
    // all other B297 strings keep every break. (106:38's move is the B293
    // '이때는' effect, already pinned in B293_MOVED — the added '; ' fix
    // moves nothing further.)
    const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
    assert.equal(laid.pages.length, shippedLaid.pages.length, `map ${mapId}:${textId} page count`);
    const nospace = (page) => page.lines
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
    const key = `${mapId}:${textId}`;
    const moved = B297_MOVED.get(key) ?? (key === '106:38' ? B293_MOVED.get(key) : null);
    laid.pages.forEach((page, pi) => {
      const mine = nospace(page);
      const theirs = nospace(shippedLaid.pages[pi]);
      if (moved && moved[pi]) {
        assert.deepEqual(mine, moved[pi][0], `map ${mapId}:${textId} page ${pi} corrected lines`);
        assert.deepEqual(theirs, moved[pi][1], `map ${mapId}:${textId} page ${pi} shipped lines`);
        assert.notDeepEqual(mine, theirs, `map ${mapId}:${textId} page ${pi} break moved`);
      } else {
        assert.deepEqual(mine, theirs, `map ${mapId}:${textId} page ${pi} line glyphs (no break moved)`);
      }
    });
  }

  // Production prompts: the real getLinkedText adapter behind confirmationPlan.
  assert.equal(linkedTextModule.getLoadText, undefined, 'prompt adapter is getLinkedText, not getLoadText');
  const sprites = loadSprites(spritesJson);
  const rcno = sprites.get('s/RCNO');
  const loadText = (id) => getLinkedText(linkedJson, 'load', id);
  // No save: header load:0 (NewGameSub_Render prompt site 0x59980..0x59990 getLinkedText(7, sl), sl=0 at 0x59908).
  const bare = createNativeTitleMenu({ hasCheckpoint: false, endings: [1], createdAt: 0, now: () => 60_000 });
  bare.pressKey('ok'); bare.pressKey('ok'); bare.pressKey('down'); bare.pressKey('ok');
  const barePlan = confirmationPlan(bare.state, { rcno }, { loadText, preview: null });
  const bareTexts = Object.fromEntries(barePlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(bareTexts['load:0'].text, '신규 데이터를 작성합니다');
  assert.equal(bareTexts['load:0'].width, 140, 'header width is the 140px confirmation box');
  // Fresh with a save: header load:5 (same prompt site 0x59980..0x59990, sl=5 at 0x59bc0; draw HF_DrawTextAnchorH2 at 0x599c8).
  const fresh = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: { mapTitle: '5층 창고', playtime: '01:23:45', route: 1 }, endings: [], createdAt: 0, now: () => 60_000 });
  fresh.pressKey('ok'); fresh.pressKey('ok'); fresh.pressKey('up'); fresh.pressKey('ok');
  assert.equal(fresh.state.confirm.kind, 'fresh');
  const freshPlan = confirmationPlan(fresh.state, { rcno }, { loadText, preview: fresh.state && { mapTitle: '5층 창고', playtime: '01:23:45', route: 1 } });
  const freshTexts = Object.fromEntries(freshPlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(freshTexts['load:5'].text, '이전 데이터는 삭제됩니다 새로 하시겠습니까?');
  // 140px wraps of the shipped prompts (production layoutText at width 140):
  // load:0 fits one line; load:5 breaks cleanly. Pinned exactly.
  const lay0 = layoutText(bareTexts['load:0'].text, { font, width: 140, maxLines: 32 });
  assert.deepEqual(lay0.pages[0].lines.map((l) => l.items.filter((i) => i.kind === 'glyph').map((i) => i.char).join('')),
    ['신규 데이터를 작성합니다'], 'load:0 fits one line');
  const lay5 = layoutText(freshTexts['load:5'].text, { font, width: 140, maxLines: 32 });
  assert.deepEqual(lay5.pages[0].lines.map((l) => l.items.filter((i) => i.kind === 'glyph').map((i) => i.char).join('')),
    ['이전 데이터는 삭제됩니다', '새로 하시겠습니까?'], 'load:5 breaks cleanly');
});

test('ROP1-B297: APK pins NewGameSub_Render drawing t/_T_L via getLinkedText 0x5dc44 with the shipped prompts', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  const elf = readZipEntry(apkBytes, 'assets/guest/libroomofprey1.arm32');
  // NewGameSub_Render 0x598d0 prompt site 0x59980..0x59990: mov r1, sl (t/_T_L entry id),
  // mov r0, #7 (bank t/_T_L), bl getLinkedText 0x5dc44. sl = 0 at 0x59908, 1 at
  // 0x59928, 5 at 0x59bc0; the prompt draws with HF_DrawTextAnchorH2 0x48570 at 0x599c8.
  assert.equal(elf.readUInt32LE(0x59908), 0xe3a0a000, 'mov sl, #0 (load:0 default)');
  assert.equal(elf.readUInt32LE(0x59bc0), 0xe3a0a005, 'mov sl, #5 (fresh load:5)');
  assert.equal(elf.readUInt32LE(0x59980), 0xe1a0100a, 'mov r1, sl (entry id)');
  assert.equal(elf.readUInt32LE(0x59984), 0xe3a00007, 'mov r0, #7 (t/_T_L bank)');
  const blAt59990 = elf.readUInt32LE(0x59990);
  assert.equal(blAt59990 >>> 24, 0xeb, 'bl at 0x59990');
  assert.equal(0x59990 + 8 + ((blAt59990 << 8) >> 8) * 4, 0x5dc44, 'bl getLinkedText');
  const blAt599c8 = elf.readUInt32LE(0x599c8);
  assert.equal(blAt599c8 >>> 24, 0xeb, 'bl at 0x599c8');
  assert.equal(0x599c8 + 8 + ((blAt599c8 << 8) >> 8) * 4, 0x48570, 'bl HF_DrawTextAnchorH2');
  // The VFS t/_T_L record ships both prompts without the trailing periods.
  const vfs = indexNamedResources(readZipEntry(apkBytes, 'assets/data.vfs.mp3'));
  const decoded = new TextDecoder('euc-kr').decode(vfs.byName.get('t/_T_L').payload);
  assert.ok(decoded.includes('신규 데이터를 작성합니다'), 'VFS t/_T_L ships load:0');
  assert.ok(!decoded.includes('신규 데이터를 작성합니다.'), 'VFS t/_T_L load:0 has no trailing period');
  assert.ok(decoded.includes('이전 데이터는 삭제됩니다 새로 하시겠습니까?'), 'VFS t/_T_L ships load:5');
  assert.ok(!decoded.includes('삭제됩니다. 새로'), 'VFS t/_T_L load:5 has no period after 삭제됩니다');
  // Sibling load:1 ends with a period, confirming the shipped omission.
  assert.ok(decoded.includes('데이터를 불러 게임을 시작합니다.'), 'sibling load:1 ends with a period');
});

test('ROP1-B292: SERVED_TEXT_OVERRIDES pin the shipped and served strings exactly', () => {
  assert.ok(SERVED_TEXT_OVERRIDES[1], 'tools/asset-completeness-rop123.mjs must export SERVED_TEXT_OVERRIDES');
  const mapIds = new Map([['mf/_FILE_M_105', 105], ['mf/_FILE_M_106', 106]]);
  for (const [bank, entries] of Object.entries(SERVED_TEXT_OVERRIDES[1])) {
    for (const [idx, o] of Object.entries(entries)) {
      if (mapIds.has(bank)) {
        const mapId = mapIds.get(bank);
        assert.equal(o.vfs, mapText(mapId, Number(idx)), `${bank}#${idx} vfs must equal the served JSON string`);
        assert.equal(o.port, serveApproved(o.vfs, { packId: 1, mapId, textId: Number(idx) }),
          `${bank}#${idx} port must equal the served correction`);
        assert.notEqual(o.vfs, o.port, `${bank}#${idx} override must actually change the string`);
      } else if (bank === 'i/RDI6_touch') {
        assert.equal(o.vfs, rawDsc(Number(idx)), `${bank}#${idx} vfs must equal the served JSON row`);
        assert.equal(o.port, getKeywordDsc(catalogs, Number(idx)),
          `${bank}#${idx} port must equal the served correction`);
        assert.notEqual(o.vfs, o.port, `${bank}#${idx} override must actually change the string`);
      }
    }
  }
  // Every B292/B293/B297 word pair has a declared override.
  for (const list of [B292, B293, B297]) {
    for (const [mapId, textId] of list.map(([m, t]) => [m, t])) {
      const bank = `mf/_FILE_M_${mapId}`;
      assert.ok(SERVED_TEXT_OVERRIDES[1][bank]?.[textId], `${bank}#${textId} must be declared`);
    }
  }
  assert.ok(SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_106']?.[35], 'mf/_FILE_M_106#35 must be declared');
  assert.ok(SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_106']?.[63], 'mf/_FILE_M_106#63 must be declared');
  assert.ok(SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_106']?.[36], 'mf/_FILE_M_106#36 must be declared');
  assert.ok(SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[47], 'i/RDI6_touch#47 must be declared');
  // t/_T_L is served verbatim (no declared overrides).
  assert.equal(SERVED_TEXT_OVERRIDES[1]['t/_T_L'], undefined, 't/_T_L has no declared overrides');
});

test('ROP1-B292: the VFS ships the misspelled strings verbatim (EventMgr_getString 0x35280)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  const vfs = indexNamedResources(readZipEntry(apkBytes, 'assets/data.vfs.mp3'));
  const decoded = new Map([105, 106].map((id) => [id, new TextDecoder('euc-kr').decode(
    vfs.byName.get(`mf/_FILE_M_${id}`).payload,
  )]));
  for (const [mapId, textId, oldWord] of B292) {
    const shipped = mapText(mapId, textId);
    assert.ok(decoded.get(mapId).includes(shipped), `VFS mf/_FILE_M_${mapId} must ship string ${textId} verbatim`);
    assert.ok(decoded.get(mapId).includes(oldWord), `VFS mf/_FILE_M_${mapId} must ship ${oldWord} verbatim`);
  }
});

function readZipEntry(zipBytes, entryName) {
  let eocd = zipBytes.length - 22;
  while (eocd >= 0 && zipBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  const total = zipBytes.readUInt16LE(eocd + 10);
  let pos = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < total; i += 1) {
    assert.equal(zipBytes.readUInt32LE(pos), 0x02014b50);
    const method = zipBytes.readUInt16LE(pos + 10);
    const compSize = zipBytes.readUInt32LE(pos + 20);
    const nameLen = zipBytes.readUInt16LE(pos + 28);
    const extraLen = zipBytes.readUInt16LE(pos + 30);
    const commentLen = zipBytes.readUInt16LE(pos + 32);
    const localOff = zipBytes.readUInt32LE(pos + 42);
    const name = zipBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      const localNameLen = zipBytes.readUInt16LE(localOff + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(start, start + compSize);
      return method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing APK entry: ${entryName}`);
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-approved-tutorial-icons.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-approved-tutorial-icons", async () => {
/**
 * Approved ROP1-B163 (S20-V01): map 0 tutorial string 86 ([SYSTEM : 아이템 사용(2/2)])
 * embeds inline icon 'f' (c/RPT1[5], character-file icon) for the cursor-mode
 * toggle; the port lays that inline icon out as 'd' (c/RPT1[3], cursor-toggle
 * icon) instead, matching the HUD shortcut and keyword 6.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_DrawTextAnchorH3 0x47e20..0x47e2c (`sub r2, r3, #0x61; and r1, r2, #0xff;
 *   cmp r1, #8; bls 0x48480`) sends 'a'..'i' (0x61..0x69) to 0x48480, which
 *   draws c/RPT1 child (char - 0x61) at pixelPen - 3 (0x4848c) with anchor 9
 *   (0x4849c) through Gbm_DrawGbmImg (0x484ac).
 * - data.vfs.mp3 record mf/_FILE_M_00 string 86 keeps the CP949 text
 *   '단축 아이콘 f: 아이템 사용 상태의 커서-조사 커서의 전환.;...', so the APK
 *   draws child 5 (10x11 notebook) instead of child 3 (9x11 circular arrow).
 * - i/RDI6_touch keyword 6 (public/assets/catalogs.json group 6 row 6) uses
 *   '단축아이콘 d' for the same shortcut.
 *
 * Approved ROP1-B164 (S20-V02): map 106 tutorial string 36 ([SYSTEM : 선택지])
 * embeds inline icon 'i' (c/RPT1[8], 10x10 sub-menu cancel arrow) where the
 * choice screen's bottom-right MENU soft key is 'b' (c/RPT1[1], 30x9;
 * GameFrame_drawGameRBack 0x3cbb4 child 2, called from EventMgr_drawTextFrame
 * 0x36f2c while a choice popup is open). The port lays that icon out as 'b'.
 * Approved ROP1-B296 (S19-V02): the same string writes 'b 이나' (space +
 * consonant postposition) where keyword 49 writes 'b나'; the port serves
 * 'b나' with the combined entry (approvedId 'ROP1-B164 + ROP1-B296').
 * - data.vfs.mp3 record mf/_FILE_M_106 string 36 keeps '단축아이콘 i 이나';
 * - i/RDI6_touch keyword 49 (catalogs group 6 row 49) uses 'b나'.
 */

const { approvedTutorialIconText, drawLaidOutPage, layoutText } = textModule;

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);

const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const catalogs = readAssetJson('catalogs');

const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const iconAdvances = exactIconAdvances(rpt1Icons.map((img) => img.width));

const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}

const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const MAP0_TEXT_86 = mapText(0, 86);
// Approved ROP1-B163 (S20-V01): tutorial-only result keeps the shipped spacing.
const CORRECTED_MAP0_TEXT_86 = MAP0_TEXT_86.replace('단축 아이콘 f:', '단축 아이콘 d:');
// Approved ROP1-B332 (S19-V02): servedDialogueText then applies the opening
// spacing correction, serving the solid name '단축아이콘 e' for the second
// pair while '단축 아이콘 d' stays spaced as shipped (solidifying 'd:'
// wraps '-조사' (hyphen at line start) at width 218). The layout (which
// serves through tutorial+opening) lays out this string.
const SERVED_MAP0_TEXT_86 = '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 d: 아이템 사용 상태의 커서-조사 커서의 전환.;단축아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.';
const MAP106_TEXT_36 = mapText(106, 36);
// Approved ROP1-B296 (S19-V02): the combined ROP1-B164 + ROP1-B296 entry
// serves '단축아이콘 b나' (icon letter + particle, no space, vowel-stem 나).
const CORRECTED_MAP106_TEXT_36 = MAP106_TEXT_36.replace('단축아이콘 i 이나', '단축아이콘 b나');

function readZipEntry(zipBytes, entryName) {
  let eocd = zipBytes.length - 22;
  while (eocd >= 0 && zipBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  const total = zipBytes.readUInt16LE(eocd + 10);
  let pos = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < total; i += 1) {
    assert.equal(zipBytes.readUInt32LE(pos), 0x02014b50);
    const method = zipBytes.readUInt16LE(pos + 10);
    const compSize = zipBytes.readUInt32LE(pos + 20);
    const nameLen = zipBytes.readUInt16LE(pos + 28);
    const extraLen = zipBytes.readUInt16LE(pos + 30);
    const commentLen = zipBytes.readUInt16LE(pos + 32);
    const localOff = zipBytes.readUInt32LE(pos + 42);
    const name = zipBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      const localNameLen = zipBytes.readUInt16LE(localOff + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(start, start + compSize);
      return method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing APK entry: ${entryName}`);
}

function iconsOf(laid) {
  return laid.pages.flatMap((p) => p.lines)
    .flatMap((l) => l.items).filter((it) => it.kind === 'icon');
}

function drainSession(session) {
  for (let guard = 0; guard < 5000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  assert.equal(session.snapshot().status, 'done');
}

function drainUntilDialogue(session, predicate) {
  for (let guard = 0; guard < 5000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') {
      if (predicate(snap)) return snap;
      session.advanceDialogue();
    } else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  return null;
}

/** Execute the real host dialogue owners against a live session. */
function createDialogueHost(session) {
  const ctx = createRop1HostContext({
    session,
    bitmapFont: font,
    iconAdvances,
    textRevealMode: 'basic',
    pagesCache: { key: null, pages: [], textbox: null, nativeTextboxRetired: false, nativeRawOffset: 0, nativePagePending: false },
    pageIndex: 0,
    revealShown: 0,
    gameFrame: 0,
    choiceOwner: null,
  });

  return {
    renderCurrentFrame() {
      const snap = session.snapshot();
      const layout = dialogueLayout(snap, snap.effectSprite !== null);
      assert.ok(layout, 'dialogue layout must exist while waiting on dialogue');
      const pages = ctx.pagesForDialogue(snap, layout);
      const page = pages[Math.min(ctx.pageIndex, pages.length - 1)];
      const sliced = ctx.slicePageForReveal(page, ctx.revealShown, layout);
      const iconDraws = [];
      drawLaidOutPage({ fillStyle: '', fillRect() {} }, font, sliced,
        layout.origin.x, layout.origin.y, {
          drawIcon: (c, index, x, y) => iconDraws.push({
            index, x, y, width: rpt1Icons[index].width, height: rpt1Icons[index].height,
          }),
        });
      return { layout, pages, page, sliced, iconDraws };
    },
    stepTypewriter() {
      return ctx.tickDialogueReveal(session.snapshot(), session.dialogue, null);
    },
    ctx,
  };
}

test('APK pins HF_DrawTextAnchorH3 a-i -> c/RPT1 0..8 and the shipped map 0 string 86 letter f', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  const elf = readZipEntry(apkBytes, 'assets/guest/libroomofprey1.arm32');
  // HF_DrawTextAnchorH3 0x47e20..0x47e2c: 'a'..'i' -> 0x48480 icon branch.
  assert.equal(elf.readUInt32LE(0x47e20), 0xe2432061, 'sub r2, r3, #0x61');
  assert.equal(elf.readUInt32LE(0x47e24), 0xe20210ff, 'and r1, r2, #0xff');
  assert.equal(elf.readUInt32LE(0x47e28), 0xe3510008, 'cmp r1, #8');
  assert.equal(elf.readUInt32LE(0x47e2c), 0x9a000193, 'bls 0x48480');
  // 0x48480..0x484ac: child index = char - 0x61, draw at pixelPen - 3, anchor 9.
  assert.equal(elf.readUInt32LE(0x48488), 0xe1a05002, 'mov r5, r2 (child index)');
  assert.equal(elf.readUInt32LE(0x4848c), 0xe2467003, 'sub r7, r6, #3');
  assert.equal(elf.readUInt32LE(0x4849c), 0xe3a0c009, 'mov ip, #9');
  const blDraw = elf.readUInt32LE(0x484ac);
  assert.equal(blDraw >>> 24, 0xeb);
  assert.equal(0x484ac + 8 + ((blDraw << 8) >> 8) * 4, 0x3f094, 'bl Gbm_DrawGbmImg');

  // c/RPT1 children: 1 = 30x9 MENU, 3 = 9x11 cursor toggle, 5 = 10x11 file icon.
  assert.deepEqual(rpt1Icons.slice(0, 9).map((img) => [img.index, img.width, img.height]), [
    [0, 23, 9], [1, 30, 9], [2, 28, 9], [3, 9, 11], [4, 10, 12],
    [5, 10, 11], [6, 8, 11], [7, 10, 11], [8, 10, 10],
  ]);

  // The VFS record keeps the APK's raw CP949 string with the inline icon letter 'f'.
  const vfs = indexNamedResources(readZipEntry(apkBytes, 'assets/data.vfs.mp3'));
  const decoded = new TextDecoder('euc-kr').decode(vfs.byName.get('mf/_FILE_M_00').payload);
  assert.ok(decoded.includes(MAP0_TEXT_86), 'mf/_FILE_M_00 must ship map 0 string 86 verbatim');
  assert.ok(MAP0_TEXT_86.includes('단축 아이콘 f:'), 'APK string embeds icon f');
  assert.ok(!MAP0_TEXT_86.includes('단축 아이콘 d:'), 'APK string does not embed icon d');

  // Companion i/RDI6_touch keyword 6 names the cursor-toggle shortcut 'd'.
  const keyword6 = catalogs.groups['6'].rows[6].dsc;
  assert.ok(keyword6.includes('단축아이콘 d.'), 'keyword 6 uses d for the cursor toggle');
});

test('ROP1-B163 correction is scoped to Pack 1 map 0 text 86 exactly', () => {
  const sameIds = { packId: 1, mapId: 0, textId: 86 };
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, sameIds), CORRECTED_MAP0_TEXT_86);
  // Omitted dialogue identity still matches by exact shipped text.
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86), CORRECTED_MAP0_TEXT_86);
  // Packs 2-6 and every other map/text id keep the APK letter 'f'.
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, { packId: 2, mapId: 0, textId: 86 }), MAP0_TEXT_86);
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, { packId: 1, mapId: 1, textId: 86 }), MAP0_TEXT_86);
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, { packId: 1, mapId: 0, textId: 85 }), MAP0_TEXT_86);
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, { packId: 1, mapId: 106, textId: 36 }), MAP0_TEXT_86);
  // A different string under the same ids is never rewritten.
  assert.equal(approvedTutorialIconText('단축 아이콘 f: 다른 문장', sameIds), '단축 아이콘 f: 다른 문장');
  // The same letters elsewhere on map 0 stay icons: string 36 keeps its file icon 'f'.
  const map0String36 = mapText(0, 36);
  assert.equal(approvedTutorialIconText(map0String36, { packId: 1, mapId: 0, textId: 36 }), map0String36);
  assert.deepEqual(iconsOf(layoutText(map0String36, {
    font, width: 218, maxLines: 22, iconWidths: rpt1Icons.map((img) => img.width),
    mapId: 0, textId: 36, mode: 1,
  })).map((it) => [it.iconIndex, it.letter]), [[1, 'b'], [5, 'f']]);
});

test('ROP1-B163 layout emits c/RPT1[3] d for the first icon and keeps e', () => {
  const laid = layoutText(MAP0_TEXT_86, {
    font,
    width: 218,
    maxLines: 22,
    mode: 1,
    mapId: 0,
    textId: 86,
    iconWidths: rpt1Icons.map((img) => img.width),
  });
  assert.equal(laid.rawText, MAP0_TEXT_86, 'layout keeps the raw source text');
  const icons = iconsOf(laid);
  // Approved ROP1-B332: the served text keeps '단축 아이콘 d' spaced and
  // solidifies '단축아이콘 e', so the 'd' icon stays at rawIndex 33 and the
  // 'e' icon shifts left by one space (68->67). The shipped rawIndexes
  // are pinned below.
  assert.deepEqual(icons.map((it) => [it.iconIndex, it.letter, it.rawIndex]), [
    [3, 'd', 33],
    [4, 'e', 67],
  ]);
  assert.deepEqual(icons.map((it) => it.advance), [9, 10]);
  // Only the icon letter and the two spaces changed: every laid item still
  // matches the served string at its own rawIndex (which indexes the served
  // text, not the shipped text).
  for (const it of laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)) {
    assert.equal(it.kind === 'glyph' ? it.char : it.letter, SERVED_MAP0_TEXT_86[it.rawIndex]);
  }
  const rawIndexes = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .map((it) => it.rawIndex);
  assert.ok(rawIndexes.every((r, i) => i === 0 || r > rawIndexes[i - 1]));
  // The shipped source still has 'f' at rawIndex 33; only the laid-out token is 'd'.
  assert.equal(MAP0_TEXT_86[33], 'f');
});

test('ROP1-B163 production path: map 0 승아 tutorial renders c/RPT1[3] via pagesForDialogue', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(0);
  drainSession(session);
  assert.equal(session.inspect(2), true, 'door event 2 must fire');
  drainSession(session);
  assert.equal(session.inspect(13), true, 'sprite 0 승아 event 13 must fire');
  const snap = drainUntilDialogue(session, (s) => s.dialogue?.textId === 86);
  assert.ok(snap, 'map 0 func[26] must open textId 86');
  assert.equal(snap.mapId, 0);
  assert.equal(snap.dialogue.mode, 1);
  assert.equal(snap.dialogue.rawText, MAP0_TEXT_86);

  const host = createDialogueHost(session);
  host.renderCurrentFrame(); // birth frame primes pagesCache via the real host owner
  let steps = 0;
  while (host.stepTypewriter()) {
    steps += 1;
    assert.ok(steps < 500, 'typewriter loop must terminate');
  }
  const full = host.renderCurrentFrame();
  assert.deepEqual(full.iconDraws.map((d) => [d.index, d.width, d.height]), [
    [3, 9, 11],
    [4, 10, 12],
  ]);
  assert.equal(session.snapshot().dialogue.textId, 86);
});
test('APK pins the shipped map 106 string 36 letter i, the choice MENU soft key b and keyword 49', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  const elf = readZipEntry(apkBytes, 'assets/guest/libroomofprey1.arm32');
  // EventMgr_drawTextFrame 0x36f14 (isSelectPopup) -> 0x36f2c bl GameFrame_drawGameRBack 0x3cac4.
  assert.equal(elf.readUInt32LE(0x36f14), 0xebfff986, 'bl EventMgr_isSelectPopup');
  assert.equal(0x36f14 + 8 + ((elf.readUInt32LE(0x36f14) << 8) >> 8) * 4, 0x35534);
  assert.equal(elf.readUInt32LE(0x36f2c), 0xeb0016e4, 'bl GameFrame_drawGameRBack');
  assert.equal(0x36f2c + 8 + ((elf.readUInt32LE(0x36f2c) << 8) >> 8) * 4, 0x3cac4);
  // GameFrame_drawGameRBack 0x3cbb4: p/_IMG_G_UI child 2 (MENU soft key) through 0x5264c.
  assert.equal(elf.readUInt32LE(0x3cbb4), 0xe3a03002, 'mov r3, #2');
  const blDraw = elf.readUInt32LE(0x3cbbc);
  assert.equal(blDraw >>> 24, 0xeb);
  assert.equal(0x3cbbc + 8 + ((blDraw << 8) >> 8) * 4, 0x5264c);
  // c/RPT1[1] is the 30x9 MENU icon; c/RPT1[8] is the 10x10 cancel arrow.
  assert.deepEqual([rpt1Icons[1].width, rpt1Icons[1].height], [30, 9]);
  assert.deepEqual([rpt1Icons[8].width, rpt1Icons[8].height], [10, 10]);

  // The VFS record keeps the APK's raw CP949 string with the inline icon letter 'i'.
  const vfs = indexNamedResources(readZipEntry(apkBytes, 'assets/data.vfs.mp3'));
  const decoded = new TextDecoder('euc-kr').decode(vfs.byName.get('mf/_FILE_M_106').payload);
  assert.ok(decoded.includes(MAP106_TEXT_36), 'mf/_FILE_M_106 must ship map 106 string 36 verbatim');
  assert.ok(MAP106_TEXT_36.includes('단축아이콘 i 이나'));
  assert.ok(!MAP106_TEXT_36.includes('단축아이콘 b '));

  // Companion i/RDI6_touch keyword 49 names the choice-wait menu shortcut 'b'.
  const keyword49 = catalogs.groups['6'].rows[49].dsc;
  assert.ok(keyword49.includes('선택 대기 중에는 b나'));
});

test('ROP1-B164 + ROP1-B296 correction is scoped to Pack 1 map 106 text 36 exactly', () => {
  const sameIds = { packId: 1, mapId: 106, textId: 36 };
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, sameIds), CORRECTED_MAP106_TEXT_36);
  // Omitted dialogue identity still matches by exact shipped text.
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36), CORRECTED_MAP106_TEXT_36);
  // Packs 2-6 and every other map/text id keep the APK letter 'i'.
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, { packId: 2, mapId: 106, textId: 36 }), MAP106_TEXT_36);
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, { packId: 1, mapId: 106, textId: 35 }), MAP106_TEXT_36);
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, { packId: 1, mapId: 0, textId: 86 }), MAP106_TEXT_36);
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, { packId: 1, mapId: 106, textId: 37 }), MAP106_TEXT_36);
  // A different string under the same ids is never rewritten.
  assert.equal(approvedTutorialIconText('단축아이콘 i 다른 문장', sameIds), '단축아이콘 i 다른 문장');
  // The map-106 MENU help page (text 35) is untouched.
  assert.equal(approvedTutorialIconText(mapText(106, 35), { packId: 1, mapId: 106, textId: 35 }),
    mapText(106, 35));
});

test('ROP1-B164 + ROP1-B296 layout emits c/RPT1[1] b first and keeps the later f,g icons', () => {
  const laid = layoutText(MAP106_TEXT_36, {
    font,
    width: 218,
    maxLines: 22,
    mode: 1,
    mapId: 106,
    textId: 36,
    iconWidths: rpt1Icons.map((img) => img.width),
  });
  assert.equal(laid.rawText, MAP106_TEXT_36, 'layout keeps the raw source text');
  const icons = iconsOf(laid);
  // ROP1-B296 drops 2 chars (' 이') after the icon, so the later icons shift
  // by -2 in corrected-string rawIndex space (rawIndex indexes the corrected
  // text: raw 65 -> 63, raw 67 -> 65).
  assert.deepEqual(icons.map((it) => [it.iconIndex, it.letter, it.rawIndex]), [
    [1, 'b', 60],
    [5, 'f', 63],
    [6, 'g', 65],
  ]);
  assert.deepEqual(icons.map((it) => it.advance), [30, 10, 8]);
  // Only the first inline icon letter + the postposition changed: every laid
  // item still matches the corrected string at its own rawIndex.
  for (const it of laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)) {
    assert.equal(it.kind === 'glyph' ? it.char : it.letter, CORRECTED_MAP106_TEXT_36[it.rawIndex]);
  }
  assert.equal(MAP106_TEXT_36[60], 'i');
});

test('ROP1-B164 production path: map 106 choice tutorial renders c/RPT1[1] via pagesForDialogue', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(106);
  const snap = drainUntilDialogue(session, (s) => s.dialogue?.textId === 36);
  assert.ok(snap, 'second-cycle map 106 func[0] must open textId 36');
  assert.equal(snap.mapId, 106);
  assert.equal(snap.dialogue.mode, 1);
  assert.equal(snap.dialogue.rawText, MAP106_TEXT_36);

  const host = createDialogueHost(session);
  host.renderCurrentFrame(); // birth frame primes pagesCache via the real host owner
  let steps = 0;
  const prodTrace = [];
  while (host.stepTypewriter()) {
    steps += 1;
    prodTrace.push({ shown: host.ctx.revealShown, offset: host.ctx.pagesCache.nativeRawOffset });
    assert.ok(steps < 500, 'typewriter loop must terminate');
  }
  // S19-V02: the corrected string is 2 chars shorter (' 이' dropped after the
  // icon), so the typewriter must walk the served text: the per-tick reveal
  // must equal the native rule applied to the corrected string served as
  // shipped text (char-mode intermediate ticks add exactly one glyph).
  assert.equal(steps, 87, 'map 106:36 char-mode reveal takes 87 ticks on the served text');
  const patched = JSON.parse(JSON.stringify(mapsJson));
  patched.maps.find((m) => m.id === 106).strings.entries.find((e) => e.id === 36).text = CORRECTED_MAP106_TEXT_36;
  const expSession = new GameSession({ mapsJson: patched, spritesJson, imageDimensions, clearCount: 1 });
  expSession.loadMap(106);
  const expSnap = drainUntilDialogue(expSession, (s) => s.dialogue?.textId === 36);
  assert.ok(expSnap, 'expected session must open textId 36');
  const expHost = createDialogueHost(expSession);
  expHost.renderCurrentFrame();
  const expTrace = [];
  while (expHost.stepTypewriter()) {
    expTrace.push({ shown: expHost.ctx.revealShown, offset: expHost.ctx.pagesCache.nativeRawOffset });
    assert.ok(expTrace.length <= steps, 'expected reveal must not take more ticks than production');
  }
  assert.deepEqual(prodTrace, expTrace, 'per-tick char-mode reveal must match the served-text rule');
  const full = host.renderCurrentFrame();
  assert.deepEqual(full.iconDraws.map((d) => [d.index, d.width, d.height]), [
    [1, 30, 9],
    [5, 10, 11],
    [6, 8, 11],
  ]);
  assert.equal(session.snapshot().dialogue.textId, 36);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-touch-camera-reservation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-touch-camera-reservation", async () => {
// Synthetic room fixtures exercise real VM and extracted app input functions.
// Saved row2766 is the separate native/whole-app pixel evidence.

function make(w = 248, h = 206, gamePack = ROP1_PACK) {
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const s = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w, h } }, gamePack });
  s.loadMap(900);
  s.camera = { x: 0, y: 0 }; // Explicit unit baseline, never native RAM injection.
  s.setCursorPos(62, 64);
  return s;
}
function host(s) {
  const input = new NativeCursorInput(s.nativeDirectionKeys);
  s.nativeCursorInput = input;
  const owner = { session: s, input, request: 1, mapId: s.mapId };
  const c = createRop1HostContext({
    session: s, request: 1, token: 1,
    nativeCursorOwner: owner,
    nativeMenu: { isOpen: () => false },
    imageDimensions: { 0: { ...s.viewport.dims } },
    maps: s.mapsById,
    pendingNativeMenuOpen: null,
    lastSnap: s.snapshot(),
    Date,
  });
  return { c, input };
}

test('ARM pins map option1 and touch Y/X before drawMap, then next Process camera service', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  assert.equal(native.read(0x4e9dc, 4).readUInt32LE(), 0xe3a00001);
  for (const [at, target] of [[0x50c24, 0x4e9d8], [0x4e9e0, 0x4e5ec],
    [0x3c844, 0x3109c], [0x3c854, 0x31b3c], [0x31334, 0x4ea68],
    [0x3daec, 0x3c700], [0x3daf0, 0x4f71c], [0x3dd8c, 0x50cd4]]) {
    const word = native.read(at, 4).readUInt32LE();
    assert.equal(word >>> 24, 0xeb);
    assert.equal(at + 8 + ((word << 8) >> 6), target, at.toString(16));
  }
});

test('actual app row2766 touch reserves x8 during Render without moving camera; next ticks move 5 then8', () => {
  const s = make(), { c, input } = host(s);
  input.queuePoint({ x: 227, y: 281 });
  assert.deepEqual(s.game.cursor, { x: 62, y: 64 });
  c.consumeNativeWorldPoint();
  assert.deepEqual(s.game.cursor, { x: 227, y: 184 });
  assert.deepEqual(s.camera, { x: 0, y: 0 });
  assert.deepEqual(s.cursorCameraTarget, { x: 8, y: 0 });
  assert.equal(s.cameraEffOn, false);
  assert.equal(input.key.kind, 'ok');
  s.tick(); assert.equal(s.camera.x, 5);
  s.tick(); assert.equal(s.camera.x, 8);
  assert.notEqual(s.cursorCameraTarget, null);
  s.tick(); assert.equal(s.cursorCameraTarget, null);
});

test('touch default processes Y then X: X reservation replaces both target coordinates', () => {
  const s = make(500, 700);
  s.touchMoveTo(220, 290);
  assert.deepEqual(s.camera, { x: 0, y: 0 });
  assert.deepEqual(s.cursorCameraTarget, { x: 120, y: 0 });
  assert.deepEqual(s.game.cursor, { x: 220, y: 290 });
});

test('explicit X ignores an out-of-deadzone stationary Y; explicit Y ignores stationary X', () => {
  const s = make(500, 700);
  s.setCursorPos(220, 290);
  s.touchMoveTo(225, 290, { axis: 'x' });
  assert.deepEqual(s.cursorCameraTarget, { x: 120, y: 0 });
  s.touchMoveTo(225, 295, { axis: 'y' });
  assert.deepEqual(s.cursorCameraTarget, { x: 0, y: 200 });
});

test('zero delta in the explicitly requested axis still reserves beyond its deadzone', () => {
  const s = make(500, 700); s.setCursorPos(220, 290);
  assert.deepEqual(s.touchMoveTo(220, 290, { axis: 'x' }), { moved: false });
  assert.deepEqual(s.cursorCameraTarget, { x: 120, y: 0 });
  s.touchMoveTo(220, 290, { axis: 'y' });
  assert.deepEqual(s.cursorCameraTarget, { x: 0, y: 200 });
});

test('rejected app X keeps successful Y reservation and does not queue OK', () => {
  // Approved ROP1-B89 (S05-06): the port rejects the tap when either axis is outside, before either move.
  const s = make(500, 700), { c, input } = host(s);
  input.queuePoint({ x: 501, y: 342 });
  c.consumeNativeWorldPoint();
  assert.deepEqual(s.game.cursor, { x: 62, y: 64 });
  assert.equal(s.cursorCameraTarget, null);
  assert.equal(input.key, null);
});

test('direction reserves before the same Process VM tick; stationary axis cannot replace it', () => {
  const s = make(500, 700), { c, input } = host(s);
  s.setCursorPos(199, 290);
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, fast: false, startedAt: Date.now() });
  c.processNativeCursorInput();
  assert.deepEqual(s.game.cursor, { x: 205, y: 290 });
  assert.deepEqual(s.camera, { x: 0, y: 0 });
  assert.deepEqual(s.cursorCameraTarget, { x: 120, y: 0 });
  s.tick(); assert.deepEqual(s.camera, { x: 5, y: 0 });
  c.processNativeCursorInput(); assert.equal(s.game.cursor.x, 205, 'held direction is refused while camera owns state1');
  const frameLoopSrc = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  const stepStart = frameLoopSrc.indexOf('function gameStepFor(c, token)');
  assert.ok(stepStart >= 0, 'modular gameStepFor must exist');
  const stepBody = frameLoopSrc.slice(stepStart, stepStart + 3000);
  assert.ok(stepBody.indexOf('serviceRoomInputs(c, token, snap);') < stepBody.indexOf('tickRoomSession(c, s, snap)'),
    'cursor input is serviced before the session tick');
  const serviceStart = frameLoopSrc.indexOf('function serviceRoomInputs(c, token, snap)');
  assert.ok(serviceStart >= 0, 'modular serviceRoomInputs must exist');
  assert.ok(frameLoopSrc.slice(serviceStart, serviceStart + 3000).includes("callLane(c, 'processNativeCursorInput')"),
    'serviceRoomInputs processes native cursor input');
});

test('all cardinal directions reserve only their axis; zero direction has no reservation', () => {
  for (const [dx, dy, expected] of [[1, 0, [170, 50]], [-1, 0, [0, 50]], [0, 1, [50, 250]], [0, -1, [50, 0]]]) {
    const s = make(500, 700); s.camera = { x: 50, y: 50 };
    s.setCursorPos(dx < 0 ? 89 : 249, dy < 0 ? 69 : 325);
    s.movePlayer(dx, dy);
    assert.deepEqual([s.cursorCameraTarget.x, s.cursorCameraTarget.y], expected);
    assert.deepEqual(s.camera, { x: 50, y: 50 });
  }
  const s = make(500, 700); s.setCursorPos(220, 290); s.movePlayer(0, 0);
  assert.equal(s.cursorCameraTarget, null);
});

test('existing scripted default retains X then Y replacement order', () => {
  const s = make(500, 700); s.moveCursorImmediate(220, 290, 'unit');
  assert.deepEqual(s.cursorCameraTarget, { x: 0, y: 200 });
  assert.deepEqual(s.camera, { x: 0, y: 0 });
});

test('no-scroll rooms, hidden/busy guards and input validation remain intact', () => {
  const s = make(200, 180); s.touchMoveTo(500, 500);
  assert.deepEqual(s.game.cursor, { x: 190, y: 170 });
  assert.equal(s.cursorCameraTarget, null);
  s.game.cursorVisible = false;
  assert.deepEqual(s.touchMoveTo(10, 10), { moved: false });
  s.game.cursorVisible = true; s.wait = 'dialogue';
  assert.throws(() => s.touchMoveTo(10, 10), /busy/);
  s.wait = null;
  assert.throws(() => s.touchMoveTo(NaN, 10), TypeError);
  assert.throws(() => s.touchMoveTo(10, 10, { axis: 'z' }), TypeError);
});

test('packs2-6 retain immediate touch and direction follow with no pending target', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const s = make(248, 206, pack); s.touchMoveTo(227, 184);
    assert.deepEqual(s.camera, { x: 8, y: 0 });
    assert.equal(s.cursorCameraTarget, null);
    s.camera = { x: 0, y: 0 }; s.setCursorPos(199, 64); s.movePlayer(1, 0);
    assert.equal(s.camera.x, 5); assert.equal(s.cursorCameraTarget, null);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-wall-rng.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-wall-rng", async () => {
const root = resolve(__TESTS_DIR, '..');

test('Pack1 random initial words and pointer separation come from the hash-pinned original APK', () => {
  const guest = readPack1ApkMember(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), 'assets/guest/libroomofprey1.arm32');
  const native = readReviewedNative(guest), original = native.read(0x77f14, 124);
  assert.deepEqual(PACK1_NATIVE_RANDOM_INITIAL, Array.from({ length: 31 }, (_, i) => original.readUInt32LE(i * 4)));
  assert.equal(native.read(0x77f90, 4).readUInt32LE(), 0x77f20);
  assert.equal(native.read(0x77f94, 4).readUInt32LE(), 0x77f14);
  assert.ok(Object.isFrozen(PACK1_NATIVE_RANDOM_INITIAL));
});

test('independent original ARM CPU outputs and final ring state match across multiple wraps and clocks', () => {
  const { python } = JSON.parse(execFileSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'],
    { cwd: root, encoding: 'utf8', windowsHide: true }));
  const evidence = JSON.parse(execFileSync(python, ['tools/rop-audit/rop1_wall_rng_cpu.py', '--quick', '--samples', '128'],
    { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 }));
  assert.equal(evidence.status, 'CHECKED_DOMAINS_MATCH');
  assert.equal(evidence.summary.native_rng_replaced, false);
  assert.deepEqual(evidence.runtime_before, evidence.runtime_after);
  assert.ok(evidence.startup.cold_start_preserves_state);
  assert.ok(evidence.startup.second_start_preserves_advanced_state);
  for (const probe of evidence.cold_probes) {
    const rng = createPack1NativeRandom();
    assert.deepEqual(probe.raw_outputs.map(row => row.value), Array.from({ length: 128 }, () => rng.next()));
    const { draws, ...state } = rng.snapshot();
    assert.equal(draws, 128); assert.deepEqual(state, probe.final_state);
    assert.deepEqual(probe.non_prng_state_writes, []); assert.deepEqual(probe.host_by_name, {});
  }
});

test('inclusive modulo range consumes one shared draw per axis and never resets on a new consumer', () => {
  const shared = createPack1NativeRandom(), raw = createPack1NativeRandom();
  for (const [lo, hi] of [[-5, 0], [-5, 5], [-5, 0], [-5, 5], [-5, 5], [-5, 5]]) {
    assert.equal(shared.range(lo, hi), lo + raw.next() % (hi - lo + 1));
  }
  assert.equal(shared.snapshot().draws, 6);
  const freshWall = createPack1NativeRandom();
  assert.notDeepEqual([shared.range(-5, 5), shared.range(-5, 5)], [freshWall.range(-5, 5), freshWall.range(-5, 5)]);
  const count = shared.snapshot().draws;
  for (const [lo, hi] of [[0.5, 5], [5, 4], [NaN, 5], [-0x80000000, 0x7fffffff], [0, Infinity]]) {
    assert.throws(() => shared.range(lo, hi), RangeError);
  }
  assert.equal(shared.snapshot().draws, count);
});

test('snapshot cannot mutate the stream and factories do not mutate the process singleton', () => {
  const before = pack1NativeRandom.snapshot(), first = createPack1NativeRandom(), second = createPack1NativeRandom();
  const snapshot = first.snapshot(); snapshot.words.fill(0); snapshot.front = 0;
  assert.equal(first.next(), 2078917053); assert.equal(second.next(), 2078917053);
  assert.deepEqual(pack1NativeRandom.snapshot(), before);
  assert.ok(Object.isFrozen(pack1NativeRandom));
});

function cameraFixture(nativeRandom, gamePack = ROP1_PACK) {
  const map = { id: 900, musicId: 0, imageId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 640, h: 640 } }, gamePack, nativeRandom });
  session.loadMap(900);
  session.execute({ id: 0, pc: 0 }, { opcode: 49, offset: 0, operands: Uint8Array.of(2) });
  return session;
}

test('actual Pack1 camera consumes x then y twice per frame; other-pack generic VM retains its existing LCG', () => {
  const nativeRandom = createPack1NativeRandom(), camera = cameraFixture(nativeRandom), rows = [];
  for (let i = 0; i < 3; i++) { camera.tick(); rows.push([camera.game.shake.dx, camera.game.shake.dy]); }
  // Raw final RNG outputs are still consumed, but original procCamera
  // stores zero at offsets0x42/43 before returning (0x50f48/0x50f4c).
  // Approved ROP1-B99 (S03-V01, round 9): Pack1 camera shakeX uses [-5, 5].
  assert.deepEqual(rows, [[-1, 2], [0, 5], [0, 0]], 'Pack1 camera heap offsets with symmetric [-5,5] X range, not the raw final random pair');
  const witness = createPack1NativeRandom();
  assert.deepEqual(Array.from({ length: 3 }, () => [witness.range(-5, 5), witness.range(-5, 5)]),
    [[-1, 2], [0, 5], [-5, 4]], 'The final random pair is consumed even though it is not displayed');
  assert.equal(nativeRandom.snapshot().draws, 6);
  camera.tick(); assert.equal(nativeRandom.snapshot().draws, 6, 'settle tick consumes no extra randomness');
  assert.equal(cameraFixture(nativeRandom).nativeRandom, nativeRandom, 'new VM does not recreate an injected process stream');

  const untouched = createPack1NativeRandom(), other = cameraFixture(untouched, { ...ROP1_PACK, id: 4 });
  let seed = ((2 * 2654435761 + 1) >>> 0);
  for (let i = 0; i < 3; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0; other.tick();
    assert.deepEqual([other.game.shake.dx, other.game.shake.dy], [-5 + seed % 6, -5 + (seed >>> 3) % 11]);
  }
  assert.equal(untouched.snapshot().draws, 0, 'this Pack1 correction cannot alter other-pack RNG ownership');
});

test('real app mount shares camera history with wall and preserves it across remount; split-stream negative control differs', async () => {
  const modules = await loadMiniExitModules(root);
  // The modular mini-exit host installs the real Pack-1 lanes itself; this
  // audit harness takes no legacy host source snapshot any more.
  const host = {};
  async function replay(splitStream) {
    const stream = createPack1NativeRandom(), camera = cameraFixture(stream);
    for (let i = 0; i < 4; i++) camera.tick();
    assert.equal(stream.snapshot().draws, 6);
    // Explicit negative control: reproduce a bad per-mount reset without
    // changing the production files or any global RNG implementation.
    const m = splitStream ? { ...modules, miniView: { ...modules.miniView,
      mountMiniGame(container, deps) { return modules.miniView.mountMiniGame(container, { ...deps, nativeRandom: createPack1NativeRandom() }); },
    } } : modules;
    const env = createRasterMiniEnvironment(root); let h;
    try {
      h = createMiniExitHost(host, m, env, 0, { nativeRandom: stream, beforeMount(c) {
        c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
      } });
      assert.equal(h.session.nativeRandom, stream);
      const runs = [];
      for (let mount = 0; mount < 2; mount++) {
        if (mount) h.ctx.mountMinigame(0);
        await env.raster.settle(); h.advanceFrame(0); h.click('확인'); h.advanceFrame(55);
        const canvas = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400)[0];
        const ctx = native565SurfaceFor(canvas, { enabled: true })?.ctx ?? canvas.getContext('2d');
        let xy;
        const fb = m.miniView.miniSurfaceFbOf(canvas);
        if (fb && typeof fb.blitImage === 'function') {
          const origBlit = fb.blitImage.bind(fb);
          fb.blitImage = (image, x, y, opts) => {
            if (image?.width === 240 && image?.height === 400) xy = [Math.round(x), Math.round(y)];
            return origBlit(image, x, y, opts);
          };
        } else {
          const draw = ctx.drawImage.bind(ctx);
          ctx.drawImage = (image, ...args) => {
            if (image.width === 240 && image.height === 400 && args.length === 2) xy = args;
            return draw(image, ...args);
          };
        }
        for (let hit = 0; hit < 15; hit++) { h.click('확인'); h.advanceFrame(55); }
        const offsets = [xy];
        for (let i = 0; i < 4; i++) { h.advanceFrame(55); offsets.push(xy); }
        runs.push(offsets);
      }
      return { runs, draws: stream.snapshot().draws };
    } finally { try { h?.close(); } finally { env.restore(); } }
  }
  const positive = await replay(false), negative = await replay(true);
  assert.deepEqual(positive.runs[0], [[-3, 1], [-5, 1], [-3, 3], [-1, -1], [0, 0]], 'Independent original CPU camera→wall trace');
  const expected = createPack1NativeRandom(); for (let i = 0; i < 14; i++) expected.next();
  assert.deepEqual(positive.runs[1], [...Array.from({ length: 4 }, () => [expected.range(-5, 5), expected.range(-5, 5)]), [0, 0]]);
  assert.equal(positive.draws, 22, 'camera6 + two wall mounts8+8, no reset');
  assert.equal(negative.draws, 6, 'wrong separately-created mini streams disconnect the camera owner');
  assert.deepEqual(negative.runs[0], [[-1, 2], [0, 5], [-5, 4], [-3, 1], [0, 0]]);
  assert.deepEqual(negative.runs[1], negative.runs[0], 'bad remount reset repeats the cold sequence');
  assert.notDeepEqual(negative.runs[0], positive.runs[0]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
