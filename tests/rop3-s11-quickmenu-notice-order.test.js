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
 *  then the action label. The test drives the real host slice (src/app.js
 *  rop3QuickMenuSlice) with the real boot paintQuickMenu/paintAcquisition over a
 *  software framebuffer and asserts both popup and label pixels and the entire
 *  painter order.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { fnSource } from './helpers/host-input-source.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
    session: { wait: 'popup', popup, mainFrameProcess: () => 0 },
    paintQuickMenu: (args) => { paintArgs = args; return boot.paintQuickMenu(args); },
    paintAcquisition: (...args) => { externalPopup.push(args); return boot.paintAcquisition(...args); },
  };
  const context = vm.createContext({
    canvas: { dataset: {} }, rop3Shell: shell, rop3, rop3QmBusy: false, rop3SelectFrameNo: 0,
    rop3Content: { textBanks: { 't/T_GM': { entries: ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', '획득'] } } },
    rop3QmExec: () => 'exec', rop3ShellText: () => 'A',
    rop3ShellCatalog: (fn, id) => fn(id),
    getRoP3ItemName: (id) => `Item ${id}`, getRoP3ItemDsc: () => 'D', getCharName: () => 'C', getCharJob: () => 'J',
    getKeywordSubect: () => 'K', getProfileSubect: () => 'P',
  });
  vm.runInContext(fnSource('rop3QuickMenuSlice'), context);
  context.rop3QuickMenuSlice();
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
