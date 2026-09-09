import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TITLE_FRAME_COUNT, titleDrawList, titleLayout,
} from '../src/render/title.js';

test('title layout anchors and key positions are exact', () => {
  assert.deepEqual(
    { record: titleLayout.background.record, x: titleLayout.background.x, y: titleLayout.background.y, anchor: titleLayout.background.anchor },
    { record: 'i/RTBP', x: 120, y: 255, anchor: 0x12 },
  );
  assert.deepEqual(titleLayout.spriteOrigin, { x: 123, y: 190 });
  assert.deepEqual(
    { index: titleLayout.bar.index, x: titleLayout.bar.x, y: titleLayout.bar.y, anchor: titleLayout.bar.anchor },
    { index: 5, x: 120, y: 350, anchor: 0x11 },
  );
  assert.deepEqual(titleLayout.corner, { record: 's/RPA', x: 239, y: 1, anchor: 0x21 });
});

test('frame 4 draws images 3 and 4 under alpha 30 before seq 2', () => {
  const ops = titleDrawList(4);
  const images = ops.filter((op) => op.op === 'image' && op.alpha === 30 / 255);
  assert.deepEqual(images.map((op) => [op.index, op.x, op.y, op.anchor]), [
    [3, 123, 191, 0x10],
    [4, 123, 138, 0x10],
  ]);
  const seqs = ops.filter((op) => op.op === 'sprite').map((op) => [op.seq, op.alpha]);
  assert.deepEqual(seqs, [[2, 30 / 255], [1, 130 / 255], [0, 1]]);
  assert.ok(ops.findIndex((op) => op.op === 'image') < ops.findIndex((op) => op.op === 'sprite'));
});

test('frames 10 and 13 draw their single alpha-30 images', () => {
  const ten = titleDrawList(10).filter((op) => op.op === 'image');
  assert.deepEqual(ten.map((op) => [op.index, op.x, op.y]), [[3, 123, 156], [5, 120, 350]]);
  const thirteen = titleDrawList(13).filter((op) => op.op === 'image');
  assert.deepEqual(thirteen.map((op) => [op.index, op.x, op.y]), [[4, 123, 300], [5, 120, 350]]);
});

test('bar and corner close every frame after the texts', () => {
  const ops = titleDrawList(0);
  assert.deepEqual(ops.slice(-2).map((op) => op.op), ['image', 'corner']);
  assert.deepEqual([ops.at(-2).index, ops.at(-1).x, ops.at(-1).y], [5, 239, 1]);
});

test('frame 7 draws images 3 and 4 under alpha 130', () => {
  const images = titleDrawList(7).filter((op) => op.op === 'image' && op.alpha === 130 / 255);
  assert.deepEqual(images.map((op) => [op.index, op.x, op.y]), [[3, 123, 255], [4, 123, 202]]);
});

test('prompt at y300 blinks off exactly on rendered frames 11, 24, 37', () => {
  for (let frame = 0; frame < TITLE_FRAME_COUNT; frame++) {
    const texts = titleDrawList(frame).filter((op) => op.op === 'text');
    const hidden = (frame + 1) % 13 === 12;
    assert.deepEqual(texts.map((op) => op.id), hidden ? ['version'] : ['version', 'prompt'], `frame ${frame}`);
  }
  assert.deepEqual([11, 24, 37].map((f) => titleDrawList(f).filter((op) => op.op === 'text').length), [1, 1, 1]);
  const prompt = titleDrawList(0).find((op) => op.id === 'prompt');
  assert.equal(prompt.text, '계속 하시려면 화면을 터치해주세요!');
  assert.equal(prompt.y, 300);
  const version = titleDrawList(0).find((op) => op.id === 'version');
  assert.equal(version.text, '1.0.0');
  assert.equal(version.y, 250);
});

test('invalid frames fail explicitly', () => {
  assert.throws(() => titleDrawList(-1), RangeError);
  assert.throws(() => titleDrawList(41), RangeError);
});
