// Actual decoded sprite plans. This is not a game replay or framebuffer proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describeCursor, cursorSpriteParts } from '../src/render/native-cursor.js';
import { directionParts, loadSprites } from '../src/resources/sprites.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8')));
const triples = parts => parts?.map(p => [p.image, p.x, p.y]) ?? null;
const movementArt = {
  examine: [[[5, -4, -4]], [[6, -4, -8]], [[3, -4, -4]], [[4, -9, -4]]],
  foot: [[[4, -5, -4]], [[5, -5, -8]], [[0, -5, 0], [2, 2, -4]], [[3, -11, -1], [1, 2, -4]]],
};
const returnArt = {
  examine: [[[0, -2, -4]], [[0, -3, -4]], [[0, -4, -4]], [[0, -5, -4]]],
  foot: [[[1, 2, -4], [0, -5, 0]], [[0, -5, 0], [1, 2, -4]],
    [[1, 2, -4], [0, -5, 0]], [[0, -5, 0], [1, 2, -4]]],
};
function snapshot(mode = 'examine', movement = undefined) {
  return { cursor: { x: mode === 'foot' ? 4 : 100, y: 100, type: mode === 'item' ? 1 : 0, visible: true },
    viewport: { dims: { w: 206, h: 206 } }, edgeMap: mode === 'foot' ? [-1, -1, 1, -1] : [-1, -1, -1, -1],
    doors: [], useData: [12, 0, 2], nativeCursorInput: movement === undefined ? null : { movement } };
}
const move = (mode, motion = 2, frame = 0, direction = 1) => ({ mode, motion, frame, direction, sequence: 7 });
const plan = snap => describeCursor(snap, { spriteDefs: sprites });

for (const mode of ['examine', 'foot']) for (const motion of [2, 3]) {
  test(`${mode} motion ${motion} uses all four actual directions and frame positions`, () => {
    for (const direction of [1, 2, 3, 4]) for (const frame of [0, 1, 2, 3]) {
      const p = plan(snapshot(mode, move(mode, motion, frame, direction)));
      assert.equal(p.mode, mode);
      const expected = motion === 3 && frame >= 2 ? returnArt : movementArt;
      assert.deepEqual(triples(p.parts), expected[mode][direction - 1], `direction ${direction}, frame ${frame}`);
      const sourceFrame = motion === 2 ? 0 : frame;
      assert.equal(p.parts, sprites.get(p.sprite).parsed.sequences[motion].frames[sourceFrame].directions[direction - 1].parts);
    }
  });
}

test('negative and out-of-range movement frames use the existing native reset-to-zero rule', () => {
  for (const mode of ['examine', 'foot']) for (const frame of [-1, 4, 1000]) {
    assert.deepEqual(triples(plan(snapshot(mode, move(mode, 3, frame, 4))).parts), movementArt[mode][3]);
  }
});

test('mode changes ignore the former movement bank and preserve current hover or selected item', () => {
  for (const current of ['examine', 'foot', 'item']) for (const previous of ['examine', 'foot', 'item']) {
    if (current === previous) continue;
    assert.deepEqual(plan(snapshot(current, move(previous, 3, 2, 4))), plan(snapshot(current)));
  }
  const item = snapshot('item', move('item', 3, 2, 4));
  assert.deepEqual(plan(item), plan(snapshot('item')), 'item icon remains direct p/RMI drawing');
  const invalidItem = snapshot('item', move('item', 3, 2, 4)); invalidItem.useData[0] = -1;
  const baseline = snapshot('item'); baseline.useData[0] = -1;
  assert.deepEqual(plan(invalidItem), plan(baseline), 'invalid item retains the original examine fallback');
});

test('absent or malformed movement leaves hover plans unchanged and does not mutate its input', () => {
  for (const mode of ['examine', 'foot']) {
    const baseline = plan(snapshot(mode));
    for (const movement of [null, {}, move(mode, 1), move(mode, 2, 0.5), move(mode, 2, 0, 0), move(mode, 2, 0, 5)]) {
      const snap = snapshot(mode, movement), before = structuredClone(snap);
      assert.deepEqual(plan(snap), baseline);
      assert.deepEqual(snap, before);
    }
    const snap = snapshot(mode, move(mode, 3, 2, 4)), before = structuredClone(snap);
    plan(snap); assert.deepEqual(snap, before);
    snap.cursor.visible = false; assert.equal(plan(snap).mode, 'hidden');
  }
});

test('missing or empty movement art draws nothing without substituting hover/direction1', () => {
  for (const mode of ['examine', 'foot']) {
    const snap = snapshot(mode, move(mode, 3, 2, 4)), p = plan(snap);
    assert.equal(describeCursor(snap, { spriteDefs: new Map() }).parts, null);
    const missing = structuredClone(sprites.get(p.sprite)); missing.parsed.sequences.length = 3;
    assert.equal(describeCursor(snap, { spriteDefs: new Map([[p.sprite, missing]]) }).parts, null);
    const empty = structuredClone(sprites.get(p.sprite)); empty.parsed.sequences[3].frames[2].directions[3].parts = [];
    assert.equal(describeCursor(snap, { spriteDefs: new Map([[p.sprite, empty]]) }).parts, null);
    assert.deepEqual(cursorSpriteParts(mode, sprites), plan(snapshot(mode)).parts, 'legacy hover API is unchanged');
  }
});

test('actual app cursorForSnapshot keeps active confirmation over movement and item icons unchanged', () => {
  const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const c = vm.createContext({ describeCursor, directionParts, sprites,
    childItems: name => Array.from({ length: 16 }, (_, index) => ({ url: `${name}/${index}`, format: 'png' })) });
  vm.runInContext(extractHostFunctions(source, ['cursorForSnapshot']).source, c);
  const snap = snapshot('examine', move('examine', 3, 2, 4));
  snap.nativeCursorInput.confirmation = { mode: 'examine', motion: 1, frame: 2 };
  assert.deepEqual(triples(c.cursorForSnapshot(snap, null).parts), [[2, -4, -4]]);
  snap.nativeCursorInput.confirmation.motion = 0;
  assert.deepEqual(triples(c.cursorForSnapshot(snap, null).parts), [[0, -5, -4]]);
  const item = snapshot('item', move('item', 3, 2, 4));
  const icon = c.cursorForSnapshot(item, null);
  assert.equal(icon.kind, 'icon'); assert.equal(icon.image.url, 'p/RMI/12'); assert.equal(icon.anchor, 8);
});
