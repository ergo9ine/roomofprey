// Consolidated unit suite (18 source files): tests/unit/rop3/rop3-host-input-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import { createRoP3PatchPolicy, setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import * as M from '../../../src/packs/rop3/domain/minigames/index.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/domain/scenario.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { createPaperMachine } from '../../../src/packs/rop3/presentation/render/menu.js';
import { describeRoP3NetMenuCalls } from '../../../src/packs/rop3/presentation/render/net-menu-draw.js';
import { createNetMenu } from '../../../src/packs/rop3/presentation/render/net-menu.js';
import { nbCmEffState, nbMissionOpen, nbMissionTap } from '../../../src/packs/rop3/presentation/render/notebook.js';
import * as NB from '../../../src/packs/rop3/presentation/render/notebook.js';
import { describeRoP3QuickMenu, ROP3_QM_TD_PAGES, rop3QmCount, rop3QmKey, rop3QmOpen, rop3QmSetState, rop3QmTap } from '../../../src/packs/rop3/presentation/render/quick-menu.js';
import { createRoP3OptState } from '../../../src/packs/rop3/presentation/render/option-menu.js';
import { createRoP3Stu, loadTouchLayouts, TOUCH_PRESS } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { createRoP3FrontAdapter, createRoP3HudAdapter } from '../../../src/packs/rop3/presentation/ui/index.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../../../src/resources/maps.js';
import { createRop3HostContext } from '../../helpers/rop3-host-test-harness.js';
import { bootPack3 } from '../../helpers/rop3-boot-fixture.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/**
 * Minimal live GameMenu frame double: the notebook OnMsgOpen arms call the
 * paper machine and the CMEff face exactly like the boot-owned menu record.
 * @param {number} [mot]
 * @returns {any}
 */
function makePaperMenu(mot = 0x0d) {
  return {
    paper: { paperMot: mot, changePaperState(next) { this.paperMot = next; } },
    ui: { changeGmUiState() {} },
    uiFrom: 0,
  };
}

/**
 * Minimal CollMain record (`cs.coll`): the collection OnMsgOpen arms write
 * the menu cursor and the CMEff cell.
 * @returns {any}
 */
function makeCollBag() {
  return { state: 0, mm: { cur: 0 }, pct: 0, cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]] };
}

// --- tests/rop3-s11-quickmenu-loop-touch.test.js ---
await __suiteDescribe("rop3-s11-quickmenu-loop-touch", async () => {
/** S11-05 — a touch pending during the automatic carousel step is dropped.
 *
 *  Native re-derivation (guest3.arm32):
 *   - QuickMenu_Render @0x89b6c runs Quick_checkLoop @0x867e0 at @0x89bf8
 *     (inventory arm) and @0x89c78 (state 0/2 tail) BEFORE it reads the
 *     pending touch; a nonzero result returns at @0x89c04 / @0x89c80 and
 *     never reaches QuickMenu_checkTouchPoint @0x87af8.
 *   - Quick_checkLoop @0x867e0: loop > 0 -> `mvn r0,#3` = KeyPressed(-4,
 *     RIGHT) @0x86810, loop := loop-1 @0x8681c/@0x86820,
 *     MainFrame_initTouchPoint @0x86824 (clears the pending touch) and
 *     returns 1; loop < 0 mirrors it with `mvn r0,#2` = -3 (LEFT)
 *     @0x86830-@0x86844.
 *
 *  The port's touch handler runs between frames, so it used to act on the
 *  centre tap while `q.loop` was still nonzero: it equipped the intermediate
 *  carousel slot and closed the bag before the remaining automatic move.
 *  This test drives the real installed rop3LeafTap/rop3QmExec/
 *  rop3QmKeyNative (with the real rop3QmTap/rop3QmKey and the real T_D_IG
 *  layouts) and the real QuickMenu frame plan.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

function menuCtx(nt = false) {
  return {
    lcd: { W: 240, H: 400, CX: 120, CY: 200 }, nt, maxFrame: () => 0,
    text: () => 'A', itemName: () => 'N', itemDsc: () => 'D',
    charAt: () => -1, charName: () => 'C', charJob: () => 'J',
  };
}

function harness() {
  const q = {
    bag: Array.from({ length: 16 }, (_, i) => i + 1), sel: 0, cur0: 0, held6: 0, init8: 0, state: 0, anim: 0,
    frame: 0, menuCur: 0, count4: 16, cm: [[0, 0], [0, 0]], chars: 0, mergeItem: -1, partner: -1,
    cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, cursor: 0 } };
  const used = [];
  const closed = [];
  const session = {
    wait: null, popup: null,
    game: { itemSlots: [...q.bag] },
    confirmItemUseSlot: (...args) => used.push(args),
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => {},
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
    mainFrameReset: () => 0,
    mainFrameProcess: () => 0,
  };
  const { c } = createRop3HostContext({
    rop3: { session },
    canvas: { dataset: {} },
    cOverrides: { rop3Shell: shell, rop3SetElementFrameRate: () => {}, rop3RenderRoomWithBand: async () => ({}) },
  });
  c.state.art.touchLayouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8')));
  c.state.art.itemData = { itemById: new Map(), recipeById: new Map(), disasmById: new Map() };
  c.state.session.gameStarted = true;
  c.rop3CloseLeaf = (via) => { closed.push(via); shell.leaf = null; return 'closed'; };
  // Open the bag exactly as GameFrame_KeyProc '3' does (@0x5111c).
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });
  return { q, shell, used, closed, c };
}

test('S11-05 native words: Quick_checkLoop consumes the pending touch before the touch read', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x89bf8), 0xebfff2f8, 'bl Quick_checkLoop @0x89bf8 (inventory arm)');
  assert.equal(BIN.readUInt32LE(0x89c78), 0xebfff2d8, 'bl Quick_checkLoop @0x89c78 (state 0/2 tail)');
  assert.equal(BIN.readUInt32LE(0x86810), 0xe3e00003, 'loop > 0: mvn r0,#3 = KeyPressed(-4, RIGHT) @0x86810');
  assert.equal(BIN.readUInt32LE(0x86814), 0xebff9c9b, 'bl MainFrame_KeyPressed @0x86814');
  assert.equal(BIN.readUInt32LE(0x86830), 0xe3e00002, 'loop < 0: mvn r0,#2 = KeyPressed(-3, LEFT) @0x86830');
  assert.equal(BIN.readUInt32LE(0x8681c), 0xe2433001, 'loop := loop-1 @0x8681c');
  assert.equal(BIN.readUInt32LE(0x86824), 0xebff9e6b, 'MainFrame_initTouchPoint (touch cleared) @0x86824');
  assert.equal(BIN.readUInt32LE(0x86844), 0xebff9e63, 'loop < 0 mirror clears the touch @0x86844');
});

test('S11-05: a centre tap during the queued carousel move is discarded, not equipped', () => {
  const h = harness();
  const { q, shell, used, c } = h;
  assert.equal(q.state, 1, 'bag open in Inven state');
  assert.equal(q.sel, 15, 'full open selects the last slot');

  // Tap the outer-right carousel slot (act 15008, T_D_IG page 1).
  const outer = c.rop3LeafTap(191, 20);
  assert.equal(outer, 'qm:tap:15008');
  assert.equal(q.loop, 2, 'QuickMenu_checkTouchPoint queues two one-step moves (@0x87b78+)');

  // Frame 1: Quick_checkLoop consumes one step and clears the pending touch.
  const step = describeRoP3QuickMenu(q, menuCtx());
  assert.deepEqual(step.calls, [['MainFrame_KeyPressed', -4]], 'one injected step');
  c.rop3QmExec(step.calls, 'loop');
  assert.equal(q.loop, 1, 'one step remains');
  assert.equal(q.sel, 0, 'carousel moved to the intermediate slot');

  // A centre tap arrives with loop == 1: the native render clears it and
  // returns before QuickMenu_checkTouchPoint.
  const verdict = c.rop3LeafTap(120, 18);
  assert.equal(verdict, 'loop', 'the pending touch is dropped for this frame');
  assert.equal(shell.leaf?.kind, 'item', 'the bag stays open');
  assert.deepEqual(used, [], 'no intermediate slot is equipped');
  assert.equal(q.loop, 1, 'the queued step is untouched by the dropped touch');

  // The remaining step finishes; afterwards the same centre tap acts.
  const step2 = describeRoP3QuickMenu(q, menuCtx());
  c.rop3QmExec(step2.calls, 'loop');
  assert.equal(q.loop, 0, 'the carousel settles');
  const verdict2 = c.rop3LeafTap(120, 18);
  assert.equal(verdict2, 'closed');
  assert.equal(shell.leaf, null, 'the settled centre tap closes the bag');
  assert.deepEqual(used, [[1]], 'the settled centre slot is equipped');
});
});

// --- tests/rop3-s11-quickmenu-notice-order.test.js ---
await __suiteDescribe("rop3-s11-quickmenu-notice-order", async () => {
/** S11-03 — the item-result notice is painted before the action label.
 *
 *  Native re-derivation (guest3.arm32):
 *   - QuickMenu_Render @0x89b6c:
 *     - QuickMenu_drawMainBack @0x89cbc
 *     - QuickMenu_drawInven @0x89cd8
 *     - QuickMenu_drawArrow @0x89cdc
 *     - QuickMenu_drawDownMenu @0x89cec
 *     - EventMgr_isNtPopup @0x89cf0
 *     - if true: EventMgr_drawEvtPopup @0x89cfc, QuickMenu_drawCurStateStr @0x89d00.
 *   - EventMgr_drawEvtPopup @0x42368 dims the whole LCD with 30 % black:
 *     @0x423a0 `mov lr,#0x1e` -> [sp,#4] for DM_FillRectAlphaRGB @0x423ac
 *     (w = _lcdG[0x4c], h = [0x4e], colour 0).
 *   - QuickMenu_drawCurStateStr @0x87340: white pen @0x8736c, x = lcdW-5
 *     (@0x8738c `sub r6,r6,#5`), y = 0x24 (@0x873a4 `mov r2,#0x24`) with the
 *     right-aligned anchor, HF_DrawTextAnchorH2 @0x873ac.
 *
 *  The port's pure plan places the evtPopup placeholder after the preceding
 *  menu elements (carousel, downMenu) and before the label. boot.paintQuickMenu
 *  paints each preceding batch immediately at the placeholder, then the popup,
 *  then the action label. The test drives the real host slice (host
 *  quick-menu.js rop3QuickMenuSlice) with the real boot paintQuickMenu/
 *  paintAcquisition over a software framebuffer and asserts both popup and
 *  label pixels and the entire painter order.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const W = 240; const H = 400;

const css = (value) => {
  const m = /^#([0-9a-f]{6})$/i.exec(String(value));
  if (!m) return [0, 0, 0];
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

/** Minimal 240x400 RGBA canvas good enough for the room/menu/popup paints. */
function softwareContext() {
  const px = new Uint8ClampedArray(W * H * 4);
  const calls = [];
  const ctx = {
    canvas: { width: W, height: H }, globalAlpha: 1, fillStyle: '#000',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {},
    arc() {}, fill() {}, strokeRect() {}, fillText() {},
    clearRect(x, y, w, h) { this.fillStyle = '#000'; this.globalAlpha = 1; this.fillRect(x, y, w, h); },
    fillRect(x, y, w, h) {
      calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]);
      const [r, g, b] = css(this.fillStyle); const a = this.globalAlpha;
      for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(H, Math.ceil(y + h)); yy += 1) {
        for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(W, Math.ceil(x + w)); xx += 1) {
          const i = (yy * W + xx) * 4;
          px[i] = Math.round(r * a + px[i] * (1 - a));
          px[i + 1] = Math.round(g * a + px[i + 1] * (1 - a));
          px[i + 2] = Math.round(b * a + px[i + 2] * (1 - a));
          px[i + 3] = 255;
        }
      }
    },
    drawImage(img, x, y) {
      calls.push(['drawImage', img?.src ?? null, x, y, img?.width, img?.height]);
      const prev = this.fillStyle; this.fillStyle = '#204060';
      this.fillRect(x, y, Math.min(img.width ?? 1, W), Math.min(img.height ?? 1, H));
      this.fillStyle = prev;
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) {
        const s = ((y + yy) * W + (x + xx)) * 4; const d = (yy * w + xx) * 4;
        data[d] = px[s]; data[d + 1] = px[s + 1]; data[d + 2] = px[s + 2]; data[d + 3] = px[s + 3];
      }
      return { width: w, height: h, data };
    },
    putImageData(img, x, y) {
      calls.push(['putImageData', x, y, img.width, img.height]);
      for (let yy = 0; yy < img.height; yy += 1) for (let xx = 0; xx < img.width; xx += 1) {
        if (y + yy < 0 || y + yy >= H || x + xx < 0 || x + xx >= W) continue;
        const d = (yy * img.width + xx) * 4; const s = ((y + yy) * W + (x + xx)) * 4;
        px[s] = img.data[d]; px[s + 1] = img.data[d + 1]; px[s + 2] = img.data[d + 2]; px[s + 3] = img.data[d + 3];
      }
    },
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
  };
  return { ctx, px, calls };
}

const manifest = readJson(path.join(A3, 'manifest.json'));
const dims = new Map(manifest.images.map((i) => [i.src, { w: i.width, h: i.height }]));

async function bootWithCanvas() {
  const { ctx, px, calls } = softwareContext();
  const renderer = {
    ctx,
    async loadImage(src) {
      const d = dims.get(src) ?? { w: 8, h: 8 };
      return { width: d.w, height: d.h, src, px: new Uint8ClampedArray(d.w * d.h * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus() {},
  });
  return { boot, px, calls };
}

function quickMenuQ() {
  return {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0, init8: 0,
    state: 2, anim: 0, frame: 1, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0, mergeItem: 3, partner: -1,
    cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1,
  };
}

function labelPixels(px) {
  let white = 0; let grey = 0;
  for (let yy = 34; yy <= 50; yy += 1) {
    for (let xx = 150; xx < W; xx += 1) {
      const i = (yy * W + xx) * 4;
      if (px[i] >= 250 && px[i + 1] >= 250 && px[i + 2] >= 250) white += 1;
      else if (px[i] > 150 && px[i] < 210) grey += 1;
    }
  }
  return { white, grey };
}

function popupTextPixels(px) {
  let white = 0; let grey = 0;
  for (let yy = 138; yy <= 155; yy += 1) {
    for (let xx = 100; xx <= 150; xx += 1) {
      const i = (yy * W + xx) * 4;
      if (px[i] >= 250 && px[i + 1] >= 250 && px[i + 2] >= 250) white += 1;
      else if (px[i] > 150 && px[i] < 210) grey += 1;
    }
  }
  return { white, grey };
}

test('S11-03 native words: QuickMenu_Render draws the notice before drawCurStateStr', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x89cbc), 0xebfffc96, 'bl QuickMenu_drawMainBack @0x89cbc');
  assert.equal(BIN.readUInt32LE(0x89cd8), 0xebfffb4a, 'bl QuickMenu_drawInven @0x89cd8');
  assert.equal(BIN.readUInt32LE(0x89cdc), 0xebfffa0f, 'bl QuickMenu_drawArrow @0x89cdc');
  assert.equal(BIN.readUInt32LE(0x89cec), 0xebfffa57, 'bl QuickMenu_drawDownMenu @0x89cec');
  assert.equal(BIN.readUInt32LE(0x89cf0), 0xebfedf43, 'bl EventMgr_isNtPopup @0x89cf0');
  assert.equal(BIN.readUInt32LE(0x89cfc), 0xebfee199, 'bl EventMgr_drawEvtPopup @0x89cfc');
  assert.equal(BIN.readUInt32LE(0x89d00), 0xebfff58e, 'bl QuickMenu_drawCurStateStr @0x89d00');
  assert.equal(BIN.readUInt32LE(0x423a0), 0xe3a0e01e, 'drawEvtPopup dims with 30 % (@0x423ac)');
  assert.equal(BIN.readUInt32LE(0x8738c), 0xe2466005, 'drawCurStateStr x = lcdW-5');
  assert.equal(BIN.readUInt32LE(0x873a4), 0xe3a02024, 'drawCurStateStr y = 0x24');
});

