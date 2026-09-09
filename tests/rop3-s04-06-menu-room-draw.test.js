/** S04-06 — inventory / HUD notebook menus redraw the live room every frame.
 *
 *  Native: QuickMenu_Render @0x89b6c calls Map_drawMap(0) unconditionally at
 *  @0x89b78/@0x89b80; MiniMap_Render @0x86bd0 at @0x86bdc/@0x86be4; the
 *  in-game branch of MissionMenu_Render @0x8784c at @0x87870/@0x87874.
 *  Map_drawMap's kind-5 par walk @0x758b0 -> Objects_drawObject @0x83e8c ->
 *  ParticleOnIdle @0x85a78 advances the ambient particles; the kept
 *  kind-1/kind-3 cells advance at @0x83c1c-@0x83c48 / @0x83d94-@0x83dd0
 *  (hold 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT, STAGED, SKIP_NATIVE, word, bootPack3, scene1TitleDone } from './helpers/rop3-s04-boot.js';

test('S04-06 native words: every menu Render calls Map_drawMap(0)', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x89b78), 0xe3a00000, 'QuickMenu_Render @0x89b78 mov r0,#0 (drawCursor)');
  assert.equal(word(0x89b80), 0xebffad9b, 'QuickMenu_Render @0x89b80 bl Map_drawMap');
  assert.equal(word(0x86be4), 0xebffb982, 'MiniMap_Render @0x86be4 bl Map_drawMap');
  assert.equal(word(0x87870), 0xe3a00000, 'MissionMenu_Render @0x87870 mov r0,#0');
  assert.equal(word(0x87874), 0xebffb65e, 'MissionMenu_Render @0x87874 bl Map_drawMap');
  assert.equal(word(0x758b0), 0xeb003881, 'Map_drawMap @0x758b0 bl Objects_drawObject (par, kind 5)');
  assert.equal(word(0x83e8c), 0xeb0006f9, 'Objects_drawObject @0x83e8c bl ParticleOnIdle');
  assert.equal(word(0x83c24), 0xe3130001, 'Objects_drawObject @0x83c24 tst MainFrame,#1 (kind-1 gate)');
});

test('S04-06 inventory/HUD notebook paints run a real Map_drawMap(0) with menu-frame time', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  const original = S._world3DrawMap.bind(S);
  let draws = 0;
  S._world3DrawMap = (...args) => { draws += 1; return original(...args); };
  const paper = { paperMot: 0, drawPaper: () => ({ ops: [], events: [], hidden: false }), isMoving: () => false, changePaperState() {} };

  const beforeNb = { mf: S._mainFrameCount | 0, clock: S._particleClockMs ?? 0 };
  draws = 0;
  await boot.paintNotebookHud({ describe: () => [], paper, text: () => '', cat: null, elapsedMs: 41 });
  assert.equal(draws, 1, 'MissionMenu_Render/MiniMap_Render draw the live room every frame (@0x87874/@0x86be4)');
  assert.equal((S._mainFrameCount | 0) - beforeNb.mf, 1, 'MainFrame_Process @0x6e4d8 counts the menu frame');
  assert.equal((S._particleClockMs ?? 0) - beforeNb.clock, 41, 'ParticleOnIdle reads the current wall time');

  const bag = Array.isArray(S.game.itemSlots) ? S.game.itemSlots : [];
  const q = {
    bag: Array.from({ length: 16 }, (_, i) => (Number.isInteger(bag[i]) ? bag[i] : -1)),
    state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1, mergeItem: -1, partner: -1,
    menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
  const beforeQ = { clock: S._particleClockMs ?? 0 };
  draws = 0;
  const out = await boot.paintQuickMenu({
    q, snapshot: null, text: () => '', itemName: () => '', itemDsc: () => '', charAt: () => -1,
    charName: () => '', charJob: () => '', elapsedMs: 41,
  });
  assert.equal(draws, 1, 'QuickMenu_Render @0x89b80 draws the live room every frame');
  // QuickMenu_initFrame @0x87e64 -> MainFrame_InitFrame @0x6e4c4 zeroes the
  // shared counter; the SAME frame's Render reads the bag frame (0), it does
  // not count a second time (review P3L1-INT-01 item 4).
  assert.equal(S._mainFrameCount | 0, q.frame | 0, 'the bag frame uses the shared MainFrame counter');
  assert.equal((S._particleClockMs ?? 0) - beforeQ.clock, 41, 'the bag frame advances the particle wall clock');
  assert.ok(out.roomOps.includes('mapImg'), 'the painted frame is the fresh room draw, not a cached replay');
});

test('S04-06 host pump hands the slice wall ms to the QuickMenu / notebook Renders', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(app, /rop3QuickMenuSlice\(menuSliceMs\)/, 'QuickMenu_Render frame gets MC_knlCurrentTime');
  assert.match(app, /rop3NotebookSlice\(menuSliceMs\)/, 'MissionMenu/MiniMap frames get MC_knlCurrentTime');
  assert.match(app, /rop3\.paintQuickMenu\(\{[\s\S]{0,160}elapsedMs,/, 'the bag paint receives it');
  assert.match(app, /rop3\.paintNotebookHud\(\{[\s\S]{0,160}elapsedMs,/, 'the notebook paint receives it');
});
