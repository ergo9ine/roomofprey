import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { arrowLines } from '../src/ui/native-secondary-menu.js';
import { overviewCommitValid, paintOverviewPreview } from '../src/render/native-menu-overview.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
function body(name) {
  const node = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
  assert.ok(node, name);
  return source.slice(...node.range);
}

// Independent native spans: CharMenu_drawBg -> drawScrollBar(175,117,...,88).
// Saved normal map19 row15834/579545ms differs only at 24 arrow endpoints.
const characterSpans = [
  [114,177,177],[115,177,177],[116,176,178],[117,176,178],
  [118,175,179],[119,175,179],[120,175,179],
  [216,175,179],[217,175,179],[218,175,179],[219,176,178],
  [220,176,178],[221,177,177],[222,177,177],
];
const keywordSpans = [
  [119,87,89],[119,157,159],[120,85,89],[120,157,161],
  [121,83,89],[121,157,163],[122,85,89],[122,157,161],
  [123,87,89],[123,157,159],
];
function arrowPreview(tab) {
  const color = tab === 1 ? { r: 75, g: 75, b: 75 } : { r: 100, g: 100, b: 100 };
  const pens = tab === 1 ? [[1,177,114],[2,177,220]] : [[3,83,121],[4,161,121]];
  return { kind: tab === 1 ? 'char-overview' : 'keyword-overview',
    ops: pens.map(args => ({ op: 'lines', segments: arrowLines(...args), color })) };
}

for (const pack of [1, 2]) for (const tab of [1, 2]) {
  test(`actual notebook commit: Pack${pack} tab${tab} preserves exact scoped arrow raster`, () => {
    const env = createSoftwareCanvas(process.cwd());
    try {
      const ctx = env.createCanvas(240, 400).getContext('2d');
      ctx.fillStyle = 'rgb(230,230,230)'; ctx.fillRect(0, 0, 240, 400);
      const live = { open: true, epoch: 7, rev: 4, tab }, calls = [];
      const c = {
        GAME_PACK: { id: pack }, renderer: { ctx, present() {} }, gate: { isCurrent: token => token === 8 },
        nativeTitleReturnOwnsInput: () => false, nativeMenu: { snapshot: () => live },
        menuAcquireGen: 3, menuAcquireQueue: [], secondary: null, pendingItemMenuPoint: null,
        pendingCharSelPoint: null,
        menuPaintIdentity: { epoch: 7, rev: 3, seq: 1 },
        paintNativeMenu() {}, overviewCommitValid, paintOverviewPreview, stampMenuPaintIdentity() {},
        notify(error) { throw Error(error); },
      };
      vm.createContext(c);
      vm.runInContext(body('secondaryCanvasAdapter') + '\n' + body('commitMenuComposition')
        + '\n' + body('commitSecondaryRenderPoint') + '\n' + body('itemMenuRenderPoint')
        + '\n' + body('charSelRenderPoint') + '\n' + body('charSelOwnsPoint'), c);
      const actualAdapter = c.secondaryCanvasAdapter;
      c.secondaryCanvasAdapter = (groups, options) => {
        calls.push(options); return actualAdapter(groups, options);
      };
      const prepared = { ...live, acquireGen: 3, acquireHead: null, secondary: null,
        overview: { groups: {}, preview: arrowPreview(tab) } };
      assert.equal(c.commitMenuComposition(prepared, 8), 'painted');
      const spans = tab === 1 ? characterSpans : keywordSpans;
      const covered = new Set(spans.flatMap(([y, x0, x1]) =>
        Array.from({ length: x1 - x0 + 1 }, (_, i) => y * 240 + x0 + i)));
      assert.equal(covered.size, 46);
      const pixels = ctx.getImageData(0, 0, 240, 400).data;
      let different = 0;
      for (let p = 0; p < 96000; p++) {
        const word = ((pixels[4*p] >> 3) << 11) | ((pixels[4*p+1] >> 2) << 5) | (pixels[4*p+2] >> 3);
        const expected = covered.has(p) ? (tab === 1 ? 19017 : 25388) : 59196;
        if (word !== expected) different++;
        assert.equal(pixels[4*p+3], 255);
      }
      assert.equal(different, pack === 1 ? 0 : 24, 'Pack1 includes tips/endpoints; Pack2 keeps its legacy Canvas pens');
      assert.equal(calls.length, 1); assert.equal(calls[0].nativeInclusiveLines, pack === 1);
      assert.equal(c.menuPaintIdentity.seq, 2);
      const beforeStale = Buffer.from(pixels); live.rev++;
      assert.equal(c.commitMenuComposition(prepared, 8), 'stale');
      assert.equal(calls.length, 1); assert.equal(c.menuPaintIdentity.seq, 2);
      assert.deepEqual(Buffer.from(ctx.getImageData(0, 0, 240, 400).data), beforeStale);
    } finally { env.restore(); }
  });
}
