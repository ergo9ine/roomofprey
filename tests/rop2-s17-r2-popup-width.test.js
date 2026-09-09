/** S17-01 (round 2) — Game-over QuikSave popup text centres with HF_GetWidth.
 *
 * Native (libroomofprey2.arm32):
 *  - QuikSave_Render @0x465e4 calls MenuFrame_drawPopupOnlyMsg @0x46650.
 *  - MenuFrame_drawPopupOnlyMsg @0x62f58 calls HF_DrawTextAnchorH @0x62fb8
 *    at (cx = _lcdG[0x48] = 120, y = _popMsg[0xc] + 4 = 194, mode = 1).
 *  - HF_DrawTextAnchorH @0x55f00 mode 1 (@0x55f14 -> @0x55f78) calls
 *    HF_GetWidth @0x524dc (@0x55f80), shifts signed 16-bit width >> 1
 *    (@0x55f84-0x55f88), and subtracts from cx (@0x55f4c rsb).
 *  - HF_GetWidth2 @0x523cc seeds its accumulator at 1 (mov sl,#1 @0x523fc)
 *    and adds (REAL_WIDTH + 1) per displayed glyph (@0x52464-0x5246c: 11 per
 *    Hangul, 6 per ASCII).
 *  - T_SYS[0x12] "콜렉션 저장중" (6 Hangul + 1 space) = 1 + 66 + 6 = 73 ->
 *    120 - (73 >> 1) = 84.
 *  - T_SYS[0x13] "콜렉션 저장완료" (7 Hangul + 1 space) = 1 + 77 + 6 = 84 ->
 *    120 - (84 >> 1) = 78 (not 79 from an unseeded 83-px sum).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { layoutRoP2Text, rop2HfGetWidth } from '../src/render/rop2/text.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));

function spritePayload(name) {
  const entry = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(entry?.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const rec = manifest.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const logoRec = parseSpriteRecord(spritePayload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const glyphSizes = childSizes('i/IMG_GA_OV');

test('S17-01 game-over popup centres T_SYS[0x12]/T_SYS[0x13] with HF_GetWidth (x=84 saving, x=78 saved)', () => {
  const pageDraws = [];
  const ctx2d = {
    globalAlpha: 1,
    fillStyle: '',
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
  const assets = {
    banks: { GOV: [{ width: 122, height: 162 }] },
    sprites: { GA_OV: logoRec },
    spriteImages: { GA_OV: glyphSizes.map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })) },
    font: {
      font: { drawGlyph: () => 0 },
      layout: layoutRoP2Text,
      drawPage: (_ctx, _font, page, drawX, drawY) => {
        pageDraws.push({ text: page.lines[0]?.items.map((it) => it.char).join('') ?? '', x: drawX, y: drawY });
      },
    },
  };

  const adapter = createRoP2GameOverAdapter({
    ctx: ctx2d,
    gameTickMs: 50,
    content: () => contentJson,
    assets: () => assets,
    session: {
      gameoverFlushEndings: () => true,
      gameoverResolve: () => {},
      gameoverFinish: () => {},
    },
  });

  assert.equal(adapter.mount({ endingId: 7 }), true);

  // Advance through the 57 pre-modal frames (draws 1..57).
  for (let i = 0; i < 57; i += 1) {
    adapter.tick(50);
    adapter.paint();
  }
  assert.equal(pageDraws.length, 0, 'pre-modal frames draw no popup text');

  // Render 58: SysMenu_ProcessSave 3 -> 2 paints T_SYS[0x12] "콜렉션 저장중".
  adapter.tick(50);
  const savingAudit = adapter.paint();
  const savingMsg = savingAudit.ops.find((o) => o.kind === 'popup-msg');
  assert.equal(rop2HfGetWidth('콜렉션 저장중'), 73);
  assert.deepEqual(savingMsg, { kind: 'popup-msg', x: 84, y: 194, text: '콜렉션 저장중' });
  assert.deepEqual(pageDraws.at(-1), { text: '콜렉션 저장중', x: 84, y: 194 });

  // Render 59: SysMenu_ProcessSave 2 -> 1 paints T_SYS[0x13] "콜렉션 저장완료".
  adapter.tick(50);
  const savedAudit = adapter.paint();
  const savedMsg = savedAudit.ops.find((o) => o.kind === 'popup-msg');
  assert.equal(rop2HfGetWidth('콜렉션 저장완료'), 84);
  assert.deepEqual(savedMsg, { kind: 'popup-msg', x: 78, y: 194, text: '콜렉션 저장완료' });
  assert.deepEqual(pageDraws.at(-1), { text: '콜렉션 저장완료', x: 78, y: 194 });
});
