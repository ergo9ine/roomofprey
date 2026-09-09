import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { arrowLines } from '../src/ui/native-secondary-menu.js';
import { buildKeywordOverviewOps, overviewCommitValid, paintOverviewPreview } from '../src/render/native-menu-overview.js';
import { paintNativeAlphaRect } from '../src/render/native-alpha.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { nativeAlpha565 } from '../tools/rop-audit/rop1-alpha-cpu-audit.mjs';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
function body(name) {
  const node = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
  assert.ok(node, name);
  return source.slice(...node.range);
}

// Saved native tab2-render: clock100220/MainFrame4, RGB56525388 at every
// arrow pixel. The old Canvas stroke differs at 24 endpoints/point pixels.
// Literal spans below are independent of arrowLines' implementation.
const nativeRows = [
  [119, [[87, 89], [157, 159]]],
  [120, [[85, 89], [157, 161]]],
  [121, [[83, 89], [157, 163]]],
  [122, [[85, 89], [157, 161]]],
  [123, [[87, 89], [157, 159]]],
];
const covered = new Set(nativeRows.flatMap(([y, spans]) =>
  spans.flatMap(([x0, x1]) => Array.from({ length: x1 - x0 + 1 }, (_, i) => y * 240 + x0 + i))));
assert.equal(covered.size, 46);

test('actual notebook commit opts into native arrow pixels only for Pack1 character and keyword overviews', () => {
  const env = createSoftwareCanvas(process.cwd());
  try {
    for (const pack of [1, 2, 3, 4, 5, 6]) for (const tab of [0, 1, 2, 3, 4]) {
      const canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgb(230,230,230)'; ctx.fillRect(0, 0, 240, 400);
      const live = { open: true, epoch: 7, rev: 4, tab }, calls = [];
      const c = {
        GAME_PACK: { id: pack }, renderer: { ctx, present() {} }, gate: { isCurrent: t => t === 8 },
        nativeTitleReturnOwnsInput: () => false,
        nativeMenu: { snapshot: () => live }, menuAcquireGen: 3, menuAcquireQueue: [],
        pendingItemMenuPoint: null, pendingCharSelPoint: null,
        secondary: null, menuPaintIdentity: { epoch: 7, rev: 3, seq: 1 },
        paintNativeMenu() {}, overviewCommitValid, paintOverviewPreview, stampMenuPaintIdentity() {},
        notify(error) { throw Error(error); },
      };
      vm.createContext(c);
      vm.runInContext(body('secondaryCanvasAdapter') + '\n' + body('commitMenuComposition')
        + '\n' + body('commitSecondaryRenderPoint') + '\n' + body('itemMenuRenderPoint')
        + '\n' + body('charSelRenderPoint') + '\n' + body('charSelOwnsPoint'), c);
      const realAdapter = c.secondaryCanvasAdapter;
      c.secondaryCanvasAdapter = (groups, options) => {
        calls.push(options); return realAdapter(groups, options);
      };
      const prepared = { ...live, acquireGen: 3, acquireHead: null, secondary: null,
        overview: { groups: {}, preview: { kind: 'keyword-overview', ops: [
          { op: 'lines', segments: arrowLines(3, 83, 121), color: { r: 100, g: 100, b: 100 } },
          { op: 'lines', segments: arrowLines(4, 161, 121), color: { r: 100, g: 100, b: 100 } },
        ] } } };
      assert.equal(c.commitMenuComposition(prepared, 8), 'painted');
      const native = pack === 1 && (tab === 1 || tab === 2);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].nativeInclusiveLines, native);
      const pixels = ctx.getImageData(0, 0, 240, 400).data;
      let different = 0;
      for (let i = 0; i < 96000; i++) {
        const word = ((pixels[4 * i] >> 3) << 11) | ((pixels[4 * i + 1] >> 2) << 5) | (pixels[4 * i + 2] >> 3);
        const expected = covered.has(i) ? 25388 : 59196; // grey100 / grey230
        if (word !== expected) different++;
        assert.equal(pixels[4 * i + 3], 255);
      }
      assert.equal(different, native ? 0 : 24, `pack${pack}/tab${tab}: preserve other paths' Canvas raster`);
      assert.equal(c.menuPaintIdentity.seq, 2);
      live.rev++;
      assert.equal(c.commitMenuComposition(prepared, 8), 'stale');
      assert.equal(calls.length, 1, 'stale owner cannot paint or issue a new receipt');
      assert.equal(c.menuPaintIdentity.seq, 2);
    }
  } finally { env.restore(); }
});

