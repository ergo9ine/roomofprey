/** Pack 2 S07-V01 review regression (round 3 follow-up): the earlier title-only
 *  HF pen cache went stale across gameplay. The production host now shares ONE
 *  pen object between the in-game menu painter and the title adapter
 *  (HF_SetColor @0x52c50 stores the single global pen word), so the
 *  quit-to-title handoff carries the pen QuitGame_Render actually left.
 *
 *  Native libroomofprey2.arm32:
 *   - QuitGame_Render @0x483fc: with _isQuitGame == 0 (아니오 selected,
 *     QuitGame_OnMsgOpen @0x45bd8 seeds it) @0x4851c `mvneq sl,#0xff000000`
 *     makes sl white, @0x48560 `mov r0,sl` and @0x48564 `bl HF_SetColor`
 *     (@0x52c50) leave the global pen 0xffffff for the final 아니오 label
 *     @0x485a0. With _isQuitGame != 0 the final pen is the 0x5c6050 literal
 *     @0x485d4 instead.
 *   - QuitGame_KeyPressed @0x462bc: Left/Right only toggle _isQuitGame; the
 *     예-OK arm releases the BGM (@0x46348) and tails
 *     LoadFrame_setLoadWhat(5) (@0x46354) without drawing or calling
 *     HF_SetColor.
 *   - MenuFrame_Render @0x63e24 (title main menu after the quit) paints the
 *     backdrop @0x63e60 and six sprite rows @0x63eec — no HF_SetColor.
 *   - ResReQ_Render @0x74a34 state 1 draws T_MAINM[36] via
 *     HF_DrawTextAnchorH2 @0x74cf8 BEFORE its white HF_SetColor
 *     (@0x74d28..@0x74d2c), so the first '저장했습니다.' body inherits the pen
 *     the last rendered frame left.
 *
 *  This file drives the real production host (?game=2) end to end: a cold
 *  boot, a real New Game with its map-0 auto-save, an idle room, the in-game
 *  Sys/Quit confirmation painted once with the native default 아니오, then the
 *  fast quit-to-title -> Start -> Restart -> 예 -> ResReQ 예 path before the
 *  next timer callback. It is a separate FILE because bootS08Host imports the
 *  app module once per process (a second boot in the same file reuses it). */
import test from 'node:test';
import assert from 'node:assert/strict';

import { rop2GlyphInk } from '../src/render/rop2/text.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

async function recordGlyphInks(ctx2d, bands, runFn) {
  const orig = ctx2d.fillRect;
  const recorded = bands.map(() => new Set());
  ctx2d.fillRect = function captureGlyphPixel(x, y, w, h) {
    if (w === 1 && h === 1) {
      bands.forEach(([yMin, yMax], idx) => {
        if (y >= yMin && y <= yMax) recorded[idx].add(String(this.fillStyle));
      });
    }
    return orig.call(this, x, y, w, h);
  };
  try {
    await runFn();
  } finally {
    ctx2d.fillRect = orig;
  }
  return recorded.map((s) => [...s]);
}

test('S07-V01 regression: ordinary New Game -> quit -> fast Restart at the title inherits the white QuitGame pen', { timeout: 120000 }, async () => {
  const host = await bootS08Host({ stepMs: 50 });
  const { dataset: d, key, pump } = host;

  // Cold boot -> New Game (its map-0 auto-save) -> skip the prologue to an idle room.
  await host.toTitleMenu();
  await host.openStartMenu();
  await pump(2);
  key('Enter');
  await pump(2);
  key('#');
  for (let i = 0; i < 1600 && d().rop2State !== 'idle'; i += 1) {
    if (['wait:dialogue', 'wait:select', 'wait:popup'].includes(d().rop2State)) key('Enter');
    await pump(2);
  }
  assert.equal(d().rop2State, 'idle', 'new game reaches an idle room');
  await pump(3);

  // In-game menu: Escape -> Sys tab -> Quit row -> quit confirmation painted
  // once with the native default 아니오 selected (QuitGame_OnMsgOpen @0x45bd8).
  key('Escape');
  await host.waitFor((x) => x.rop2Menu === 'open', 'in-game menu');
  for (let i = 0; i < 12 && d().rop2MenuTab !== '5'; i += 1) { key('ArrowLeft'); await pump(8); }
  key('Enter');
  await pump(6);
  for (let i = 0; i < 12 && d().rop2MenuSel !== '3'; i += 1) { key('ArrowDown'); await pump(8); }
  key('Enter');
  await pump(6);
  const quitPaint = JSON.parse(d().rop2MenuPaint ?? 'null');
  assert.equal(quitPaint?.meta?.quitConfirm?.v, 0, 'quit confirmation painted with 아니오 selected');

  // Fast Left (예), OK before any timer callback: native QuitGame_KeyPressed
  // releases the BGM and setLoadWhat(5) @0x46348/@0x46354 without drawing, so
  // the white pen left by the No-selected render is still current.
  key('ArrowLeft');
  key('Enter');
  await host.waitFor((x) => x.rop2State === 'title', 'quit to title');
  assert.notEqual(d().rop2TitlePhase, 'menu', 'loader retains ownership before scheduled Process');
  await pump(1); // Native LoadFrame_Process(5) -> MenuFrame_OnMsgOpen(1) mounts main menu
  assert.equal(d().rop2TitlePhase, 'menu', 'quit returns to the title main menu');

  // Start -> Restart -> 예 -> ResReQ 예 before the next timer callback.
  for (const k of ['Enter', 'ArrowDown', 'Enter', 'ArrowLeft', 'Enter', 'ArrowLeft', 'Enter']) key(k);
  assert.equal(d().rop2TitlePhase, 'resreq');
  assert.equal(d().rop2TitleEvent, 'resreq-saved');

  // First scheduled ResReQ state-1 Render: the body at y=205..217 inherits the
  // real native pen (white), not a stale title StartMenu colour.
  const [firstBodyInks] = await recordGlyphInks(host.canvas.context2d, [[205, 217]], () => pump(1));
  assert.equal(d().rop2TitleSel, 'resreq:1,1');
  assert.deepEqual(firstBodyInks, [rop2GlyphInk('#ffffff')],
    'post-quit fast Restart must inherit the white native QuitGame HF pen');
});