test('S11-03: the real host slice paints the notice at its placeholder, before the label', async () => {
  const { boot, px, calls } = await bootWithCanvas();
  const q = quickMenuQ();
  const popup = { type: 0, itemId: 3 };
  const shell = { leaf: { kind: 'item', qm: q, qmSnapshot: { width: W }, cursor: 0 } };
  const externalPopup = [];
  let paintArgs = null;
  const rop3 = {
    session: { wait: 'popup', popup, game: {}, mainFrameProcess: () => 0 },
    paintQuickMenu: (args) => { paintArgs = args; return boot.paintQuickMenu(args); },
    paintAcquisition: (...args) => { externalPopup.push(args); return boot.paintAcquisition(...args); },
  };
  const { c } = createRop3HostContext({
    rop3,
    canvas: { dataset: {} },
    cOverrides: {
      rop3Shell: shell,
      rop3QmBusy: false,
      rop3SelectFrameNo: 0,
      rop3Content: { textBanks: { 't/T_GM': { entries: ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', '획득'] } } },
      rop3QmExec: () => 'exec',
      rop3ShellText: () => 'A',
      // The notice font renders the ASCII item name as white glyph pixels.
      rop3ShellCatalog: (fn, id) => `Item ${id}`,
      getRoP3ItemName: (id) => `Item ${id}`, getRoP3ItemDsc: () => 'D', getCharName: () => 'C', getCharJob: () => 'J',
      getKeywordSubect: () => 'K', getProfileSubect: () => 'P',
    },
  });
  c.state.art.itemData = { itemById: new Map(), recipeById: new Map(), disasmById: new Map() };
  c.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 500));
  assert.ok(paintArgs, 'QuickMenu_Render ran');
  assert.equal(paintArgs.popup, popup, 'the notice is painted inside the QuickMenu frame @0x89cfc');
  assert.equal(externalPopup.length, 0, 'no notice overlay after the action label @0x89d00');

  // Verify the entire painter order:
  // 1. Preceding menu batch (carousel/mainBack)
  // 2. Popup (EventMgr_drawEvtPopup frame @0x89cfc)
  // 3. Action label (QuickMenu_drawCurStateStr @0x89d00)
  const firstCarouselIdx = calls.findIndex((c) => c[0] === 'drawImage' && c[1] && c[1].includes('0685702c'));
  const popupFrameIdx = calls.findIndex((c) => c[0] === 'drawImage' && c[1] && c[1].includes('8a887128'));
  const labelIdx = calls.findIndex((c) => c[0] === 'fillRect' && c[1] >= 150 && c[2] >= 34 && c[2] <= 50 && c[5] === '#ffffff');

  assert.ok(firstCarouselIdx !== -1, 'preceding menu batch (carousel) is drawn');
  assert.ok(popupFrameIdx !== -1, 'popup frame is drawn');
  assert.ok(labelIdx !== -1, 'action label is drawn');
  assert.ok(firstCarouselIdx < popupFrameIdx, `preceding menu batch (index ${firstCarouselIdx}) precedes popup frame (index ${popupFrameIdx})`);
  assert.ok(popupFrameIdx < labelIdx, `popup frame (index ${popupFrameIdx}) precedes action label (index ${labelIdx})`);

  // Verify label pixels: white and not dimmed by popup's 30% dim
  const { white: labelWhite, grey: labelGrey } = labelPixels(px);
  assert.ok(labelWhite > 0, 'the white (lcdW-5,0x24) action label survives the popup dim');
  assert.equal(labelGrey, 0, 'no label pixel is darkened by the 30 % popup dim');

  // Verify popup pixels: white popup text survives the menu batch
  const { white: popupWhite, grey: popupGrey } = popupTextPixels(px);
  assert.ok(popupWhite > 0, 'the white popup item name survives without being dimmed by menu batch');
  assert.equal(popupGrey, 0, 'no popup text pixel is darkened by the menu batch');
});
});

// --- tests/rop3-s11-quickmenu-notice-tap.test.js ---
await __suiteDescribe("rop3-s11-quickmenu-notice-tap", async () => {
/** S11-V01 — a touch with no inventory act still dismisses an item notice.
 *
 *  Native re-derivation (guest3.arm32):
 *   - QuickMenu_Render @0x89b6c reaches the touch handler at @0x89c84 via
 *     stuExistActCode; when no act code exists it tests MainFrame_isTouchState
 *     @0x89d08 and tail-branches to QuickMenu_checkTouchPoint @0x87af8
 *     (@0x89c94).
 *   - QuickMenu_checkTouchPoint @0x87af8 calls EventMgr_isNtPopup before its
 *     act-code switch: state 0 at @0x87c04-@0x87c0c, states 1/2 at
 *     @0x87b48-@0x87b50. A nonzero result branches to @0x87ba0
 *     MainFrame_KeyPressed(-5) regardless of the act code.
 *   - MainFrame_isTouchState @0x6e198 = touch-phone flag && pending point >= 0
 *     (@0x6e1a8-@0x6e1c8), so any valid screen touch qualifies.
 *
 *  The port returned `miss` as soon as no T_D_IG zone matched and never
 *  reached rop3QmTap's ctx.nt shortcut. The test drives the real installed
 *  rop3LeafTap/rop3QmExec/rop3QmKeyNative with the real rop3QmTap/rop3QmKey
 *  over the real T_D_IG layouts: (120,160) has no zone on the item pages
 *  (0/2 use 3/5 and 4/6) yet must advance/dismiss the notice.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const layouts = loadTouchLayouts(readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json')));

function harness({ notice }) {
  const q = {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0,
    init8: 0, state: 0, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, cursor: 0 } };
  const dataset = {};
  const session = {
    wait: notice ? 'popup' : null,
    popup: notice ? { type: 0, itemId: 3 } : null,
    game: { itemSlots: [...q.bag] },
    confirmItemUseSlot: () => {},
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => { session.popup = null; session.wait = null; },
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
    mainFrameReset: () => 0,
    mainFrameProcess: () => 0,
  };
  const { c } = createRop3HostContext({
    rop3: { session },
    canvas: { dataset },
    cOverrides: {
      rop3Shell: shell,
      rop3SetElementFrameRate: () => {},
      rop3RenderRoomWithBand: async () => ({}),
    },
  });
  c.state.art.touchLayouts = layouts;
  c.state.art.itemData = { itemById: new Map(), recipeById: new Map(), disasmById: new Map() };
  c.state.session.gameStarted = true;
  c.rop3CloseLeaf = () => { shell.leaf = null; return 'closed'; };
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });
  rop3QmSetState(q, 2, 0, { disasmOf: () => -1 }); // merge state holding the result notice
  return { q, shell, session, dataset, c };
}

test('S11-V01 native words: checkTouchPoint tests the notice before the act switch', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x87c04), 0xebfee77e, 'state 0: bl EventMgr_isNtPopup @0x87c04');
  assert.equal(BIN.readUInt32LE(0x87c0c), 0x1affffe3, 'state 0: nonzero -> @0x87ba0');
  assert.equal(BIN.readUInt32LE(0x87b48), 0xebfee7ad, 'states 1/2: bl EventMgr_isNtPopup @0x87b48');
  assert.equal(BIN.readUInt32LE(0x87b50), 0x1a000012, 'states 1/2: nonzero -> @0x87ba0');
  assert.equal(BIN.readUInt32LE(0x87ba0), 0xe3e00004, 'mvn r0,#4 = OK(-5) @0x87ba0');
  assert.equal(BIN.readUInt32LE(0x89d08), 0xebff9122, 'bl MainFrame_isTouchState @0x89d08');
});

test('S11-V01: a no-act touch dismisses the result notice; a bare zone miss stays inert', () => {
  const hit = harness({ notice: true });
  const verdict = hit.c.rop3LeafTap(120, 160);
  assert.equal(verdict, 'closed', 'the notice consumes the OK and closes the bag');
  assert.equal(hit.shell.leaf, null, 'GameFrame_SetElementFunc ran');
  assert.equal(hit.session.wait, null, 'the notice popup was dismissed');

  const miss = harness({ notice: false });
  assert.equal(miss.c.rop3LeafTap(120, 160), 'miss', 'no notice: a zone miss stays inert');
  assert.equal(miss.shell.leaf?.kind, 'item', 'the bag is untouched');
  assert.equal(miss.dataset.rop3MenuKey, 'leaf:item:miss');
});
});

// --- tests/rop3-s11-v01-frame-zero-pose.test.js ---
await __suiteDescribe("rop3-s11-v01-frame-zero-pose", async () => {
/** S11-V01 — Opening the inventory skips the frame-zero slide-in pose.
 *
 *  Native re-derivation (guest3.arm32):
 *   - GameFrame_KeyProc '3' @0x51104 calls QuickMenu_OnMsgOpen @0x89dbc during GameFrame_Process.
 *   - QuickMenu_initFrame @0x87e64 calls MainFrame_InitFrame @0x6e4c4, resetting the MainFrame
 *     counter to 0 (0x6e4cc: mov r3, #0; 0x6e4d0: str r3, [r0]).
 *   - MainFrame_Render @0x6e654 dispatches QuickMenu_Render @0x89b6c on that SAME frame without
 *     another Process step.
 *   - QuickMenu_Render uses y = 5 * frame - 103 for frame <= 2:
 *       frame 0: y = -103 (paper pose, no inventory icons)
 *       frame 1: y = -98
 *       frame 2: y = -93 (inventory icons appear)
 *
 *  Port defect:
 *   - rop3OpenLeaf sets q.firstPaint = true and resets MainFrame counter, but rop3QuickMenuSlice
 *     unconditionally called session.mainFrameProcess() before the first paint, advancing frame
 *     from 0 to 1 and skipping the frame-zero pose (y = -103).
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-V01 native words: QuickMenu_initFrame zeroes MainFrame counter via MainFrame_InitFrame', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // QuickMenu_initFrame @0x87e64: 0x87e6c bl MainFrame_InitFrame @0x6e4c4
  assert.equal(BIN.readUInt32LE(0x87e6c), 0xebff9994, 'bl MainFrame_InitFrame @0x87e6c');
  // MainFrame_InitFrame @0x6e4c4:
  // 0x6e4c8 bl MainFrame_Get @0x84df8
  assert.equal(BIN.readUInt32LE(0x6e4c8), 0xeb005a4a, 'bl MainFrame_Get @0x6e4c8');
  // 0x6e4cc mov r3, #0
  assert.equal(BIN.readUInt32LE(0x6e4cc), 0xe3a03000, 'mov r3, #0 @0x6e4cc');
  // 0x6e4d0 str r3, [r0]
  assert.equal(BIN.readUInt32LE(0x6e4d0), 0xe5803000, 'str r3, [r0] @0x6e4d0');
});

test('S11-V01: opening inventory renders frame 0 first, preserving y=-103 entry pose', async () => {
  let mainFrameCount = 0;
  const q = {
    bag: [1, 2, 3], sel: 0, cur0: 0, state: 1, anim: 0, frame: 0,
    init8: 1, roster: [], firstPaint: true,
  };
  const shell = { leaf: { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 } };
  const dataset = {};

  const session = {
    wait: null,
    popup: null,
    game: {},
    frameCount: () => mainFrameCount,
    mainFrameProcess: () => {
      mainFrameCount += 1;
      return mainFrameCount;
    },
    resetMainFrameCount: () => {
      mainFrameCount = 0;
    },
    menuTap: () => {},
  };

  const { c } = createRop3HostContext({
    rop3: {
      session,
      paintQuickMenu: async () => ({ calls: [] }),
    },
    canvas: { dataset },
    cOverrides: {
      rop3Shell: shell,
      rop3TouchLayouts: { bagPages: { 1: {} } },
      rop3QmPendingTap: null,
      rop3QmBusy: false,
      rop3SelectFrameNo: 0,
      rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
      rop3ShellText: () => '',
      rop3ShellCatalog: (fn, id) => fn(id),
      getRoP3ItemName: (id) => `Item ${id}`,
      getRoP3ItemDsc: () => '',
      getCharName: () => '',
      getCharJob: () => '',
      getKeywordSubect: () => '',
      getProfileSubect: () => '',
      rop3QmExec: () => {},
      rop3BankAct: () => null,
      rop3LeafTap: () => 'none',
    },
  });

  // Bag just opened: mainFrameCount is 0, q.firstPaint is true
  assert.equal(q.firstPaint, true, 'firstPaint flag is set on bag open');

  // First render slice
  c.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));

  assert.equal(
    dataset.rop3QmFrame,
    '0',
    `first render slice must paint frame 0 (at base it was ${dataset.rop3QmFrame})`,
  );
  assert.equal(q.frame, 0, 'q.frame must be 0 on first slice');

  // Verify describeRoP3QuickMenu pose at frame 0 vs frame 1
  const ctx = {
    lcd: { W: 240, H: 400, CX: 120, CY: 200 },
    nt: false, maxFrame: () => 0, text: () => '', itemName: () => '',
    itemDsc: () => '', charAt: () => -1, charName: () => '', charJob: () => '',
  };
  const d0 = describeRoP3QuickMenu({ ...q, frame: 0 }, ctx);
  // At frame 0, y is 5*0 - 103 = -103, so no inven icons are drawn
  const back0 = d0.draws.find((d) => d.kind === 'sprite' && d.sprite === 'GMP');
  assert.ok(back0, 'background sprite drawn');
  assert.equal(back0.y, -103, 'frame 0 background y is -103');
  assert.ok(!d0.draws.some((d) => d.kind === 'fillBlendAlpha' && d.y === 5), 'frame 0 has no inven icons');

  // Second render slice: advances to frame 1
  c.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.equal(dataset.rop3QmFrame, '1', 'second slice advances to frame 1');
  assert.equal(q.frame, 1, 'q.frame is 1 on second slice');
});
});

// --- tests/rop3-s11-v02-ack-owner.test.js ---
await __suiteDescribe("rop3-s11-v02-ack-owner", async () => {
/** S11-V02 — A room shortcut can open a menu before an acknowledged acquisition event retires.
 *
 *  Native re-derivation (guest3.arm32):
 *   - EventMgr_OnMsgEvent @0x41f54 installs EventMgr_Proc, EventMgr_Render, and
 *     EventMgr_KeyPressed as active callbacks (@0x41f84-@0x41fb4).
 *   - When OK is pressed on an acquisition popup, EventMgr_KeyPressed @0x4964c
 *     calls closeEvtPopup (@0x497fc).
 *   - If key 0x37 ('7', MissionMenu) arrives before the next render tick:
 *     EventMgr_KeyPressed checks cmp r6, #0x23 at 0x49740; bne @0x49744 rejects 0x37.
 *   - GameFrame callbacks are only reinstalled when EventMgr drains at the tail
 *     of EventMgr_tickEvent @0x4bfd0.
 *
 *  Port defect:
 *   - dismissPopup() sets wait = null immediately while _popupRetirePending = true
 *     and funcQueue has remaining bytecode (e.g. [{ id: 40, pc: 1 }]).
 *   - With wait == null, the room shortcut route in keydown sent 7 to rop3Session.hudKey,
 *     which fell through to hudKeyArm and opened the mission menu immediately.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-V02 native words: EventMgr_KeyPressed rejects non-OK/non-skip keys like 0x37', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // EventMgr_KeyPressed @0x4964c:
  // 0x49740 cmp r6, #0x23
  assert.equal(BIN.readUInt32LE(0x49740), 0xe3560023, 'cmp r6, #0x23 @0x49740');
  // 0x49744 bne #0x4967c
  assert.equal(BIN.readUInt32LE(0x49744), 0x1affffcc, 'bne 0x4967c @0x49744');
});

test('S11-V02: room shortcuts are blocked while an acknowledged acquisition event retires', () => {
  const shell = { leaf: null, menu: null };
  const dataset = {};

  const session = {
    wait: null,
    popup: null,
    game: {},
    _tickSeq: 1,
    _popupAckedSeq: 1,
    _popupRetirePending: true,
    funcQueue: [{ id: 40, pc: 1 }],
    popupAckedThisFrame() {
      return (this._popupAckedSeq | 0) === (this._tickSeq | 0);
    },
    dismissPopup() {
      this.popup = null;
      this.wait = null;
      this._popupAckedSeq = this._tickSeq | 0;
      this._popupRetirePending = true;
    },
    world3KeyDown: () => false,
  };

  const { c } = createRop3HostContext({
    rop3: { session },
    canvas: { dataset, width: 240, height: 400 },
    cOverrides: {
      rop3Shell: shell,
      rop3GameStarted: true,
      rop3WorldNav: null,
      rop3ResetWorldNav: () => {},
      rop3PublishIdleNav: () => {},
      rop3RoomKeyGateOpen: () => true,
      rop3NotebookKeyNative: () => {},
      rop3CloseGameMenu: () => {},
      rop3OpenLeaf: (kind) => {
        shell.leaf = { kind };
      },
      rop3CloseLeaf: () => {},
      rop3WaitKeySync: (snap, mapped) => {
        if (session._popupRetirePending || session.popupAckedThisFrame?.()) {
          return mapped === 'OK' ? 'popup:ack-wait' : 'event-blocked';
        }
        return null;
      },
    },
  });

  const rop3SessionObj = c.state.session.sessionObj;

  // Simulate popup acknowledgement
  session.dismissPopup();
  assert.equal(session.wait, null, 'wait is null after dismiss');
  assert.equal(session._popupRetirePending, true, 'retire pending flag is set');

  // Attempt to invoke room shortcut '7' (MissionMenu, 0x37) before the event drains
  const out = rop3SessionObj.hudKey(0x37);

  assert.equal(out, 'event-blocked', 'hudKey must return event-blocked while event is retiring');
  assert.equal(shell.leaf, null, 'mission leaf must NOT open while event is retiring');
  assert.equal(dataset.rop3MenuKey, 'hud:0x37:event-blocked', 'dataset reflects event-blocked');
});
});

// --- tests/rop3-s13-01-press-clock.test.js ---
await __suiteDescribe("rop3-s13-01-press-clock", async () => {
/**
 * Test for S13-01: Keyboard-started Press deadline is anchored to the event wall time.
 *
 * Native references:
 * - MiniGame_KeyPressed @0x7d720 (slots 6/7 tail-call Press_KeyProc immediately)
 * - MiniGame_PopKeyProc @0x7d5d4 (intro OK calls MiniGame_TimerPause(0) @0x7d6b4)
 * - MiniGame_TimerPause @0x790f8 (0x79134 calls MC_knlCurrentTime and stores into ctx+0x58)
 * - MiniGame_Press_drawTimer @0x7bc9c (0x7c0c8-0x7c0ec: remaining = duration + start - accum - now)
 */

function createHostHarness(slot, initialWall = 1000) {
  let wallTime = initialWall;
  const { c } = createRop3HostContext({
    rop3WallNow: () => wallTime,
    rop3: {
      session: { minigameBankClock() {}, minigameAdvanceClock() {}, pauseRoP3Timers() {} },
    },
    cOverrides: {
      rop3Mini: {
        slot,
        state: M.createMiniGame(slot, { nowMs: 0, rng: () => 0 }),
        art: {},
        clockMs: initialWall,
        wallPendingMs: 0,
        loading: false,
      },
      rop3PumpWallLastMs: initialWall,
      rop3PlayWallPendingMs: 0,
      rop3RoomWallPendingMs: 0,
      rop3RoomWallFracMs: 0,
      publishRoP3MiniState() {},
      publishRoP3VmState() {},
      resolveRoP3Minigame() {},
    },
  });

  return {
    c,
    get state() { return c.state.mini.active.state; },
    setWall(ms) { wallTime = ms; },
    getWall() { return wallTime; },
    stepKey(key, ms) {
      if (Number.isFinite(ms)) wallTime = ms;
      c.rop3MiniStep({ type: 'key', key });
    },
    pumpFrame(toMs) {
      const dt = toMs - wallTime;
      wallTime = toMs;
      c.rop3PumpWallLastMs = toMs;
      c.state.mini.active.clockMs += dt;
      c.rop3MiniStep({ type: 'tick', nowMs: c.state.mini.active.clockMs, frames: 1, wallMs: dt, roomMs: dt, roomWallMs: dt });
    },
  };
}

test('S13-01: slot 6 Press intro dismissed at wall 1012 retains 12ms remaining at wall 11000', () => {
  // Last pump was at wall 1000. Intro popup is active.
  const h = createHostHarness(6, 1000);
  assert.equal(h.state.popup, 'intro');

  // Key OK (Enter) is pressed at wall 1012, between pumps.
  // In native, MiniGame_KeyPressed -> Press_KeyProc -> PopKeyProc -> TimerPause(0)
  // samples MC_knlCurrentTime (1012) and sets startMs to 1012.
  h.stepKey(M.KEY.OK, 1012);
  assert.equal(h.state.popup, 'play');
  assert.equal(h.state.timer.startMs, 1012, 'timer startMs must anchor to key event wall time 1012');

  // At wall 11000 (duration is 10000ms):
  // Native remaining = duration (10000) + start (1012) - now (11000) = 12ms > 0.
  // The minigame must still be playing (not failed).
  h.pumpFrame(11000);
  assert.equal(h.state.popup, 'play', 'at wall 11000 with start 1012, 12ms remains and game is still playing');
});

test('S13-01: slot 7 Press intro dismissed at wall 1012 retains 12ms remaining at wall 9000', () => {
  // Slot 7 has duration 8000ms.
  const h = createHostHarness(7, 1000);
  assert.equal(h.state.popup, 'intro');

  // Dismiss intro at wall 1012:
  h.stepKey(M.KEY.OK, 1012);
  assert.equal(h.state.popup, 'play');
  assert.equal(h.state.timer.startMs, 1012, 'timer startMs must anchor to key event wall time 1012');

  // At wall 9000:
  // Native remaining = duration (8000) + start (1012) - now (9000) = 12ms > 0.
  h.pumpFrame(9000);
  assert.equal(h.state.popup, 'play', 'at wall 9000 with start 1012, 12ms remains and game is still playing');
});
});

