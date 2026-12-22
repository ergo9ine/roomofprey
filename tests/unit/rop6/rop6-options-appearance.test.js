// Standalone Options appearance over its entry transition. The shown
// Form 22 paints the episode city backdrop once under its sprites while
// state 0 groups settle to rest and the selected frame effect keeps
// looping at the form age.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { paintRop6HubSubscreen } from '../../../src/packs/rop6/render/play-overlay.js';
import { parseRoP6Tables, getRoP6Text } from '../../../src/packs/rop6/core/tables.js';
import { ROP6_OPTION_GAME_ROWS } from '../../../src/packs/rop6/ui/options.js';

const SHOWN_TICKS = Object.freeze([
  Object.freeze({ tick: 1, backdropAlpha: 26, restData: 1, frameCut: 1 }),
  Object.freeze({ tick: 8, backdropAlpha: 204, restData: 1, frameCut: 8 }),
  Object.freeze({ tick: 9, backdropAlpha: 230, restData: 0, frameCut: 9 }),
  Object.freeze({ tick: 10, backdropAlpha: 255, restData: 0, frameCut: 10 }),
  Object.freeze({ tick: 20, backdropAlpha: 255, restData: 0, frameCut: 2 }),
  Object.freeze({ tick: 45, backdropAlpha: 255, restData: 0, frameCut: 9 }),
]);

function spritesOf(ops, setNo) {
  return ops.filter((op) => op.kind === 'sprite' && op.setNo === setNo);
}

function textsOf(ops) {
  return ops.filter((op) => op.kind === 'text');
}

function assertBackdropAlpha(op, expected, label) {
  if (expected >= 255) {
    assert.equal(op.alpha, 255, `${label} reaches full alpha`);
    return;
  }
  assert.ok(Math.abs(op.alpha - expected) <= 1, `${label} alpha near ${expected}`);
}

test('shown standalone options settles over one city backdrop without hub flicker', async () => {
  const { runWebOptionsOverview } = await import('../../../tools/diff-harness/rop6_web_trace.mjs');
  for (const expected of SHOWN_TICKS) {
    const frame = await runWebOptionsOverview(expected.tick);
    const label = `tick ${expected.tick}`;
    assert.equal(frame.tick, expected.tick, `${label} reports its form age`);
    assert.deepEqual(frame.forms, [22], `${label} shows raw Form 22 alone`);
    assert.equal(frame.ops.some((op) => op.formId === 25), false, `${label} paints no Form 25 banner`);
    assert.deepEqual(frame.reqs, [], `${label} emits no hub action`);

    const firstSprite = frame.ops.find((op) => op.kind === 'sprite');
    assert.ok(firstSprite, `${label} paints sprites`);
    assert.equal(firstSprite.setNo, 247, `${label} starts with the city backdrop`);
    const backdrop = spritesOf(frame.ops, 247);
    assert.equal(backdrop.length, 1, `${label} paints the city backdrop alone`);
    assert.deepEqual(
      [backdrop[0].dataIdx, backdrop[0].x, backdrop[0].y],
      [0, 0, 0],
      `${label} city backdrop placement`,
    );
    assertBackdropAlpha(backdrop[0], expected.backdropAlpha, label);

    for (const setNo of [79, 71]) {
      const group = spritesOf(frame.ops, setNo);
      assert.ok(group.length >= 1, `${label} paints set ${setNo}`);
      assert.ok(
        group.every((op) => op.dataIdx === expected.restData),
        `${label} set ${setNo} holds data ${expected.restData} without blinking`,
      );
    }

    const frameEffect = spritesOf(frame.ops, 99);
    assert.ok(frameEffect.length >= 1, `${label} paints the selected frame effect`);
    assert.ok(
      frameEffect.every((op) => op.dataIdx === 0 && op.cutIdx === expected.frameCut),
      `${label} selected frame effect loops at cut ${expected.frameCut}`,
    );
  }
});

