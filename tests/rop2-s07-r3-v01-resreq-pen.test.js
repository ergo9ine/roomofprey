/** Pack 2 S07-V01 (round 3, reproduce-original): fast keyboard restart keeps
 *  the grey #4c4c4c HF pen inherited from a Yes-selected Restart confirmation
 *  on the first '저장했습니다.' (ResReQ state 1) notice frame, while keeping the
 *  first notice white when the last painted confirmation had No selected.
 *
 *  Native libroomofprey2.arm32:
 *   - NewGame_Render @0x75650: when _isFileDelete == 0 (@0x758b4), loads
 *     0x4c4c4c into sl (@0x758d0 -> literal @0x75acc); when _iSelNewGame == 0
 *     (예 selected, @0x75958), draws 예 in white (@0x75960..0x759a8) and then
 *     calls HF_SetColor(0x4c4c4c) (@0x759ac..0x759b0) to draw 아니오 (@0x759ec),
 *     leaving the global HF pen at 0x4c4c4c (RGB565 0x4a69 = 19049). When
 *     _iSelNewGame != 0 (아니오 selected), @0x75964 sets sl = 0xffffff so
 *     @0x759b0 leaves the global HF pen at 0xffffff.
 *   - NewGame_selectNewGame @0x753bc (_iNewMenuState == 2 @0x753f4) tails to
 *     ResReQ_OnMsgOpen @0x73000 (@0x75468), which zeroes _iResReQState and
 *     _isRestart (@0x7303c..0x73040) without calling HF_SetColor.
 *   - ResReQ_KeyPressed @0x752d4: Left (-3/'4' @0x75300..0x75308 -> @0x75384)
 *     flips _isRestart to 1, and OK (-5/'5' @0x752f4..0x752fc -> @0x7535c) runs
 *     GameData_LoadGame(0) (@0x75374) and stores _iResReQState = 1 (@0x7537c)
 *     without rendering or calling HF_SetColor.
 *   - ResReQ_Render @0x74a34: state-1 arm (@0x74c54) draws T_MAINM[36]
 *     ('저장했습니다.') via HF_DrawTextAnchorH2 (@0x74cf8) BEFORE setting white
 *     via HF_SetColor(0xffffff) (@0x74d28..0x74d2c) for the 'OK' label
 *     (@0x74d68).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { ROP2_MAIN_MENU_ROWS, ROP2_START_MENU } from '../src/render/rop2/title.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page, rop2GlyphInk } from '../src/render/rop2/text.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const A2 = (f) => path.join(ROOT, 'public', 'assets2', f);

const content = loadRoP2Content(JSON.parse(fs.readFileSync(A2('content.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(A2('manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(A2('sprites.json'), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(A2('font-glyphs.json'), 'utf8'));

function payloadRec(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}

function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}

const hostAssets = {
  banks: {
    CMENU: bankStubs('i/IMG_CMENU'),
    PRESS: bankStubs('i/IMG_PRESS'),
    GRADE: bankStubs('i/IMG_GRADE_12'),
    I: bankStubs('i/IMG_I'),
  },
  sprites: {
    M_SUB: payloadRec('s/SPR_M_SUB'),
    TITLE: payloadRec('s/SPR_TITLE'),
    MAIN: payloadRec('s/SPR_MAIN'),
  },
  spriteImages: {
    M_SUB: bankStubs('i/IMG_M_SUB'),
    TITLE: bankStubs('i/IMG_TITLE'),
    MAIN: bankStubs('i/IMG_MAIN'),
  },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function makeSpyCtx() {
  const glyphPixels = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    fillStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    fill() {},
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
    fillRect(x, y, w, h) {
      if (w === 1 && h === 1) {
        glyphPixels.push({ x, y, ink: String(this.fillStyle) });
      }
    },
    drawImage() {},
    fillText() {},
    measureText() { return { width: 0 }; },
  };
  return {
    ctx,
    inksInBand(yMin, yMax) {
      return [...new Set(glyphPixels.filter((p) => p.y >= yMin && p.y <= yMax).map((p) => p.ink))];
    },
    clear() {
      glyphPixels.length = 0;
    },
  };
}

async function recordGlyphInks(ctx2d, bands, runFn) {
  const orig = ctx2d.fillRect;
  const recorded = bands.map(() => new Set());
  ctx2d.fillRect = function captureGlyphPixel(x, y, w, h) {
    if (w === 1 && h === 1) {
      bands.forEach(([yMin, yMax], idx) => {
        if (y >= yMin && y <= yMax) recorded[idx].add(String(this.fillStyle));
      });
    }
    return orig.call(this, x, y, w, h);
  };
  try {
    await runFn();
  } finally {
    ctx2d.fillRect = orig;
  }
  return recorded.map((s) => [...s]);
}

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-V01 native words: NewGame_Render leaves #4c4c4c on Yes-selected confirm and ResReQ state 1 draws body before white reset', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // NewGame_Render @0x758d0 loads 0x4c4c4c from @0x75acc and calls HF_SetColor(sl) @0x759b0 for 아니오.
  assert.equal(bin.readUInt32LE(0x75acc), 0x004c4c4c, 'literal @0x75acc == 0x4c4c4c');
  assert.equal(bin.readUInt32LE(0x75964), 0x13e0a4ff, 'mvnne sl, #0xff000000 @0x75964 (No selected -> white)');
  assert.equal(branchTarget(bin, 0x759b0), 0x52c50, 'bl HF_SetColor @0x759b0');
  // NewGame_selectNewGame @0x75468 tails to ResReQ_OnMsgOpen @0x73000 (which never calls HF_SetColor).
  assert.equal(branchTarget(bin, 0x75468), 0x73000, 'b ResReQ_OnMsgOpen @0x75468');
  assert.equal(branchTarget(bin, 0x73058), 0x5b980, 'ResReQ_OnMsgOpen calls MainFrame_SetElementFunc @0x73058');
  assert.equal(branchTarget(bin, 0x73064), 0x5bec8, 'ResReQ_OnMsgOpen tails MainFrame_ElementPointXY @0x73064');
  // ResReQ_KeyPressed @0x75374 runs GameData_LoadGame(0) and @0x7537c stores state 1 without HF_SetColor.
  assert.equal(branchTarget(bin, 0x75374), 0x42298, 'bl GameData_LoadGame @0x75374');
  // ResReQ_Render state 1 draws T_MAINM[36] @0x74cf8 before HF_SetColor(0xffffff) @0x74d2c.
  assert.equal(branchTarget(bin, 0x74cf8), 0x55188, 'bl HF_DrawTextAnchorH2 @0x74cf8');
  assert.equal(bin.readUInt32LE(0x74d28), 0xe3e004ff, 'mvn r0, #0xff000000 @0x74d28');
  assert.equal(branchTarget(bin, 0x74d2c), 0x52c50, 'bl HF_SetColor @0x74d2c');
});

test('S07-V01 host key route: fast OK, Left, OK after Yes-selected Restart confirmation paints first saved notice in grey #4c4c4c', { timeout: 120000 }, async () => {
  const host = await bootS08Host({ seedRunSave: true });
  const { dataset, key, pump } = host;

  await host.toTitleMenu();
  await host.openStartMenu();
  await host.subMenuTo('start', 2); // 다시하기 (Restart)
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'confirm', 'restart confirm');

  // Move cursor to 예 (confirm:0) and let NewGame_Render paint once (leaving 아니오's #4c4c4c pen).
  key('ArrowLeft');
  const [confirmNoInks] = await recordGlyphInks(host.canvas.context2d, [[278, 290]], () => pump(1));
  assert.equal(dataset().rop2TitleSel, 'confirm:0');
  assert.ok(confirmNoInks.includes(rop2GlyphInk('#4c4c4c')), 'confirm paint draws unselected 아니오 in quantized #4c4c4c');

  // Send OK, Left, OK inside one menu timer interval before any ResReQ state-0 Render runs.
  key('Enter');     // confirm Yes -> ResReQ_OnMsgOpen (resState=0, isRestart=0)
  key('ArrowLeft'); // ResReQ_KeyPressed Left -> isRestart=1
  key('Enter');     // ResReQ_KeyPressed OK -> GameData_LoadGame(0) + resState=1
  assert.equal(dataset().rop2TitleEvent, 'resreq-saved');

  // First scheduled ResReQ state-1 Render: body at y=205..217 inherits #4c4c4c, OK label at y=292..304 resets white.
  const [firstBodyInks, firstOkInks] = await recordGlyphInks(
    host.canvas.context2d,
    [[205, 217], [292, 304]],
    () => pump(1),
  );
  assert.equal(dataset().rop2TitlePhase, 'resreq');
  assert.equal(dataset().rop2TitleSel, 'resreq:1,1');
  assert.deepEqual(firstBodyInks, [rop2GlyphInk('#4c4c4c')],
    'first saved-notice body inherits quantized #4c4c4c (RGB565 0x4a69) from Yes-selected confirmation');
  assert.deepEqual(firstOkInks, [rop2GlyphInk('#ffffff')],
    'first saved-notice OK label resets HF pen to #ffffff (@0x74d28..0x74d2c)');

  // Second scheduled ResReQ state-1 Render: body now paints white.
  const [secondBodyInks] = await recordGlyphInks(host.canvas.context2d, [[205, 217]], () => pump(1));
  assert.deepEqual(secondBodyInks, [rop2GlyphInk('#ffffff')],
    'second saved-notice body draws in #ffffff after post-body white reset');
});

test('S07-V01 control case: fast Left, OK, Left, OK after No-selected Restart confirmation keeps first saved notice white', () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };
  const now = 1000;
  const game = { mapNum: 0, heroIdx: 1, playTimeMs: 0, rankTimeMs: 0, clearCount: 0, bag: [], collSwitch: new Uint8Array(64) };
  const saves = createRoP2SavesAdapter({
    storage,
    nowMs: () => now,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });
  saves.beginNewGame();
  saves.reloadTitleRun();

  const spy = makeSpyCtx();
  const adapter = createRoP2TitleAdapter({
    ctx: spy.ctx,
    assets: () => hostAssets,
    publish: () => {},
    gameTickMs: 50,
    content: () => content,
    session: {
      titleHasSave: () => saves.hasRunSave(),
      titleConfirmInfo: () => saves.peekRun(),
      titleActivate: (target) => {
        if (target === 'confirm:restart:save') {
          saves.loadRun({ full: false, handoff: false });
          return true;
        }
        return true;
      },
      titleOnPhase: () => {},
    },
  });

  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  adapter.paint();

  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  adapter.handlePointer(r0.x, r0.y);
  adapter.tick(50);
  adapter.paint();

  const row2Y = ROP2_START_MENU.y0 + ROP2_START_MENU.step * 2 + 8;
  adapter.handlePointer(120, row2Y);
  adapter.tick(50);
  adapter.paint();
  assert.equal(adapter.handlePointer(120, row2Y), 'confirm:restart');

  // Paint Restart confirmation with default cursor (confirmSel === 1, 아니오 selected -> final pen #ffffff).
  adapter.tick(50);
  spy.clear();
  adapter.paint();
  assert.equal(adapter.status().phase, 'confirm');

  // Fast Left, OK, Left, OK before next scheduled paint: no Yes-selected confirm or state-0 ResReQ frame paints.
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'resreq-open');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'resreq-saved');
  assert.equal(adapter.status().resreq.resState, 1);

  adapter.tick(50);
  spy.clear();
  adapter.paint();
  assert.deepEqual(spy.inksInBand(205, 217), [rop2GlyphInk('#ffffff')],
    'No-selected confirmation left HF pen white, so fast restart keeps first saved notice white');
});