// --- tests/rop3-s14-key-release.test.js ---
await __suiteDescribe("rop3-s14-key-release", async () => {
/** S14-03: pack-3 minigame key releases must be immediate.
 *
 * MainFrame_KeyReleased @0x6dab0 (0x6dabc-0x6dad0) loads the installed
 * nBASE_KeyReleased and invokes it directly; MiniGame_SetElementFunc
 * @0x7d3e0-@0x7d3f0 installs MiniGame_KeyReleased @0x78ce8, whose body at
 * 0x78d08-0x78d18 clears _lMouseCTime and writes -9999 to _iKeyCode at the
 * event. Nothing defers the release to MiniGame_Render / KeyProc @0x7d774.
 *
 * The harness executes the real installed rop3MiniStep and the real
 * minigame reducers.
 */

function fixture(slot) {
  const { c } = createRop3HostContext({
    rop3: { session: { minigameBankClock() {}, pauseRoP3Timers() {} } },
    cOverrides: {
      rop3Mini: { slot, state: M.createMiniGame(slot, { nowMs: 0 }), art: {}, clockMs: 0, loading: false },
      publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() {},
    },
  });
  const tick = () => {
    c.state.mini.active.clockMs += 50;
    c.rop3MiniStep({ type: 'tick', nowMs: c.state.mini.active.clockMs, wallMs: 50 });
  };
  return { c, tick };
}

test('[S14-03] a key released between frames is cleared before MiniGame_KeyProc', () => {
  // slot 10 Grasp (RIGHT moves the cursor 0->1), slot 14 Ana (RIGHT moves 0->5):
  // ARM callback replay with RIGHT down at 1110 ms, UP at 1120 ms and a frame
  // at 1150 ms keeps cursor 0 for both families.
  for (const slot of [10, 14]) {
    const { c, tick } = fixture(slot);
    assert.equal(c.state.mini.active.state.cursor, 0, `slot ${slot}: initial cursor`);
    c.rop3MiniStep({ type: 'key', key: M.KEY.RIGHT });
    c.rop3MiniStep({ type: 'keyup', key: M.KEY.RIGHT });
    assert.equal(c.state.mini.active.state.keyCode, M.NOKEY, `slot ${slot}: _iKeyCode cleared at the UP`);
    tick();
    assert.equal(c.state.mini.active.state.cursor, 0, `slot ${slot}: RIGHT down+up between frames never moves the cursor`);
    assert.equal(c.state.mini.active.state.keyCode, M.NOKEY, `slot ${slot}: _iKeyCode stays NOKEY`);
  }
});

test('[S14-03] a held key still reaches the frame it is held across', () => {
  const { c, tick } = fixture(10);
  c.rop3MiniStep({ type: 'key', key: M.KEY.RIGHT });
  tick();
  assert.equal(c.state.mini.active.state.cursor, 1, 'RIGHT held across the frame moves the Grasp cursor');
  c.rop3MiniStep({ type: 'keyup', key: M.KEY.RIGHT });
  assert.equal(c.state.mini.active.state.keyCode, M.NOKEY, 'the later UP clears the latch');
});
});

// --- tests/rop3-s22-input-latch.test.js ---
await __suiteDescribe("rop3-s22-input-latch", async () => {
/**
 * Tests for Surface S22 findings:
 * - S22-05: Notebook touch arrows latch direction repeat; collection directions use native latch.
 *   Native: MainFrame_PointRelease @0x6dae4, MainFrame_ElementPointReleaseXY @0x6e2dc,
 *           KeywordMenu_KeyPressed @0x6b958, KeywordMenu_KeyProc @0x6cdfc, KeywordMenu_KeyReleased @0x6b7ec.
 * - S22-06: Unmapped browser key releases do not cancel active notebook or room directions.
 *   Native: MainActivity.toWipiKey (DEX 0x3d634), MainActivity.dispatchKeyEvent (DEX 0x3d574),
 *           MainFrame_KeyReleased @0x6dab0, GameFrame_KeyReleased @0x511fc, KeywordMenu_KeyReleased @0x6b7ec.
 */

test('S22-05: notebook touch arrow down latches direction repeat, ignores double DOWN, repeats past 500ms, releases on pointerup', () => {
  // KeywordMenu_KeyPressed @0x6b958 only accepts when _iKeyCode == -9999, stamps _lMouseCTime
  // KeywordMenu_KeyProc @0x6cdfc repeats after 500 ms; MainFrame_PointRelease @0x6dae4 calls KeywordMenu_KeyReleased @0x6b7ec
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw }, paper: { paperMot: 0x0d } };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: { rop3Shell: { leaf } },
  });

  // Initial touch arrow tap (via: 'tap:15009')
  const out1 = c.rop3NbKey(-2, 'tap:15009');
  assert.equal(out1, 'move');
  assert.notEqual(c.state.nb.hold, null, 'S22-05: touch arrow down must create rop3NbHold latch');
  assert.equal(c.state.nb.hold.key, -2);
  assert.equal(c.state.nb.hold.view, 'keyword');
  assert.equal(kw.mm.cur, 7, 'first press moves cursor by 7');

  // Second press while latched is rejected as 'latched'
  const out2 = c.rop3NbKey(-2, 'tap:15009');
  assert.equal(out2, 'latched', 'KeywordMenu_KeyPressed @0x6b988 ignores DOWN while latched');
  assert.equal(kw.mm.cur, 7, 'cursor did not move on rejected press');

  // Hold step before 500 ms does not repeat
  c.state.nb.hold.t0 = 1000;
  c.rop3NbHoldStep(1400);
  assert.equal(kw.mm.cur, 7, 'no repeat before 500 ms (0x1f4)');

  // Hold step after 500 ms repeats every frame
  c.rop3NbHoldStep(1501);
  assert.equal(kw.mm.cur, 14, 'KeywordMenu_KeyProc @0x6cfb0 repeats at >500 ms');
  c.rop3NbHoldStep(1550);
  assert.equal(kw.mm.cur, 21, 'KeywordMenu_KeyProc repeats on subsequent frame');

  // Tracked touch release clears hold
  const delivered = c.rop3DeliverTouchUp({ id: 1 });
  assert.equal(delivered, true);
  assert.equal(c.state.nb.hold, null, 'MainFrame_PointRelease clears hold');

  // Subsequent frame does not repeat
  c.rop3NbHoldStep(1600);
  assert.equal(kw.mm.cur, 21, 'cursor remains at 21 after lift');
});

test('S22-05: collection KeywordMenu direction latches, repeats past 500ms, and releases on pointerup or keyup', () => {
  // Collection KeywordMenu uses same KeywordMenu.c native handlers as in-game
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const cs = { view: 'KeywordMenu', kw, coll: makeCollBag() };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} }, startPaperMot: () => 0x11 },
    cOverrides: { rop3Shell: { collection: cs } },
  });

  // Initial tap on down arrow (act 15005)
  const out1 = c.rop3CollKey(-2, 'tap:15005');
  assert.equal(out1, 'move');
  assert.notEqual(c.state.shell.collHold, null, 'S22-05: collection KeywordMenu must create hold latch');
  assert.equal(c.state.shell.collHold.key, -2);
  assert.equal(kw.mm.cur, 7);

  // Second press while latched is rejected
  const out2 = c.rop3CollKey(-2, 'tap:15005');
  assert.equal(out2, 'latched');
  assert.equal(kw.mm.cur, 7);

  // Repeat past 500 ms
  c.state.shell.collHold.t0 = 1000;
  c.rop3CollHoldStep(1501);
  assert.equal(kw.mm.cur, 14, 'collection KeywordMenu repeats past 500 ms');

  // Pointerup releases hold
  const delivered = c.rop3DeliverTouchUp({ id: 1 });
  assert.equal(delivered, true);
  assert.equal(c.state.shell.collHold, null, 'pointerup clears collection hold');

  // Keyboard press also latches
  const out3 = c.rop3CollKey(-2, 'key:down');
  assert.equal(out3, 'move');
  assert.notEqual(c.state.shell.collHold, null);
  assert.equal(kw.mm.cur, 21);

  // Keyup releases collection hold
  c.rop3CollKeyRelease();
  assert.equal(c.state.shell.collHold, null, 'keyup clears collection hold');
});

test('S22-05: mixed pointer and keyboard: horizontal hold survives pointerup, vertical hold releases, active owner respected', () => {
  // MainFrame_PointRelease @0x6db38-0x6db70 checks _iKeyCode for only -1, -2, 0x32, 0x38;
  // horizontal key codes (-3, -4, 0x34, 0x36) survive touch release.
  // KeywordMenu_KeyProc @0x6cdfc repeats after 500 ms; MainFrame_KeyReleased @0x6dab0 releases unconditionally on mapped keyup.
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const cs = { view: 'KeywordMenu', kw, coll: makeCollBag() };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} }, startPaperMot: () => 0x11 },
    cOverrides: { rop3Shell: { collection: cs } },
  });

  // Press ArrowRight (-4) via keyboard: moves cursor 0 -> 1
  const out1 = c.rop3CollKey(-4, 'key:right');
  assert.equal(out1, 'move');
  assert.notEqual(c.state.shell.collHold, null);
  assert.equal(c.state.shell.collHold.key, -4);
  assert.equal(kw.mm.cur, 1, 'cursor at 1 after initial ArrowRight press');

  // Tracked pointer UP (e.g. tap blank (5, 90))
  c.state.shell.collHold.t0 = 1000;
  const deliveredH = c.rop3DeliverTouchUp({ id: 1 });
  assert.equal(deliveredH, false, 'pointerup does not release horizontal hold');
  assert.notEqual(c.state.shell.collHold, null, 'S22-05: horizontal hold -4 must survive tracked pointerup');
  assert.equal(c.state.shell.collHold.key, -4);

  // At 1501 ms (> 500 ms), KeywordMenu_KeyProc @0x6cdfc repeats horizontal hold
  c.rop3CollHoldStep(1501);
  assert.equal(kw.mm.cur, 2, 'cursor moves 1->2 at 1501 ms because hold survived');

  // Physical keyup releases horizontal hold unconditionally
  c.rop3CollKeyRelease();
  assert.equal(c.state.shell.collHold, null, 'physical keyup releases hold');
  c.rop3CollHoldStep(1550);
  assert.equal(kw.mm.cur, 2, 'cursor remains at 2 after physical keyup');

  // Vertical direction key (-2) IS released by pointerup
  const out2 = c.rop3CollKey(-2, 'tap:15005');
  assert.equal(out2, 'move');
  assert.notEqual(c.state.shell.collHold, null);
  assert.equal(c.state.shell.collHold.key, -2);
  const deliveredV = c.rop3DeliverTouchUp({ id: 1 });
  assert.equal(deliveredV, true, 'pointerup releases vertical hold');
  assert.equal(c.state.shell.collHold, null, 'vertical hold -2 cleared by pointerup');

  // Active owner routing: active collection must not release notebook hold
  c.state.nb.hold = { key: -2, view: 'keyword', t0: 1000 };
  const deliveredActive = c.rop3DeliverTouchUp({ id: 1 });
  assert.equal(deliveredActive, false);
  assert.notEqual(c.state.nb.hold, null, 'active collection does not release notebook hold');

  // Active owner routing: active notebook must not release collection hold
  c.rop3Shell = { leaf: { nb: { view: 'keyword' } } };
  c.state.shell.collHold = { key: -2, view: 'KeywordMenu', t0: 1000 };
  const deliveredActiveNb = c.rop3DeliverTouchUp({ id: 1 });
  assert.equal(deliveredActiveNb, true, 'active notebook releases its own vertical hold');
  assert.notEqual(c.state.shell.collHold, null, 'active notebook does not release collection hold');
  assert.equal(c.state.nb.hold, null);
});

test('S22-06: unmapped keyup (Shift/Ctrl/Alt) does not release room idle direction; mapped UP releases it', () => {
  // MainActivity.toWipiKey DEX 0x3d634 returns 0 for Shift/Ctrl/Alt, skipping queueKey @0x3d5b6
  // GameFrame_KeyReleased @0x511fc is only invoked on delivered mapped guest UP
  const session = new RoP3GameSession({ maps: [], sprites: [], gamePack: { id: 3 }, clearCount: 0 });
  session.world3KeyDown(-2, 1000);
  assert.equal(session._world3Key, -2);
  assert.equal(session.world3.mouseCTime, 1000);

  const { c } = createRop3HostContext({
    rop3: { session },
    cOverrides: {
      rop3AppHidden: false,
      rop3Mini: null,
      rop3Shell: { menu: null, leaf: null },
      rop3GameStarted: true,
      rop3NbKeyRelease: () => {},
    },
  });

  // Releasing Shift (unmapped) must not release room direction
  c.handleRoP3Keyup({ key: 'Shift', target: {} });
  assert.equal(session._world3Key, -2, 'S22-06: Shift keyup must not clear _world3Key');
  assert.equal(session.world3.mouseCTime, 1000, 'S22-06: Shift keyup must not zero mouseCTime');

  // Releasing Control (unmapped) must not release room direction
  c.handleRoP3Keyup({ key: 'Control', target: {} });
  assert.equal(session._world3Key, -2, 'S22-06: Control keyup must not clear _world3Key');

  // Releasing ArrowDown (mapped) releases room direction
  c.handleRoP3Keyup({ key: 'ArrowDown', target: {} });
  assert.equal(session._world3Key, null, 'mapped ArrowDown keyup must call GameFrame_KeyReleased');
  assert.equal(session.world3.mouseCTime, 0, 'mapped ArrowDown keyup zeroes mouseCTime');
});

test('S22-06: unmapped keyup does not release notebook hold; mapped UP releases notebook hold', () => {
  let nbHoldReleased = false;
  let roomReleased = false;
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {}, world3KeyUp: () => { roomReleased = true; } } },
    cOverrides: {
      rop3AppHidden: false,
      rop3Mini: null,
      rop3Shell: { leaf: { nb: { view: 'keyword' } } },
      rop3NbHold: { key: -2, view: 'keyword', t0: 1000 },
    },
  });
  const realNbKeyRelease = c.rop3NbKeyRelease.bind(c);
  c.rop3NbKeyRelease = () => { nbHoldReleased = true; return realNbKeyRelease(); };

  // Releasing Shift (unmapped) must not release notebook hold
  c.handleRoP3Keyup({ key: 'Shift', target: {} });
  assert.equal(nbHoldReleased, false, 'S22-06: Shift keyup must not call rop3NbKeyRelease');
  assert.notEqual(c.state.nb.hold, null, 'rop3NbHold survives Shift keyup');
  assert.equal(roomReleased, false, 'Shift keyup must not call world3KeyUp');

  // Releasing ArrowDown (mapped) releases active notebook hold, not room
  c.handleRoP3Keyup({ key: 'ArrowDown', target: {} });
  assert.equal(nbHoldReleased, true, 'mapped ArrowDown keyup releases notebook hold');
  assert.equal(c.state.nb.hold, null);
  assert.equal(roomReleased, false, 'active notebook owner does not call world3KeyUp');
});

