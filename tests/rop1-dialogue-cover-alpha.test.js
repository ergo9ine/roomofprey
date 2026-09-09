// Finite Pack1 shape seam, not a complete scene/font/route parity claim.
// Original parent functions prove alpha/geometry; original DM primitives
// independently render the expected RGB565 output on a controlled backing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { createSoftwareCanvas, runCpuJob, nativeFrameBytes, compare565, verifyCpuRuntime } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { ROOM_BOOT } from '../tools/rop-audit/rop1-scene-cpu-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const FB = { indirect: { symbol: '_lcdG' } };
const SHOW = { x: 32, y: 97, w: 176, h: 206 };
const BASE = [200, 80, 32];
const LEFT = [[1, 313, 43, 15], [44, 314, 2, 14], [46, 315, 1, 13], [47, 316, 1, 12], [48, 318, 1, 10]];
const RIGHT = [[196, 313, 43, 15], [194, 314, 2, 14], [193, 315, 1, 13], [192, 316, 1, 12], [191, 318, 1, 10]];
const rect = ([x, y, w, h]) => ({ x, y, w, h });
const rgb = (r, color) => ({ call: 'DM_FillRectRGB', args: [FB, ...r, ...color] });
const alpha = (r, a, color = [0, 0, 0]) => ({ call: 'DM_FillRectAlphaRGB', args: [FB, ...r, a, ...color] });

// Constants are the independently read drawMap branches 0x4fffc/0x50120/
// 0x5008c/0x501bc with map8's actual show rect and camera step/thickness.
// The original parent-call trace below must confirm every one of these.
function coverShapes(direction, counter) {
  // Approved ROP1-B156 (S04-V02): the port spreads the Pack-1 body
  // proportionally over the span (the APK's step = floor(span/5) is 41/35 and
  // leaves a one-pixel sliver at counter 5). Counters 4..0 are identical.
  const span = direction < 3 ? 206 : 176;
  const length = Math.floor(span * counter / 5);
  const bands = [200, 140, 80].map((a, i) => {
    if (direction === 1) return { r: [32, 97 + length + i * 13, 176, 13], a };
    if (direction === 2) return { r: [32, 303 - length - (i + 1) * 13, 176, 13], a };
    if (direction === 3) return { r: [32 + length + i * 13, 97, 13, 206], a };
    return { r: [208 - length - (i + 1) * 13, 97, 13, 206], a };
  });
  const body = direction === 1 ? [32, 97, 176, length]
    : direction === 2 ? [32, 303 - length, 176, length]
      : direction === 3 ? [32, 97, length, 206] : [208 - length, 97, length, 206];
  return { bands, body };
}

function fillBase(ctx, mapOnly = false) {
  ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 240, 400);
  ctx.fillStyle = `rgb(${BASE})`;
  ctx.fillRect(...(mapOnly ? [32, 97, 176, 206] : [0, 0, 240, 400]));
}
function shapeRenderer(env) {
  const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
  renderer.clear = () => fillBase(renderer.ctx);
  // This shape seam deliberately excludes glyph rasterization. The native
  // name-owner trace still verifies both side geometries and alpha180.
  renderer.drawRunText = () => {};
  return { canvas, renderer, rgba: () => canvas.getContext('2d').getImageData(0, 0, 240, 400).data };
}

