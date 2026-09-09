// Real app paint callbacks + terminal compositor + credits renderer.
// One literal pixel fixture, not an APK or whole-game replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';
import { creditsPlan, paintCreditsPlan } from '../src/render/native-credits.js';
import { stageAndCommitTerminalPlan } from '../src/ui/native-terminal-compositor.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const env = createSoftwareCanvas(root);
function painter(name, pack) {
  const fn = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
  const found = [];
  function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'CallExpression' && n.callee?.name === 'stageAndCommitTerminalPlan') found.push(n);
    for (const value of Object.values(n)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  }
  walk(fn);
  assert.equal(found.length, 1);
  const callback = found[0].arguments[3];
  return vm.runInNewContext(`(${source.slice(callback.start, callback.end)})`, {
    paintCreditsPlan, GAME_PACK: { id: pack },
  });
}

for (const host of ['stepCreditsOwner', 'retryCreditsOwner']) {
  for (const pack of [1, 2]) {
    test(`${host} stages pack${pack} credits with its own alpha mode`, () => {
      const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
      Object.defineProperty(globalThis, 'document', { configurable: true,
        value: { createElement: () => env.createCanvas(240, 400) } });
      try {
        const canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
        const font = { advanceForChar: () => 7, extentForChar: () => 6,
          drawGlyph(target) { target.fillStyle = '#c8c8c8'; target.fillRect(108, 399, 1, 1); } };
        const plan = creditsPlan({ owner: {}, revision: 1, generation: 1,
          phase: 0, y: 399, counter: 0, threshold: 335 }, { roll: 'A', end: 'THE END' });
        assert.equal(stageAndCommitTerminalPlan({ ctx, font }, {}, plan, painter(host, pack), () => true), 'painted');
        const [r, g, b, a] = ctx.getImageData(108, 399, 1, 1).data;
        const word = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
        assert.equal(word, pack === 1 ? 0 : 32, 'native black250 differs from legacy Canvas residual green');
        assert.equal(a, 255);
      } finally {
        if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
        else delete globalThis.document;
      }
    });
  }
}