test('S22-06: menu open, mapped keyup under menu, pointer close resets room latch to NOKEY while preserving stamp; next direction accepted', () => {
  // GameMenu_Close @0x56740 tail-calls GameFrame_SetElementFunc @0x503a8.
  // GameFrame_SetElementFunc @0x503d8..0x503e8 sets _iKeyCode = -9999 unconditionally,
  // preserving _lMouseCTime (stamp 1000) and accepting the subsequent DOWN key at 2000.
  // In the EventMgr select-return path (@0x56728-@0x56748), GameFrame_SetElementFunc is bypassed.
  const session = new RoP3GameSession({ maps: [], sprites: [], gamePack: { id: 3 }, clearCount: 0 });
  session.world3KeyDown(-4, 1000);
  assert.equal(session._world3Key, -4);
  assert.equal(session.world3.mouseCTime, 1000);

  const { c } = createRop3HostContext({
    rop3: { session },
    cOverrides: {
      rop3AppHidden: false,
      rop3Mini: null,
      rop3Shell: { menu: { closing: false } },
      rop3GameStarted: true,
      rop3ItemEventOccur: false,
      rop3NbKeyRelease: () => {},
      rop3CollKeyRelease: () => {},
      rop3SetElementFrameRate: () => {},
      rop3RenderRoomWithBand: async () => {},
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
  });

  // ArrowRight keyup released while menu is open: active-owner routing suppresses room key release
  c.handleRoP3Keyup({ key: 'ArrowRight', target: {} });
  assert.equal(session._world3Key, -4, 'keyup under menu preserves room key in VM');
  assert.equal(session.world3.mouseCTime, 1000, 'mouseCTime preserved');

  // Menu closed by pointer: rop3CloseGameMenu runs rop3GameFrameSetElement / situReenter
  c.rop3CloseGameMenu('pointer');

  // Native rule (0x503d8..0x503e8): _iKeyCode reset to NOKEY (null in port), timestamp preserved
  assert.equal(session._world3Key, null, 'S22-06: returning to GameFrame resets _world3Key to null');
  assert.equal(session.world3.mouseCTime, 1000, 'S22-06: returning to GameFrame preserves mouseCTime');

  // Next direction DOWN at 2000 ms is accepted
  const accepted = session.world3KeyDown(-2, 2000);
  assert.equal(accepted, true, 'S22-06: next direction DOWN must be accepted');
  assert.equal(session._world3Key, -2);
  assert.equal(session.world3.mouseCTime, 2000);

  // EventMgr select-return path: when session has an active wait (e.g. select popup),
  // returning through rop3GameFrameSetElement preserves the room latch (SetElementFunc bypassed)
  session._world3Key = -4;
  session.wait = 'select';
  c.rop3GameFrameSetElement();
  assert.equal(session._world3Key, -4, 'EventMgr select-return path preserves _world3Key');
});

test('S22-06: rop3CloseLeaf stays a host-contract helper when the optional rop3Host binding is absent', () => {
  // DetailMenu_Close @0x59224 / every leaf exit runs GameFrame_SetElementFunc
  // @0x503a8, whose @0x503d8..@0x503e8 stores -9999 in the key global. The
  // deferred-notice park is an optional host courtesy: an extracted host that
  // supplies no rop3Host must still perform the native close (no ReferenceError).
  const session = new RoP3GameSession({ maps: [], sprites: [], gamePack: { id: 3 }, clearCount: 0 });
  session.world3KeyDown(-4, 1000);
  assert.equal(session._world3Key, -4);
  const shell = { leaf: { kind: 'mission', nb: {} }, menu: null };
  const { c } = createRop3HostContext({
    rop3: { session },
    cOverrides: {
      rop3AppHidden: false,
      rop3Mini: null,
      rop3Shell: shell,
      rop3GameStarted: true,
      rop3Host: undefined,
      ROP3W: { cursorSetShow() {}, CUR: { SHOW: 0 } },
      rop3GameFrameSetElement: () => {},
      rop3SetElementFrameRate: () => {},
      rop3RenderRoomWithBand: async () => {},
    },
  });
  assert.equal(c.rop3CloseLeaf('key:-16'), 'closed-leaf');
  assert.equal(shell.leaf, null, 'the leaf still closes without rop3Host');
  assert.equal(c.canvas.dataset.rop3Leaf, 'closed');
});

test('S12-06: KeywordMenu commands (OK, CLR) and TimeLine horizontal keys queue for KeyProc; release before Proc cancels them (KeywordMenu_KeyPressed @0x6b958, TimeLine_KeyPressed @0x54180)', () => {
  // KeywordMenu: OK queues for KeyProc, release before Proc cancels
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw }, paper: { paperMot: 0x0d } };
  let viewSet = null;
  let leafClosed = null;
  let leafView = leaf.nb.view;
  Object.defineProperty(leaf.nb, 'view', {
    configurable: true,
    enumerable: true,
    get: () => leafView,
    set: (value) => { leafView = value; viewSet = value; },
  });
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf, menu: makePaperMenu(13) },
      rop3CloseLeaf: (via) => { leafClosed = via; },
      rop3LeafLeftRight: () => {},
    },
  });

  // Press OK (-5): queued into latch, does not immediately open keyworddsc
  const out1 = c.rop3NbKey(-5, 'key');
  assert.equal(out1, 'queued');
  assert.equal(viewSet, null, 'OK does not open description immediately on KeyPressed');
  assert.notEqual(c.state.nb.hold, null);
  assert.equal(c.state.nb.hold.key, -5);

  // Competing key while OK is pending is rejected as latched
  const outReject = c.rop3NbKey(-16, 'key');
  assert.equal(outReject, 'latched');

  // KeyReleased before KeyProc clears the latch and cancels OK
  c.rop3NbKeyRelease();
  assert.equal(c.state.nb.hold, null);
  c.rop3NbHoldStep(1050);
  assert.equal(viewSet, null, 'KeyProc does not open description after release');

  // Press OK again and let KeyProc run: description opens
  c.rop3NbKey(-5, 'key');
  c.rop3NbHoldStep(1100);
  assert.equal(viewSet, 'keyworddsc', 'KeyProc @0x6cf84 opens keyworddsc on unreleased OK');
  assert.equal(leafClosed, null);

  // Empty keyword list: held direction retains latch, rejecting subsequent CLR
  const emptyKw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 0, categoryOf: () => 0 });
  leaf.nb.kw = emptyKw;
  leaf.nb.view = 'keyword';
  // KeywordMenu_OnMsgOpen @0x6c94c re-settles the sheet to 0x0d.
  c.state.shell.shell.menu.paper.paperMot = 0x0d;
  assert.equal(emptyKw.mm.count, 0);
  c.state.nb.hold = null;
  c.rop3NbKey(-4, 'key');
  assert.notEqual(c.state.nb.hold, null, 'held RIGHT retains latch even when count <= 0');
  const outEmptyClr = c.rop3NbKey(-16, 'key');
  assert.equal(outEmptyClr, 'latched', 'CLR is rejected while RIGHT is latched on empty list');

  // TimeLine: RIGHT (-4) queues for KeyProc, does not move immediately
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  leaf.kind = 'timeline';
  leaf.nb = { view: 'timeline', tl };
  c.state.nb.hold = null;
  assert.equal(tl.charMenu.cur, 0);
  const outTlRight = c.rop3NbKey(-4, 'key');
  assert.equal(outTlRight, 'queued');
  assert.equal(tl.charMenu.cur, 0, 'column remains 0 before KeyProc');

  // Release before KeyProc cancels horizontal move
  c.rop3NbKeyRelease();
  c.rop3NbHoldStep(1200);
  assert.equal(tl.charMenu.cur, 0, 'column remains 0 after cancelled RIGHT');

  // Unreleased RIGHT moves on KeyProc
  c.rop3NbKey(-4, 'key');
  c.rop3NbHoldStep(1250);
  assert.equal(tl.charMenu.cur, 1, 'KeyProc @0x5a140 moves character column to 1');
  assert.equal(c.state.nb.hold, null, 'horizontal key latch cleared after single move');
});

test('S12-08: closing notebook over a choice bypasses GameFrame_SetElementFunc and retains 20 fps / 50 ms cadence (GameMenu_Close @0x5671c, EventMgr_OnMsgEvent @0x41f54)', () => {
  // GameMenu_Close @0x56724 calls isSelectPopup @0x41a30:
  // True branches directly to EventMgr_OnMsgEvent @0x41f54 (@0x56748),
  // which resets the check sprite to motion 9 without calling GameFrame_SetElementFunc
  // or MyTimer_setFrameRateDefault.
  let frameRateCalls = 0;
  let selectCmEffVal = null;
  const session = new RoP3GameSession({ maps: [], sprites: [], gamePack: { id: 3 }, clearCount: 0 });
  session.wait = 'select';

  const { c } = createRop3HostContext({
    rop3: {
      session,
      selectCmEff: (val) => { selectCmEffVal = val; },
      renderRoom: async () => {},
    },
    cOverrides: {
      rop3Shell: { menu: { closing: false }, leaf: null },
      rop3GameStarted: true,
      rop3SelectPopupLive: () => true,
      rop3GameFrameSetElement: () => { frameRateCalls++; },
      rop3RenderRoomWithBand: async () => {},
      rop3SetElementFrameRate: () => {},
    },
  });

  // Close over live select popup: branches to EventMgr_OnMsgEvent, resets CM eff to 9,
  // and NEVER calls rop3GameFrameSetElement / rop3SetElementFrameRate
  c.rop3CloseGameMenu('key:CLR');
  assert.equal(selectCmEffVal, 9, 'select CM eff reset to 9 on EventMgr_OnMsgEvent branch');
  assert.equal(frameRateCalls, 0, 'S12-08: rop3GameFrameSetElement must NOT be called when closing over select popup');

  // Close outside select popup: calls rop3GameFrameSetElement
  c.rop3Shell.menu = { closing: false };
  c.rop3SelectPopupLive = () => false;
  c.rop3CloseGameMenu('key:CLR');
  assert.equal(frameRateCalls, 1, 'rop3GameFrameSetElement called when closing outside select popup');
});

test('S12-09: changing notebook tabs retains horizontal key APK preserves across input owners (KeywordMenu_freeRes @0x6aacc, CharMenu_OnMsgOpen @0x34064, KeywordMenu_KeyPressed @0x6b958)', () => {
  // Hold RIGHT on keyword list, touch character tab, release RIGHT there, and touch back to keywords.
  // In native APK:
  // - KeywordMenu_freeRes @0x6aacc clears _isInKeyReleasedMenu, not _iKeyCode.
  // - CharMenu_OnMsgOpen @0x34064 installs MainFrame_NullKey @0x6dadc as key-release callback,
  //   so releasing RIGHT under CharMenu does not clear _iKeyCode.
  // - Returning to KeywordMenu_OnMsgOpen @0x6c94c does not reset _iKeyCode.
  // - KeywordMenu_KeyPressed @0x6b958 checks _iKeyCode == NOKEY; since _iKeyCode is still -4,
  //   subsequent CLR is rejected.
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw }, paper: { paperMot: 0x0d } };
  let leafClosed = false;

  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf },
      rop3Mini: null,
      rop3GameStarted: true,
      rop3CloseLeaf: () => { leafClosed = true; },
      rop3NbSetView: (l, v) => { l.nb.view = v; },
    },
  });

  // 1. Press RIGHT on keyword list: latches horizontal key hold
  const out1 = c.rop3NbKey(-4, 'key');
  assert.equal(out1, 'move');
  assert.notEqual(c.state.nb.hold, null);
  assert.equal(c.state.nb.hold.key, -4);

  // 2. Touch character tab: view switches to 'char'
  leaf.kind = 'char';
  leaf.nb.view = 'char';
  leaf.nb.char = NB.nbCharOpen({ ids: [0, 1, 2], inGame: true });

  // Hold step under char: hold must NOT be cleared
  c.rop3NbHoldStep(1050);
  assert.notEqual(c.state.nb.hold, null, 'S12-09: hold must survive view switch to char');

  // 3. Physical keyup under char: CharMenu installs MainFrame_NullKey, so keyup does NOT release hold
  c.handleRoP3Keyup({ key: 'ArrowRight', target: {} });
  assert.notEqual(c.state.nb.hold, null, 'S12-09: keyup under CharMenu must NOT release notebook hold');

  // 4. Touch back to keywords: view switches back to 'keyword'
  leaf.kind = 'keyword';
  leaf.nb.view = 'keyword';

  // 5. Subsequent CLR press on keyword list: rejected because stale RIGHT survives in _iKeyCode
  const outClr = c.rop3NbKey(-16, 'key');
  assert.equal(outClr, 'latched', 'S12-09: CLR must be rejected with latched while stale RIGHT survives');
  assert.equal(leafClosed, false, 'S12-09: notebook must NOT close on rejected CLR');

  // 6. Physical release under KeywordMenu releases the hold
  c.handleRoP3Keyup({ key: 'ArrowRight', target: {} });
  assert.equal(c.state.nb.hold, null, 'keyup under KeywordMenu releases the hold');

  // 7. Now CLR closes the notebook
  const outClr2 = c.rop3NbKey(-16, 'key');
  assert.equal(outClr2, 'queued');
  c.rop3NbHoldStep(1100);
  assert.equal(leafClosed, true, 'CLR processed after hold released');
});

test('S12-06: TimeLine_KeyPressed latches every admitted key and KeyProc clears unused codes (0x54180, 0x59f6c)', () => {
  // TimeLine_KeyPressed @0x5419c refuses a press while _iKeyCode != -9999,
  // then 0x541c8 stores EVERY admitted code (digit 0 = 0x30 included). The
  // default TimeLine_KeyProc arm 0x5a0e0 clears a key it does not handle.
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf, menu: makePaperMenu(13) },
      rop3GameStarted: true,
      rop3CloseLeaf: () => {},
      rop3LeafLeftRight: () => {},
    },
  });

  // Digit 0 is admitted and occupies the one native slot.
  const zero = c.rop3NbKey(0x30, 'key:0');
  assert.equal(zero, 'queued', 'TimeLine_KeyPressed @0x541c8 stores 0x30');
  assert.notEqual(c.state.nb.hold, null);
  assert.equal(c.state.nb.hold.key, 0x30);

  // A competing RIGHT is refused while 0x30 is latched.
  const right = c.rop3NbKey(-4, 'key:RIGHT');
  assert.equal(right, 'latched', 'TimeLine_KeyPressed @0x5419c refuses the competitor');
  assert.equal(tl.charMenu.cur, 0, 'no horizontal move on the refused press');

  // KeyProc clears the unused 0x30 at 0x5a0e0 without moving the cursor.
  c.rop3NbHoldStep(1050);
  assert.equal(tl.charMenu.cur, 0, 'the default KeyProc arm consumes 0x30 at 0x5a0e0');
  assert.equal(c.state.nb.hold, null, 'the shared key is back to NOKEY');
});

test('S12-06: out-of-game timeline commands wait for KeyProc and a release cancels them (0x54180, 0x5a0bc, 0x5a168)', () => {
  // Out of game the timeline runs with _isTimeQuick == 0:
  // TimeLine_KeyProc 1/3 -> GameMenu_LeftRight @0x5a0bc-0x5a0dc;
  // -16 -> DetailMenu_Close @0x5a168/0x5a188. Both are Proc outcomes, so a
  // KeyReleased before the Proc cancels them and a latched key refuses them.
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  const leaf = { kind: 'timeline', paper: { paperMot: 0xd }, nb: { view: 'timeline', tl } };
  let tab = null;
  let closed = null;
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf, menu: null },
      rop3GameStarted: false,
      rop3CloseLeaf: () => 'closed-leaf',
      rop3LeafLeftRight: () => 'none',
      rop3GameMenuTabSelect: (goRight, via) => { tab = { goRight, via }; return 'tab'; },
      rop3DetailMenuClose: (via) => { closed = via; return 'menu:open'; },
      ROP3_NB_NATIVE_KEY: {
        up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16,
        0: 0x30, 1: 0x31, 2: 0x32, 3: 0x33, 4: 0x34, 5: 0x35, 6: 0x36, 7: 0x37, 8: 0x38, 9: 0x39,
      },
    },
  });

  // RIGHT is latched: the native KeyPressed refuses the 3 tab command.
  const right = c.rop3PreGameTimeLineKey('right');
  assert.equal(right, 'leaf:queued');
  const refused = c.rop3PreGameTimeLineKey('3');
  assert.equal(refused, 'leaf:latched', 'a competing tab key is refused while RIGHT is latched');
  assert.equal(tab, null, 'no GameMenu_LeftRight on the refused press');

  // Release cancels the pending RIGHT; a fresh 3 press is keydown only.
  c.rop3NbKeyRelease();
  assert.equal(c.rop3PreGameTimeLineKey('3'), 'leaf:queued');
  assert.equal(tab, null, 'TimeLine_KeyPressed only latches; no keydown transition');
  c.rop3NbKeyRelease();
  c.rop3NbHoldStep(1100);
  assert.equal(tab, null, 'KeyReleased before Proc cancels the tab command');

  // Unreleased 3 executes GameMenu_LeftRight in the next Proc.
  c.rop3PreGameTimeLineKey('3');
  c.rop3NbHoldStep(1200);
  assert.deepEqual(tab, { goRight: true, via: 'timeline:key:3' }, 'KeyProc dispatches the tab at 0x5a0bc');

  // CLR behaves the same: release cancels, held CLR reaches DetailMenu_Close.
  c.rop3PreGameTimeLineKey('CLR');
  assert.equal(closed, null, 'CLR does not close on keydown');
  c.rop3NbKeyRelease();
  c.rop3NbHoldStep(1300);
  assert.equal(closed, null, 'released CLR invokes no transition');

  c.rop3PreGameTimeLineKey('CLR');
  c.rop3NbHoldStep(1400);
  assert.equal(closed, 'leaf:timeline:close', 'unreleased CLR reaches DetailMenu_Close at 0x5a188');
});

