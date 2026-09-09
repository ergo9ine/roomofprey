/** APK-reference regressions for the Pack-2 title through opening dialogue.
 * Ranking/network persistence is intentionally outside this suite. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  describeRoP2TitleHelpDraw,
  placeRoP2TitlePart,
} from '../src/render/rop2/title.js';
import { drawSpriteCell } from '../src/render/rop2/sprite.js';
import { ROP2_HELPMENU } from '../src/render/rop2/secondary.js';
import { paintRoP2BackdropBlend565 } from '../src/render/rop2/menu.js';
import {
  createRoP2Boot,
  rop2DialoguePaintGeometry,
} from '../src/game/rop2/boot.js';

test('APK title anchor: wide title parts centre on their native 0x12 point via drawSpriteCell', () => {
  const fakeRec = {
    name: 'SPR_TITLE',
    header: { actionCount: 1 },
    actions: [{ dirCount: 1, dirs: [{ cells: [{ partCount: 1, parts: [{
      wide: true, skip: false, image: 0, child: 0, x: 2, y: -6,
      param: 25, p5: 25, p6: 0, p7: 255, p8: 0, mode: 0x10, scale: 0,
    }] }] }] }],
  };
  const frame = drawSpriteCell(fakeRec, [{ children: [{ width: 250, height: 220 }] }], {
    action: 0, dir: 0, cell: 0, x: 120, y: 200,
  });
  assert.equal(frame.parts.length, 1);
  assert.deepEqual([frame.parts[0].left, frame.parts[0].top], [-3, 84]);
  assert.equal(placeRoP2TitlePart(frame.parts[0]), frame.parts[0]);
});

test('APK submenu backdrop: mode-3 fill uses the native opaque RGB565 table', () => {
  const pixel = new Uint8ClampedArray([100, 150, 200, 17]);
  // stub ctx: synthetic pixels, no live sample
  const ctx = {
    canvas: { width: 1, height: 1 },
    getImageData: () => ({ width: 1, height: 1, data: pixel }),
    putImageData: () => {},
  };
  assert.equal(paintRoP2BackdropBlend565(ctx, {
    x: 0, y: 0, w: 1, h: 1, rgb: '#3b5e41', blendMode: 3,
  }), true);
  assert.deepEqual([...pixel], [16, 48, 49, 255]);
});

test('APK help page: a blank source row keeps its 16px gap and multi-page help emits a scrollbar', () => {
  const plan = describeRoP2TitleHelpDraw({
    section: 0, page: 1, maxPage: 2, header: '도움말',
    lines: ['첫째', '', '셋째'], geom: ROP2_HELPMENU,
  });
  const body = plan.draws.filter((d) => d.kind === 'text' && d.text !== '도움말');
  assert.deepEqual(body.map((d) => [d.text, d.y]), [
    ['첫째', ROP2_HELPMENU.body.y],
    ['셋째', ROP2_HELPMENU.body.y + ROP2_HELPMENU.body.lineHeight * 2],
  ]);
  assert.deepEqual(plan.draws.find((d) => d.kind === 'scrollbar'), {
    kind: 'scrollbar', ...ROP2_HELPMENU.scrollbar, page: 1, maxPage: 2,
  });
  const single = describeRoP2TitleHelpDraw({
    section: 0, page: 0, maxPage: 0, header: '도움말', lines: ['한 장'], geom: ROP2_HELPMENU,
  });
  assert.equal(single.draws.some((d) => d.kind === 'scrollbar'), false);
});

test('APK dialogue geometry: mode 2 centres current rows; mode 4 owns the CY-48 popup', () => {
  const threeLines = { lines: [{}, {}, {}] };
  assert.deepEqual(rop2DialoguePaintGeometry(2, threeLines, 240, 400), {
    mode: 2, align: 'center', x: 120, y: 188, lines: 3, frame: null,
  });
  assert.deepEqual(rop2DialoguePaintGeometry(4, { lines: [{}] }, 240, 400), {
    mode: 4, align: 'center', x: 120, y: 165, lines: 1,
    frame: { x: 0, y: 152, w: 240, h: 50, alphaPct: 60 },
  });
});

function makeBootRenderer() {
  const base = new URL('../public/assets2/', import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(image, x, y) { ops.push(['drawImage', image?.__id ?? '', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y]); },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData(image, x, y) { ops.push(['putImageData', x, y, image.width, image.height]); },
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return {
        __id: src, width: dim.width, height: dim.height,
        px: new Uint8ClampedArray(dim.width * dim.height * 4),
      };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson, ops };
}

function advanceToNextDialogue(session, limit = 1000) {
  if (session.wait === 'dialogue') session.advanceDialogue();
  let steps = 0;
  while (session.busy && session.wait !== 'dialogue' && steps < limit) {
    if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
    steps += 1;
  }
  assert.equal(session.wait, 'dialogue', `next dialogue must park within ${limit} steps`);
  return session.dialogue;
}

test('APK opening: held mode-2 text paints, covered frames still repaint reveal, and op39 paints face/name', async () => {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({
    renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {},
  });
  const held = await boot.drainOpening({ holdDialogue: true });
  assert.equal(held.held, true);
  assert.ok(held.rendered.drawn > 0, 'the first held opening line is visible');
  assert.deepEqual(held.rendered.origin, { x: 120, y: 180, align: 'center', lines: 4 });

  // Arm a fresh page at cursor 0, then cover the room. The text tick still
  // owes a repaint even though Map_drawMap itself early-returns.
  const next = advanceToNextDialogue(boot.session);
  boot.paintDialogue(next.rawText);
  assert.equal(boot.dialogueRevealState().cursor, 0);
  boot.session.mapDelete.on = 1;
  assert.equal(boot.advanceRoomTick(), true);
  // HF_GetNextLen @0x52648 takes the first printable glyph (@0x526b8/
  // @0x526cc) and returns just past the SECOND (@0x526b0/@0x526c4): one
  // tickTextBox frame types two glyphs (emulated guest, 1643 corpus strings).
  assert.equal(boot.dialogueRevealState().cursor, 2);
  boot.session.mapDelete.on = 0;

  let faceDialogue = boot.session.dialogue;
  for (let i = 0; i < 60 && faceDialogue?.profileId !== 102; i += 1) {
    faceDialogue = advanceToNextDialogue(boot.session);
  }
  assert.deepEqual(
    [faceDialogue?.opcode, faceDialogue?.profileId, faceDialogue?.face?.faceId, faceDialogue?.face?.motion],
    [39, 102, 2, 5],
  );
  await boot.ensureDialogueArt(faceDialogue);
  const painted = boot.paintDialogue(faceDialogue.rawText, { revealed: 999 });
  assert.deepEqual(
    [painted.face?.faceId, painted.face?.action, painted.face?.pending, painted.face?.parts > 0],
    [2, 5, false, true],
  );
  // drawNameBox @0x3b760 `cmp #0x64; bhi`: id 102 draws Text_getText(1, 0x21)
  // (@0x3b7c8-0x3b7d0) = t/T_GM[33] "? ? ?" — five HF cells, the two spaces
  // included. Right arm: the event's first face enters the EMPTY slot A
  // (setTextBoxWithFace @0x3e1e0) with side byte 0 (@0x3e200), and
  // drawNameBox takes the left arm only for side 1 (@0x3b690 subs/beq).
  assert.deepEqual(painted.nameBox, {
    name: '? ? ?', nameId: 102, side: 'right', x: 183, y: 310, w: 57, h: 16, alphaPct: 40, drawn: 5, color: '#ffffff',
  });
});