test('keyword footer emission is the native black 150/255 description frame', () => {
  const states = Array.from({ length: 80 }, () => 0);
  const catalogs = { rtgm: { entries: Array.from({ length: 26 }, (_, id) => ({ id, text: `rtgm${id}` })) } };
  const preview = buildKeywordOverviewOps({ keywordStates: states, catalogs, enabledIds: [] });
  const fills = preview.ops.filter((op) => op.op === 'fill' && op.color.r === 0 && op.color.g === 0 && op.color.b === 0);
  assert.equal(fills.length, 1, 'exactly one translucent black rect: the footer');
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h], [1, 323, 238, 57]);
  assert.equal(fills[0].alpha, 150 / 255, 'GMenuFrame_drawDscBoxFrame alpha 150 (0x3ac70)');
});

test('actual notebook commit blends the keyword footer natively only for Pack 1', () => {
  // Original DM_FillRectAlphaRGB (0x32b0c..): (105*dst)>>8 per RGB565
  // channel, truncated. Literals below are hand-derived from that
  // disassembly and cross-checked against the CPU-confirmed formula;
  // `canvas` words are genuine Canvas /255 source-over (other packs).
  const surfaces = [
    { bg: [255, 255, 255], native: 0x632c, canvas: 0x6b4d },
    { bg: [232, 220, 196], native: 0x5ac9, canvas: 0x62ca },
  ];
  const env = createSoftwareCanvas(process.cwd());
  try {
    for (const { bg, native, canvas } of surfaces) {
      assert.equal(nativeAlpha565(bg, [0, 0, 0], 150), native, `CPU formula for rgb(${bg})`);
      for (const pack of [1, 2, 3, 4, 5, 6]) {
        const cnv = env.createCanvas(240, 400), ctx = cnv.getContext('2d');
        ctx.fillStyle = `rgb(${bg.join(',')})`; ctx.fillRect(0, 0, 240, 400);
        const live = { open: true, epoch: 7, rev: 4, tab: 2 }, calls = [];
        const c = {
          GAME_PACK: { id: pack }, renderer: { ctx, present() {} }, gate: { isCurrent: t => t === 8 },
          nativeTitleReturnOwnsInput: () => false,
          nativeMenu: { snapshot: () => live }, menuAcquireGen: 3, menuAcquireQueue: [],
          pendingItemMenuPoint: null, pendingCharSelPoint: null,
          secondary: null, menuPaintIdentity: { epoch: 7, rev: 3, seq: 1 },
          paintNativeMenu() {}, overviewCommitValid, paintOverviewPreview, paintNativeAlphaRect,
          stampMenuPaintIdentity() {}, notify(error) { throw Error(error); },
        };
        vm.createContext(c);
        vm.runInContext(body('secondaryCanvasAdapter') + '\n' + body('commitMenuComposition')
          + '\n' + body('commitSecondaryRenderPoint') + '\n' + body('itemMenuRenderPoint')
          + '\n' + body('charSelRenderPoint') + '\n' + body('charSelOwnsPoint'), c);
        const realAdapter = c.secondaryCanvasAdapter;
        c.secondaryCanvasAdapter = (groups, options) => {
          calls.push(options); return realAdapter(groups, options);
        };
        const prepared = { ...live, acquireGen: 3, acquireHead: null, secondary: null,
          overview: { groups: {}, preview: { kind: 'keyword-overview', ops: [
            { op: 'fill', x: 1, y: 323, w: 238, h: 57, color: { r: 0, g: 0, b: 0 }, alpha: 150 / 255 },
          ] } } };
        assert.equal(c.commitMenuComposition(prepared, 8), 'painted');
        assert.equal(calls.length, 1);
        assert.equal(calls[0].nativeAlphaRects === true, pack === 1, `pack${pack}: native blend opt-in`);
        const word = (x, y) => {
          const p = ctx.getImageData(x, y, 1, 1).data;
          assert.equal(p[3], 255);
          return ((p[0] >> 3) << 11) | ((p[1] >> 2) << 5) | (p[2] >> 3);
        };
        const expectedBg = ((bg[0] >> 3) << 11) | ((bg[1] >> 2) << 5) | (bg[2] >> 3);
        assert.equal(word(100, 350), pack === 1 ? native : canvas,
          `pack${pack}/rgb(${bg}): footer interior blends ${pack === 1 ? 'natively (/256)' : 'as Canvas (/255)'}`);
        assert.equal(word(100, 300), expectedBg, `pack${pack}: outside the frame untouched`);
      }
    }
  } finally { env.restore(); }
});