test('S12-09: the shared notebook key is consumed by the current owner (keyword -> timeline, timeline -> keyword)', () => {
  // KeywordMenu_freeRes @0x6aacc does not clear _iKeyCode; TimeLine_KeyProc
  // @0x59f80 reads that same shared slot, moves with RIGHT at 0x5a140 and
  // clears at 0x5a0e0-0x5a0ec. The latch therefore belongs to the owner that
  // currently runs Proc, not to the view that admitted the press.
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw }, paper: { paperMot: 0x0d } };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3WallNow: () => 1000,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf, menu: makePaperMenu(13) },
      rop3GameStarted: true,
      rop3CloseLeaf: () => {},
      rop3LeafLeftRight: () => {},
    },
  });

  // KeywordMenu_KeyPressed -4 latches the shared key.
  assert.equal(c.rop3NbKey(-4, 'key:RIGHT'), 'move');
  assert.notEqual(c.state.nb.hold, null);
  assert.equal(kw.mm.cur, 1);

  // KeywordMenu_checkTouchPoint -> GameMenu_select(TimeLine) keeps _iKeyCode;
  // the timeline Proc consumes RIGHT as one horizontal move and clears it.
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  leaf.kind = 'timeline';
  leaf.nb = { view: 'timeline', tl };
  c.rop3NbHoldStep(1050);
  assert.equal(tl.charMenu.cur, 1, 'TimeLine_KeyProc moves the character column at 0x5a140');
  assert.equal(c.state.nb.hold, null, 'TimeLine_KeyProc clears the shared key at 0x5a0e0');

  // Reverse owner change: a timeline RIGHT that has not run Proc yet is then
  // consumed by KeywordMenu_KeyProc. It waits for the shared 500 ms stamp and
  // repeats, keeping the key latched (KeywordMenu_KeyProc @0x6cfb0).
  const tl2 = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  leaf.kind = 'timeline';
  leaf.nb = { view: 'timeline', tl: tl2 };
  const kw2 = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  assert.equal(c.rop3NbKey(-4, 'key:RIGHT'), 'queued');
  assert.equal(c.state.nb.hold.key, -4);

  leaf.kind = 'keyword';
  leaf.nb = { view: 'keyword', kw: kw2 };
  c.rop3NbHoldStep(1200);
  assert.equal(kw2.mm.cur, 0, 'a fresh shared stamp does not repeat before 500 ms');
  assert.notEqual(c.state.nb.hold, null, 'KeywordMenu_KeyProc keeps the held key');
  c.rop3NbHoldStep(1600);
  assert.equal(kw2.mm.cur, 1, 'KeywordMenu_KeyProc repeats RIGHT past 500 ms');
  assert.notEqual(c.state.nb.hold, null, 'a repeated direction keeps _iKeyCode set');
});
});

// --- tests/rop3-s22-r2-02-touch.test.js ---
await __suiteDescribe("rop3-s22-r2-02-touch", async () => {
// FixedRenderGeometry.touchX/touchY classes.dex 0x3c516..0x3c580 (mul, div,
// sub, div, float-to-int). libmidas_bridge.so 0x1a9e88..0x1a9ea4 keeps the
// float32 half-spare; fcvtzu at 0x1a9eb8 is the quad origin only.
// stuOnEvent 0x8fc5c: shipped td/T_D_IG page 0 mission zone is x=[125,158).
// Physical (166,444) on a 320x480 stage is guest (124,370), act -1.
// The CSS quad at left 16 / width 288 floors to (125,370), act 15002.

function stageCanvas() {
  const stage = {
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 480 }),
  };
  const wrap = {
    style: {},
    closest: (selector) => (selector === '.stage' ? stage : null),
  };
  const canvas = {
    width: 240,
    height: 400,
    style: {},
    dataset: {},
    closest: (selector) => (selector === '.frame-wrap' ? wrap : null),
    // CSS centering of the 288x480 quad inside 320x480. The old DOWN path
    // reads this rect and lands on x=125.
    getBoundingClientRect: () => ({ left: 16, top: 0, width: 288, height: 480 }),
    ownerDocument: {
      documentElement: { dataset: {} },
      defaultView: {
        devicePixelRatio: 1,
        getComputedStyle: () => ({
          paddingLeft: '0px', paddingRight: '0px', paddingTop: '0px', paddingBottom: '0px',
        }),
        addEventListener: () => {},
        matchMedia: () => ({ addEventListener: () => {} }),
      },
    },
  };
  return canvas;
}

/**
 * The Pack-3 host point seam (`session.js` `eventLogicalPoint`): the DOWN-time
 * guest point is stamped once and reused; without the presenter the CSS quad
 * floor projects the logical frame.
 */
function hostPoint(canvas) {
  return (event) => {
    if (event.rop3GuestPoint) return event.rop3GuestPoint;
    const displayPoint = canvas.rop3DisplayPoint;
    if (typeof displayPoint === 'function') {
      const point = displayPoint(event);
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
      if (event.type === 'pointerdown' && Object.isExtensible(event)) {
        Object.defineProperty(event, 'rop3GuestPoint', { value: Object.freeze({ x: point.x, y: point.y }) });
      }
      return point;
    }
    const rect = canvas.getBoundingClientRect();
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
    return {
      x: Math.floor(((event.clientX - rect.left) / rect.width) * 240),
      y: Math.floor(((event.clientY - rect.top) / rect.height) * 400),
    };
  };
}

function host(canvas) {
  const taps = [];
  const snap = { error: false, wait: 'screenFx', skipping: false, dialogue: null };
  const { c } = createRop3HostContext({
    rop3: { session: { game: {}, snapshot: () => snap } },
    canvas,
    cOverrides: {
      rop3GameStarted: true,
      rop3Shell: { menu: null, leaf: null },
      eventLogicalPoint: hostPoint(canvas),
      clampTouchToFrame(x, y) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        return {
          x: Math.min(239, Math.max(0, Math.floor(x))),
          y: Math.min(399, Math.max(0, Math.floor(y))),
        };
      },
    },
  });
  // Drive the real installed softkey owner; the live route publishes the
  // projected point on every DOWN (screen-effect wait consumes it inertly).
  const handle = c.handleRoP3SoftkeyTap.bind(c);
  c.handleRoP3SoftkeyTap = async (event) => {
    c.canvas.dataset.rop3SoftkeyTap = '';
    await handle(event);
    const m = /^(\d+),(\d+):consume-fade$/.exec(c.canvas.dataset.rop3SoftkeyTap ?? '');
    if (m) taps.push({ x: Number(m[1]), y: Number(m[2]) });
  };
  return { c, taps };
}

test('S22-02: pack-3 DOWN, MOVE and UP use the float32 full-surface point', async () => {
  const cssX = Math.floor(((166 - 16) / 288) * 240);
  assert.equal(cssX, 125);
  const canvas = stageCanvas();
  try {
    const { attachRop3Display } = await import("../../../src/platform/classic/rop1-display.js");
    assert.ok(attachRop3Display(canvas));
    assert.equal(typeof canvas.rop3DisplayPoint, 'function');
  } catch (error) {
    if (error?.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  }

  const { c, taps } = host(canvas);
  const down = { type: 'pointerdown', clientX: 166, clientY: 444, button: 0 };
  await c.handleRoP3SoftkeyTap(down);
  assert.deepEqual(taps, [{ x: 124, y: 370 }]);
  // DOWN stamps the guest point; a later read of the same event does not recompute.
  down.clientX = 0;
  await c.handleRoP3SoftkeyTap(down);
  assert.deepEqual(taps[1], { x: 124, y: 370 });

  const move = c.eventLogicalPoint({ type: 'pointermove', clientX: 166, clientY: 444 });
  const up = c.eventLogicalPoint({ type: 'pointerup', clientX: 166, clientY: 444 });
  assert.deepEqual(move, { x: 124, y: 370 });
  assert.deepEqual(up, { x: 124, y: 370 });
});

test('S22-02: a pack-3 canvas without the presenter keeps the CSS quad floor', async () => {
  const canvas = stageCanvas();
  const { c, taps } = host(canvas);
  await c.handleRoP3SoftkeyTap({ type: 'pointerdown', clientX: 166, clientY: 444, button: 0 });
  assert.deepEqual(taps, [{ x: 125, y: 370 }]);
});

// FixedRenderGeometry.<init> classes.dex 0x3c67e..0x3c690: separate float32
// mul-float (240*scale, 400*scale), sub-float (W-scaledW, H-scaledH) and
// mul-float 0.5f produce touchMarginX=16, touchMarginY=-0.0000152587890625 on
// 320x480, while ARM64 libmidas_bridge.so 0x1a9e88..0x1a9ea4 FMADD keeps
// draw marginX=15.999994277954102 (drawX=15) and marginY=-0.0000095367431640625.
// stuOnEvent 0x8fc5c on shipped td/T_D_IG page 1: physical (52, 3) maps to
// guest (29, 2), hitting inventory left-arrow act 15000 ([0, 30) x [2, 45)).
test('S22-02: DEX float32 touch margins stay separate from ARM64 FMADD draw margins on shipped IG page 1', async () => {
  const { rop3DisplayGeometry, attachRop3Display } = await import("../../../src/platform/classic/rop1-display.js");
  const shell = JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', __TESTS_URL), 'utf8'));
  const layouts = loadTouchLayouts(shell);
  const stu = createRoP3Stu();
  stu.initWithResource(layouts['td/T_D_IG']);
  stu.setPage(1);
  assert.equal(stu.onEvent(TOUCH_PRESS, 30, 2), -1);

  const canvas = stageCanvas();
  assert.ok(attachRop3Display(canvas));
  const { c, taps } = host(canvas);
  await c.handleRoP3SoftkeyTap({ type: 'pointerdown', clientX: 52, clientY: 3, button: 0 });
  assert.deepEqual(taps, [{ x: 29, y: 2 }]);
  assert.equal(stu.onEvent(TOUCH_PRESS, taps[0].x, taps[0].y), 15000);

  const boundaryXs = [34, 46, 52, 76, 82, 88, 136, 142].map(
    (clientX) => c.eventLogicalPoint({ type: 'pointermove', clientX, clientY: 3 }).x,
  );
  assert.deepEqual(boundaryXs, [14, 24, 29, 49, 54, 59, 99, 104]);

  const g320 = rop3DisplayGeometry(320, 480);
  assert.equal(g320.marginX, 15.999994277954102);
  assert.equal(g320.marginY, -0.0000095367431640625);
  assert.equal(g320.drawX, 15);
  assert.equal(g320.drawY, 0);
  assert.equal(g320.touchMarginX, 16);
  assert.equal(g320.touchMarginY, -0.0000152587890625);

  const g393 = rop3DisplayGeometry(393, 851);
  assert.equal(g393.marginY, 97.99999237060547);
  assert.equal(g393.touchMarginY, 98);
  assert.equal(g393.drawY, 97);

  const g481 = rop3DisplayGeometry(481, 801);
  assert.equal(g481.marginX, 0.19999313354492188);
  assert.equal(g481.touchMarginX, 0.1999969482421875);
});
});

// --- tests/rop3-s22-r2-04-event-latch.test.js ---
await __suiteDescribe("rop3-s22-r2-04-event-latch", async () => {
/**
 * S22-04 — EventMgr_Proc @0x49948 consumes one MainFrame point.
 *
 * MainFrame_isTouchState @0x6e198 is true while the stored X is >= 0, and
 * only then does Proc tail-call EventMgr_checkTouchPoint @0x49878.
 * MainFrame_setTouchPoint @0x6e0f4 (cmp/bxgt at 0x6e11c..0x6e120) keeps the
 * first X that is > 0. Two DOWNs before that Proc apply once: a skip zone
 * sends 0x23 through MainFrame_checkEventSkipKey @0x6dec4, a popup or a
 * close-up is the one OK, and a textbox OK does not also arm skip.
 */

function host(wait) {
  const calls = [];
  const snap = { error: false, wait, skipping: false, dialogue: { rawText: 'line', dwell: null } };
  const { c } = createRop3HostContext({
    rop3: {
      session: {
        snapshot: () => snap,
        setSkipEvent() { calls.push('setSkipEvent'); snap.skipping = true; },
        dismissPopup() { calls.push('dismissPopup'); },
        releaseCloseUp() { calls.push('releaseCloseUp'); },
        popupAckedThisFrame: () => false,
      },
    },
    cOverrides: {
      rop3Shell: { menu: null, leaf: null },
      rop3GameStarted: true,
      publishRoP3VmState() {},
      LOGICAL_WIDTH,
      LOGICAL_HEIGHT,
      rop3AdvanceDialogueTap() { calls.push('advanceDialogue'); return 'reveal'; },
      rop3RepaintAfterTap: async () => {},
      rop3PaintRoomAndDialogue: async () => {},
      rop3Host: {
        audio: { noteGesture() {} },
        menu: { status: () => ({ popup: false }) },
        saves: {},
        select: { handlePointer() { calls.push('select'); return 'confirm'; } },
      },
    },
  });
  c.__eventCalls = calls;
  return c;
}

test('S22-04 two skip DOWNs call setSkipEvent once, at EventMgr_Proc', async () => {
  const c = host('dialogue');
  await c.routeRoP3LogicalTap(26, 389);
  await c.routeRoP3LogicalTap(30, 390);
  assert.deepEqual(callsOf(c), []);
  assert.equal(c.canvas.dataset.rop3SoftkeyTap, '30,390:skip:busy');
  assert.equal(c.consumeRoP3EventTouch(), 'skip:0x23');
  assert.deepEqual(callsOf(c), ['setSkipEvent']);
  assert.equal(c.canvas.dataset.rop3Skip, 'skip:0x23:1');
  assert.equal(c.consumeRoP3EventTouch(), null);
  // The modular game slice consumes the latched point at EventMgr_Proc.
  const frameSrc = fs.readFileSync(new URL('../src/packs/rop3/adapters/frame-loop.js', __TESTS_URL), 'utf8');
  assert.match(frameSrc, /consumeRoP3EventTouch\(\)/);
});

test('S22-04 two popup DOWNs dismiss once at EventMgr_Proc', async () => {
  const c = host('popup');
  await c.routeRoP3LogicalTap(120, 200);
  await c.routeRoP3LogicalTap(130, 210);
  assert.deepEqual(callsOf(c), []);
  assert.equal(c.canvas.dataset.rop3SoftkeyTap, '130,210:popup:busy');
  assert.equal(c.consumeRoP3EventTouch(), 'popup');
  assert.deepEqual(callsOf(c), ['dismissPopup']);
});

test('S22-04 two close-up DOWNs release once at EventMgr_Proc', async () => {
  const c = host('closeUp');
  await c.routeRoP3LogicalTap(120, 200);
  await c.routeRoP3LogicalTap(121, 201);
  assert.deepEqual(callsOf(c), []);
  assert.equal(c.canvas.dataset.rop3SoftkeyTap, '121,201:closeUp:busy');
  assert.equal(c.consumeRoP3EventTouch(), 'closeUp');
  assert.deepEqual(callsOf(c), ['releaseCloseUp']);
});

test('S22-04 a textbox DOWN keeps the slot, so a later skip zone does not arm 0x23', async () => {
  const c = host('dialogue');
  await c.routeRoP3LogicalTap(120, 200);
  await c.routeRoP3LogicalTap(26, 389);
  assert.deepEqual(callsOf(c), []);
  assert.equal(c.canvas.dataset.rop3SoftkeyTap, '26,389:skip:busy');
  assert.equal(c.rop3.dialogueTouchPending.lx, 120);
  assert.equal(c.consumeRoP3EventTouch(), null);
  assert.deepEqual(callsOf(c), []);
});

// MainFrame_isTouchState @0x6e198 (0x6e1bc..0x6e1c4: ldrsh, mvn, lsr #31)
// returns 1 for signed X >= 0, so EventMgr_Proc @0x49948 consumes X = 0 touches
// for popup, close-up and skip, whereas MainFrame_setTouchPoint @0x6e11c..@0x6e120
// (cmp ip, #0; bxgt lr) rejects replacement only when stored X > 0.
test('S22-04 zero-X points are consumed at EventMgr_Proc while replacement rejection stays X > 0', async () => {
  const popupCtx = host('popup');
  await popupCtx.routeRoP3LogicalTap(0, 200);
  assert.equal(popupCtx.canvas.dataset.rop3SoftkeyTap, '0,200:popup:latched');
  assert.deepEqual(callsOf(popupCtx), []);
  assert.equal(popupCtx.consumeRoP3EventTouch(), 'popup');
  assert.deepEqual(callsOf(popupCtx), ['dismissPopup']);
  assert.equal(popupCtx.state.frame.eventTouchPending, null);

  const closeUpCtx = host('closeUp');
  await closeUpCtx.routeRoP3LogicalTap(0, 200);
  assert.equal(closeUpCtx.canvas.dataset.rop3SoftkeyTap, '0,200:closeUp:latched');
  assert.equal(closeUpCtx.consumeRoP3EventTouch(), 'closeUp');
  assert.deepEqual(callsOf(closeUpCtx), ['releaseCloseUp']);
  assert.equal(closeUpCtx.state.frame.eventTouchPending, null);

  const skipCtx = host('dialogue');
  await skipCtx.routeRoP3LogicalTap(0, 389);
  assert.equal(skipCtx.canvas.dataset.rop3SoftkeyTap, '0,389:skip:latched');
  assert.equal(skipCtx.consumeRoP3EventTouch(), 'skip:0x23');
  assert.deepEqual(callsOf(skipCtx), ['setSkipEvent']);
  assert.equal(skipCtx.state.frame.eventTouchPending, null);

  // Stored X = 0 does not block replacement before Proc (cmp ip, #0; bxgt lr),
  // whereas stored X = 1 (> 0) rejects replacement.
  const replaceCtx = host('popup');
  await replaceCtx.routeRoP3LogicalTap(0, 200);
  await replaceCtx.routeRoP3LogicalTap(1, 205);
  assert.equal(replaceCtx.canvas.dataset.rop3SoftkeyTap, '1,205:popup:latched');
  await replaceCtx.routeRoP3LogicalTap(120, 210);
  assert.equal(replaceCtx.canvas.dataset.rop3SoftkeyTap, '120,210:popup:busy');
  assert.equal(replaceCtx.state.frame.eventTouchPending.lx, 1);
  assert.equal(replaceCtx.consumeRoP3EventTouch(), 'popup');
  assert.deepEqual(callsOf(replaceCtx), ['dismissPopup']);
});

function callsOf(c) {
  return c.__eventCalls;
}
});

