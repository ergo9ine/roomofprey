/** S17 round 3 — the closed collection-save wrapper draw.
 *
 * Native (libroomofprey2.arm32, re-derived from the APK):
 *  - QuikSave_Render @0x465e4 runs SysMenu_ProcessSave @0x465f0 FIRST (3->2,
 *    then 2->1 + the GameData_SaveEndSwitch write) and consumes a parked
 *    point at @0x46654 only after the wrappers at 0x46648/0x46650 painted.
 *  - A tap parked on the saving frame therefore reaches QuikSave_KeyPressed
 *    @0x45ae0 in the COMPLETION render, after ProcessSave 2->1. It first
 *    calls EventMgr_OnMsgEvent @0x39b9c, then MenuFrame_keyPressPopupMsg(-5)
 *    @0x45acc -> MenuFrame_closePopupList @0x6148c: stores bank = id = -1
 *    (@0x614a4/@0x614a8) and gate = 0 (@0x614a0) while the running wrapper
 *    (QuikSave_Render's own 0x46648/0x46650) still paints that frame.
 *  - MenuFrame_drawPopupOnlyMsg @0x62f58 calls Text_getText @0x75c48
 *    unguarded. With bank -1 the table lookup reads the word before
 *    _iIDTextArray and resolves guest 0x464c; the shipped word there is
 *    cb 03 00 00. HF_DrawTextAnchorH2 @0x5584c treats cb03 as a CP949 pair:
 *    index = 94*(0xcb-0xb0) + (0x03-0xa1) = 2380, address HIT + 4760 —
 *    60 bytes past the 4700-byte t/HIT bank. It lands in the retained
 *    _itemMenu+8 word (0 after ItemMenu_extern_init), so j = 0 and the
 *    composition selects HFK component cell 0, whose 22 rows are all zero:
 *    the wrapper paints its banner and ZERO glyph pixels.
 *  - A corrected original would keep a valid completion-word snapshot or
 *    drop the message after close.
 *
 * Port: the real save-flow closures extracted from src/app.js and the real
 * paintRoP2WorldSavePopup renderer with the committed RoP2 glyph payload.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2KeyLatch, rop2SetTouchPoint } from '../src/ui/rop2/keylatch.js';
import { ROP2_SAVE_POPUP } from '../src/render/rop2/secondary.js';
import { saveFlowGate, saveFlowSelect, saveFlowTick } from '../src/ui/rop2/secondary.js';
import { paintRoP2WorldSavePopup } from '../src/render/rop2/worldsave.js';
import { layoutRoP2Text, drawRoP2Page } from '../src/render/rop2/text.js';
import { createBitmapFont } from '../src/render/font.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const contentJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'font-glyphs.json'), 'utf8'));

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return found;
}

function makeSaveEnv() {
  const keyLatch = createRoP2KeyLatch();
  const scope = {
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2WorldSaveStep: 0,
    rop2RunFxSeen: 0,
    rop2GameStarted: true,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint: (latch) => {
      if (!latch || !latch.touch) return null;
      const t = latch.touch;
      latch.touch = null;
      return t;
    },
    rop2Host: {
      saves: { flushCollectionSave: () => { scope.saved += 1; return true; } },
      audio: { handle: () => {} },
    },
    rop2: {
      session: { effects: [], snapshot: () => ({ wait: 'yield', error: null, queue: [] }) },
      content: contentJson,
      collSavePopup: null,
      collSaveBusy: false,
      preStepMainFrameForEventSlice: () => {},
    },
    canvas: { dataset: {} },
    saveFlowSelect,
    saveFlowTick,
    saveFlowGate,
    ROP2_SAVE_POPUP,
    installRoP2DefaultFrameRate: () => {},
    persistRoP2Profile: () => {},
    saved: 0,
    returned: 0,
    eventTouchCalls: 0,
    rop2EventOwnsTouch: () => true,
    rop2EventTouchFrame: async () => { scope.eventTouchCalls += 1; return 'consumed'; },
    rop2ReturnToMainMenu: () => {
      scope.returned += 1;
      scope.rop2CollSaveStep = 0;
      scope.rop2CollSaveJustSaved = false;
      scope.publishRoP2SavePopup({ closePopup: true });
    },
  };
  const decls = extractDeclarations(appSrc, [
    'publishRoP2SavePopup',
    'rop2CollectionQuikSaveOpen',
    'rop2CollectionSaveAdvance',
    'rop2ConsumeMenuHandoff',
    'rop2WorldSaveModalInput',
    'rop2SaveTouchFrameHead',
    'rop2EventTouchFrameHead',
  ]);
  const code = [...decls.values()].join('\n\n');
  const factory = new Function('scope', `with (scope) {
    ${code}
    return {
      publishRoP2SavePopup, rop2CollectionQuikSaveOpen, rop2CollectionSaveAdvance,
      rop2ConsumeMenuHandoff, rop2WorldSaveModalInput, rop2SaveTouchFrameHead,
      rop2EventTouchFrameHead,
    };
  }`);
  const fn = factory(scope);
  scope.publishRoP2SavePopup = fn.publishRoP2SavePopup;
  return { scope, fn, keyLatch };
}

/** Real renderer, counting the bitmap font's 1x1 glyph pixels only. */
function makePixelCtx() {
  const glyphPixels = [];
  const fills = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h });
      if (w === 1 && h === 1) glyphPixels.push([x, y]);
    },
  };
  return { ctx, glyphPixels, fills };
}

