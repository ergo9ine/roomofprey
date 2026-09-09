/** S19-V02 — the tutorial prompt's arrow keeps counting through the in-game menu.
 *
 *  Native MainFrame_Process @0x6e4d8 (`bl MainFrame_Get`; `[r0] += 1`, back to 0 once the old
 *  value passed 1000 — @0x6e4e0-@0x6e504) runs once per timer callback for EVERY owner,
 *  GameMenu included; the only resets are MainFrame_InitFrame and initTextBox @0x48bdc.
 *  GameMenu_Close @0x5671c selects EventMgr_OnMsgEvent @0x41f54 for a parked select and
 *  neither it nor GameMenu_OnMsgOpen @0x59108 touches the word. The next prompt draw
 *  (EventMgr_drawDnArrow @0x42204: MainFrame_Get()[0] % 10 <= 4 draws children 0x11/0x12)
 *  therefore sees the count advanced by every menu frame (the closing frame included), and the
 *  closing repaint of that same callback runs no second MainFrame_Process.
 *  The port's arrow clock was stepped only by animated room paints, so the menu frames were
 *  lost and the closing repaint added one private step.
 *
 *  Drive: the production rop3GameMenuSlice, rop3CloseGameMenu, rop3RenderRoomWithBand and
 *  rop3PaintRoomAndDialogue from src/app.js (executed from the source) over the real pack-3 boot and the
 *  shipped opening's tutorial question (scene 0 / F1 pc585 op90).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { bootPack3 } from './helpers/rop3-boot-fixture.js';
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const wanted = new Set(['rop3GameMenuSlice', 'rop3CloseGameMenu', 'rop3RenderRoomWithBand']);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true })));
for (const name of wanted) assert.ok(found.has(name), `missing production function ${name}`);

const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

test('S19-V02: GameMenu frames advance the prompt arrow clock; the closing repaint adds none', async () => {
  const { boot } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  boot.enterScene(0);
  for (let i = 0; i < 3000 && s.wait !== 'select'; i += 1) {
    if (s.wait === 'dialogue') {
      boot.paintDialogue(s.dialogue.rawText, { mode: s.dialogue.mode ?? 0, opcode: s.dialogue.opcode ?? null, frameNo: 0 });
      if (boot.completeDialogueReveal() === 'close') s.advanceDialogue(); else s.tick(50);
    } else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  assert.equal(s.select.opcode, 90, 'the tutorial question');
  const text = s.dialogue.rawText;

  // ---- the select owner's frames (the pump's rop3GameSlice select arm) -------------------------
  const host = createRoP3RepaintHost(boot);
  const marker = () => host.canvas.dataset.rop3DialogueMarker;
  const selectFrame = async () => { await host.rop3PaintRoomAndDialogue(text); return marker(); };
  let shown = 'none';
  for (let i = 0; i < 200 && !(shown.startsWith('on') || shown === 'off'); i += 1) {
    shown = await selectFrame(); // typing, then the fully revealed prompt with its arrow
    if (shown === 'none') await settle(2);
  }
  assert.ok(shown.startsWith('on') || shown === 'off', 'the fully typed prompt shows its next-page arrow');
  const pre = [];
  for (let i = 0; i < 12; i += 1) pre.push(await selectFrame());
  const isOn = (m) => m.startsWith('on');
  // the shared word modulo 10 at the first observed frame: one offset must explain all 12 frames
  const offsets = [];
  for (let o = 0; o < 10; o += 1) if (pre.every((m, i) => isOn(m) === (((o + i) % 10) <= 4))) offsets.push(o);
  assert.equal(offsets.length, 1, `the pre-menu arrow follows one 5-on/5-off clock (${pre.join(' ')})`);
  const [offset] = offsets;
  const model = (index) => (((offset + index) % 10) <= 4);

  // ---- the GameMenu owner: open, idle and close frames ----------------------------------------
  const MENU_FRAMES = 16; // six open + five idle + five close callbacks
  let menuFrame = 0;
  const c = {
    rop3: {
      ...boot,
      paintGameMenuFrame: async () => {
        menuFrame += 1;
        return { events: menuFrame === MENU_FRAMES ? ['closed'] : [], state: 4, paperMot: 0, cm: null };
      },
    },
    rop3Shell: { menu: { snapshot: {}, ui: {}, paper: {}, tab: 0, closing: 'fade' }, leaf: null },
    rop3GameMenuBusy: false,
    rop3GameStarted: true,
    canvas: { dataset: {} },
    rop3SelectPopupLive: () => true,
    rop3GameFrameSetElement: () => {},
    publishRoP3RoomStats: () => {},
    paintRoP3HudBandFromLoop: async () => {},
    rop3WaitFrameRepainted: false,
    rop3Host: { saves: { status: () => null }, audio: { handle: () => {} } },
  };
  vm.runInContext(`${[...found.values()].join('\n')}\nglobalThis.__slice = rop3GameMenuSlice;`, vm.createContext(c), { timeout: 10000 });
  for (let f = 0; f < MENU_FRAMES; f += 1) {
    s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1; // one scheduled timer callback per menu frame
    const ran = menuFrame;
    // a slice that finds the previous paint still pending is skipped (no frame): retry until this frame ran
    for (let attempt = 0; attempt < 500 && menuFrame === ran; attempt += 1) {
      c.__slice();
      if (menuFrame === ran) await settle(2);
    }
    await settle(2);
  }
  await settle(150); // the closing repaint (rop3CloseGameMenu -> rop3RenderRoomWithBand) completes
  assert.equal(menuFrame, MENU_FRAMES, 'all sixteen GameMenu frames ran');
  assert.equal(c.rop3Shell.menu, null, 'the menu closed back onto the parked select');
  assert.equal(c.canvas.dataset.rop3HostError, undefined);
  assert.equal(s.wait, 'select', 'the choice is still parked');

  // ---- back on the prompt: the clock advanced by every menu frame ------------------------------
  const post = [];
  for (let j = 0; j < 14; j += 1) post.push(await selectFrame());
  const expected = post.map((_, j) => model(pre.length + MENU_FRAMES + j));
  assert.deepEqual(post.map(isOn), expected,
    `native MainFrame_Process stepped the word through ${MENU_FRAMES} menu frames (got ${post.join(' ')})`);
});