// --- tests/rop3-s22-r2-05-hud-act.test.js ---
await __suiteDescribe("rop3-s22-r2-05-hud-act", async () => {
/**
 * S22-05 — GameFrame_checkTouchPoint @0x4f808 reads the last stu act.
 *
 * MainFrame_PointPress @0x6e464 calls stuOnEvent @0x6e498 on every DOWN, then
 * MainFrame_setTouchPoint @0x6e0f4 keeps the coordinate only while X > 0
 * (cmp/bxgt @0x6e11c..@0x6e120). Act 15002 is key 0x37 at @0x4f898 and act
 * 15003 is key 0x39 at @0x4f8a4. Shipped td/T_D_IG page 0: (140,380) is
 * Mission 15002 and (175,380) is Map 15003. The two DOWNs leave XY=(140,380)
 * and act 15003, so the Process injects key 57.
 *
 * ORIGINAL-BUG P3-S22-R2-05: the act and the coordinate come from different
 * presses. A correction would store the act only with the accepted point.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

function idleScene() {
  const scenario = loadRoP3Scenario(readJson(path.join(A3, 'maps.json')));
  const manifest = readJson(path.join(A3, 'manifest.json'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  const dims = new Map();
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const s = new RoP3GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(1);
  for (let n = 0; n <= 6000; n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { if ((s.dialogue?.dwell ?? 0) > 0) s.tick(); else s.advanceDialogue(); continue; }
    if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === null && s.funcQueue.length === 0) return s;
    s.tick();
  }
  throw new Error(`settle stall (wait=${s.wait})`);
}

test('S22-05 Mission then Map keeps the first point and injects key 57', () => {
  const s = idleScene();
  s.world3Hooks = { ...(s.world3Hooks ?? {}), hudTouch: () => LAYOUTS['td/T_D_IG'] };
  const arms = [];
  const { c } = createRop3HostContext({
    rop3: { session: s },
    cOverrides: {
      rop3GameStarted: true,
      rop3Shell: { menu: null, leaf: null },
      rop3RoomKeyGateOpen: () => true,
      rop3WorldNav: { mapId: s.mapId },
      rop3ResetWorldNav: () => {},
      rop3PublishIdleNav: () => {},
      rop3OpenLeaf() {},
      rop3CloseGameMenu() {},
      rop3NotebookKeyNative() {},
      performance: { now: () => 1000 },
      canvas: { dataset: {} },
    },
  });
  // Install AFTER the host stack (the session bridge composes its own keyArm).
  s.world3Hooks.keyArm = (k) => arms.push(k);
  const hudKey = (k, pt) => c.state.session.sessionObj.hudKey(k, pt);
  const adapter = createRoP3HudAdapter({
    session: { hudKey },
    hudTouch: () => LAYOUTS['td/T_D_IG'],
  });
  adapter.mount();

  adapter.handlePointer(140, 380);
  adapter.handlePointer(175, 380);
  assert.equal(s._world3PendingAct, 15003);
  assert.deepEqual(s._world3PendingTouch, { x: 140, y: 380 });
  s.tick();
  assert.deepEqual(arms, [0x39]);
  assert.equal(s.world3LastTouch.x, 140);
  assert.equal(s.world3LastTouch.hudKey, 0x39);
});
});

// --- tests/rop3-s22-r2-06-timer.test.js ---
await __suiteDescribe("rop3-s22-r2-06-timer", async () => {
/**
 * S22-06 — MyTimer_setTimerAfterPaint @0x7e94c arms from the completion clock.
 *
 * timerCB @0x7ea64 stores the frame start, then Process/Render/flush run, and
 * @0x7eaac tail-calls setTimerAfterPaint. @0x7e96c subtracts that start from
 * the completion sample (@0x7e954). The delay is period - elapsed, and
 * @0x7e9b0 forces 10 ms when the remainder is smaller. The next deadline is
 * frameStart + max(period, elapsed + 10). A sync slice with no pending paint
 * still counts: start 1000, period 50, elapsed 45 -> 1055; elapsed 86 -> 1096.
 */

function pumpHost(elapsed) {
  let clock = 1000;
  const snap = { error: false, wait: null, queue: [], mapId: 0, eventCleanupState: 0xff, skipping: false };
  const session = {
    game: {}, wait: null, funcQueue: [], mapId: 0, _hostPumpDeadline: 1000,
    snapshot: () => snap,
    situView: () => ({ on: 0, mode: 0, count: 0, gameFrame: false }),
    tick() { clock = 1000 + elapsed; },
    pauseRoP3Timers() {},
    bankRoP3Timers() {},
    advanceParticleClock() {},
  };
  const { c } = createRop3HostContext({
    rop3: { session },
    canvas: { dataset: {} },
    perfNowMs: () => clock,
    cOverrides: {
      rop3WallNow: undefined,
      rop3PlaytimeSlice() {}, rop3GameMenuSlice() {}, rop3QuickMenuSlice() {},
      rop3NotebookSlice() {}, rop3MissionPopSlice() {}, rop3QuickSaveBandSlice() {},
      rop3PaintFrame() {},
      rop3RenderRoomWithBand: async () => ({}),
    },
  });
  c.state.session.gameStarted = true;
  c.state.frame.periodMs = 50;
  return c;
}

test('S22-06 a 45 ms sync slice arms the timer at 1055', async () => {
  const c = pumpHost(45);
  c.rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(c.rop3.session._hostPumpDeadline, 1055);
});

test('S22-06 an 86 ms sync slice arms the timer at 1096', async () => {
  const c = pumpHost(86);
  c.rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(c.rop3.session._hostPumpDeadline, 1096);
});
});

// --- tests/rop3-s22-r2-07-paper.test.js ---
await __suiteDescribe("rop3-s22-r2-07-paper", async () => {
/**
 * S22-07 — a touch during paper motion stays latched until the settled Render.
 *
 * MissionMenu_Render @0x87898 returns while the motion is not 0x11 and does
 * not clear the point. MainFrame_setTouchPoint @0x6e0f4 already stored it.
 * The first settled frame (@0x878f0) calls MissionMenu_checkTouchPoint
 * @0x866d4. Shipped td/T_D_IG page 10 cell (75,193) is act 15004, which
 * selects cursor 1 (@0x8671c). KeywordMenu_Render @0x6c920 likewise keeps
 * the point until motion 0x0d.
 */

function host(leaf, menu) {
  const { c } = createRop3HostContext({
    rop3: {
      session: { game: {}, funcQueue: [], snapshot: () => ({ error: false, wait: null, skipping: false, dialogue: null }) },
      paintNotebookHud: () => Promise.resolve({ calls: [] }),
    },
    cOverrides: {
      rop3GameStarted: true,
      rop3NotebookPendingTap: null,
      rop3ShellPendingTap: null,
      rop3NotebookBusy: false,
      rop3Mini: null,
      rop3FramePeriodMs: 50,
      rop3Catalogs: null,
      rop3Shell: { menu, leaf },
      rop3BankAct: () => 15004,
      nbMissionTap,
      rop3NotebookTextOf() { return ''; },
      rop3ShellCatalog() { return null; },
      getMissionTitle() { return null; },
      getSwitchMissionRop3() { return 0; },
      rop3SafeSwitch(fn) { try { return fn(); } catch { return 0; } },
    },
  });
  return c;
}

test('S22-07 a Mission tap during paper 15 selects cursor 1 on the settled frame', async () => {
  const nb = nbMissionOpen({ getSwitch: () => 1, inGame: true });
  const leaf = { kind: 'mission', nb, paper: { paperMot: 0x0f }, firstPaint: false };
  const c = host(leaf, null);
  assert.equal(nb.mm.cur, 0);
  await c.routeRoP3LogicalTap(75, 193);
  assert.equal(c.canvas.dataset.rop3SoftkeyTap, '75,193:shell:queued');
  assert.equal(c.state.shell.shellPendingTap.lx, 75);
  assert.equal(c.state.shell.shellPendingTap.ly, 193);
  assert.equal(nb.mm.cur, 0);
  leaf.paper.paperMot = 0x11;
  c.rop3NotebookSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(nb.mm.cur, 1);
  assert.equal(c.state.shell.shellPendingTap, null);
});

test('S22-07 a Keyword tap during opening motion 9 stays queued', async () => {
  const leaf = { kind: 'keyword', nb: { view: 'keyword' }, paper: { paperMot: 9 } };
  const menu = { paper: { paperMot: 9 } };
  const c = host(leaf, menu);
  await c.routeRoP3LogicalTap(20, 40);
  assert.equal(c.canvas.dataset.rop3SoftkeyTap, '20,40:shell:queued');
  assert.equal(c.state.shell.shellPendingTap.lx, 20);
  assert.equal(c.state.shell.shellPendingTap.ly, 40);
});

test('S22-07 an Options row tap during the opening sheet is consumed at the settled Render', () => {
  const menu = { paper: { paperMot: 0x09, changePaperState(next) { this.paperMot = next; } }, ui: { changeGmUiState() {} } };
  const leaf = { kind: 'opt', st: createRoP3OptState({ inGame: true }), touchGen: 0 };
  const { c } = createRop3HostContext({
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { menu, leaf },
      rop3LeafBankAct: () => ({ act: 15004, page: 14 }),
      rop3BankAct: () => 15004,
      rop3OptExec: () => 'opt-tap',
      rop3CloseLeaf: () => 'closed',
      rop3LeafLeftRight: () => 'tabbed',
      rop3CloseSysSheet: () => 'closed-sheet',
    },
  });
  // OptMainMenu_Render returns before its touch scan until motion 0x0d.
  assert.equal(c.rop3DeferShellTap(10, 20), 'queued', 'MainFrame_setTouchPoint stores the act');
  assert.equal(c.rop3LeafTap(10, 20, 15004), 'paper-moving', 'the Render gate returns without consuming it');
  menu.paper.paperMot = 0x0d;
  assert.equal(c.rop3LeafTap(10, 20, 15004), 'opt-tap', 'the first settled Render consumes it');
});

test('S22-07 a System help cancel during the opening sheet is consumed at the settled Render', () => {
  const menu = { paper: { paperMot: 0x09, changePaperState(next) { this.paperMot = next; } }, ui: { changeGmUiState() {} } };
  const leaf = { kind: 'sys', subLeaf: 'help' };
  let key = null;
  const { c } = createRop3HostContext({
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { menu, leaf },
      rop3BankAct: () => 15004,
      rop3HelpSetText: (h) => h,
      rop3CloseSysHelp: () => { key = -16; return 'help-close'; },
      rop3CloseLeaf: () => 'closed',
      rop3LeafLeftRight: () => 'tabbed',
      rop3CloseSysSheet: () => 'closed-sheet',
    },
  });
  // HelpMenu_Render @0x56ee8 returns before its touch scan until motion 0x0e.
  assert.equal(c.rop3DeferShellTap(10, 20), 'queued');
  assert.equal(c.rop3LeafTap(10, 20, 15004), 'paper-moving');
  assert.equal(key, null, 'no key at the moving frame');
  menu.paper.paperMot = 0x0e;
  assert.equal(c.rop3LeafTap(10, 20, 15004), 'help-close');
  assert.equal(key, -16, 'HelpMenu_checkTouchPoint @0x529e8 sends the cancel once the sheet settled');
});
});

// --- tests/rop3-s22-r2-08-render-tail.test.js ---
await __suiteDescribe("rop3-s22-r2-08-render-tail", async () => {
/**
 * S22-08 — standalone inventory and minimap DOWNs wait for the owner Render.
 *
 * QuickMenu_OnMsgOpen @0x89dbc installs MainFrame_ElementPointXY at @0x89e94;
 * QuickMenu_Render @0x89b6c draws, runs Quick_checkLoop (@0x89bf8/@0x89c78),
 * then reads stu/XY at @0x89c84/@0x89d08 and only the tail @0x89c94 calls
 * QuickMenu_checkTouchPoint @0x87af8. Two admitted DOWNs before that Render
 * produce exactly ONE key-4 (@0x87d48) and advance the selected slot once.
 * MiniMap_OnMsgOpen @0x86e04 binds IG page 12 with XY (@0x86e60); its Render
 * @0x86bd0 reads stu/XY at @0x86c58..@0x86c6c and calls the checker only at
 * @0x86c74, after the map/notice draw.
 */


const LAYOUTS = loadTouchLayouts(JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', __TESTS_URL), 'utf8')));

test('S22-08 an inventory DOWN is queued for QuickMenu_Render, not executed at the pointer', () => {
  const taps = [];
  const leaf = { kind: 'item', qm: { firstPaint: false, loop: 0 }, qmSnapshot: {} };
  const { c } = createRop3HostContext({
    rop3: { session: { game: {} } },
    cOverrides: {
      canvas: { dataset: {} },
      rop3Shell: { menu: null, leaf },
      rop3QuickMenuPendingTap: null,
      rop3LeafTap: (lx, ly) => { taps.push([lx, ly]); return 'tap'; },
      rop3Host: { menu: { handlePointer: () => 'none' } },
    },
  });

  assert.equal(c.state.session.sessionObj.menuTap(224, 23), 'queued', 'MainFrame_ElementPointXY latches the DOWN');
  assert.equal(c.state.session.sessionObj.menuTap(224, 23), 'queued', 'the second DOWN replaces the stored point');
  assert.deepEqual(taps, [], 'QuickMenu_checkTouchPoint @0x87af8 never runs in the pointer callback');
  assert.equal(c.state.qm.pendingTap.lx, 224);
  assert.equal(c.state.qm.pendingTap.ly, 23);
});

test('S22-08 two inventory DOWNs before one Render produce one tap', async () => {
  const taps = [];
  const q = { firstPaint: true, loop: 0 };
  const leaf = { kind: 'item', qm: q, qmSnapshot: {} };
  const { c } = createRop3HostContext({
    rop3: {
      session: { wait: null, game: {}, mainFrameProcess: () => 1 },
      paintQuickMenu: async () => ({ calls: [] }),
    },
    cOverrides: {
      canvas: { dataset: {} },
      rop3Shell: { menu: null, leaf },
      rop3QmBusy: false,
      rop3QuickMenuPendingTap: null,
      rop3Content: { textBanks: {} },
      rop3LeafTap: (lx, ly) => { taps.push([lx, ly]); return 'tap'; },
    },
  });
  c.rop3DeferQmTap(224, 23);
  c.rop3DeferQmTap(224, 23);
  assert.deepEqual(taps, [], 'no key before the Render');
  c.rop3QuickMenuSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(taps, [[224, 23]], 'one key-4 at the QuickMenu_Render tail @0x89c94');
});

test('S22-08 a minimap DOWN is queued and consumed after MiniMap_Render draws', async () => {
  const taps = [];
  const paints = [];
  const leaf = { kind: 'minimap', nb: { tdPage: 12, shown: true, resLoaded: true, floor: null }, paper: { paperMot: 0x11 } };
  const { c } = createRop3HostContext({
    rop3: {
      session: { game: {} },
      paintNotebookHud: async () => { paints.push('draw'); return { calls: [] }; },
    },
    cOverrides: {
      canvas: { dataset: {} },
      rop3Shell: { menu: null, leaf },
      rop3GameStarted: true,
      rop3Mini: null,
      rop3NotebookBusy: false,
      rop3NotebookPendingTap: null,
      rop3FramePeriodMs: 50,
      rop3NotebookTextOf: () => '',
      rop3ShellText: () => '',
      rop3Catalogs: null,
      rop3CatNs: { ROP3_TEXT_BANKS: {} },
      ROP3_MINIMAP_RES_HOLDERS: [],
      // The leaf tap is owned by the notebook lane; record the act scan point
      // the MiniMap_Render tail uses, then miss (the tap itself is asserted by
      // the point the scan received).
      rop3BankAct: (bank, page, lx, ly) => { taps.push([lx, ly]); return -1; },
    },
  });
  c.rop3DeferNbTap(120, 50);
  assert.deepEqual(taps, [], 'MiniMap_checkTouchPoint @0x86604 waits for the Render tail');
  c.rop3NotebookSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(paints, ['draw'], 'the map frame draws first');
  assert.deepEqual(taps, [[120, 50]], 'the close act runs once after the draw @0x86c74');
});

// Quick_checkLoop @0x867e0: loop > 0 (@0x86810..@0x8682c) injects -4 (RIGHT),
// decrements loop (including +1 -> 0), clears XY/act via MainFrame_initTouchPoint
// @0x6e1d8 (@0x86824), and returns 1 so QuickMenu_Render @0x89bf8..@0x89c04
// returns without running QuickMenu_checkTouchPoint @0x89c94. loop < 0
// (@0x86830..@0x8684c) mirrors it with -3 (LEFT) and -1 -> 0 (@0x86844).
test('S22-08 final positive and negative Quick_checkLoop frames (+1->0 and -1->0) clear pending arrow touch and skip the render tail', async () => {
  function loopHarness(initialSel) {
    const q = {
      bag: [54, 55, 56, ...Array(13).fill(-1)],
      cur0: 0, sel: initialSel, count4: 3, held6: 0, init8: 0, state: 1, anim: 0,
      disasm: -1, mergeItem: -1, partner: -1, menuCur: 1, chars: 0, passCur: 0,
      frame: 8, loop: 0, cm: [[7, 0], [0, 0]], firstPaint: false,
    };
    const qmCtx = {
      lcd: { W: 240, H: 400, CX: 120, CY: 200 }, nt: false, maxFrame: () => 8,
      text: () => '', itemName: () => '', itemDsc: () => '',
      charAt: () => 0, charName: () => '', charJob: () => '', disasmOf: () => -1,
    };
    const leaf = { kind: 'item', qm: q, qmSnapshot: {} };
    const { c } = createRop3HostContext({
      rop3: {
        session: { wait: null, game: {}, mainFrameProcess: () => 9 },
        paintQuickMenu: async () => describeRoP3QuickMenu(q, qmCtx),
      },
      cOverrides: {
        canvas: { dataset: {} },
        rop3Shell: { leaf, menu: null },
        rop3QmBusy: false,
        rop3QuickMenuPendingTap: null,
        rop3Content: { textBanks: {} },
        rop3QmCtx: () => qmCtx,
        rop3QmTap,
        ROP3_QM_TD_PAGES,
        rop3BankAct(bank, page, x, y) {
          const p = LAYOUTS[bank].pages[page];
          return p.zones.find((z) => x >= z.absX1 && x < z.absX2 && y >= z.absY1 && y < z.absY2)?.act ?? -1;
        },
      },
    });
    return { q, c };
  }

  // Positive final step (+1 -> 0): adjacent right carousel icon (156, 14) act 15007,
  // then right arrow (224, 23) act 15001 queued before next Render.
  const pos = loopHarness(0);
  pos.c.rop3LeafTap(156, 14);
  assert.equal(pos.q.loop, 1);
  pos.c.rop3DeferQmTap(224, 23);
  pos.c.rop3QuickMenuSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(pos.q.sel, 1, 'final +1 -> 0 loop frame emits RIGHT once (cursor advances one step)');
  assert.equal(pos.q.loop, 0);
  assert.equal(pos.c.state.qm.pendingTap, null, 'MainFrame_initTouchPoint @0x86824 clears the queued arrow');

  // Negative final step (-1 -> 0): adjacent left carousel icon act 15005,
  // then left arrow act 15000 queued before next Render.
  const leftIcon = LAYOUTS['td/T_D_IG'].pages[1].zones.find((z) => z.act === 15005);
  const leftArrow = LAYOUTS['td/T_D_IG'].pages[1].zones.find((z) => z.act === 15000);
  const neg = loopHarness(2);
  neg.c.rop3LeafTap(Math.floor((leftIcon.absX1 + leftIcon.absX2) / 2), Math.floor((leftIcon.absY1 + leftIcon.absY2) / 2));
  assert.equal(neg.q.loop, -1);
  neg.c.rop3DeferQmTap(Math.floor((leftArrow.absX1 + leftArrow.absX2) / 2), Math.floor((leftArrow.absY1 + leftArrow.absY2) / 2));
  neg.c.rop3QuickMenuSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(neg.q.sel, 1, 'final -1 -> 0 loop frame emits LEFT once (cursor steps left one)');
  assert.equal(neg.q.loop, 0);
  assert.equal(neg.c.state.qm.pendingTap, null, 'MainFrame_initTouchPoint @0x86844 clears the queued arrow');
});
});

// --- tests/rop3-s22-r2-09-keyword-proc.test.js ---
await __suiteDescribe("rop3-s22-r2-09-keyword-proc", async () => {
/**
 * S22-09 — KeywordMenu non-direction keys wait for the native KeyProc phase.
 *
 * KeywordMenu_KeyPressed @0x6b958 latches the key only while _iKeyCode is
 * -9999 (@0x6b984..@0x6b9a8); a direction runs pressUDLRKey(key, 0) at DOWN
 * (@0x6b9b8..@0x6baac, tail @0x6bb20). CLR/OK/tab dispatch only in
 * KeywordMenu_KeyProc @0x6cdfc: cancel @0x6cff0, OK @0x6cf6c, tab @0x6d028,
 * and each clears the latch at @0x6cf88. KeywordMenu_KeyReleased @0x6b7ec
 * clears it early, so a short press never reaches Proc.
 * TimeLine_KeyPressed @0x54180 stores the raw key and only moves for
 * -1/-2/0x32/0x38 (@0x541e8); TimeLine_KeyProc @0x59f6c runs left/right/tab/
 * CLR, so two RIGHT DOWNs before one Proc move the character column once.
 */


function setupKeyword() {
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw }, paper: { paperMot: 0x0d } };
  const state = { closed: 0, tabbed: 0 };
  Object.defineProperty(state, 'view', {
    configurable: true,
    enumerable: true,
    get: () => leaf.nb.view,
    set: (value) => { leaf.nb.view = value; },
  });
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf, menu: makePaperMenu(0x0d) },
      rop3CloseLeaf: () => { state.closed += 1; },
      rop3LeafLeftRight: () => { state.tabbed += 1; },
    },
  });
  return { kw, leaf, state, c };
}

