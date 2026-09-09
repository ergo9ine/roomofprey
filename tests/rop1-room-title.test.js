import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { Renderer, titleBannerPlan } from '../src/render/renderer.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { roomTitleCommands, TITLE_MAPS } from '../tools/rop-audit/rop1-room-title-cpu-audit.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

test('room title half-screen coordinates and left-name selector are pinned to original ARM', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x34c2c, 0xe584e04c], [0x34c30, 0xe584c050], [0x35f28, 0xe1a070c9],
    [0x35f9c, 0xe1a0300a], [0x35fa0, 0xe287101a], [0x35fa8, 0xe3a00001], [0x4f68c, 0xe5936010], [0x38aa8, 0xe3a02017],
    [0x35edc, 0xe3a0c0ff], [0x35ee8, 0xe3a0c005], [0x3fb44, 0x104c20c2]])
    assert.equal(native.read(at, 4).readUInt32LE(), word, at.toString(16));
});

test('native room banner has all 24 phases and is independent of map dimensions', () => {
  const ys = [153, 157, ...Array(19).fill(161), 165, 169];
  for (let counter = 1; counter <= 23; counter++) {
    const p = titleBannerPlan(counter, 99, 303, 3, true);
    assert.deepEqual(p, titleBannerPlan(counter, 640, 348, 3, true));
    assert.equal(p.bandY, ys[counter - 1]); assert.equal(p.half, 60);
    assert.equal(p.bandAlpha, [1, 23].includes(counter) ? 50 : [2, 22].includes(counter) ? 130 : 190);
    if (counter >= 3 && counter <= 21) {
      assert.deepEqual(p.decor.icon, { art: 'p/RMFL3', child: 0, x: 60, y: 163, anchor: 0x21 });
      assert.deepEqual(p.decor.line1, { x: 66, y0: 161, y1: 183 });
      assert.deepEqual(p.decor.line2, { x: 77, y0: 172, y1: 191 });
      assert.deepEqual(p.decor.text, { x: 86, y: 176 });
    } else assert.equal(p.decor, null);
  }
  assert.equal(titleBannerPlan(0, 240, 348, 3, true), null);
  assert.equal(titleBannerPlan(10, 240, 348, 3).bandY, 309, 'other callers keep legacy policy');
});

test('only room-banner name drops floor; save/title notifications retain existing names', () => {
  const ctx = vm.createContext({ maps: new Map([[17, { floor: '3층', name: '액자의방' }]]) });
  vm.runInContext(extractHostFunctions(readFileSync('src/app.js', 'utf8'), ['mapTitleText']).source, ctx);
  assert.equal(ctx.mapTitleText(17), '3층 액자의방');
  assert.equal(ctx.mapTitleText(17, { roomBanner: true }), '액자의방');
  assert.equal(ctx.mapTitleText(999, { roomBanner: true }), null);
});

test('CPU title oracle starts original opcode and never writes native counters/geometry', () => {
  const commands = roomTitleCommands();
  assert.equal(commands.filter(c => c.call === 'EventMgr_onFunctions').length, TITLE_MAPS.length);
  assert.ok(commands.filter(c => c.call === 'EventMgr_onFunctions').every(c => JSON.stringify(c.args) === '[28,0]'));
  assert.equal(commands.filter(c => c.frame).length, 24 * TITLE_MAPS.length);
  assert.equal(commands.filter(c => c.call === 'EvetMgr_drawMapTitle').length, 24 * TITLE_MAPS.length);
  assert.ok(commands.every(c => !c.write));
});

test('actual native title painter uses fading odd-width floor art, RGB font colors and left anchor', async () => {
  const env = createSoftwareCanvas(process.cwd());
  try {
    for (const width of [22, 25, 26]) for (const counter of [21, 20, 19, 4, 3]) {
      const canvas = env.createCanvas(240, 400), badge = env.createCanvas(width, 16);
      badge.getContext('2d').fillStyle = '#fff'; badge.getContext('2d').fillRect(0, 0, width, 16);
      const renderer = new Renderer(canvas), glyphs = [];
      renderer.setFont({ drawLine(ctx, text, x, y, opts) { glyphs.push({ text, x, y, color: opts.color, alpha: ctx.globalAlpha }); } });
      await renderer.render({ screen: 'scene', map: null, overlay: { opacity: 1, color: 'rgb(112,80,144)' },
        title: { counter, nativeRgb565: true, showW: 240, showBottom: 348, floor: 3, text: 'X', badgeImage: badge } });
      // Approved ROP1-B155 (S04-V01): the APK double-halves the width
      // (GM_CalcAnchorR 0x3fb44 + GM_CalcAnchor 0x3fabc), putting odd-width
      // badges one pixel right; the port right-anchors every badge at x=60.
      // Approved ROP1-B268 (S04-01): native badge fades to a/255 and left divider to round(163*a/255).
      const left = 60 - width, context = canvas.getContext('2d');
      const intensity = [3, 21].includes(counter) ? 50 : [4, 20].includes(counter) ? 150 : 255;
      const bg = [...context.getImageData(left - 1, 163, 1, 1).data];
      const badgePx = [...context.getImageData(left, 163, 1, 1).data];
      assert.deepEqual(bg, [24, 20, 32, 255], 'pixel left of badge is the overlay background');
      assert.deepEqual(badgePx, intensity === 255 ? [255, 255, 255, 255] : bg.map((c, i) => i === 3 ? 255 : Math.round(c + (255 - c) * intensity / 255)), 'badge blends the overlay background by exactly intensity/255');
      assert.deepEqual(glyphs, [{ text: 'X', x: 86, y: 176, color: `rgb(${intensity},${intensity},${intensity})`, alpha: 1 }]);
      const gray = Math.round(163 * intensity / 255);
      assert.deepEqual([...context.getImageData(66, 161, 1, 1).data], [gray, gray, gray, 255]);
    }
  } finally { env.restore(); }
});
