import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSprites } from '../src/resources/sprites.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { gameOverPlan, paintGameOverPlan } from '../src/render/native-gameover.js';

const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8')));

// GameOver_tick 0x3e864..0x3e87c checks the sign BEFORE subtracting 8, so the
// last drawn state-9 alpha is -6. GameOver_setAlpha 0x3e730 leaves DM alpha
// full, and GameOver_Render 0x3ebd0/0x3ebe4 draws REC0 under white 250.
// Approved ROP1-B61 (S17-02) omits both on that held frame.
for (const kind of [0, 3]) {
  test(`ROP1-B61: GO${kind} ends state9 on black instead of a full caption`, () => {
    const owner = createNativeGameOver({ kind, rec0MaxFrames: 36 });
    const alphas = [], fills = [];
    let calls = 0, completed = false, lastPlan = null, spritePaints = 0;
    const renderer = {
      width: 240, height: 400,
      ctx: { globalAlpha: 1, fillStyle: '', fillRect() { fills.push(this.globalAlpha); } },
      clear() {}, drawAnchored() {}, drawSpriteParts() { spritePaints += 1; },
    };
    for (; calls < 200; calls += 1) {
      const frame = owner.step(calls);
      if (frame.completed) { completed = true; break; }
      if (frame.display?.nativeState !== 9) continue;
      alphas.push(frame.display.alpha);
      const plan = gameOverPlan(frame.display, { rec0: sprites.get('s/REC0') });
      lastPlan = plan;
      const fill = plan.ops.find(op => op.op === 'fill-white');
      const sprite = plan.ops.find(op => op.op === 'sprite');
      if (frame.display.alpha <= 0) {
        assert.equal(sprite, undefined, 'terminal nonpositive frame must not draw REC0');
        assert.equal(fill, undefined, 'terminal nonpositive frame must not draw the white overlay');
      } else {
        assert.equal(Math.round(fill.alpha * 255), frame.display.alpha);
        assert.equal(Math.round(sprite.alpha * 255), frame.display.alpha);
      }
      const spritesBefore = spritePaints;
      paintGameOverPlan(renderer, { rem0: Array(8).fill({}), rec0: Array(8).fill({}) }, plan);
      if (frame.display.alpha <= 0) assert.equal(spritePaints, spritesBefore);
    }
    assert.equal(completed, true);
    assert.equal(calls, 155, 'the following, 156th call completes without a draw');
    assert.deepEqual(alphas, Array.from({ length: 17 }, (_, i) => 122 - 8 * i));
    assert.deepEqual(fills.map(alpha => Math.round(alpha * 255)), alphas.slice(0, -1));
    assert.deepEqual(lastPlan.ops.map(op => op.op), ['reset-alpha', 'fill']);
    assert.equal(spritePaints, 16, 'only the sixteen positive fade frames draw REC0');
  });
}