function setupCollectionKeyword() {
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const cs = { view: 'KeywordMenu', kw, coll: makeCollBag() };
  const views = [];
  let view = cs.view;
  Object.defineProperty(cs, 'view', {
    configurable: true,
    enumerable: true,
    get: () => view,
    set: (value) => { views.push(value); view = value; },
  });
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} }, startPaperMot: () => 0x11 },
    cOverrides: { rop3Shell: { collection: cs } },
  });
  return { kw, cs, views, c };
}

test('S22-09 two CLR DOWNs before Proc close the keyword sheet once, at KeyProc', () => {
  const { state, c } = setupKeyword();
  assert.equal(c.rop3NbKey(-16, 'key:clr'), 'queued', 'KeyPressed latches CLR, KeyProc owns the close');
  assert.equal(state.closed, 0, 'no close at DOWN (@0x6b958)');
  assert.equal(c.rop3NbKey(-16, 'key:clr'), 'latched', 'the first pending raw key rejects the second');
  assert.equal(state.closed, 0, 'the second DOWN is not dispatched');
  c.rop3NbHoldStep(1000);
  assert.equal(state.closed, 1, 'KeywordMenu_KeyProc @0x6cff0 closes once');
  assert.equal(c.state.nb.hold, null, 'the latch clears after Proc (@0x6cf88)');
});

test('S22-09 a CLR released before Proc never reaches KeywordMenu_KeyProc', () => {
  const { state, c } = setupKeyword();
  c.rop3NbKey(-16, 'key:clr');
  c.rop3NbKeyRelease(); // KeywordMenu_KeyReleased @0x6b7ec
  c.rop3NbHoldStep(1000);
  assert.equal(state.closed, 0, 'KeyReleased clears _iKeyCode before Proc');
});

test('S22-09 OK opens the keyword detail only at Proc, and a short press is discarded', () => {
  const { state, c } = setupKeyword();
  assert.equal(c.rop3NbKey(-5, 'key:ok'), 'queued', 'KeyProc @0x6cf6c owns the detail open');
  assert.equal(state.view, 'keyword', 'no detail at DOWN');
  c.rop3NbKeyRelease();
  c.rop3NbHoldStep(1000);
  assert.equal(state.view, 'keyword', 'released before Proc: no detail');
  c.rop3NbKey(-5, 'key:ok');
  c.rop3NbHoldStep(1100);
  assert.equal(state.view, 'keyworddsc', 'sustained OK opens the detail in Proc');
});

test('S22-09 keyword directions still move at DOWN; a second DOWN is latched', () => {
  const { kw, c } = setupKeyword();
  assert.equal(c.rop3NbKey(-4, 'key:right'), 'move', 'pressUDLRKey @0x6b834 moves at DOWN');
  assert.equal(kw.mm.cur, 1);
  assert.equal(c.rop3NbKey(-4, 'key:right'), 'latched', 'KeyPressed @0x6b988 refuses a second key');
  assert.equal(kw.mm.cur, 1, 'no second move before KeyProc');
  c.state.nb.hold.t0 = 1000;
  c.rop3NbHoldStep(1400);
  assert.equal(kw.mm.cur, 1, 'no repeat before 500 ms');
  c.rop3NbHoldStep(1501);
  assert.equal(kw.mm.cur, 2, 'KeyProc @0x6cfb0 repeats after 500 ms');
});

test('S22-09 two Timeline RIGHT DOWNs before Proc move one character column', () => {
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf, menu: makePaperMenu(0x0d) },
      rop3CloseLeaf: () => {},
      rop3LeafLeftRight: () => {},
    },
  });
  assert.equal(c.rop3NbKey(-4, 'key:right'), 'queued', 'TimeLine_KeyPressed only latches RIGHT');
  assert.equal(tl.charMenu.cur, 0, 'no move at DOWN');
  assert.equal(c.rop3NbKey(-4, 'key:right'), 'latched', 'the pending raw key rejects the second DOWN');
  assert.equal(tl.charMenu.cur, 0);
  c.rop3NbHoldStep(1000);
  assert.equal(tl.charMenu.cur, 1, 'TimeLine_KeyProc @0x59f6c moves once');
});

test('S22-09 collection KeywordMenu CLR waits for Proc and a short press is cancelled', () => {
  const { views, c } = setupCollectionKeyword();
  assert.equal(c.rop3CollKey(-16, 'key:clr'), 'queued');
  assert.deepEqual(views, [], 'no view change at DOWN');
  assert.equal(c.rop3CollKey(-16, 'key:clr'), 'latched');
  c.rop3CollHoldStep(1000);
  assert.deepEqual(views, ['main'], 'the collection KeywordMenu KeyProc closes once');

  const second = setupCollectionKeyword();
  second.c.rop3CollKey(-16, 'key:clr');
  second.c.rop3CollKeyRelease();
  second.c.rop3CollHoldStep(1000);
  assert.deepEqual(second.views, [], 'KeywordMenu_KeyReleased @0x6b7ec cancels the short press');
});
});

// --- tests/rop3-s22-r2-10-release-clears-tap.test.js ---
await __suiteDescribe("rop3-s22-r2-10-release-clears-tap", async () => {
/**
 * S22-10 — a Timeline/Keyword release also discards another contact's queued act.
 *
 * MainFrame_PointRelease @0x6dae4 dispatches KeyReleased(50) for a vertical
 * hold. TimeLine_KeyReleased @0x53f2c clears _lMouseCTime, writes -9999 to
 * _iKeyCode and tails to stuInitActCode @0x8fe18; KeywordMenu_KeyReleased
 * @0x6b7ec does the same. That clears the ONE shared stu act slot, so a
 * second contact's DOWN stored for the next Render (MainFrame_setTouchPoint
 * @0x6e0f4) is lost. The following Render therefore leaves the row selection
 * unchanged. This is the shipped behaviour; the port reproduces it.
 */


test('S22-10 a Timeline vertical release clears the queued second contact', () => {
  const leaf = { kind: 'timeline', nb: { view: 'timeline' } };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf, menu: makePaperMenu(0x0d) },
      rop3Mini: null,
      rop3NbHold: { key: -2, t0: 1000, view: 'timeline' },
      rop3ShellPendingTap: { menu: { paper: { paperMot: 0x0d } }, leaf, gen: 0, act: 15035, lx: 17, ly: 282 },
    },
  });

  assert.equal(c.rop3DeliverTouchUp({ id: 1, x: 223, y: 277 }), true, 'PointRelease delivers to the active owner');
  assert.equal(c.state.nb.hold, null, 'the vertical hold clears');
  assert.equal(c.state.shell.shellPendingTap, null, 'stuInitActCode @0x8fe18 clears the stored act of the other contact');
});

test('S22-10 KeyReleased clears the stored act as well as the raw-key latch', () => {
  const leaf = { kind: 'keyword', nb: { view: 'keyword' } };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf, menu: makePaperMenu(0x0d) },
      rop3NbHold: { key: -2, t0: 1000, view: 'keyword' },
      rop3ShellPendingTap: { menu: { paper: { paperMot: 0x0d } }, leaf, gen: 0, act: 15035, lx: 17, ly: 282 },
    },
  });
  c.rop3NbKeyRelease();
  assert.equal(c.state.nb.hold, null, 'KeywordMenu_KeyReleased @0x6b818 clears _iKeyCode/_lMouseCTime');
  assert.equal(c.state.shell.shellPendingTap, null, 'stuInitActCode @0x8fe18 clears the stored act');
});

test('S22-10 the deferred shell tap produced by the pointer path is discarded', () => {
  const menu = makePaperMenu(0x0d);
  const leaf = { kind: 'timeline', nb: { view: 'timeline' }, touchGen: 0 };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { menu, leaf },
      rop3Mini: null,
      rop3NbHold: { key: -2, t0: 1000, view: 'timeline' },
      rop3ShellPendingTap: null,
      rop3BankAct: () => 15035,
    },
  });

  assert.equal(c.rop3DeferShellTap(17, 282), 'queued', 'the second DOWN is stored for the Render tail');
  assert.equal(c.state.shell.shellPendingTap.act, 15035, 'MainFrame_PointPress @0x6e498 stores the act');
  c.rop3DeliverTouchUp({ id: 1, x: 223, y: 277 });
  assert.equal(c.state.shell.shellPendingTap, null, 'the release clears the stored act before the Render consumes it');
});

test('S22-10 the collection KeywordMenu release clears its queued tap', () => {
  const cs = { view: 'KeywordMenu', kw: {} };
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { collection: cs },
      rop3Mini: null,
      rop3CollHold: { key: -2, t0: 1000, view: 'KeywordMenu' },
      rop3CollTapPending: { cs, lx: 20, ly: 40, view: 'KeywordMenu', page: 8 },
    },
  });
  c.rop3CollKeyRelease();
  assert.equal(c.state.shell.collHold, null);
  assert.equal(c.state.shell.collTapPending, null, 'KeywordMenu_KeyReleased @0x6b824 clears stuInitActCode');
});
});

// --- tests/rop3-s23-r2-digit5.test.js ---
await __suiteDescribe("rop3-s23-r2-digit5", async () => {
/** [P3-S23-V01] Out-of-game front surfaces receive browser digit 5 as 0x35.
 *
 *  toWipiKey (classes.dex code_item 0x3d634) maps KEYCODE_5 (12) to 0x35 and
 *  KEYCODE_ENTER (66) / KEYCODE_DPAD_CENTER (23) to -5. NetMenu_KeyPressed
 *  state 30 @0x83234 accepts -5 or 0x31 only; 0x35 falls through to the
 *  return @0x82f04, so digit 5 must not start the DSP "게임데이터관리" flow.
 *  GameFrame_KeyProc sends both -5 (@0x50f70) and 0x35 (@0x51058) to @0x511a8,
 *  so the in-room OK alias is unchanged.
 */

function dspFront() {
  let kg = false;
  const paper = createPaperMachine({ inGame: () => false });
  const front = createRoP3FrontAdapter({
    publish() {},
    session: { frontPaper: () => paper, frontKgExists: () => kg, frontExit() {} },
    now: () => 0,
  }, {});
  front.mount();
  return { front, setKg: (v) => { kg = v; }, paper };
}

function keyHarness(front, { started = false } = {}) {
  const room = [];
  const { c } = createRop3HostContext({
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: { snapshot: () => ({ error: null, wait: null, skipping: false }), funcQueue: [] } },
    hostAdapters: {
      front,
      audio: { noteGesture() {} },
      saves: { quickSavePopup: false },
      title: {},
      menu: { status: () => ({ popup: false }), handleKey() { return 'menu'; } },
    },
    cOverrides: {
      rop3GameStarted: started,
      rop3Shell: { front: {}, menu: null, leaf: null },
      rop3RoomIdleKeySync: (mapped) => { room.push(mapped); return 'room'; },
      isEditableKeyTarget: () => false,
    },
  });
  const fire = (key) => {
    c.canvas.dataset.rop3SoftkeyTap = '';
    c.canvas.dataset.rop3HostError = '';
    const event = { key, target: {}, preventDefault() { event.prevented = true; }, stopPropagation() {} };
    c.handleRoP3Keydown(event);
    return {
      tap: c.canvas.dataset.rop3SoftkeyTap,
      error: c.canvas.dataset.rop3HostError,
      prevented: event.prevented === true,
    };
  };
  return { fire, room };
}

function enterDsp(front, kgSetter, kg) {
  kgSetter(kg);
  front.enterNet({ conn: 7, init: 1, state: 0x1e });
  assert.equal(front.status().netState, 30);
}

test('front digit 5 is native 0x35 and does not activate NetMenu state 30', () => {
  const { front, setKg } = dspFront();
  const { fire } = keyHarness(front);
  enterDsp(front, setKg, false);
  const digit = fire('5');
  assert.equal(digit.error, '');
  assert.equal(digit.tap, 'key:OK:front:ignore');
  assert.equal(front.status().netState, 30, 'KEYCODE_5 must not take the @0x83234 OK arm');
  enterDsp(front, setKg, true);
  const digitKg = fire('5');
  assert.equal(digitKg.tap, 'key:OK:front:ignore');
  assert.equal(front.status().netState, 30, '0x35 stays ignored when KG data exists; it must not enter state 31');
});

test('front Enter and Space stay -5 on NetMenu state 30', () => {
  const { front, setKg } = dspFront();
  const { fire } = keyHarness(front);
  enterDsp(front, setKg, false);
  const enter = fire('Enter');
  assert.equal(enter.error, '');
  assert.equal(enter.tap, 'key:OK:front:state');
  assert.equal(front.status().netState, 32, 'Enter is KEYCODE_ENTER -> -5, KG absent -> state 32');
  enterDsp(front, setKg, false);
  const space = fire(' ');
  assert.equal(space.tap, 'key:OK:front:state');
  assert.equal(front.status().netState, 32, 'Space stays the DPAD_CENTER / -5 alias');
  enterDsp(front, setKg, true);
  fire('Enter');
  assert.equal(front.status().netState, 31, 'Enter with KG data still takes the -5 arm to state 31');
});

test('front digit 5 still confirms CashMain, and directions stay the numpad aliases', () => {
  const { front } = dspFront();
  front.open('cash', 1);
  const { fire } = keyHarness(front);
  const up = fire('ArrowUp');
  assert.equal(up.error, '');
  assert.equal(up.tap, 'key:up:front:move');
  assert.equal(front.status().surface, 'cash');
  const digit = fire('5');
  assert.equal(digit.tap, 'key:OK:front:net');
  assert.equal(front.status().surface, 'net');
  assert.equal(front.status().netState, 9, 'CashMain_KeyPressed @0x70260 accepts 0x35 as OK');
});

test('in-room digit 5 stays the OK alias and does not reach the front adapter', () => {
  const { front, setKg } = dspFront();
  enterDsp(front, setKg, false);
  const { fire, room } = keyHarness(front, { started: true });
  const digit = fire('5');
  assert.equal(digit.error, '');
  assert.equal(digit.tap, 'key:OK:room');
  assert.deepEqual(room, ['OK']);
  assert.equal(front.status().netState, 30, 'GameFrame_KeyProc keeps digit 5 on the OK arm @0x511a8');
});
});

