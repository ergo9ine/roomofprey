import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { gameOverPlan } from '../src/render/native-gameover.js';
import { loadSprites, directionParts } from '../src/resources/sprites.js';

const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8')));
const rec1 = sprites.get('s/REC1'), rec0 = sprites.get('s/REC0');
const maximum = rec1.parsed.sequences[1].frameCount;
assert.equal(maximum, 8, 'recovered REC1 seq1, not an invented animation length');
test('actual app supplies the loaded REC1 length only for Pack1 sky gameover', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const ast = parse(app, { ecmaVersion: 'latest', sourceType: 'module' });
  const owner = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'ensureGameOverOwner');
  const found = [];
  const walk = n => {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'CallExpression' && n.callee?.name === 'createNativeGameOver') found.push(n);
    for (const v of Object.values(n)) { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') walk(v); }
  };
  walk(owner); assert.equal(found.length, 1);
  const value = found[0].arguments[0].properties.find(p => p.key.name === 'rec1MaxFrames').value;
  const expression = app.slice(value.start, value.end);
  for (let pack = 1; pack <= 6; pack++) for (let kind = 0; kind <= 3; kind++) {
    assert.equal(vm.runInNewContext(expression, { GAME_PACK: { id: pack }, kind, sprites }), pack === 1 && kind === 2 ? maximum : null);
  }
});
const run = options => {
  const c = createNativeGameOver({ kind: 2, ...options }), rows = [];
  for (let step = 1; step <= 149; step++) rows.push(c.step(step));
  return { c, rows };
};

test('REC1 supplied maximum rejects invalid values; absent/null preserves the existing unbounded contract', () => {
  for (const value of [0, -1, 1.5, NaN, Infinity, '8']) {
    assert.throws(() => createNativeGameOver({ kind: 2, rec1MaxFrames: value }), /rec1MaxFrames/);
  }
  for (const options of [{}, { rec1MaxFrames: null }]) {
    const { rows } = run(options);
    assert.equal(rows[8].next.skyFrameREM2, 9);
    assert.equal(rows[147].next.skyFrameREM1, 90);
    assert.equal(rows[147].next.skyFrameREM2, 56);
  }
});

test('REM2 stores the resolved draw frame plus one and keeps the native pre-draw value in display', () => {
  const { rows } = run({ rec1MaxFrames: maximum });
  // Original component trace: GameOver_drawSky 0x3ed78..80 stores the
  // SS_DrawSprite(0x5d484 -> SS_DrawSpriteFrame0x5d24c) result plus one.
  for (const [step, before, after] of [[8, 7, 8], [9, 8, 1], [10, 1, 2], [16, 7, 8], [17, 8, 1]]) {
    const r = rows[step - 1];
    assert.equal(r.display.skyFrameREM2, before, `display step${step}`);
    assert.equal(r.next.skyFrameREM2, after, `stored step${step}`);
    assert.equal(r.next.skyFrameREM1, 0);
  }
  const atWrap = gameOverPlan(rows[8].display, { rec0, rec1 }).ops.find(op => op.op === 'sprite' && op.seq === 1);
  const afterWrap = gameOverPlan(rows[9].display, { rec0, rec1 }).ops.find(op => op.op === 'sprite' && op.seq === 1);
  assert.equal(atWrap.frame, 8, 'do not rewrite the observed display snapshot to zero');
  assert.deepEqual(atWrap.parts, directionParts(rec1, 1, 0, 1));
  assert.equal(afterWrap.frame, 1);
  assert.deepEqual(afterWrap.parts, directionParts(rec1, 1, 1, 1));
});

test('REM1 and REM2 wrap independently; transition and completion ticks never draw or advance them', () => {
  let completions = 0;
  const { c, rows } = run({ rec1MaxFrames: maximum, onComplete: () => completions++ });
  // Literal original observations, excluding GameOver_end's resource release
  // on step149: the standalone presentation controller does not own that heap.
  for (const [step, st, counter, r1, r2] of [
    [31, 10, 31, 0, 7], [32, 11, 0, 0, 7], [33, 11, 1, 0, 8],
    [57, 11, 25, 0, 8], [58, 12, 0, 0, 8], [59, 12, 1, 1, 8],
    [66, 12, 8, 8, 8], [67, 12, 9, 1, 8], [148, 12, 90, 2, 8],
  ]) {
    const s = rows[step - 1].next;
    assert.deepEqual([s.nativeState, s.counter, s.skyFrameREM1, s.skyFrameREM2], [st, counter, r1, r2], `step${step}`);
  }
  for (const step of [32, 58, 149]) {
    const r = rows[step - 1], prior = rows[step - 2].next;
    assert.equal(r.drew, false); assert.equal(r.display, null);
    assert.deepEqual([r.next.skyFrameREM1, r.next.skyFrameREM2], [prior.skyFrameREM1, prior.skyFrameREM2]);
  }
  assert.equal(rows[148].next.skyFrameREM1, 2, 'no forged resource-release zero in the component');
  assert.equal(rows[148].completed, true); assert.equal(completions, 1);
  assert.equal(c.step().changed, false); assert.equal(completions, 1);
});

test('supplied maximum controls the wrap instead of hardcoding eight; non-sky kinds stay unchanged', () => {
  for (const max of [1, 3]) {
    const { rows } = run({ rec1MaxFrames: max });
    for (let index = 0; index < 20; index++) assert.equal(rows[index].next.skyFrameREM2, index % max + 1);
  }
  const scalar = state => [state.nativeState, state.counter, state.alpha, state.rec0Frame, state.skyFrameREM1, state.skyFrameREM2, state.done];
  for (const kind of [0, 1, 3]) {
    const old = createNativeGameOver({ kind, rec0MaxFrames: 36 });
    const supplied = createNativeGameOver({ kind, rec0MaxFrames: 36, rec1MaxFrames: maximum });
    for (let i = 0; i < 500 && !old.state.done; i++) {
      const a = old.step(), b = supplied.step();
      assert.deepEqual(scalar(a.next), scalar(b.next));
      assert.equal(a.drew, b.drew); assert.equal(a.completed, b.completed);
    }
    assert.equal(old.state.done, true); assert.equal(supplied.state.done, true);
  }
});
