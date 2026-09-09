/** [P4-C27] op81's title card on the page (B-S10 design): the leaf calls of render/rop4/showtitle.js against the original's draw list,
 *  their 565 paint, and the boot drains that park the card as a frame-clock wait.
 *
 *  Native (B-S10 design, section 1): DrawShowTitle @0x8290c draws `SP_DrawSprite_Res(+0x190, action, 0, &frame, viewX, viewY + viewH, 0x12, -1, -1)`
 *  @0x82990 and, on the action motion + 1, `SetColor(0xdcd3b5)` + `DrawText(viewX + 13, viewY + viewH - 20, room name)` @0x82a84-@0x82ac0.
 *  Expected values: the original under unicorn (B-S10 Appendix B), scene 163's free-roam room (view: viewX 18, viewY 0, viewH 240):
 *  scenario A (`51 1003`, room 69, motion 0x16) frames f0 / f1 / f4 / f5 / f6 / f15 / f16 / f18, scenario F (room 2, motion 13) f4 / f6;
 *  the opening's own op81 (scene 163 F28, f364..f382) for the drain walk.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4Boot, isTimedWait4 } from '../src/game/rop4/boot.js';
import { loadRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { showTitleCardOps, paintShowTitleCard565, ROP4_SHOWTITLE_CONTAINER } from '../src/render/rop4/showtitle.js';
import { Fb565, prepareImage } from '../src/render/rop4/ui565.js';
import { createMxFont, createCp949Encoder } from '../src/render/rop4/mxtext.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const fetchPub = async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', p), 'utf8'));
const children = JSON.parse(fs.readFileSync(path.join(A4, 'images', 'df1500_0.json'), 'utf8')).children;
const content = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8'));
const font = createMxFont(JSON.parse(fs.readFileSync(path.join(A4, 'font-mx.json'), 'utf8')));
const encode = createCp949Encoder(font);
const VIEW = { x: 18, y: 0, h: 240 };

const R = (op, child, w, h, t, x, y, alpha, mode) => ({ op, rec: 'df1500_0', child, sx: 0, sy: 0, w, h, t, x, y, anchor: 18, alpha, mode });
const BAND = (a) => [R('region', 1, 202, 115, 0, 119, 183, a, 3), R('region', 0, 227, 1, 0, 131, 214, a, 4), R('rot', 0, 227, 1, 2, 24, 187, a, 4)];
// [entry, action, frame, the original's leaf records (anchor 18 = 0x12), its text (x, y, hex, the end arg) or null]
const GUEST = [
  [69, 0, 0, [R('region', 1, 202, 115, 0, 94, 208, 70, 3), R('region', 0, 227, 1, 0, -18, 214, 100, 4), R('rot', 0, 227, 1, 2, 24, 281, 100, 4)], null],
  [69, 0, 1, [R('region', 1, 202, 115, 0, 119, 183, 110, 3), R('region', 0, 227, 1, 0, 0, 214, 150, 4), R('rot', 0, 227, 1, 2, 24, 249, 150, 4)], null],
  [69, 22, 0, [...BAND(255), R('region', 10, 21, 21, 0, 47, 199, 80, 4)], null],
  [69, 22, 1, [...BAND(255), R('region', 10, 21, 21, 0, 45, 199, 180, 4)], null],
  [69, 23, 0, [...BAND(255), R('region', 10, 21, 21, 0, 44, 199, 255, 4)], [31, 220, 'bab4bdc7', 4]],
  [69, 23, 9, [...BAND(255), R('region', 10, 21, 21, 0, 44, 199, 255, 4)], [31, 220, 'bab4bdc7', 4]],
  [69, 24, 0, [R('region', 1, 202, 115, 0, 119, 183, 200, 3), R('region', 0, 227, 1, 0, 93, 214, 200, 4), R('rot', 0, 227, 1, 2, 24, 203, 200, 4),
    R('region', 10, 21, 21, 0, 42, 199, 200, 4)], null],
  [69, 24, 2, [R('region', 1, 202, 115, 0, 100, 204, 80, 3), R('region', 0, 227, 1, 0, -6, 214, 80, 4), R('rot', 0, 227, 1, 2, 24, 263, 80, 4),
    R('region', 10, 21, 21, 0, 33, 199, 80, 4)], null],
  [2, 13, 0, [...BAND(255), R('region', 2, 17, 24, 0, 41, 198, 80, 4), R('region', 7, 11, 19, 0, 55, 200, 80, 4)], null],
  [2, 14, 0, [...BAND(255), R('region', 2, 17, 24, 0, 39, 198, 255, 4), R('region', 7, 11, 19, 0, 53, 200, 255, 4)],
    [31, 220, 'bcf6b0e6c0e7b9e8c1f631', 11]],
];

async function cardDef() {
  return (await loadRoP4SpriteDef(fetchPub, 'df1536_0')).def;
}

test('[P4-C27] the card\'s leaf calls equal the original\'s draw list (spDrawEff over df1536_0 / df1500_0, the name on m + 1)', async () => {
  const def = await cardDef();
  for (const [entry, action, frame, parts, text] of GUEST) {
    const name = text === null ? null : encode(content.rooms[entry].name);
    const ops = showTitleCardOps({ def, children, action, frame, view: VIEW, name });
    assert.deepEqual(ops.filter((o) => o.op !== 'text'), parts, `room ${entry} action ${action} frame ${frame}`);
    const t = ops.filter((o) => o.op === 'text');
    if (text === null) {
      assert.deepEqual(t, []);
    } else {
      assert.equal(t.length, 1);
      // the args the original passed: [start 0, count 0, end = size, mode 0, fcolor 0xdcd3b5, bcolor (EFont state, never inked by a
      // mode-0 DrawText), sb 0, fp 0, b3 0]
      assert.deepEqual([t[0].x, t[0].y, t[0].w, t[0].hex], [text[0], text[1], 1000, text[2]]);
      assert.deepEqual([...t[0].args.slice(0, 5), ...t[0].args.slice(6)], [0, 0, text[3], 0, 0xdcd3b5, 0, 0, 0]);
    }
  }
});

test('[P4-C27] the card paints its parts and the name on a 565 surface; a scaled-rotate leaf is refused', async () => {
  const def = await cardDef();
  const imageOf = (sub) => prepareImage(children[sub]);
  const fb = new Fb565(400, 240);
  const ops = showTitleCardOps({ def, children, action: 23, frame: 0, view: VIEW, name: encode(content.rooms[69].name) });
  const done = paintShowTitleCard565(fb, ops, { imageOf, font });
  assert.equal(done.parts, 4);
  assert.ok(done.glyphs > 0, 'the room name drew');
  assert.ok(fb.data.some((v) => v !== 0), 'pixels were written');
  assert.deepEqual([fb.alpha, fb.blendMode], [0xff, 0], 'the leaf state is restored');
  assert.throws(() => paintShowTitleCard565(new Fb565(400, 240), [{ ...ops[0], op: 'rot2', pctW: 50, pctH: 50 }], { imageOf, font }), /rot2/);
  assert.throws(() => paintShowTitleCard565(new Fb565(400, 240), [ops[4]], { imageOf, font: null }), /MX font/);
  assert.equal(ROP4_SHOWTITLE_CONTAINER, 'df1500_0');
});

test('[P4-C27] op81\'s card is a frame-clock wait', () => {
  assert.equal(isTimedWait4('showTitle'), true);
  for (const w of ['yield', 'delay', 'tone', 'screen', 'cutin', 'camera', 'cursor']) assert.equal(isTimedWait4(w), true, w);
  for (const w of [null, 'dialogue', 'select', 'route', 'gameover', 'minigame']) assert.equal(isTimedWait4(w), false, String(w));
});

test('[P4-C27] EG-001: the opening parks its F28 card for the native-period pump, draws the original\'s 19 frames, then idles', async () => {
  const boot = await createRoP4Boot({ fetchJson });
  let run = await boot.drainOpening({ holdTimed: true }); // the lines / boxes are eaten (scripted), the frame-clock waits park
  let ticks = 0;
  while (boot.session.wait !== 'showTitle') {
    assert.equal(run.wall, null, 'no wall on the way');
    assert.notEqual(run.idle, true, 'the opening reached idle without parking op81\'s card');
    boot.session.tick();
    run = boot.runToIdle({ holdTimed: true });
    ticks += 1;
    assert.ok(ticks < 5000, 'the opening walk ends');
  }
  assert.equal(boot.session.mapId, 163);
  const parked = boot.runToIdle({ holdTimed: true });
  assert.deepEqual([parked.parked, parked.timed, parked.steps], ['showTitle', true, 0], 'a live drain parks the card, never answers it');
  // f364: the tick that ran op112 and op81 drew the card's first frame; f365..f382 the 18 others; f383 releases and F28 ends
  const draws = [[boot.session.showTitleDraw4.action, boot.session.showTitleDraw4.frame]];
  for (let f = 1; f < 19; f += 1) {
    boot.session.tick();
    assert.equal(boot.session.wait, 'showTitle', `f${364 + f}`);
    draws.push([boot.session.showTitleDraw4.action, boot.session.showTitleDraw4.frame]);
  }
  assert.deepEqual(draws, [
    [0, 0], [0, 1], [0, 2], [0, 3], [22, 0], [22, 1],
    [23, 0], [23, 1], [23, 2], [23, 3], [23, 4], [23, 5], [23, 6], [23, 7], [23, 8], [23, 9],
    [24, 0], [24, 1], [24, 2],
  ]);
  boot.session.tick();
  assert.equal(boot.session.wait, null, 'f383: the release ends F28');
  assert.equal(boot.session.showTitleDraw4, null);
  assert.equal(boot.runToIdle({ holdTimed: true }).idle, true, 'the room is idle');
});

test('[P4-C27] a scripted drain ticks the card through (its 19 Draws) instead of answering it', async () => {
  const boot = await createRoP4Boot({ fetchJson });
  const draw = boot.session.drawShowTitle4.bind(boot.session);
  let draws = 0;
  boot.session.drawShowTitle4 = () => {
    const d = draw();
    if (d !== null) draws += 1;
    return d;
  };
  const run = await boot.drainOpening();
  assert.equal(draws, 19, 'the drain ran the card\'s 19 Draws (no advanceShowTitle shortcut)');
  assert.equal(run.idle, true);
  assert.equal(run.wall, null);
  const card = boot.session.effects.filter((e) => e?.type === 'showTitle');
  assert.deepEqual(card.map((e) => [e.mapId, e.entry, e.motion]), [[163, 69, 0x16]]);
  assert.equal(boot.session.game.showTitleBusy4, 0xff);
});

test('[U-B08-2] drainScene forwards holdTimed: the ending replay parks its first frame-clock wait for the live pump', async () => {
  const boot = await createRoP4Boot({ fetchJson });
  const held = boot.drainScene(23, { holdDialogue: true, holdSelect: true, holdTimed: true });
  assert.deepEqual([held.idle, held.parked, held.wait, held.steps], [false, 'delay', 'delay', 0], 'the replay\'s first op16 parks for the pump');
  assert.equal(isTimedWait4(held.parked), true);
  const eaten = (await createRoP4Boot({ fetchJson })).drainScene(23, { holdDialogue: true, holdSelect: true });
  assert.deepEqual([eaten.wait, eaten.held], ['dialogue', true], 'without holdTimed the same replay eats its delays up to the first line');
});