// --- tests/rop3-s23-r2-purchase-paint.test.js ---
await __suiteDescribe("rop3-s23-r2-purchase-paint", async () => {
/** [P3-S23-01] A late i/MGR_I load must not paint a retired purchase popup.
 *
 *  CashMain_OnMsgOpen @0x6fbe4 calls CollMain_loadRes @0x8dc98 at @0x6fbfc
 *  (Gbm_CreateGbmData i/MGR_I @0x8dcb4) BEFORE MainFrame_ElementAt @0x6fc8c.
 *  NetMenu_Render states 12-14 @0x81df4 then draw child 0xa6 synchronously,
 *  so a key cannot land between the load and the paint. The browser load is
 *  the only window: paintFrontFrame re-checks the live owner after that await
 *  and writes nothing when the owner has changed.
 */

function purchaseDescribe(env) {
  const calls = describeRoP3NetMenuCalls(
    createNetMenu({ state: 12, connType: 2 }),
    {
      records: [], rankCount: 0, rankFlag: 0, cashSel: 1, isTouchPhone: 1,
      year: 0, month: 0, textOf: () => '',
    },
    { cm: nbCmEffState(), connRect: 0 },
    { paperMot: 0x11, maxFrame: () => 3, lcd: env.lcd, gui16: env.gui16 ?? [120, 30], frameNo: 0 },
  );
  const icon = calls.find((c) => c[0] === 'Item_drawItemIcon');
  assert.equal(icon?.[3], 0xa6, 'state 12 cashSel 1 draws CollMain popup item 0xa6 (NetMenu_Render @0x81df4)');
  return calls;
}

test('paintFrontFrame drops a state-12 popup whose owner changed during the i/MGR_I load', async () => {
  const { boot, renderer } = await bootPack3();
  const realLoad = renderer.loadImage.bind(renderer);
  let phase = 'art';
  let held = 0;
  let releaseHold = null;
  renderer.loadImage = (src, format) => {
    if (phase !== 'icon') return realLoad(src, format);
    held += 1;
    phase = 'art';
    return new Promise((resolve) => {
      releaseHold = () => resolve(realLoad(src, format));
    });
  };
  let token = 1;
  let consumed = 0;
  const describe = (env) => {
    const calls = purchaseDescribe(env);
    phase = 'icon';
    calls.consume = () => { consumed += 1; };
    return calls;
  };

  renderer.ops.length = 0;
  const pending = boot.paintFrontFrame({ describe, mode: 'calls', text: () => '', ownerToken: () => token });
  for (let i = 0; i < 30 && held === 0; i += 1) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(held, 1, 'the first i/MGR_I child 0xa6 load must yield before the paint');
  token = 2;
  releaseHold();
  const stale = await pending;
  assert.equal(stale.retired, true);
  assert.equal(stale.dropped, true);
  assert.equal(consumed, 0, 'a retired frame must not consume the touch tail');
  assert.equal(renderer.ops.length, 0, 'a completed purchase must not be painted after the owner left');

  renderer.ops.length = 0;
  const live = await boot.paintFrontFrame({ describe, mode: 'calls', text: () => '', ownerToken: () => token });
  assert.equal(live.retired, undefined);
  assert.equal(live.dropped, undefined);
  assert.equal(consumed, 1);
  assert.ok(renderer.ops.length > 0, 'the same popup still paints while the owner is current');
});

test('an ignored key during the state-12 i/MGR_I load keeps the live popup frame', async () => {
  const { boot, renderer } = await bootPack3();
  const front = createRoP3FrontAdapter({
    publish() {},
    session: { frontPaper: () => boot.frontPaper(), frontExit() {}, frontMainSel: () => 4 },
    now: () => 0,
  }, {});
  front.mount();
  front.open('cash', 1);
  front.handleKey(-2); // CashMain_KeyPressed @0x7025c: row 0 -> row 1, the profile key
  assert.equal(front.status().surface, 'cash');
  front.enterNet({ conn: 2, init: 1, state: 12 });
  assert.equal(front.status().netState, 12);
  assert.equal(front.status().menuSel, 1);
  const token = front.frameToken();
  const plan = front.frame();
  assert.equal(plan.mode, 'calls');

  const realLoad = renderer.loadImage.bind(renderer);
  let phase = 'art';
  let held = 0;
  let releaseHold = null;
  renderer.loadImage = (src, format) => {
    if (phase !== 'icon') return realLoad(src, format);
    held += 1;
    phase = 'art';
    return new Promise((resolve) => { releaseHold = () => resolve(realLoad(src, format)); });
  };
  let consumed = 0;
  const describe = (env) => {
    const calls = plan.describe(env);
    const tail = calls.consume;
    calls.consume = () => { consumed += 1; tail(); };
    phase = 'icon';
    return calls;
  };

  renderer.ops.length = 0;
  const pending = boot.paintFrontFrame({ describe, mode: plan.mode, text: () => '', ownerToken: () => front.frameToken() });
  for (let i = 0; i < 30 && held === 0; i += 1) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(held, 1, 'the state-12 popup must await the shipped i/MGR_I child load');

  const ignored = front.handleKey(-1); // NetMenu_KeyPressed state 12 @0x83150: ArrowUp -> return @0x82f04
  assert.equal(ignored, 'ignore');
  assert.equal(front.status().surface, 'net');
  assert.equal(front.status().netState, 12);
  const tokenAfter = front.frameToken();

  releaseHold();
  const frame = await pending;
  assert.equal(frame.dropped, undefined, 'an ignored key must not drop the unchanged state-12 frame');
  assert.equal(frame.retired, undefined);
  assert.equal(consumed, 1, 'the unchanged frame still consumes its own touch tail');
  assert.ok(renderer.ops.length > 0, 'the unchanged state-12 popup paints');
  assert.equal(tokenAfter, token, 'an ignored key leaves the in-flight frame token unchanged');
});

test('front frameToken retires a changed frame, ignores a no-op key, and rop3FrontSlice reads it', async () => {
  const paper = createPaperMachine({ inGame: () => false });
  const front = createRoP3FrontAdapter({
    publish() {},
    session: { frontPaper: () => paper, frontExit() {} },
    now: () => 0,
  }, {});
  front.mount();
  front.enterNet({ conn: 2, init: 0, state: 12 });
  assert.equal(front.status().netState, 12);
  const beforeLeave = front.frameToken();
  assert.equal(typeof beforeLeave, 'number');
  // State 12 @0x83150: OK (and 0x35) with cashSel <= 2 returns to CashMain.
  front.handleKey(-5);
  assert.equal(front.status().surface, 'cash');
  assert.notEqual(front.frameToken(), beforeLeave);

  front.enterNet({ conn: 7, init: 1, state: 0x1e });
  const beforeIgnore = front.frameToken();
  front.handleKey(0x35); // NetMenu_KeyPressed state 30 @0x83234 ignores 0x35
  assert.equal(front.status().netState, 30);
  assert.equal(front.frameToken(), beforeIgnore, 'an ignored key must not retire the in-flight call list');
  front.handleKey(-5); // state 30 OK: GameData_isExistKGData absent -> changeNetState(0,32) @0x8332c
  assert.equal(front.status().netState, 32);
  assert.notEqual(front.frameToken(), beforeIgnore, 'a state-changing key retires the in-flight call list');

  const shellFront = { from: null };
  let read = null;
  const { c } = createRop3HostContext({
    rop3: {
      session: { game: {} },
      paintFrontFrame: async (opts) => {
        read = opts.ownerToken;
        return { dropped: true };
      },
    },
    hostAdapters: { front, title: { status: () => ({ menuSel: 0 }) } },
    cOverrides: {
      rop3Shell: { front: shellFront },
      rop3FrontPending: null,
      rop3NotebookTextOf: () => '',
      rop3Catalogs: {},
    },
  });
  await c.rop3FrontSlice();
  assert.equal(typeof read, 'function', 'rop3FrontSlice passes the production ownerToken');
  const live = read();
  assert.equal(live, front.frameToken());
  c.rop3Shell.front = { other: true };
  assert.equal(read(), null, 'a replaced shell owner is not the frame that built the calls');
  c.rop3Shell.front = shellFront;
  assert.equal(read(), live);
  front.handleKey(-16); // state 30 CLR @0x83248 -> NetMenu_dspClear, surface leaves
  assert.notEqual(read(), live);
});
});

// --- tests/rop3-g02-keyword-short-release.test.js ---
await __suiteDescribe("rop3-g02-keyword-short-release", async () => {
/** P3-G02 — a short KeywordMenu OK/CLR/1/3 survives the physical release.
 *
 *  Native re-derivation (guest3.arm32):
 *   - KeywordMenu_KeyPressed @0x6b958 stores every admitted code in the shared
 *     _iKeyCode slot and returns; KeywordMenu_KeyProc @0x6cdfc consumes it on
 *     the next element frame (cancel 0x6cff0, OK 0x6cf6c, tab 0x6d028).
 *   - KeywordMenu_KeyReleased @0x6b7ec-@0x6b824 resets the slot before that
 *     frame, so a <50 ms OK/CLR/1/3 tap is lost in strict-original.
 *   - ROP3-B28 already gives TimeLine a deferred one-shot path. The keyword
 *     route reuses the same latch shape ({ key, t0, deferred }) and executes
 *     the deferred action exactly once when the release arrives first.
 *
 *  These tests drive the real installed rop3NbKey/rop3NbHoldStep/
 *  rop3NbKeyRelease and rop3CollKey/rop3CollHoldStep/rop3CollKeyRelease with
 *  the real notebook reducers and explicit patched / strict policies.
 */

const PATCHED = createRoP3PatchPolicy('patched');
const STRICT = STRICT_ROP3_PATCH_POLICY;

function inGameKeyword(policy) {
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw }, paper: { paperMot: 0x0d } };
  const calls = { close: [], tabs: [], timeline: 0, dsc: 0 };
  let view = leaf.nb.view;
  Object.defineProperty(leaf.nb, 'view', {
    configurable: true,
    enumerable: true,
    get: () => view,
    set: (value) => { if (value === 'keyworddsc') calls.dsc += 1; view = value; },
  });
  const { c } = createRop3HostContext({
    patchPolicy: policy,
    rop3WallNow: () => 1000,
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf, menu: makePaperMenu(13) },
      releaseTimelineDeferredHold: () => { calls.timeline += 1; },
      rop3CloseLeaf: (via) => { calls.close.push(via); leaf.closed = true; return 'closed'; },
      rop3LeafLeftRight: (left) => { calls.tabs.push(left); return 'tab'; },
    },
  });
  return { kw, leaf, calls, c };
}

function collectionKeyword(policy) {
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const cs = { view: 'KeywordMenu', kw, coll: makeCollBag() };
  const calls = { main: 0, dsc: 0 };
  let view = cs.view;
  Object.defineProperty(cs, 'view', {
    configurable: true,
    enumerable: true,
    get: () => view,
    set: (value) => {
      if (value === 'main') calls.main += 1;
      if (value === 'keyworddsc') calls.dsc += 1;
      view = value;
    },
  });
  const { c } = createRop3HostContext({
    patchPolicy: policy,
    rop3WallNow: () => 1000,
    rop3: { session: { game: {} }, startPaperMot: () => 0x11 },
    cOverrides: {
      rop3Shell: { collection: cs },
      rop3CollTapPending: null,
    },
  });
  return { kw, cs, calls, c };
}

test('P3-G02 patched in-game: short OK/CLR/1/3 release dispatches each action once', () => {
  const ok = inGameKeyword(PATCHED);
  assert.equal(ok.c.rop3NbKey(-5, 'key'), 'queued');
  assert.equal(ok.c.state.nb.hold.deferred, 'deferred-dsc', 'ROP3-B28 defers the OK one-shot');
  ok.c.rop3NbKeyRelease();
  assert.equal(ok.calls.dsc, 1, 'release executes KeywordMenu_KeyProc OK @0x6cf6c once');
  assert.equal(ok.calls.timeline, 0, 'keyword release never enters the TimeLine dispatcher');
  ok.c.rop3NbHoldStep(1100);
  assert.equal(ok.calls.dsc, 1, 'the consumed one-shot does not run again');

  const clr = inGameKeyword(PATCHED);
  assert.equal(clr.c.rop3NbKey(-16, 'key'), 'queued');
  clr.c.rop3NbKeyRelease();
  assert.deepEqual(clr.calls.close, ['key:-16'], 'short CLR closes through DetailMenu_Close once');
  clr.c.rop3NbHoldStep(1100);
  assert.deepEqual(clr.calls.close, ['key:-16'], 'menu exit is not repeated by KeyProc');

  const left = inGameKeyword(PATCHED);
  assert.equal(left.c.rop3NbKey(0x31, 'key'), 'queued');
  left.c.rop3NbKeyRelease();
  assert.deepEqual(left.calls.tabs, [true], 'short 1 reaches GameMenu_LeftRight(left) once');

  const right = inGameKeyword(PATCHED);
  assert.equal(right.c.rop3NbKey(0x33, 'key'), 'queued');
  right.c.rop3NbKeyRelease();
  assert.deepEqual(right.calls.tabs, [false], 'short 3 reaches GameMenu_LeftRight(right) once');
});

test('P3-G02 patched in-game: a long-held OK dispatches on KeyProc and the release does not repeat it', () => {
  const h = inGameKeyword(PATCHED);
  assert.equal(h.c.rop3NbKey(-5, 'key'), 'queued');
  h.c.rop3NbHoldStep(1100);
  assert.equal(h.calls.dsc, 1, 'unreleased OK answers on the next KeyProc frame');
  assert.equal(h.c.state.nb.hold, null, 'the one-shot latch clears after dispatch');
  h.c.rop3NbKeyRelease();
  assert.equal(h.calls.dsc, 1, 'the later key release is a no-op');
});

test('P3-G02 strict-original in-game: the native KeyReleased still discards the queued OK', () => {
  const h = inGameKeyword(STRICT);
  assert.equal(h.c.rop3NbKey(-5, 'key'), 'queued');
  assert.equal(h.c.state.nb.hold.action, 'dsc', 'strict keeps the native { key, t0, action } latch');
  h.c.rop3NbKeyRelease();
  assert.equal(h.calls.dsc, 0, 'strict-original reproduces the native short-press loss');
  h.c.rop3NbHoldStep(1100);
  assert.equal(h.calls.dsc, 0, 'no deferred action survives the release');
});

test('P3-G02 patched in-game: direction repeat and release matching are unchanged', () => {
  const h = inGameKeyword(PATCHED);
  assert.equal(h.c.rop3NbKey(-4, 'key:right'), 'move');
  const afterPress = h.kw.mm.cur;
  h.c.rop3NbHoldStep(1400);
  assert.equal(h.kw.mm.cur, afterPress, 'no repeat before the shared 500 ms stamp');
  h.c.rop3NbHoldStep(1501);
  assert.equal(h.kw.mm.cur, afterPress + 1, 'held RIGHT repeats after 500 ms');
  h.c.rop3NbKeyRelease();
  assert.equal(h.c.state.nb.hold, null, 'physical keyup clears the direction latch');
  h.c.rop3NbHoldStep(1600);
  assert.equal(h.kw.mm.cur, afterPress + 1, 'no repeat after the release');
});

test('P3-G02 patched collection: short OK/CLR release dispatches once', () => {
  const ok = collectionKeyword(PATCHED);
  assert.equal(ok.c.rop3CollKey(-5, 'key'), 'queued');
  assert.equal(ok.c.state.shell.collHold.deferred, 'deferred-dsc');
  ok.c.rop3CollKeyRelease();
  assert.equal(ok.calls.dsc, 1, 'collection release opens KeywordDscMenu once');
  assert.equal(ok.cs.view, 'keyworddsc');
  ok.c.rop3CollHoldStep(1100);
  assert.equal(ok.calls.dsc, 1, 'the consumed collection one-shot does not run again');

  const clr = collectionKeyword(PATCHED);
  assert.equal(clr.c.rop3CollKey(-16, 'key'), 'queued');
  clr.c.rop3CollKeyRelease();
  assert.equal(clr.calls.main, 1, 'collection CLR returns to the hub once');
  assert.equal(clr.cs.view, 'main');
});

test('P3-G02 patched collection: a long-held OK dispatches on the hold frame once', () => {
  const h = collectionKeyword(PATCHED);
  assert.equal(h.c.rop3CollKey(-5, 'key'), 'queued');
  h.c.rop3CollHoldStep(1100);
  assert.equal(h.calls.dsc, 1);
  assert.equal(h.c.state.shell.collHold, null);
  h.c.rop3CollKeyRelease();
  assert.equal(h.calls.dsc, 1, 'the later release is a no-op');
});

test('P3-G02 strict-original collection: release discards the queued OK', () => {
  const h = collectionKeyword(STRICT);
  assert.equal(h.c.rop3CollKey(-5, 'key'), 'queued');
  assert.equal(h.c.state.shell.collHold.pending, true, 'strict keeps the native pending latch');
  h.c.rop3CollKeyRelease();
  assert.equal(h.calls.dsc, 0);
  h.c.rop3CollHoldStep(1100);
  assert.equal(h.calls.dsc, 0, 'the native latch is gone before the next Proc');
});

test('P3-G02 patched collection: out-of-game 1/3 stays a no-op latch', () => {
  const h = collectionKeyword(PATCHED);
  assert.equal(h.c.rop3CollKey(0x33, 'key'), 'queued');
  assert.equal(h.c.state.shell.collHold.deferred, 'deferred-none');
  h.c.rop3CollKeyRelease();
  assert.equal(h.calls.main, 0);
  assert.equal(h.calls.dsc, 0);
  assert.equal(h.cs.view, 'KeywordMenu', 'out-of-game tab keys never leave the keyword list');
});

test('P3-G02: a TimeLine release still routes to the TimeLine deferred dispatcher', () => {
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl: {} } };
  let released = null;
  const { c } = createRop3HostContext({
    rop3: { session: { game: {} } },
    cOverrides: {
      rop3Shell: { leaf },
      rop3NbHold: { key: 0x33, t0: 1000, view: 'timeline', tlDeferred: 'deferred-tab' },
      releaseTimelineDeferredHold: (nb, l, hold) => { released = hold?.key; return 'tab'; },
      rop3CloseLeaf: () => {},
      rop3LeafLeftRight: () => {},
    },
  });
  c.rop3NbKeyRelease();
  assert.equal(released, 0x33, 'the timeline dispatcher owns the timeline latch');
  assert.equal(c.state.nb.hold, null);
});
});