function makeFontAssets() {
  return {
    font: {
      font: createBitmapFont(glyphsJson),
      layout: layoutRoP2Text,
      drawPage: drawRoP2Page,
    },
  };
}

test('S17-R3-04 the native invalid-bank lookup resolves to the zero-row glyph cell', () => {
  // HF_DrawTextAnchorH2 @0x5584c..0x5586c: `sub r0,r0,#0xb0`; `mov r1,#0x5e`;
  // `mul r1,r0,r1`; `sub r1,r1,#0xa1`; `add r2,r1,r2` — NO CP949 validation.
  const idx = (0xcb - 0xb0) * 94 + (0x03 - 0xa1);
  assert.equal(idx, 2380, 'cb 03 -> HIT index 2380');
  // The t/HIT bank is 4700 bytes; the fetch reads BE16(HIT[2*idx]) = HIT+4760.
  assert.equal(2380 * 2, 4760);
  assert.ok(4760 >= 4700, 'the native fetch is 60 bytes past the shipped t/HIT bank');
});

test('S17-R3-04 a saving-frame tap closes in ProcessSave order and keeps the closed wrapper draw', () => {
  const { scope, fn, keyLatch } = makeSaveEnv();
  scope.rop2.session.effects.push({ type: 'quicksavePrompt', mapId: 120 }, { type: 'mapLoad', loadWhat: 5, mapId: 0 });
  assert.equal(fn.rop2ConsumeMenuHandoff(), false, 'op70 opens the collection modal');
  assert.equal(scope.rop2CollSaveStep, 3, 'QuikSave_OnMsgOpen seeds saveStep 3');
  assert.equal(scope.canvas.dataset.rop2WorldSave, 'idle',
    'the op70 frame keeps the ordinary EventMgr background: no popup published/painted yet');

  fn.rop2CollectionSaveAdvance();
  assert.equal(scope.rop2CollSaveStep, 2, 'first QuikSave_Render: ProcessSave 3->2');
  const saving = JSON.parse(scope.canvas.dataset.rop2WorldSave);
  assert.equal(saving.id, ROP2_SAVE_POPUP.busyIds.collection,
    'the saving popup first appears on the frame after op70');
  assert.equal(saving.text, contentJson.textBanks['t/T_SYS'].entries[18]);

  // Tap while the saving frame is on screen: QuikSave_OnMsgOpen installed
  // ElementPointXY, so the point parks and the generic EventMgr head must
  // not steal it before ProcessSave advances 2 -> 1.
  assert.equal(rop2SetTouchPoint(keyLatch, 120, 200), true);
  fn.rop2EventTouchFrameHead();
  assert.ok(keyLatch.touch, 'the generic EventMgr touch head must not steal a collection-save point');
  assert.equal(scope.eventTouchCalls, 0);

  fn.rop2CollectionSaveAdvance();
  assert.equal(scope.rop2CollSaveStep, 1);
  assert.equal(scope.rop2CollSaveJustSaved, true);
  assert.equal(scope.saved, 1);
  fn.rop2SaveTouchFrameHead();
  assert.equal(keyLatch.touch, null, 'QuikSave_checkTouchPoint consumes the parked point');
  assert.equal(scope.rop2CollSaveStep, 0, 'QuikSave_KeyPressed acks the completed popup');
  const closed = JSON.parse(scope.canvas.dataset.rop2WorldSave);
  assert.equal(closed.id, -1, 'MenuFrame_closePopupList clears the message id to -1');
  assert.equal(closed.bank, 't/T_SYS');
  assert.equal(closed.text, '', 'Text_getText(-1,-1) resolves the invalid 0x464c word, not t/T_SYS19');
  assert.equal(closed.nativeBlank, true, 'the closed wrapper keeps the native invalid-bank draw state');
  assert.notEqual(closed.text, '\uBD09', 'the valid-syllable stand-in must not come back');
  assert.equal(scope.returned, 0, 'the wrapper still has its completion frame');
  assert.equal(fn.rop2ConsumeMenuHandoff(), false, 'the op24 loader handoff waits one frame');
  assert.equal(scope.returned, 0);
  assert.equal(fn.rop2ConsumeMenuHandoff(), true, 'the following loader callback returns to the menu');
  assert.equal(scope.returned, 1);
});

