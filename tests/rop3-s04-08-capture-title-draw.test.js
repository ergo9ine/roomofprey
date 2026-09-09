/** S04-08 — the GameMenu snapshot and the op62 title load perform their extra
 *  native room draw before blurring.
 *
 *  Native: GameMenu_OnMsgOpen @0x59108 hides the cursor (@0x59150/@0x59154),
 *  loads the menu resources (@0x59158), then Map_drawMap(0) @0x5915c/@0x59160
 *  BEFORE DM_BoxBlurLCD(lcd,2) @0x59174. GameFrame_loadTitleImg @0x4fbe0
 *  makes its offscreen buffer @0x4fc1c, Map_drawMap(0) @0x4fc20/@0x4fc24,
 *  DM_BoxBlurLCD(lcd,1) @0x4fc38, then stores the banner state byte
 *  ([em+0x41d] @0x4fc58). Both draws use hold 0, so the kept object cells
 *  advance (@0x83c1c-@0x83c48 / @0x83d94-@0x83dd0) and the kind-5 arm runs
 *  ParticleOnIdle @0x83e8c.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGED, SKIP_NATIVE, word, bootPack3, scene1TitleDone } from './helpers/rop3-s04-boot.js';

test('S04-08 native words: capture / title-load draw before their blur', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x5915c), 0xe3a00000, 'GameMenu_OnMsgOpen @0x5915c mov r0,#0');
  assert.equal(word(0x59160), 0xeb007023, 'GameMenu_OnMsgOpen @0x59160 bl Map_drawMap(0)');
  assert.equal(word(0x59174), 0xebff8ce7, 'GameMenu_OnMsgOpen @0x59174 bl DM_BoxBlurLCD(...,2)');
  assert.equal(word(0x4fc24), 0xeb009572, 'GameFrame_loadTitleImg @0x4fc24 bl Map_drawMap(0)');
  assert.equal(word(0x4fc38), 0xebffb236, 'GameFrame_loadTitleImg @0x4fc38 bl DM_BoxBlurLCD(...,1)');
  assert.equal(word(0x83dd0), 0xe5c76044, 'Objects_drawObject @0x83dd0 strb the advanced kind-3 cell');
});

test('S04-08 GameMenu capture redraws the room at the existing MainFrame parity before the blur', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  const original = S._world3DrawMap.bind(S);
  let draws = 0;
  S._world3DrawMap = (...args) => { draws += 1; return original(...args); };
  const before = { mf: S._mainFrameCount | 0, clock: S._particleClockMs ?? 0 };
  await boot.captureGameMenuSnapshot({ elapsedMs: 52 });
  assert.equal(draws, 1, 'GameMenu_OnMsgOpen @0x59160 Map_drawMap(0) is a real draw');
  assert.equal(S._mainFrameCount | 0, before.mf, 'a capture draw inside the frame reuses the MainFrame parity');
  assert.equal((S._particleClockMs ?? 0) - before.clock, 52, 'its particle idles use the current wall time');
});

test('S04-08 op62 load runs its extra Map_drawMap(0) before the ordinary event frame', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(1); // F0 op62 = GameFrame_loadTitleImg @0x4fbe0
  assert.equal(S.wait, 'title', 'the title banner owns the frame');
  assert.ok(Array.isArray(S.world3ExtraFrames), 'the loader draw was recorded');
  assert.equal(S.world3ExtraFrames.length, 1, 'one extra Map_drawMap(0) @0x4fc24 in that frame');
  assert.ok(S.world3ExtraFrames[0].some((o) => o.op === 'mapImg' || o.op === 'object'), 'it is a real room draw');
  await boot.renderRoom({ animate: false });
  assert.equal(S.world3ExtraFrames.length, 0, 'the next paint consumes the recorded pass (cell step once)');
});
