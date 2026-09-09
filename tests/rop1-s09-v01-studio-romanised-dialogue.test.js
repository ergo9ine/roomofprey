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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { GameSession } from '../src/game/vm.js';
import {
  ASCII_ADVANCE,
  ASCII_BASELINE_SHIFT,
  ASCII_COLS,
  ASCII_EXTENT,
  ASCII_ROWS,
  KOREAN_COLS,
  KOREAN_ROWS,
  createBitmapFont,
} from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import { dialogueLayout, exactIconAdvances } from '../src/render/scene.js';
import { parseVfs, resourceHash } from '../src/resources/vfs.js';
import { fnSource } from './helpers/host-input-source.js';

const { drawLaidOutPage, layoutText } = textModule;
const STUDIO_MAP_ID = 51;
const STUDIO_TEXT_IDS = [196, 197, 200, 201];

const ROOT = path.resolve(import.meta.dirname, '..');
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

/** Build a live host dialogue harness executing the real functions from src/app.js. */
function createDialogueHost(session, { textRevealMode = 'basic' } = {}) {
  const ctx = vm.createContext({
    session,
    bitmapFont: font,
    iconAdvances,
    layoutText,
    dialogueLayout,
    textRevealMode,
    pagesCache: { key: null, pages: [] },
    pageIndex: 0,
    revealShown: 0,
    gameFrame: 0,
    choiceOwner: null,
    portraits: { reset() {} },
  });
  const names = [
    'advanceRevealOnce',
    'flatPageItems',
    'slicePageForReveal',
    'pagesForDialogue',
    'tickDialogueReveal',
    'laidOutPageText',
  ];
  const src = names
    .map((name) => fnSource(name).replace(/^export\s+/, ''))
    .join('\n');
  vm.runInContext(src, ctx);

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
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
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
  const descriptions = catalogs.groups['6'].rows;
  const renderKeywordHelp = (id) => {
    const frame = createSoftwareFrame();
    const context = vm.createContext({
      renderer: { ctx: frame.ctx, font },
      GAME_PACK: { id: 1 },
      layoutText,
      drawLaidOutPage,
    });
    vm.runInContext(fnSource('secondaryCanvasAdapter'), context);
    const adapter = context.secondaryCanvasAdapter({ rpt1: rpt1Icons });
    adapter.text(descriptions[id].dsc, 29, 29, '#ffffff', 'left', 177);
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
