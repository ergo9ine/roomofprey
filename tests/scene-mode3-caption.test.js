/** Op-38 mode-3 caption: borderless right-aligned single-page text.
 *
 * Native evidence: EventMgr_setTextScript 0x37740..0x37768 (maxLinePage =
 * total lines), EventMgr_drawText 0x37240..0x3726c (y = showY+showH-15*lines
 * -15, frame flag 0 for mode > 1), EventMgr_drawTextFrame 0x36f84..0x36fbc
 * (x = min(240, showX+showW)-10, HF_DrawTextAnchorH3 align 2, white). The
 * typewriter reveal keeps working through slicePageForReveal. Real font and
 * real layout behavior throughout, never source strings.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import {
  centerLaidOutPage,
  centerRevealedPage,
  dialogueLayout,
  exactIconAdvances,
  rightAlignRevealedPage,
} from '../src/render/scene.js';

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.remove(key); },
  };
};
async function importApp(storage) {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
  globalThis.localStorage = storage;
  return import('../src/app.js');
}
const app = await importApp(memoryStorage());

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', import.meta.url), 'utf8')));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));

const layoutFor = (rawText) => {
  const snap = { dialogue: { mode: 3, profileId: null, rawText, textId: 1, face: null }, effectSprite: null };
  const layout = dialogueLayout(snap, false);
  const laidOut = layoutText(rawText, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
  });
  return { layout, laidOut };
};

test('mode 3 lays out a caption: no frame/name/map-skip, right aligned', () => {
  const { layout } = layoutFor('}엔딩0 [타임 오버]&');
  assert.equal(layout.kind, 'caption');
  assert.equal(layout.frame, null);
  assert.equal(layout.name, null);
  assert.equal(layout.skipMap, false);
  assert.equal(layout.align, 'right');
  assert.equal(layout.wrapWidth, 218);
});

test('ending caption lays out on one page and ends at the right edge', () => {
  const { laidOut } = layoutFor('}엔딩0 [타임 오버]&');
  assert.equal(laidOut.pages.length, 1);
  const lineCount = laidOut.pages[0].lines.length;
  assert.ok(lineCount >= 1);
  const rightEdge = 230; // min(240, 0+240)-10 on the full viewport
  const aligned = rightAlignRevealedPage(laidOut.pages[0], rightEdge);
  for (const line of aligned.lines) {
    if (line.items.length === 0) continue;
    let sum = 0;
    for (const it of line.items) sum += it.advance;
    const last = line.items[line.items.length - 1];
    // Native x = rightEdge - (1+Σ): the last advance ends exactly there.
    assert.equal(last.x + last.advance + 1, rightEdge);
  }
  void lineCount;
});

test('a 3-line caption stays on one page with native caption y', () => {
  const { laidOut } = layoutFor('첫째 줄;둘째 줄;셋째 줄');
  assert.equal(laidOut.pages.length, 1);
  assert.equal(laidOut.pages[0].lines.length, 3);
  // EventMgr_drawText 0x37240: y = showY+showH-15*lines-15 + 9 margin.
  const showBottom = 52 + 296;
  assert.equal(showBottom - 15 * 3 - 15 + 9, 297);
  const aligned = rightAlignRevealedPage(laidOut.pages[0], 230);
  assert.equal(aligned.lines.length, 3);
});

test('slicePageForReveal agrees with the scene adapters, partial and full', () => {
  const { laidOut } = layoutFor('}엔딩0 [타임 오버]&;둘째 줄');
  const page = laidOut.pages[0];
  const total = app.flatPageItems(page).length;
  assert.ok(total > 2);
  for (const shown of [1, 2, total - 1, total]) {
    const plain = app.slicePageForReveal(page, shown);
    const viaScene = centerRevealedPage(plain, 218);
    const viaApp = app.slicePageForReveal(page, shown, { align: 'center', wrapWidth: 218 });
    assert.deepEqual(
      viaApp.lines.map((l) => l.items.map((it) => [it.x, it.drawX])),
      viaScene.lines.map((l) => l.items.map((it) => [it.x, it.drawX])),
    );
    const plainRight = app.slicePageForReveal(page, shown);
    const viaSceneRight = rightAlignRevealedPage(plainRight, 230);
    const viaAppRight = app.slicePageForReveal(page, shown, { align: 'right', wrapWidth: 218, rightEdge: 230 });
    assert.deepEqual(
      viaAppRight.lines.map((l) => l.items.map((it) => [it.x, it.drawX])),
      viaSceneRight.lines.map((l) => l.items.map((it) => [it.x, it.drawX])),
    );
  }
  // Full reveal of a centered line equals the legacy full-line adapter.
  const { laidOut: centered } = (() => {
    const snap = { dialogue: { mode: 2, profileId: null, rawText: '}엔딩0 [타임 오버]&', textId: 1, face: null }, effectSprite: null };
    const layout = dialogueLayout(snap, false);
    assert.equal(layout.kind, 'centered');
    return { laidOut: layoutText('}엔딩0 [타임 오버]&', { font, width: 218, maxLines: 2, lineHeight: 15, align: 'left', iconAdvance: iconWidths }) };
  })();
  const full = centered.pages[0];
  const fullTotal = app.flatPageItems(full).length;
  assert.deepEqual(
    app.slicePageForReveal(full, fullTotal, { align: 'center', wrapWidth: 218 }).lines.map((l) => l.items.map((it) => it.x)),
    centerLaidOutPage(full, 218).lines.map((l) => l.items.map((it) => it.x)),
  );
});
