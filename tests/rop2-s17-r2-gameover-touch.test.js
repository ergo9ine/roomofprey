/** S17-02 (round 2) — Game-over modal latches taps until QuikSave_Render tail.
 *
 * Native (libroomofprey2.arm32):
 *  - QuikSave_OnMsgOpen @0x45b08 installs Render=QuikSave_Render,
 *    KeyPressed=QuikSave_KeyPressed (@0x45b90) and PointPress=MainFrame_setTouchPoint
 *    via MainFrame_ElementPointXY (@0x45b9c -> @0x5bec8 -> MainFrame_initTouchPoint @0x5becc).
 *  - MainFrame_setTouchPoint @0x5be18 stores (x, y) while signed _tPointX <= 0
 *    (@0x5be28-0x5be30) and never invokes QuikSave_KeyPressed at press time.
 *  - QuikSave_Render @0x465e4 runs SysMenu_ProcessSave @0x465f0, EventMgr_Render
 *    @0x4667c, MenuFrame_drawPopupFrame_XYWH @0x46648, MenuFrame_drawPopupOnlyMsg
 *    @0x46650, and only at its tail tests MainFrame_isTouchState @0x46654 ->
 *    QuikSave_checkTouchPoint @0x45a78 (MainFrame_KeyPressed(-5) @0x45a80 then
 *    MainFrame_initTouchPoint @0x45a88).
 *  - QuikSave_KeyPressed @0x45a8c accepts only when the NOW-CURRENT _saveStep == 1
 *    (cmp r2, #1 @0x45aa4) and writes em[0x45c] = 4 (@0x45aec).
 *
 * Consequences reproduced from the APK:
 *  1) A tap latched while the "콜렉션 저장중" frame is on screen (saveStep == 2)
 *     is consumed at the tail of render 59 AFTER ProcessSave advances 2 -> 1,
 *     GameData_SaveEndSwitch runs, and "콜렉션 저장완료" is painted once: render 59
 *     leaves state 4, render 60 paints solid black, render 61 resolves.
 *  2) A tap latched while "콜렉션 저장완료" is already on screen (saveStep == 1)
 *     still lets render 60 paint "콜렉션 저장완료" once more before its tail sets
 *     state 4 (black is render 61, resolve is render 62).
 *  3) A pre-modal tap (states 0..2) is cleared by QuikSave_OnMsgOpen(1)'s
 *     MainFrame_initTouchPoint at modal-open (frame 57).
 *  4) Keyboard presses (MainFrame_KeyPressed) stay immediate: inert at step 2,
 *     immediate state 4 at step 1 (render 60 paints black directly).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';
import { createRoP2KeyLatch, rop2SetTouchPoint } from '../src/ui/rop2/keylatch.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { layoutRoP2Text } from '../src/render/rop2/text.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));
const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function spritePayload(name) {
  const entry = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(entry?.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const rec = manifest.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const logoRec = parseSpriteRecord(spritePayload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const glyphSizes = childSizes('i/IMG_GA_OV');

function makeHarness() {
  const published = {};
  const seam = { flushed: 0, resolved: 0, finished: [] };
  const keyLatch = createRoP2KeyLatch();
  const ctx2d = {
    globalAlpha: 1,
    fillStyle: '',
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
  const assets = {
    banks: { GOV: [{ width: 122, height: 162 }] },
    sprites: { GA_OV: logoRec },
    spriteImages: { GA_OV: glyphSizes.map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })) },
    font: {
      font: { drawGlyph: () => 0 },
      layout: layoutRoP2Text,
      drawPage: () => 0,
    },
  };
  const adapter = createRoP2GameOverAdapter({
    ctx: ctx2d,
    gameTickMs: 50,
    keyLatch,
    publish: (k, v) => { published[k] = String(v); },
    content: () => contentJson,
    assets: () => assets,
    session: {
      gameoverId: () => 7,
      gameoverFlushEndings: () => { seam.flushed += 1; return true; },
      gameoverResolve: () => { seam.resolved += 1; },
      gameoverFinish: (id, dest) => seam.finished.push([id, dest.kind]),
    },
  });
  return { adapter, keyLatch, published, seam };
}

function advancePreModal(adapter) {
  for (let i = 0; i < 57; i += 1) {
    adapter.stepFrame(50, i & 1);
    adapter.paint();
  }
}

function functionBody(source, name) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `${name} exists in src/app.js`);
  return source.slice(found.start, found.end);
}

test('S17-02 saving-frame tap (saveStep 2) latches and acknowledges render 59 after painting 저장완료 once', () => {
  const { adapter, keyLatch, seam } = makeHarness();
  assert.equal(adapter.mount({ endingId: 7 }), true);
  advancePreModal(adapter);

  // Render 58: ProcessSave 3 -> 2 paints "콜렉션 저장중".
  adapter.stepFrame(50, 0);
  const render58 = adapter.paint();
  assert.equal(render58.phase, 'saving');
  assert.equal(adapter.status().saveStep, 2);

  // Tap arrives while "콜렉션 저장중" is on screen: latched, second tap with x>0 dropped.
  const firstVerdict = adapter.handlePointer(120, 200);
  const secondVerdict = adapter.handlePointer(40, 100);
  assert.equal(adapter.status().state, 3, 'press never mutates state before render');

  // Render 59: ProcessSave 2 -> 1 flushes ending, captures "saved" for draw,
  // and tail QuikSave_checkTouchPoint accepts against now-current saveStep 1 -> state 4.
  adapter.stepFrame(50, 1);
  assert.equal(seam.flushed, 1);
  assert.equal(adapter.status().state, 4, 'render 59 tail sets em[0x45c]=4 after ProcessSave 2->1');
  assert.equal(adapter.status().keyAccepted, true);
  assert.equal(keyLatch.touch, null, 'QuikSave_checkTouchPoint clears _tPoint');
  assert.equal(firstVerdict, 'touch-pending');
  assert.equal(secondVerdict, 'touch-dropped');
  const render59 = adapter.paint();
  assert.equal(render59.phase, 'saved', 'render 59 still draws 콜렉션 저장완료 before the tail ack');

  // Render 60: state 4 draws solid black and stages freeGameOver.
  adapter.stepFrame(50, 0);
  assert.equal(seam.resolved, 0);
  const render60 = adapter.paint();
  assert.equal(render60.phase, 'dismiss');

  // Render 61: commits teardown.
  adapter.stepFrame(50, 1);
  assert.equal(seam.resolved, 1);
  assert.deepEqual(seam.finished, [[7, 'rewind']]);
});

test('S17-02 completed-frame tap (saveStep 1) draws 콜렉션 저장완료 one more frame before black', () => {
  const { adapter, keyLatch, seam } = makeHarness();
  assert.equal(adapter.mount({ endingId: 7 }), true);
  advancePreModal(adapter);

  // Render 58 ("saving") and Render 59 ("saved") with no input.
  adapter.tick(50);
  assert.equal(adapter.paint().phase, 'saving');
  adapter.tick(50);
  assert.equal(adapter.paint().phase, 'saved');
  assert.equal(adapter.status().saveStep, 1);
  assert.equal(adapter.status().state, 3);

  // Tap while "saved" is on screen: latched only; state remains 3 until render 60 tail.
  const verdict = adapter.handlePointer(120, 200);
  assert.equal(adapter.status().state, 3, 'tap while saved is on screen does not advance to state 4 before render 60');

  // Render 60 still draws "saved" and only at its tail transitions to state 4.
  adapter.tick(50);
  const render60 = adapter.paint();
  assert.equal(render60.phase, 'saved', 'QuikSave_Render draws popup before checkTouchPoint');
  assert.equal(adapter.status().state, 4);
  assert.equal(verdict, 'touch-pending');

  // Render 61 draws solid black ("dismiss"); render 62 resolves.
  adapter.tick(50);
  assert.equal(adapter.paint().phase, 'dismiss');
  assert.equal(seam.resolved, 0);
  adapter.tick(50);
  assert.equal(seam.resolved, 1);
});

test('S17-02 pre-modal tap is wiped by QuikSave_OnMsgOpen(1) and keyboard stays immediate', () => {
  const { adapter, keyLatch, seam } = makeHarness();
  assert.equal(adapter.mount({ endingId: 7 }), true);

  for (let i = 0; i < 30; i += 1) {
    adapter.stepFrame(50, i & 1);
    adapter.paint();
  }
  assert.equal(adapter.handlePointer(120, 200), 'inert');
  assert.deepEqual(keyLatch.touch, { x: 120, y: 200 }, 'EventMgr_OnMsgEvent PointPress stores pre-modal tap');

  // Finish pre-modal frames through frame 57 (modal-open calls initTouchPoint).
  for (let i = 30; i < 57; i += 1) {
    adapter.stepFrame(50, i & 1);
    adapter.paint();
  }
  assert.equal(keyLatch.touch, null, 'QuikSave_OnMsgOpen(1) -> ElementPointXY clears _tPoint');

  // Render 58 ("saving"): keyboard OK is immediate and inert at step 2.
  adapter.stepFrame(50, 1);
  assert.equal(adapter.paint().phase, 'saving');
  assert.equal(adapter.handleKey('OK'), 'inert');

  // Render 59 ("saved"): modal remains at state 3 waiting for real input.
  adapter.stepFrame(50, 0);
  assert.equal(adapter.paint().phase, 'saved');
  assert.equal(adapter.status().state, 3);

  // Keyboard OK at step 1 is immediate (state 4 at once -> render 60 is black directly).
  assert.equal(adapter.handleKey('OK'), 'accepted');
  assert.equal(adapter.status().state, 4);
  adapter.stepFrame(50, 1);
  assert.equal(adapter.paint().phase, 'dismiss');
  adapter.stepFrame(50, 0);
  assert.equal(seam.resolved, 1);
});

test('S17-02 src/app.js routeRoP2LogicalTap routes game-over taps into shared rop2KeyLatch', async () => {
  const { adapter, keyLatch, seam } = makeHarness();
  const ensureBody = functionBody(appSrc, 'ensureRoP2GameOverMount');
  const routeBody = functionBody(appSrc, 'routeRoP2LogicalTap');
  const canvas = { width: 240, height: 400, dataset: { rop2State: 'gameover' } };

  const route = new Function(
    'rop2Host', 'rop2Session', 'rop2', 'rop2KeyLatch', 'rop2SetTouchPoint',
    'rop2WorldSaveStep', 'rop2CollSaveStep', 'rop2Qm', 'rop2Menu', 'rop2Hud',
    'rop2GameStarted', 'canvas', 'document',
    `let rop2SessionTickedThisSlice = false;\n${ensureBody}\n${routeBody}\nreturn routeRoP2LogicalTap;`,
  )(
    { gameover: adapter, audio: { noteGesture() {} } },
    { gameoverId: () => 7 },
    {
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      session: { snapshot: () => ({ error: null, wait: 'gameover', queue: [] }) },
    },
    keyLatch,
    rop2SetTouchPoint,
    0,
    0,
    { open: false },
    { isOpen: () => false },
    { eventZones: {} },
    true,
    canvas,
    { getElementById: () => null },
  );

  assert.equal(adapter.mount({ endingId: 7 }), true);
  advancePreModal(adapter);
  adapter.stepFrame(50, 0);
  assert.equal(adapter.paint().phase, 'saving');

  await route(120, 200);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '120,200:gameover:touch-pending');
  assert.deepEqual(keyLatch.touch, { x: 120, y: 200 });

  adapter.stepFrame(50, 1);
  assert.equal(seam.flushed, 1);
  assert.equal(adapter.status().state, 4);
  assert.equal(adapter.paint().phase, 'saved');
});
