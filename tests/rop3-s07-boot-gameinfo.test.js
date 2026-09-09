/** S07-01: Boot GameInfo rating splash (71 white frames with IMG_GRADE_12 + IMG_GAME_GRADE).
 *
 * Native evidence:
 * - onStartApp @ 0x84e8c: 0x84ef0 bl GameInfo_Initialize (0x3fa0c)
 * - GameInfo_Initialize @ 0x3fa0c: MainFrame[0]=0 @ 0x3fa1c; GM_LoadImage _imgGrade12 'i/IMG_GRADE_12' @ 0x3fa34,
 *   _imgViolence 'i/IMG_GAME_GRADE' @ 0x3fa48; tail b GameInfo_SetElementFunc
 * - GameInfo_Render @ 0x40468: white DM_FillRectRGB (mvn #0xff000000) @ 0x404a0;
 *   GM_DrawEffect _imgGrade12 (W-0x49=167, 2) anchor 0x21 @ 0x40528 (top-left: 97, 2);
 *   _imgViolence (W-2=238, 2) anchor 0x21 @ 0x40584 (top-left: 168, 2);
 *   cmp MainFrame[0], #0x46 (70) @ 0x40590, bgt GameInfo_Finalize @ 0x40448
 * - GameInfo_Finalize @ 0x40448: counter=0, GameInfo_freeRes, mov r0, #1, b EAFrame_OnMsgOpen @ 0x40464
 * - MainFrame_Process @ 0x6e4d8 increments MainFrame[0] before Render @ 0x6e514 => counters 1..71 drawn.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

async function bootPack3Splash() {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle]); },
    drawImage(img, x, y) { ops.push(['drawImage', img.__id ?? 'unknown', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y, this.fillStyle]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  const renderer = {
    ctx,
    ops,
    createBitmapFont() { return null; },
    getCanvas() { return ctx; },
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const status = { text: '' };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: (t) => { status.text = t; }, splash: true,
  });
  return { boot, renderer, status, ops };
}

test('S07-01: GameInfo rating splash runs for 71 frames with white fill and IMG_GRADE_12 + IMG_GAME_GRADE', async () => {
  const { boot, ops } = await bootPack3Splash();

  // Cold boot starts at GameInfo phase (onStartApp @ 0x84ef0 -> GameInfo_Initialize @ 0x3fa0c)
  assert.equal(boot.splashPhase(), 'gameinfo', 'initial splash phase must be gameinfo');

  for (let f = 1; f <= 71; f += 1) {
    ops.length = 0;
    boot.stepMainFrame(); // MainFrame_Process @ 0x6e4d8 before Render @ 0x6e514
    const r = await boot.paintTitle();
    assert.equal(r, 'splash', `frame ${f} must return splash`);
    if (f < 71) {
      assert.equal(boot.splashPhase(), 'gameinfo', `frame ${f} must be in gameinfo phase`);
    }
    assert.equal(boot.mainFrameNo(), f < 71 ? f : 0, `frame ${f} counter check`);

    // Input must be swallowed by MainFrame_NullKey during GameInfo
    assert.equal(boot.titleKey(-5), 'splash', 'key during GameInfo must be swallowed');

    // Audit check: 1 white fillRect, and 2 gm-images at native coords
    const audit = boot.titleLastAudit()?.audit ?? [];
    assert.deepEqual(audit.map((a) => a.kind), ['clear', 'gm-image', 'gm-image'], `frame ${f} audit kinds`);
    assert.equal(audit[1].bank, 'GRADE');
    assert.equal(audit[1].x, 97); // 240 - 73 - 70 = 97
    assert.equal(audit[1].y, 2);
    assert.equal(audit[2].bank, 'GAME_GRADE');
    assert.equal(audit[2].x, 168); // 240 - 2 - 70 = 168
    assert.equal(audit[2].y, 2);

    // Canvas ops check: white fillRect
    const fill = ops.find((o) => o[0] === 'fillRect');
    assert.ok(fill, 'white fillRect must be present');
    assert.equal(fill[5], '#ffffff', 'fillRect must be white');
  }

  // After 71 frames, GameInfo_Finalize @ 0x40448 zeroes the MainFrame counter and transitions
  assert.equal(boot.mainFrameNo(), 0, 'GameInfo_Finalize zeroes the counter');
  assert.notEqual(boot.splashPhase(), 'gameinfo', 'phase must exit gameinfo after 71 frames');
});