test('shown standalone options shows the display row only with serverFullview and texts track backdrop alpha', async () => {
  const { runWebOptionsOverview } = await import('../../../tools/diff-harness/rop6_web_trace.mjs');
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const tables = parseRoP6Tables(new Uint8Array(
    fs.readFileSync(path.join(root, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin')),
  ));
  const s7 = tables.sheets.SET_07;
  const dv = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const cellText = (off) => getRoP6Text(tables, dv.getUint32(off, true));
  const displayRow = ROP6_OPTION_GAME_ROWS[2];
  const displayTitle = cellText(displayRow.titleCell);
  const displayLabel = cellText(displayRow.labelCells[1]);
  assert.ok(displayTitle.length >= 1, 'display row title resolves from the staged tables');
  assert.ok(displayLabel.length >= 1, 'display row label resolves from the staged tables');

  const shown = await runWebOptionsOverview(45, { serverFullview: true });
  const plain = await runWebOptionsOverview(45);
  const shownTexts = textsOf(shown.ops).map((op) => op.text);
  const plainTexts = textsOf(plain.ops).map((op) => op.text);
  assert.ok(shownTexts.includes(displayTitle), 'serverFullview shown frame paints the display row title');
  assert.ok(shownTexts.includes(displayLabel), 'serverFullview shown frame paints the display row label');
  assert.equal(plainTexts.includes(displayTitle), false, 'plain default frame lacks the display row title');
  assert.equal(plainTexts.includes(displayLabel), false, 'plain default frame lacks the display row label');

  const seenClips = new Set();
  const shownClips = [];
  for (const op of textsOf(shown.ops)) {
    if (!Array.isArray(op.clip)) continue;
    const key = op.clip.join(',');
    if (seenClips.has(key)) continue;
    seenClips.add(key);
    shownClips.push(op.clip);
  }
  assert.deepEqual(
    shownClips.slice(0, 3),
    [[211, 23, 155, 35], [403, 23, 155, 35], [595, 23, 155, 35]],
    'shown tab texts keep their native panel clips',
  );
  assert.deepEqual(
    shownClips.slice(3),
    [
      [204, 252, 249, 45], [572, 253, 433, 45],
      [204, 348, 249, 45], [572, 349, 433, 45],
      [204, 446, 249, 45], [572, 447, 433, 45],
    ],
    'shown title and value texts carry the six native panel clips in order',
  );

  for (const expected of SHOWN_TICKS) {
    const frame = await runWebOptionsOverview(expected.tick, { serverFullview: true });
    const label = `tick ${expected.tick}`;
    const texts = textsOf(frame.ops);
    assert.ok(texts.length >= 1, `${label} paints visible text runs`);
    assert.ok(
      texts.every((op) => op.alpha === expected.backdropAlpha),
      `${label} text runs follow backdrop alpha ${expected.backdropAlpha} exactly`,
    );
  }
});

test('cold options probe stays at the hidden tick zero state', async () => {
  const { runWebScenario } = await import('../../../tools/diff-harness/rop6_web_trace.mjs');
  const trace = await runWebScenario('options_default');
  const frame = trace.frames[0];
  assert.equal(frame.tick, 45, 'cold probe still reports the settled trace tick');
  assert.deepEqual(frame.forms, [22], 'cold probe shows Form 22 alone');
  assert.equal(spritesOf(frame.ops, 247).length, 0, 'cold probe paints no city backdrop');

  const background = spritesOf(frame.ops, 79);
  assert.ok(background.length >= 1, 'cold probe paints the hidden background group');
  assert.ok(
    background.every((op) => op.dataIdx === 1 && op.cutIdx === 0 && Math.abs(op.alpha - 26) <= 1),
    'cold background group stays at cut 0 with alpha 26',
  );

  const contents = spritesOf(frame.ops, 92).filter((op) => op.dataIdx === 1);
  assert.ok(contents.length >= 1, 'cold probe paints the hidden contents group');
  assert.ok(
    contents.every((op) => op.cutIdx === 0 && Math.abs(op.alpha - 26) <= 1),
    'cold contents group stays at cut 0 with alpha 26',
  );
});

test('hub options subscreen paints only through paintOptions', () => {
  const calls = [];
  const result = paintRop6HubSubscreen({ kind: 'options', screen: { tab: 0 } }, {
    drawHubBackdrop: () => calls.push('backdrop'),
    paintOptions: () => {
      calls.push('options');
      return 7;
    },
    artHost: () => ({}),
    tick: 45,
  });
  assert.deepEqual(calls, ['options'], 'options uses paintOptions alone');
  assert.equal(result, 7, 'options returns the paintOptions result');
});