test('actual original owners and RGB565 CPU primitives confirm dialogue/name/closeup and all four cover frontiers', async () => {
  const commands = [{ watch: 'DM_FillRectAlphaRGB' }, ...ROOM_BOOT.map(call => ({ call }))];
  const reset = (mapOnly = false) => {
    commands.push(rgb([0, 0, 240, 400], [0, 0, 0]), rgb(mapOnly ? [32, 97, 176, 206] : [0, 0, 240, 400], BASE));
  };
  for (const [label, y, h] of [['standard', 328, 57], ['fullscreen', 2, 385]]) {
    reset(); commands.push({ call: 'GMenuFrame_drawDscBoxFrame', args: [1, y, h] }, { frame: label });
  }
  for (const [side, shapes] of [['left', LEFT], ['right', RIGHT]]) {
    commands.push({ call: 'EventMgr_drawNameBox', args: [1, 328, 0, side === 'left' ? 1 : 0] });
    reset(); commands.push(...shapes.map(r => alpha(r, 180, [255, 255, 255])), { frame: `name-${side}` });
  }
  // Pin the actual closeup-owner instruction; no clue pixels are substituted.
  const elf = readReviewedNative(readFileSync(resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(elf.read(0x36924, 4).readUInt32LE(), 0xe3a0e0c8, 'EventMgr_drawCloseUp: mov lr,#200');
  reset(); commands.push(alpha([0, 0, 240, 400], 200), { frame: 'closeup-dim' });

  for (const dir of [1, 2, 3, 4]) {
    commands.push({ call: 'onMsgLoadMap', args: [8] }, { call: 'Map_SetEffCoverIn', args: [5, dir] });
    // Genuine native procCamera advances 4,3,2,1,0; no memory/state writes.
    for (let counter = 4; counter >= 0; counter--) {
      commands.push({ call: 'procCamera' }, { call: 'drawMap' });
    }
    for (let counter = 4; counter >= 0; counter--) {
      const { bands, body } = coverShapes(dir, counter);
      reset(true);
      commands.push(...bands.map(b => alpha(b.r, b.a)), rgb(body, [0, 0, 0]), { frame: `cover-${dir}-${counter}` });
    }
  }
  const output = resolve(mkdtempSync(resolve(tmpdir(), 'rop1-dialogue-cover-')), 'native.json');
  const original = await runCpuJob(ROOT, commands, output);
  verifyCpuRuntime(original);
  const frames = new Map(original.observations.filter(o => o.frame).map(o => [o.frame, nativeFrameBytes(o)]));
  const parentArgs = original.observed_calls.filter(c => [0x3ac8c, 0x361f8, 0x3623c].includes(c.return_to)).map(c => c.args.slice(1, 9));
  assert.deepEqual(parentArgs, [
    [1, 328, 238, 57, 150, 0, 0, 0], [1, 2, 238, 385, 150, 0, 0, 0],
    ...[...LEFT, ...RIGHT].map(r => [...r, 180, 255, 255, 255]),
  ]);
  const coverParentArgs = original.observed_calls.filter(c => [0x50068, 0x50198, 0x500fc, 0x50238].includes(c.return_to)).map(c => c.args.slice(1, 9).map(n => n | 0));
  const expectedCoverArgs = [1, 2, 3, 4].flatMap(dir => [4, 3, 2, 1, 0].flatMap(counter => coverShapes(dir, counter).bands.map(b => [...b.r, b.a, 0, 0, 0])));
  assert.deepEqual(coverParentArgs, expectedCoverArgs, 'Every expected strip comes from actual original drawMap, including counter0');

  const env = createSoftwareCanvas(ROOT);
  try {
    const { renderer, canvas, rgba } = shapeRenderer(env), ctx = renderer.ctx;
    const equal = label => assert.equal(compare565(frames.get(label), rgba()).different_pixels, 0, label);
    for (const [label, y, h] of [['standard', 328, 57], ['fullscreen', 2, 385]]) {
      renderer.paintComposedScene({ state: { frame: { x: 1, y, w: 238, h, fillAlpha: 150 / 255, border: '#aaa' } } });
      equal(label);
    }
    for (const [side, shapes] of [['left', LEFT], ['right', RIGHT]]) {
      renderer.paintComposedScene({ state: { name: { text: '', x: 0, y: 0, box: rect(shapes[0]), slants: shapes.slice(1).map(rect) } } });
      equal(`name-${side}`);
    }
    renderer.paintComposedScene({ state: { closeup: { x: 0, y: 0 } }, closeupImage: env.createCanvas(1, 1) });
    equal('closeup-dim');
    for (const dir of [1, 2, 3, 4]) for (const counter of [4, 3, 2, 1, 0]) {
      fillBase(ctx, true);
      ctx.save(); ctx.beginPath(); ctx.rect(32, 97, 176, 206); ctx.clip();
      renderer.paintMapEffect({ kind: 'coverIn', type: 5, speed: dir, counter, total: 5, showX: 32, showY: 97, showW: 176, showH: 206 });
      ctx.restore(); equal(`cover-${dir}-${counter}`);
    }
    // Negative controls: exact previous Canvas /255 name shape and omitted
    // counter0 frontier must both fail against the untouched native output.
    fillBase(ctx); ctx.fillStyle = '#fff'; ctx.globalAlpha = 180 / 255;
    for (const r of LEFT) ctx.fillRect(...r);
    ctx.globalAlpha = 1;
    assert.ok(compare565(frames.get('name-left'), rgba()).different_pixels > 0);
    fillBase(ctx, true);
    assert.equal(compare565(frames.get('cover-1-0'), rgba()).different_pixels, 6864, 'Three176x13 strips cannot disappear at counter0');
    assert.equal(canvas.width, 240);
  } finally { env.restore(); }
});

test('cover alpha bands use the LCD bounds when they overhang the map show rectangle', () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const { renderer, rgba } = shapeRenderer(env), ctx = renderer.ctx;
    // drawMap 0x4fffc/0x50120/0x5008c/0x501bc submits full strips;
    // DM_FillRectAlphaRGB 0x32b50..0x32bb4 clips them only to the LCD.
    // A bright exterior exposes the darkening that black margins conceal.
    for (const dir of [1, 2, 3, 4]) for (const counter of [0, 4, 5]) {
      ctx.fillStyle = '#ef7357'; ctx.fillRect(0, 0, 240, 400);
      const before = Uint8ClampedArray.from(rgba());
      ctx.save(); ctx.beginPath(); ctx.rect(SHOW.x, SHOW.y, SHOW.w, SHOW.h); ctx.clip();
      renderer.paintMapEffect({ kind: 'coverIn', type: 5, speed: dir, counter, total: 5, showX: SHOW.x, showY: SHOW.y, showW: SHOW.w, showH: SHOW.h });
      ctx.restore(); const after = rgba();
      for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
        if (x >= 32 && x < 208 && y >= 97 && y < 303) continue;
        const p = (y * 240 + x) * 4;
        const band = coverShapes(dir, counter).bands.find(({ r: [bx, by, w, h] }) =>
          x >= bx && x < bx + w && y >= by && y < by + h);
        const expected = [...before.subarray(p, p + 4)];
        if (band) {
          expected[0] = (((expected[0] >> 3) << 3) * (255 - band.a) >> 11) << 3;
          expected[1] = (((expected[1] >> 2) << 2) * (255 - band.a) >> 10) << 2;
          expected[2] = (((expected[2] >> 3) << 3) * (255 - band.a) >> 11) << 3;
        }
        assert.deepEqual([...after.subarray(p, p + 4)], expected, `dir${dir}/counter${counter} exterior(${x},${y})`);
      }
    }
  } finally { env.restore(); }
});
