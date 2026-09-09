/** S08-02: main-menu cancel opens the native quit confirmation.
 *
 *  Native MainMenu_KeyPressed 0x70fb4: the -16 dispatch table entry (0x70fd0)
 *  branches to QuitMenu_OnMsgOpen 0x6f764. QuitMenu_OnMsgOpen sets paper 0x11
 *  (0x6f768), CMEff(0,1) (0x6f77c), _isYesNoLSel := 0 (0x6f7c0: 아니오),
 *  installs the QuitMenu handlers (0x6f7d0) and stuSetPage(0x1b) (0x6f7d4).
 *  QuitMenu_Render 0x6f8fc draws the ELF subtitle "게임종료" and prompt
 *  "종료하시겠습니까?" plus t/T_SYS 예/아니오; QuitMenu_checkTouchPoint 0x6f640
 *  takes td/T_D_MM page 27 acts 15000 (cancel), 15001 (예), 15002 (아니오).
 *  QuitMenu_KeyPressed 0x71448: LEFT/RIGHT toggle; OK on 아니오 or CANCEL
 *  returns to MainMenu_OnMsgOpen(0); OK on 예 calls MC_knlExit(0x1b).
 *
 *  This drives the REAL title adapter (createRoP3TitleAdapter) with the
 *  shipped touch layouts and text banks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { loadShellTexts } from '../src/resources/rop3/texts.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHELL = path.join(ROOT, 'public', 'assets3', 'shell-records.json');
const staged = fs.existsSync(SHELL);
const shell = staged ? JSON.parse(fs.readFileSync(SHELL, 'utf8')) : null;
const layouts = staged ? loadTouchLayouts(shell) : null;
const texts = staged ? loadShellTexts(shell) : null;

function makeAdapter(titleNative = null) {
  const published = {};
  const targets = [];
  const phases = [];
  const adapter = createRoP3TitleAdapter({
    publish: (key, value) => { published[key] = value; },
    content: () => ({ textBanks: texts.banks }),
    touch: () => layouts,
    titleNative,
    session: {
      titleActivate: (target) => { targets.push(target); },
      titleOnPhase: (phase) => { phases.push(phase); },
      titleHasSave: () => false,
    },
  });
  adapter.mount();
  assert.equal(published.rop3TitlePhase, 'title');
  if (titleNative) adapter.openMainMenu();
  else adapter.handlePointer(120, 200); // Title -> MainMenu
  assert.equal(adapter.status().phase, 'menu');
  return { adapter, published, targets, phases };
}

test('CLR on the main menu opens QuitMenu on 아니오 with the ELF prompt', { skip: !staged }, () => {
  const { adapter, published } = makeAdapter();
  assert.equal(adapter.handleKey('CLR'), 'quit-menu');
  assert.equal(adapter.status().phase, 'quitmenu');
  assert.equal(published.rop3TitlePhase, 'quitmenu');
  assert.equal(adapter.status().quitSel, 0, 'QuitMenu_OnMsgOpen selects 아니오');

  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop3-quit-menu');
  assert.ok(plan.draws.some((d) => d.text === '종료하시겠습니까?'), 'native prompt text');
  assert.ok(plan.draws.some((d) => d.text === '- 게임종료'), 'MainMenu_drawSubTitle line');
  assert.ok(plan.draws.some((d) => d.text === '예' && d.selected === false));
  assert.ok(plan.draws.some((d) => d.text === '아니오' && d.selected === true));
});

test('LEFT/RIGHT toggle; OK on 아니오 returns to the menu; OK on 예 exits', { skip: !staged }, () => {
  const { adapter, targets } = makeAdapter();
  adapter.handleKey('CLR');
  assert.equal(adapter.handleKey('left'), 'quit-move');
  assert.equal(adapter.status().quitSel, 1);
  assert.equal(adapter.handleKey('OK'), 'quit-yes');
  assert.deepEqual(targets, ['exit'], 'QuitMenu_KeyPressed @0x71488 -> MC_knlExit(27)');
  assert.equal(adapter.status().phase, 'menu', 'browser adaptation falls back to the menu');

  const again = makeAdapter();
  again.adapter.handleKey('CLR');
  assert.equal(again.adapter.handleKey('OK'), 'quit-no');
  assert.deepEqual(again.targets, [], 'OK on 아니오 never exits');
  assert.equal(again.adapter.status().phase, 'menu');

  const cancel = makeAdapter();
  cancel.adapter.handleKey('CLR');
  assert.equal(cancel.adapter.handleKey('CLR'), 'quit-no');
  assert.equal(cancel.adapter.status().phase, 'menu');
});

test('page-27 touches: 15001 selects/confirms 예, 15002 selects/confirms 아니오', { skip: !staged }, () => {
  const { adapter, targets } = makeAdapter();
  adapter.handleKey('CLR');
  // 예 zone (40,254)-(99,287): first tap on the unselected side only selects.
  assert.equal(adapter.handlePointer(69, 270), 'touch-pending');
  adapter.paint();
  assert.equal(adapter.status().quitSel, 1);
  assert.deepEqual(targets, []);
  assert.equal(adapter.handlePointer(69, 270), 'touch-pending');
  adapter.paint();
  assert.deepEqual(targets, ['exit']);

  const no = makeAdapter();
  no.adapter.handleKey('CLR');
  // 아니오 zone (139,253)-(197,286) while 아니오 is selected -> confirm.
  assert.equal(no.adapter.handlePointer(168, 270), 'touch-pending');
  no.adapter.paint();
  assert.deepEqual(no.targets, []);
  assert.equal(no.adapter.status().phase, 'menu');

  const cancel = makeAdapter();
  cancel.adapter.handleKey('CLR');
  assert.equal(cancel.adapter.handlePointer(210, 110), 'touch-pending'); // act 15000 zone
  cancel.adapter.paint();
  assert.equal(cancel.adapter.status().phase, 'menu');
});

test('QuitMenu_Render paints with native background, paper, subtitle, outlined answer, and CMEff cursor', async () => {
  const { describeRoP3QuitMenuNative, ROP3_QUITMENU_NATIVE: N } = await import('../src/render/rop3/startmenu.js');
  const { createPaperMachine } = await import('../src/render/rop3/menu.js');
  const paper = createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x11);
  const maxFrame = (key) => (key === 'TITLE' ? 5 : key === 'GMP' ? 2 : key === 'CMEFF' ? 3 : 1);
  const st = { yesNoSel: 0, bgCell: 0, frame: 0, paper, cm: { action: 1, cell: 0 } };
  const plan = describeRoP3QuitMenuNative(st, maxFrame, { prompt: '종료하시겠습니까?', yes: '예', no: '아니오' });
  assert.equal(plan.kind, 'rop3-quit-menu-native');
  // background sprite TITLE action 6
  assert.ok(plan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'TITLE' && d.action === 6));
  // paper sprite GMP action 0x11
  assert.ok(plan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'GMP' && d.action === 0x11));
  // subtitle '- 게임종료' at (CX-0x57, CY-0x44)
  assert.ok(plan.draws.some((d) => d.kind === 'hftext' && d.text === '- 게임종료' && d.color === N.subTitle));
  // prompt '종료하시겠습니까?' at wrap 0xaa with center anchor 1 at x=113 (QuitMenu_Render @0x6f974..0x6f9b8)
  assert.ok(plan.draws.some((d) => d.kind === 'hfpage' && d.text === '종료하시겠습니까?' && d.x === 113 && d.w === 0xaa && d.anchor === 1));
  // unselected '예' dim
  assert.ok(plan.draws.some((d) => d.kind === 'hftext' && d.text === '예' && d.color === N.dim && !d.outline));
  // selected '아니오' white with outline 0x494949
  assert.ok(plan.draws.some((d) => d.kind === 'hftext' && d.text === '아니오' && d.color === N.sel && d.outline === N.outline));
  // CMEFF cursor at selX - 0x1b, y - 6
  assert.ok(plan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'CMEFF' && d.action === 1 && d.x === 161 - 0x1b && d.y === 264 - 6));
  // frame stepping advances bgCell and cm.cell
  assert.equal(plan.next.bgCell, 1);
  assert.equal(plan.next.cm.cell, 1);
});

test('adapter tick drives titleNative.paintQuit when in quitmenu phase', { skip: !staged }, async () => {
  const calls = [];
  const native = {
    paint: () => {},
    key: () => {},
    paintQuit: (yesNoSel, yes, no) => {
      calls.push({ yesNoSel, yes, no });
      return { kind: 'rop3-quit-menu-native' };
    },
    openQuit: () => { calls.push('open'); },
    quitMoved: () => { calls.push('moved'); },
  };
  const { adapter } = makeAdapter(native);
  adapter.handleKey('CLR');
  assert.deepEqual(calls, ['open']);
  adapter.handleKey('left');
  assert.deepEqual(calls, ['open', 'moved']);
  adapter.tick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2], { yesNoSel: 1, yes: '예', no: '아니오' });
});

test('QuitMenu prompt centers via HF_DrawTextAnchorH2 @0x68154..0x68170 (shipped prompt origin 65 and wrapped lines)', async () => {
  const { describeRoP3QuitMenuNative } = await import('../src/render/rop3/startmenu.js');
  const { paintRoP3HfPage } = await import('../src/render/rop3/mainmenu.js');
  const { createPaperMachine } = await import('../src/render/rop3/menu.js');
  const { layoutRoP3Text } = await import('../src/render/rop3/text.js');

  const paper = createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x11);
  const maxFrame = () => 1;

  // 1. Shipped prompt "종료하시겠습니까?": single line, pen sum 95 -> native width 96 -> origin 113 - 48 = 65
  const st1 = { yesNoSel: 0, bgCell: 0, frame: 0, paper, cm: { action: 1, cell: 0 } };
  const plan1 = describeRoP3QuitMenuNative(st1, maxFrame, { prompt: '종료하시겠습니까?' });
  const promptDraw1 = plan1.draws.find((d) => d.kind === 'hfpage');
  assert.equal(promptDraw1.x, 113);
  assert.equal(promptDraw1.anchor, 1);

  const drawnOrigins1 = [];
  const fakeFont1 = {
    font: {},
    layout: (val, opts) => layoutRoP3Text(val, opts),
    drawPage: (_ctx, _font, page, originX) => {
      drawnOrigins1.push({ lineIndex: page.lines[0]?.lineIndex, text: page.lines[0]?.items?.map((it) => it.char).join(''), originX });
    },
  };
  const dummyCtx = { fillRect() {}, drawImage() {} };
  paintRoP3HfPage(dummyCtx, promptDraw1, fakeFont1);
  assert.equal(drawnOrigins1[0]?.originX, 65, 'shipped prompt begins at x=65 (113 - 96/2)');

  // 2. Wrapped prompt: two lines, each line centered individually by HF_DrawTextAnchorH2
  // Line 1: "종료하시겠습니까?" (w=96 -> origin 65)
  // Line 2: "정말요?" (3 Korean glyphs @11 + '?' @7 = pen 40 -> native width 41 -> 113 - (41 >> 1) = 113 - 20 = 93)
  const wrappedPrompt = '종료하시겠습니까?;정말요?';
  const plan2 = describeRoP3QuitMenuNative(st1, maxFrame, { prompt: wrappedPrompt });
  const promptDraw2 = plan2.draws.find((d) => d.kind === 'hfpage');
  const drawnOrigins2 = [];
  const fakeFont2 = {
    font: {},
    layout: (val, opts) => layoutRoP3Text(val, opts),
    drawPage: (_ctx, _font, page, originX) => {
      drawnOrigins2.push({ lineIndex: page.lines[0]?.lineIndex, originX });
    },
  };
  paintRoP3HfPage(dummyCtx, promptDraw2, fakeFont2);
  assert.equal(drawnOrigins2.length, 2);
  assert.equal(drawnOrigins2[0].originX, 65);
  assert.equal(drawnOrigins2[1].originX, 93);
});



