/** S07-02 (round 4, reproduce-original): Collection painting leaves the shared
 *  HF pen stale for fast Restart Saved entry.
 *
 *  Native libroomofprey2.arm32:
 *   - Collection_Render @0x744c0: 3-row loop sets HF_SetColor @0x7467c; unselected
 *     rows use literal 0x4c4c4c @0x7490c. Initial cursor 0 renders row 2 unselected,
 *     leaving global HF pen at 0x4c4c4c (RGB565 0x4a69).
 *   - ResReQ_Render @0x74a34: Saved state 1 dispatch @0x74c54..0x74cf8 draws
 *     Text(4,36) ('저장했습니다.') at return 0x74cfc via HF_DrawTextAnchorH2 @0x74cf8
 *     BEFORE HF_SetColor(0xffffff) @0x74d28..0x74d2c resets white for OK label.
 *   - Key flow Title -> Start -> Collection Render -> CLR -> Restart -> Yes ->
 *     ResReQ Yes inherits 0x4c4c4c when intermediate confirmation owners have not rendered.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { paintRoP2CollectionPlan, describeRoP2CollectionDraw } from '../src/render/rop2/collection.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page } from '../src/render/rop2/text.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';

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

function makeMockCtx() {
  return {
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
    fillRect() {},
    drawImage() {},
    fillText() {},
    measureText() { return { width: 0 }; },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
  };
}

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-02 native words: Collection_Render leaves 0x4c4c4c and ResReQ state 1 inherits pen before white reset', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // Collection_Render @0x7467c calls HF_SetColor and @0x7490c contains literal 0x4c4c4c
  assert.equal(bin.readUInt32LE(0x7490c), 0x004c4c4c, 'Collection_Render literal @0x7490c == 0x4c4c4c');
  assert.equal(branchTarget(bin, 0x7467c), 0x52c50, 'bl HF_SetColor @0x7467c');
  assert.equal(branchTarget(bin, 0x746bc), 0x55f00, 'bl HF_DrawTextAnchorH @0x746bc');

  // ResReQ_Render state 1 draws T_MAINM[36] @0x74cf8 before HF_SetColor(0xffffff) @0x74d2c
  assert.equal(branchTarget(bin, 0x74cf8), 0x55188, 'bl HF_DrawTextAnchorH2 @0x74cf8 (Saved body)');
  assert.equal(bin.readUInt32LE(0x74d28), 0xe3e004ff, 'mvn r0, #0xff000000 @0x74d28 (white)');
  assert.equal(branchTarget(bin, 0x74d2c), 0x52c50, 'bl HF_SetColor @0x74d2c (after Saved body)');
});

test('S07-02 unit: paintRoP2CollectionPlan publishes final pen #4c4c4c from initial cursor 0 rows', () => {
  const mockCtx = makeMockCtx();
  const plan = describeRoP2CollectionDraw({
    view: 'main',
    heading: '달성률',
    rows: ['엔딩 리스트', '프로필 리스트', '키워드 리스트'],
    sel: 0,
    percent: 10,
  });

  const audit = paintRoP2CollectionPlan(mockCtx, plan, hostAssets);
  assert.equal(audit?.penColor, '#4c4c4c', 'Collection main view with sel 0 finishes on unselected row pen #4c4c4c');
});

test('S07-02 host integration: fast Restart Saved entry after Collection paint inherits #4c4c4c rather than stale title #333333', () => {
  const sharedHfPen = { color: '#333333' }; // Seeded by Title_Render @0x38910
  const mockCtx = makeMockCtx();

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

  const titleAdapter = createRoP2TitleAdapter({
    ctx: mockCtx,
    hfPen: sharedHfPen,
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
        return false;
      },
    },
  });

  const collectionHub = createRoP2CollectionHubAdapter({
    ctx: mockCtx,
    hfPen: sharedHfPen,
    assets: () => hostAssets,
    content: () => content,
    session: {},
  });

  // 1. Initial title state has sharedHfPen #333333
  assert.equal(sharedHfPen.color, '#333333', 'initial title process pen is #333333');

  // 2. Mount collection hub and paint scheduled frame (cursor 0)
  collectionHub.mount();
  const paintResult = collectionHub.paint({ scheduled: true });
  assert.ok(paintResult, 'collection painted');

  // Shared pen must now reflect the final rendered collection row: #4c4c4c
  assert.equal(sharedHfPen.color, '#4c4c4c', 'collection paint publishes final pen #4c4c4c to shared hfPen');

  // 3. Dismiss collection hub (CLR back to Start menu)
  collectionHub.dismiss();

  // 4. Mount title, navigate through to Start menu, to Restart (row 2), and confirm fast without intermediate confirmation renders
  titleAdapter.mount();
  titleAdapter.handleKey('OK'); // intro -> idle
  titleAdapter.handleKey('OK'); // idle -> exit
  titleAdapter.handleKey('OK'); // exit -> pendingToMenu
  titleAdapter.tick(50);        // pendingToMenu -> toMenu() -> phase: 'menu'
  titleAdapter.handleKey('OK'); // main menu row 0 (Start) -> phase: 'start' (startSel = 1 with existing save)
  titleAdapter.handleKey('down'); // row 1 -> row 2: 다시하기 (Restart)
  titleAdapter.handleKey('OK');   // open restart confirmation dialog (confirmSel: 1 = 아니오)

  // Fast confirmation keys: Left (Yes) -> OK -> Left (Yes) -> OK
  titleAdapter.handleKey('left'); // select Yes (confirmSel: 0)
  titleAdapter.handleKey('OK');   // confirms restart -> enters ResReQ state 0 (isRestart: 0)
  titleAdapter.handleKey('left'); // select Yes in ResReQ (isRestart: 1)
  titleAdapter.handleKey('OK');   // confirms ResReQ -> enters ResReQ state 1 (Saved)

  const snap = titleAdapter.status();
  assert.equal(snap.phase, 'resreq', 'title phase is resreq');
  assert.equal(snap.resreq.resState, 1, 'resreq state is 1 (Saved)');
  assert.equal(snap.resreq.penColor, '#4c4c4c', 'resreq inherits #4c4c4c from collection paint');

  // Describe ResReQ draw plan and assert Saved body text color
  const plan = titleAdapter.plan();
  const savedBody = plan.draws.find((d) => d.kind === 'text' && d.y === 205);
  assert.ok(savedBody, 'found Saved body text op at y=205');
  assert.equal(savedBody.color, '#4c4c4c', 'Saved body text inherits #4c4c4c from Collection');
});
