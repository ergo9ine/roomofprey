/** Approved ROP1-B299 (S09-01): right-aligned width is bounded to the string.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_GetLineWidth 0x47490 passes r1=1000 (0x474b0/0x474cc mov r1,#0x3e8)
 *   to both HF_GetByteLenPrintable 0x4732c calls (0x474bc/0x474d8).
 * - HF_GetByteLenPrintable 0x4732c loop 0x47354..0x473bc ends only on
 *   index>=end or line count; its ASCII arm 0x4738c..0x47408 has no NUL
 *   test (HF_IsEscape 0x47084 table at 0x6e4fc is 26 7c 7b 7d 24 5c plus
 *   ';' at 0x47088), so the scan runs past the NUL into the following
 *   strings / heap bytes.
 * - HF_GetWidth2 0x470d8 stops at ';' or NUL (0x47120..0x47128), so the
 *   returned width is the real text width (102/124/124 for the three
 *   ending captions) and the anchor is unaffected: nothing visible differs.
 * - EventMgr_setEvent 0x398c0 allocates exactly sum(len)+2*count
 *   (0x399a4 add r4,sl,r2,lsl#1; 0x399ac MC_knlCalloc; 0x399bc copy), so
 *   for the last string of a map (map 107 text 23, map 102 text 119,
 *   map 110 text 37) the scan leaves the text block.
 * - HF_DrawTextAnchorH3 0x47b1c align-2 arm (0x47b74 cmp r2,#2 .. 0x47b90
 *   bl HF_GetLineWidth) is the caption caller; NewGameSub_Render 0x598d0
 *   (0x59b70 mov ip,#2 -> HF_DrawTextAnchorH2 0x48570 align-2 0x485d4..
 *   0x485e4) is the 불러오기 play-time caller.
 *
 * The port (src/app.js slicePageForReveal nativeFullLineRight) sums only
 * the parsed line's own advances, i.e. the approved correction. This test
 * pins that bounded width on the shipped ending captions through the
 * production layout + reveal path. It passes at the base (no behaviour
 * change) by design.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import { dialogueLayout, exactIconAdvances } from '../src/render/scene.js';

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
const mapsDoc = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', import.meta.url), 'utf8')));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));

const CAPTIONS = [
  [107, 23, 102],
  [102, 119, 124],
  [110, 37, 124],
];

for (const [mapId, textId, nativeWidth] of CAPTIONS) {
  test(`ROP1-B299 map ${mapId} text ${textId}: bounded width ${nativeWidth} and right anchor 230`, () => {
    const map = mapsDoc.maps.find((m) => m.id === mapId);
    assert.ok(map, `map ${mapId} exists`);
    const entry = map.strings.entries.find((e) => e.id === textId);
    assert.ok(entry, `map ${mapId} text ${textId} exists`);
    const text = entry.text;
    const snap = { dialogue: { mode: 3, profileId: null, rawText: text, textId, face: null }, effectSprite: null };
    const layout = dialogueLayout(snap, false);
    assert.equal(layout.kind, 'caption');
    const laid = layoutText(text, {
      font, width: layout.wrapWidth, maxLines: layout.maxLines,
      lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
      packId: 1, mapId, textId, mode: 3,
    });
    assert.equal(laid.pages.length, 1);
    const page = laid.pages[0];
    assert.equal(page.lines.length, 1);
    const line = page.lines[0];
    // Native width = sum of advances + 1 (HF_GetWidth2 accumulates from 1;
    // slicePageForReveal shifts by rightEdge - (sum + 1)). The width must
    // stay this visible width whatever bytes follow the string in the
    // native heap: the port has no such bytes, only line.items.
    let sum = 0;
    for (const it of line.items) sum += it.advance;
    assert.equal(line.width, sum);
    assert.equal(sum + 1, nativeWidth);
    const total = line.items.length;
    const sliced = app.slicePageForReveal(page, total, {
      align: 'right', rightEdge: 230, nativeFullLineRight: true,
    });
    const sLine = sliced.lines[0];
    const last = sLine.items[sLine.items.length - 1];
    assert.equal(last.x + last.advance + 1, 230);
    // The caption really is the last string of its map bank for all three
    // controls, i.e. the native scan leaves the allocation here.
    const ids = map.strings.entries.map((e) => e.id);
    assert.equal(textId, Math.max(...ids));
  });
}

test('ROP1-B299 width uses only the line items, not a 1000-byte scan', () => {
  // A longer-looking following string must not affect this caption's width:
  // laying out the caption alone determines it. Compare the measured width
  // against a hand sum over the laid items (the port's rule).
  const map = mapsDoc.maps.find((m) => m.id === 107);
  const text = map.strings.entries.find((e) => e.id === 23).text;
  const laid = layoutText(text, {
    font, width: 218, maxLines: 64, lineHeight: 15, align: 'left',
    iconAdvance: iconWidths, packId: 1, mapId: 107, textId: 23, mode: 3,
  });
  const line = laid.pages[0].lines[0];
  const handSum = line.items.reduce((n, it) => n + it.advance, 0);
  assert.equal(line.width, handSum);
  assert.equal(handSum + 1, 102);
  // Even a partial reveal with the full-line anchor keeps the same shift:
  // the anchor never depends on bytes after the caption.
  const oneShown = app.slicePageForReveal(laid.pages[0], 1, {
    align: 'right', rightEdge: 230, nativeFullLineRight: true,
  });
  const full = app.slicePageForReveal(laid.pages[0], line.items.length, {
    align: 'right', rightEdge: 230, nativeFullLineRight: true,
  });
  assert.equal(oneShown.lines[0].items[0].x, full.lines[0].items[0].x);
});
