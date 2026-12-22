import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createRop6TraceContext } from '../../../tools/diff-harness/rop6_web_trace.mjs';
import {
  parseRoP6FaceMetrics, roP6FontSlot, roP6SpaceAdvance,
} from '../../../src/packs/rop6/render/text.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const metrics = parseRoP6FaceMetrics(new Uint8Array(
  fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'fonts', 'NanumBarunGothic.ttf')),
));

/**
 * Expected recorder width from the staged face units.
 * Slot 0 adds its letter space after every nonspace glyph including the last.
 * Slot 1 uses the fixed space advance of 8.
 * @param {string} text
 * @param {number} slot
 * @returns {number}
 */
function stagedWidth(text, slot) {
  const slotRec = roP6FontSlot(slot);
  const space = roP6SpaceAdvance(slot, metrics.faceAdvance(slot));
  let width = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === 0x20) {
      width += space;
    } else {
      const units = metrics.units(cp);
      assert.ok(units !== null, `staged face lacks U+${cp.toString(16)}`);
      width += Math.round((units * slotRec.size) / metrics.upem) + slotRec.letterSpace;
    }
  }
  return width;
}

test('trace context recorder widths use staged face advances', () => {
  const text = '가나 다라 가';
  assert.equal(roP6SpaceAdvance(1, metrics.faceAdvance(1)), 8);
  for (const slot of [0, 1]) {
    const ctx = createRop6TraceContext(320, 120);
    ctx.font = slot === 0
      ? '38px "RoP6NanumGothic", sans-serif'
      : '28px "RoP6NanumGothic", sans-serif';
    const expected = stagedWidth(text, slot);
    assert.equal(ctx.measureText(text).width, expected, `measureText slot ${slot}`);
    ctx.fillText(text, 10, 60);
    const ops = ctx.drainOps();
    assert.equal(ops.length, 1, `recorded ops slot ${slot}`);
    assert.equal(ops[0].kind, 'text');
    assert.equal(ops[0].box[2], expected, `recorded box slot ${slot}`);
  }
});

test('trace context keeps generic advances for noncanonical sizes', () => {
  const ctx = createRop6TraceContext(320, 120);
  ctx.font = '20px "RoP6NanumGothic", sans-serif';
  assert.equal(ctx.measureText('가 가').width, 20 + 6 + 20);
});