test('S17-R3-04 the closed wrapper paints the banner and zero glyph pixels', () => {
  const { scope, fn, keyLatch } = makeSaveEnv();
  scope.rop2.session.effects.push({ type: 'quicksavePrompt', mapId: 120 }, { type: 'mapLoad', loadWhat: 5, mapId: 0 });
  fn.rop2ConsumeMenuHandoff();
  fn.rop2CollectionSaveAdvance();
  rop2SetTouchPoint(keyLatch, 120, 200);
  fn.rop2EventTouchFrameHead();
  fn.rop2CollectionSaveAdvance();
  fn.rop2SaveTouchFrameHead();
  const closed = JSON.parse(scope.canvas.dataset.rop2WorldSave);
  assert.equal(closed.nativeBlank, true);

  const { ctx, glyphPixels, fills } = makePixelCtx();
  const assets = makeFontAssets();
  const painted = paintRoP2WorldSavePopup(ctx, { text: closed.text, id: closed.id, blankText: true }, assets, 240, 400);
  assert.equal(painted.skipped, null);
  assert.equal(painted.textWidth, 0);
  assert.deepEqual(painted.audit.audit, [{ kind: 'popup-frame', x: 0, y: 177, w: 240, h: 40 }],
    'QuikSave_Render 0x46618-0x46648 paints the CY-23 / 40-row banner frame');
  assert.equal(glyphPixels.length, 0,
    'the native invalid HIT read selects the all-zero component cell: no glyph pixels');

  // Control: the old U+BD09 stand-in really would paint through this same
  // renderer (CP949 ba c0 -> HIT 971 -> j 0xa5b7 -> 37 pixels), so the zero
  // above is the native invalid-bank result, not a dead painter.
  const control = makePixelCtx();
  paintRoP2WorldSavePopup(control.ctx, { text: '\uBD09', id: -1 }, assets, 240, 400);
  assert.equal(control.glyphPixels.length, 37);
  assert.ok(fills.length > 0, 'the frame bands are painted over the room');
});
