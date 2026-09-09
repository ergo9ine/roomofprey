/** Pack-3 (검은방 3) native-parity pins — TITLE + MAIN MENU + HUD banner dim.
 *
 *  Native: .analysis/rop3/native/guest3.arm32 (text segment: file offset ==
 *  vaddr). Each pinned behaviour quotes the instruction words it rests on.
 *   1. Title entry state (Title_SetElementFunc / _isTouchPhone) and the
 *      motion-byte key dispatch (Title_KeyPressed @0x3ff44).
 *   2. Title_drawUDGra: four MULTIPLY blits + two black bars.
 *   3. MainMenu_Render @0x70c4c: gbm rows (no text), alpha-0x7f unselected
 *      rows, the _cSprMM select sprite, the backdrop (GameMenu_drawBg).
 *   4. GameFrame_drawTitle dim: mode-3 multiply, edge colour 0x918a84.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  initialRoP3TitleState, titleKeyPress, describeRoP3TitleUDGra, changeTitleSprMot,
} from '../src/render/rop3/title.js';
import {
  createRoP3MainMenuAnim, rop3MainMenuSetSelMot, describeRoP3MainMenuNative, rop3DmAnchorTopLeft,
} from '../src/render/rop3/mainmenu.js';
import { describeHudTitleBannerDraw, ROP3_HUD_BANNER } from '../src/render/rop3/hud.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const w = (va) => ELF.readUInt32LE(va);

test('title entry + key dispatch are the guest words', () => {
  assert.equal(w(0x3fb38), 0xe3e00000, 'Title_SetElementFunc: mvn r0,#0 -> setPressMot(-1)');
  assert.equal(w(0x6da7c), 0xe3a00001, 'MainFrame_IsTouchPhone: mov r0,#1 -> _isTouchPhone = 1');
  assert.deepEqual(initialRoP3TitleState(), { motion: 0, titleCell: 0, pressMot: -1, pressCell: 0, flag: 1 });
  assert.equal(w(0x3ff58), 0xe2432001, 'sub r2,r3,#1 (motion-1)');
  assert.equal(w(0x3ff5c), 0xe3520003, 'cmp r2,#3 -> motion 1..4 = changeSprMot(5)');
  assert.equal(w(0x3ff64), 0xe3530000, 'cmp r3,#0 -> motion 0 = changeSprMot(1)');
  const s0 = initialRoP3TitleState();
  const s1 = titleKeyPress(s0);
  assert.equal(s1.event, null);
  assert.deepEqual([s1.state.motion, s1.state.pressMot], [1, 3], 'intro skip shows the TOUCH variant (+3)');
  const s5 = titleKeyPress({ ...s1.state, motion: 3 });
  assert.deepEqual([s5.state.motion, s5.state.pressMot], [5, 5]);
  assert.equal(titleKeyPress(s5.state).event, 'goNext');
  assert.deepEqual(changeTitleSprMot(s0, 1).pressMot, 3);
});

test('Title_drawUDGra: four blend-3 blits, alpha 0xff, two CY-0xa0 bars', () => {
  assert.equal(w(0x3fc54), 0xe3a09003, 'mov sb,#3 -> [sp,#0x24] = the blend slot (SP_drawSprite p8>>2 slot @0x8b120)');
  assert.equal(w(0x3fc58), 0xe3a0b0ff, 'mov fp,#0xff -> alpha');
  const ud = describeRoP3TitleUDGra();
  assert.equal(ud.filter((d) => d.kind === 'gm-image' && d.blend === 3 && d.alpha255 === 255).length, 4);
  assert.deepEqual(ud.filter((d) => d.kind === 'clear').map((d) => [d.y, d.h]), [[0, 40], [360, 40]]);
});

test('MainMenu_Render: gbm rows, unselected at change255Alpha(0x32), select sprite, backdrop', () => {
  assert.equal(w(0x70c88), 0xe283300c, 'logo y = CY+0xc');
  assert.equal(w(0x70c8c), 0xe3a07012, 'logo anchor 0x12');
  assert.equal(w(0x70d14), 0xe2833004, 'row gbm child = order[i]+4');
  assert.equal(w(0x70d2c), 0xe3a00032, 'DM_change255Alpha(0x32) -> 0x7f');
  assert.equal(w(0x70d34), 0xe3a0e010, 'flip 0x10');
  assert.equal(w(0x70d3c), 0xe3a02011, 'anchor 0x11');
  assert.equal(w(0x70d94), 0xe286601d, 'row stride 0x1d');
  assert.equal(w(0x6f724), 0xe244403c, '_iMMSY = CY-0x3c');
  assert.equal(w(0x70e10), 0xe28aa00b, 'select sprite y + 0xb');
  assert.equal(w(0x70e7c), 0xe3a0100c, 'corner gbm child 0xc');
  assert.equal(w(0x70e88), 0xe3a0c024, 'corner anchor 0x24 at (W, H)');
  assert.equal(w(0x55bc4), 0xe3a02006, 'GameMenu_drawBg backdrop SPR_TITLE action 6');
  const maxFrame = (key, action) => (key === 'TITLE' ? 31 : (action & 1 ? 0 : 2));
  const anim = createRoP3MainMenuAnim(2, 0);
  assert.equal(anim.selMot, 4, 'setSelMot(curSel*2)');
  const plan = describeRoP3MainMenuNative(2, anim, maxFrame);
  const rows = plan.draws.filter((d) => d.kind === 'gbm' && d.child >= 4 && d.child <= 8);
  assert.deepEqual(rows.map((d) => [d.child, d.y, d.alpha255 ?? 255]),
    [[4, 140, 0x7f], [5, 169, 0x7f], [6, 198, 255], [7, 227, 0x7f], [8, 256, 0x7f]]);
  assert.equal(plan.draws.some((d) => d.kind === 'text-outline' || d.kind === 'mm-row'), false, 'rows are art, never text');
  const spr = plan.draws.find((d) => d.sprite === 'MMSPR');
  assert.deepEqual([spr.action, spr.y, spr.flags], [4, 209, 0x12]);
  assert.deepEqual(plan.draws.at(-1), { kind: 'gbm', record: 'i/MGR_MM', child: 0xc, x: 240, y: 400, anchor: 0x24 });
  assert.deepEqual(plan.draws.slice(0, 3).map((d) => d.kind), ['clear', 'sprite', 'udgra']);
  // select-in (even action) hands over to its loop (odd) after the overrun
  let a = plan.next;
  for (let i = 0; i < 4; i += 1) a = describeRoP3MainMenuNative(2, a, maxFrame).next;
  assert.equal(a.selMot, 5);
  assert.equal(rop3MainMenuSetSelMot(a, 0).selMot, 0);
  assert.deepEqual(rop3DmAnchorTopLeft(240, 400, 62, 18, 0x24), [178, 382]);
});

test('GameFrame_drawTitle dim: mode 3 (multiply), colours 0x564c42 / edge 0x918a84', () => {
  assert.equal(w(0x4f9ec), 0xe3a0e003, 'mov lr,#3 -> DM_FillRectBlendingRGB mode 3');
  assert.equal(w(0x4fbd0), 0x564c42);
  assert.equal(w(0x4fbd4), 0x918a84);
  assert.equal(ROP3_HUD_BANNER.dimColorEdge, '#918a84');
  const op0 = describeHudTitleBannerDraw({ step: 0, lcd: { W: 240, H: 400, CX: 120, CY: 200 } })[0];
  assert.deepEqual([op0.color, op0.mode], ['#918a84', 3]);
  assert.equal(describeHudTitleBannerDraw({ step: 9, lcd: { W: 240, H: 400, CX: 120, CY: 200 } })[0].color, '#564c42');
});

test('MissionData_drawBase: gbm + byte-in-percent line + four multiply strips, text only when a2 != 0', async () => {
  const { describeRoP3MissionPopDraw, paintRoP3MissionPop, rop3Change255Alpha } = await import('../src/render/rop3/missionpop.js');
  const P = await import('../src/render/rop3/prim565.js');
  assert.equal(w(0x346c4), 0xe3a0e021, 'anchor 0x21');
  assert.equal(w(0x346c8), 0xe3a01010, 'i/MGR_CM child 0x10');
  assert.equal(w(0x3493c), 0x796747);
  assert.equal(w(0x34940), 0xbab9b7);
  assert.equal(w(0x34944), 0x989794);
  assert.equal(w(0x34948), 0x75726f);
  assert.equal(w(0x3494c), 0x4c4944);
  assert.equal(w(0x34728), 0xe3a07003, 'mov r7,#3 -> blend mode 3');
  assert.equal(rop3Change255Alpha(0x32), 0x7f);
  const ops = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2: 0, id: 3 });
  assert.deepEqual(ops.map((o) => o.kind), ['gbm', 'fillAlpha', 'fillBlendAlpha', 'fillBlendAlpha', 'fillBlendAlpha', 'fillBlendAlpha']);
  assert.deepEqual(ops.slice(2).map((o) => [o.x, o.w]), [[130, 2], [132, 3], [135, 4], [139, 0x65]]);
  assert.equal(ops[1].pct, 0xff, 'the alpha BYTE feeds the percent slot (wraps to 138/255)');
  assert.equal(describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2: 0x32, id: 3 }).filter((o) => o.kind === 'text').length, 2);
  // Painting equals the primitives applied in order on a 565 framebuffer.
  const fbA = P.rop3ArrayFb565(240, 400, new Uint16Array(240 * 400).fill(0x8410));
  const fbB = P.rop3ArrayFb565(240, 400, new Uint16Array(240 * 400).fill(0x8410));
  paintRoP3MissionPop(fbA, ops.filter((o) => o.kind !== 'gbm'), {});
  P.dmFillRectAlphaRGB(fbB, 130, 17, 0x6e, 1, 0xff, 0x796747);
  for (const [x, ww, c] of [[130, 2, 0xbab9b7], [132, 3, 0x989794], [135, 4, 0x75726f], [139, 0x65, 0x4c4944]]) {
    P.dmFillRectBlendingAlphaRGB3(fbB, x, 18, ww, 0x10, 3, 0xff, c);
  }
  assert.deepEqual(fbA.data, fbB.data);
});

test('UDGra blit 4 (180°, flip 0x10) resolves to flip 0x0c = H+V mirror (not a wild read on pack 3)', () => {
  // GM_DrawImageBlendingRotateClip @0x5b27c: sb = index of the flip in the
  // rodata table {0x10, 8, 4, 0x0c} @0xa000c (copied to sp+0x4c); at 180/270
  // `mvneq sb,sb / addeq sb,sb,#0x50 / ldrbeq r4,[sb,sp]` reads table[3-idx].
  assert.deepEqual([...ELF.subarray(0xa000c, 0xa0010)], [0x10, 8, 4, 0x0c]);
  assert.equal(w(0x5b33c), 0x01e09009, 'mvneq sb, sb');
  assert.equal(w(0x5b340), 0x02899050, 'addeq sb, sb, #0x50');
  const ud = describeRoP3TitleUDGra();
  assert.deepEqual([ud[3].flip, ud[3].angle], [0x10, 180], 'flip index 0 -> table[3] = 0x0c (both mirrors), the port 180 fold');
});

test('StartMenu_Render: paper-gated HF rows (dim 0x5f5b54 / white+0x4d4942 outline), CM effect at (CX-0x22, y-12), title gbm', async () => {
  const { describeRoP3StartMenuNative, rop3StartMenuInputOpen, ROP3_STARTMENU_NATIVE: N } = await import('../src/render/rop3/startmenu.js');
  const { createPaperMachine } = await import('../src/render/rop3/menu.js');
  assert.equal(w(0x8ebd8), 0xe3530011, 'cmp r3,#0x11 (paper settled gate)');
  assert.equal(w(0x8ec08), 0xe2499019, 'sub sb,sb,#0x19 (row y0 = CY-0x19)');
  assert.equal(w(0x8ec0c), 0xe2432022, 'sub r2,r3,#0x22 (CM effect x = CX-0x22)');
  assert.equal(w(0x8ed80), 0x005f5b54);
  assert.equal(w(0x8ed84), 0x004d4942);
  assert.equal(w(0x8f058), 0xe3a0000f, 'StartMenu_OnMsgOpen(1): changePaperState(0xf)');
  assert.equal(w(0x6fed0), 0xe2433050, 'MainMenu_drawTitle y = CY-0x50');
  const paper = createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x0f);
  const maxFrame = (key, a) => (key === 'GMP' ? 2 : key === 'CMEFF' ? 3 : 31);
  let st = { curSel: 1, mainSel: 0, bgCell: 0, frame: 1, paper, cm: { action: 1, cell: 0 } };
  let plan = describeRoP3StartMenuNative(st, maxFrame, ['a', 'b', 'c', 'd', 'e']);
  assert.equal(plan.draws.some((d) => d.kind === 'hftext'), false, 'no rows while the paper slides in');
  assert.equal(rop3StartMenuInputOpen(paper.paperMot), false, 'StartMenu_KeyPressed ignores keys while the paper moves');
  for (let i = 0; i < 3; i += 1) { plan = describeRoP3StartMenuNative({ ...st, ...plan.next, paper }, maxFrame, ['a', 'b', 'c', 'd', 'e']); }
  assert.equal(paper.paperMot, 0x11, '0xf settles to 0x11 (PAPER_CHAIN @0x55300)');
  const texts = plan.draws.filter((d) => d.kind === 'hftext');
  assert.deepEqual(texts.map((t) => [t.y, t.color, t.outline ?? null]),
    [[175, N.dim, null], [199, N.sel, N.outline], [223, N.dim, null], [247, N.dim, null], [271, N.dim, null]]);
  const cm = plan.draws.find((d) => d.sprite === 'CMEFF');
  assert.deepEqual([cm.x, cm.y, cm.action], [86, 187, 1]);
  assert.deepEqual(plan.draws.find((d) => d.kind === 'gbm'), { kind: 'gbm', record: 'i/MGR_MM', child: 4, x: 10, y: 120, anchor: 9 });
  // the CM cell holds on its last frame (@0x78b24)
  let cmCell = 0;
  for (let i = 0; i < 6; i += 1) { const p = describeRoP3StartMenuNative({ ...st, paper, cm: { action: 1, cell: cmCell } }, maxFrame, []); cmCell = p.next.cm.cell; }
  assert.equal(cmCell, 3);
  st = null;
});

test('MenuFrame_drawPopupMsg: i/MGR_GUI child 0x16 four-quadrant frame at y=(H-19)/2, black centred text', async () => {
  const { describeRoP3PopupMsgDraw, rop3PopupMsgY } = await import('../src/ui/rop3/popup.js');
  assert.equal(w(0x78508), 0xe3a01016, 'Gbm child 0x16');
  assert.equal(w(0x774c8), 0xe2844004, 'h = rows*(HEIGHT_HAN+4) + 4');
  assert.equal(rop3PopupMsgY(400), 190);
  const plan = describeRoP3PopupMsgDraw({ gbmW: 120, gbmH: 30, text: 'x' });
  assert.deepEqual(plan.draws.slice(0, 4).map((d) => [d.left, d.top, d.mirrorX, d.mirrorY]),
    [[0, 190, false, false], [120, 190, true, false], [0, 220, false, true], [120, 220, true, true]]);
  assert.deepEqual(plan.draws[4], { kind: 'text', text: 'x', x: 120, y: 194, color: '#000000', anchor: 1 });
});

test('GameMenu in-game frame: wash, paper at CY, strip at (CX,0), caption record/y/gate, main paper, SysMenu leaf', async () => {
  const M = await import('../src/render/rop3/menu.js');
  assert.equal(w(0x55b58), 0xe3a06028, 'wash percent 0x28 (states other than 1/2)');
  assert.equal(w(0x5370c), 0xe2444046, 'drawTitle(0) y = CY-0x46');
  assert.equal(w(0x53768), 0xe244403e, 'drawTitle(1) y = H-0x3e');
  assert.equal(w(0x53724), 0xe3520802, 'cmp tab,#2 (<<16): tabs 0..2 -> _cGUIImage');
  assert.equal(w(0x550e8), 0xe28ee007, 'drawMainPaper y = H+7');
  assert.equal(w(0x5702c), 0xe353000d, 'SysMenu_Render gate: paper 0xd');
  assert.equal(w(0x5707c), 0xe2432025, 'SysMenu CM effect x = CX-0x25');
  assert.equal(w(0x571dc) >>> 12, 0xe59fc, 'outline literal load'); // ldr ip,=0x4e4842
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  assert.equal(M.describeGameMenuTitleNative({ tab: 1, state: 3, frm: 0, paperMot: 0x11, isMain: true, lcd }).record, 'i/MGR_GUI');
  assert.equal(M.describeGameMenuTitleNative({ tab: 4, state: 3, frm: 0, paperMot: 0x0d, isMain: false, lcd }).y, 130);
  assert.equal(M.describeGameMenuTitleNative({ tab: 4, state: 3, frm: 0, paperMot: 9, isMain: false, lcd }), null, 'gated off while the paper moves (9)');
  assert.equal(M.describeGameMenuTitleNative({ tab: 0, state: 4, frm: 1, paperMot: -1, isMain: true, lcd }).alpha255, 127);
  const box = { tab: 0 };
  const ui = M.createGmUiMachine({ tab: () => box.tab });
  const paper = M.createPaperMachine({});
  ui.changeGmUiState(1); paper.changePaperState(-1);
  const maxFrame = () => 3;
  const f = M.describeRoP3GameMenuFrame({ ui, paper, tab: 0, isMain: true, maxFrame, lcd });
  assert.deepEqual(f.draws[0], { kind: 'fillAlpha', x: 0, y: 0, w: 240, h: 400, pct: 20, color: 0 });
  assert.ok(f.draws.some((d) => d.sprite === 'GMP' && d.action === 0x11 && d.y === 407), 'drawMainPaper on the strip');
  let ev = [];
  for (let i = 0; i < 6; i += 1) ev = ev.concat(M.describeRoP3GameMenuFrame({ ui, paper, tab: 0, isMain: true, maxFrame, lcd }).events);
  assert.ok(ev.includes('opened'), 'the open animation lands in state 3 after its native frames');
  const sys = M.describeRoP3SysLeaf({ paperMot: 0x0d, curSel: 1, labels: ['a', 'b', 'c', 'd'], cm: { action: 0, cell: 0 }, maxFrame, lcd });
  assert.deepEqual(sys.draws.filter((d) => d.kind === 'hftext').map((d) => [d.y, d.color, d.outline ?? null]),
    [[201, 0x5f5b54, null], [223, 0xffffff, 0x4e4842], [245, 0x5f5b54, null], [267, 0x5f5b54, null]]);
  assert.deepEqual(sys.draws.find((d) => d.sprite === 'CMEFF') && [sys.draws.find((d) => d.sprite === 'CMEFF').x, sys.draws.find((d) => d.sprite === 'CMEFF').y], [83, 211]);
  const saving = M.describeRoP3SysLeaf({ paperMot: 0x0d, curSel: 0, cm: { action: 0, cell: 0 }, saving: { text: 's' }, maxFrame, lcd });
  assert.deepEqual(saving.draws[0], { kind: 'fillBlend', x: 8, y: 217, w: 0xe1, h: 0x27, mode: 3, color: 0xdfdfdf });
  assert.deepEqual([saving.draws[1].y, saving.draws[1].color, saving.draws[1].outline], [231, 0xb7b7b7, 0x494949]);
});

test('QuickSave_Render in-room band: mode 3 0x6e685c at (CX-0x70, CY-0x17, 0xe1, 0x28), text 0xdbd6cf/0x494949', async () => {
  const { describeRoP3QuickSaveBand } = await import('../src/render/rop3/menu.js');
  assert.equal(w(0x53330), 0xe2422017, 'sub r2,r2,#0x17');
  assert.equal(w(0x533c4), 0x006e685c);
  assert.equal(w(0x533cc), 0x00dbd6cf);
  const ops = describeRoP3QuickSaveBand({ text: 't', lcd: { W: 240, H: 400, CX: 120, CY: 200 } });
  assert.deepEqual(ops[0], { kind: 'fillBlend', x: 8, y: 177, w: 0xe1, h: 0x28, mode: 3, color: 0x6e685c });
  assert.deepEqual([ops[1].y, ops[1].color, ops[1].outline, ops[1].anchor], [192, 0xdbd6cf, 0x494949, 1]);
});

test('HelpMenu / QuitGame leaves: native geometry, paging, scrollbar and the 아니오 default', async () => {
  const M = await import('../src/render/rop3/menu.js');
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  assert.equal(w(0x52d08), 0xe3a0000a, 'HelpMenu_OnMsgOpen paper 0xa');
  assert.equal(w(0x56d80), 0x13a0200e, 'HelpMenu_Render in-game gate 0xe');
  assert.equal(w(0x56dd0), 0xe2488023, 'help title y = CY-0x23');
  assert.equal(w(0x56e44), 0xe3a09009, 'page dots anchor 9');
  assert.equal(w(0x52864), 0xe245506a, 'page text x = CX-0x6a');
  assert.equal(w(0x52708), 0xe5c23000, 'QuitGame_OnMsgOpen: strb 0 -> _isYesNoLSel (아니오)');
  assert.equal(w(0x52714), 0xe3a0000a, 'QuitGame paper 0xa');
  assert.equal(w(0x56b64), 0xe28aa040, 'yes/no y = CY+0x40');
  const help = M.describeRoP3HelpLeaf({ paperMot: 0x0e, page: 1, scroll: 0, title: 't', pageText: 'x', lineCount: 12, lcd });
  assert.deepEqual(help[0], { kind: 'hftext', text: 't', x: 113, y: 165, color: 0xffffff, outline: 0x555555, anchor: 1 });
  assert.deepEqual(help.filter((d) => d.record === 'i/MGR_CM' && d.y === 188).map((d) => [d.x, d.child]).slice(0, 3), [[40, 7], [60, 8], [80, 7]]);
  assert.deepEqual(help.find((d) => d.kind === 'hfpage'), { kind: 'hfpage', text: 'x', x: 14, y: 218, w: 0xc6, from: 0, lines: 6, color: 0xffffff });
  assert.equal(M.rop3HelpPageScroll(12), 3, '(12-1-6)/2 + 1');
  assert.deepEqual(M.describeRoP3ScrollBar({ x: 223, y: 237, count: 4, index: 2, h: 0x4f }).map((d) => [d.kind, d.child ?? d.color, d.x, d.y]),
    [['gbm', 0x0d, 217, 226], ['rect', 0x4a4640, 223, 237], ['gbm', 9, 216, 255], ['gbm', 0x0a, 217, 314]]);
  assert.equal(M.describeRoP3HelpLeaf({ paperMot: 0x0e, page: 7, lcd }).some((d) => d.record === 'i/IMG_GAMEINFO_HELP'), true);
  assert.equal(M.describeRoP3HelpLeaf({ paperMot: 0x0e, page: 6, pageText: 'p', lcd }).some((d) => d.text === 'v.1.0.2' && d.color === 0x383428), true);
  const q = M.describeRoP3QuitLeaf({ paperMot: 0x0e, yesSel: 0, body: 'b', yes: '예', no: '아니오', cm: { action: 3, cell: 0 }, maxFrame: () => 2, lcd });
  assert.deepEqual(q.draws.filter((d) => d.kind === 'hftext').map((d) => [d.text, d.x, d.color, d.outline ?? null]), [['예', 65, 0x4d4942, null], ['아니오', 161, 0xffffff, 0x494949]]);
  assert.deepEqual([q.draws.at(-1).x, q.draws.at(-1).y], [134, 258]);
});

/* -------- OptMainMenu + Sound / Graphics / Speed pages (Unicorn vectors) -------- */

test('option pages: render lists, keys, taps and opens replay the guest (rop3-optmenu-cpu.py)', async () => {
  const O = await import('../src/render/rop3/optmenu.js');
  const { isMovingPaperMot } = await import('../src/render/rop3/menu.js');
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-title-menu', 'optmenu-vectors.json'), 'utf8'));
  // The Android build's sound page is on/off: MainFrame_Initialize sets
  // _isSndVolOnOffMode = 1 (@0x6e68c mov r6,#1; @0x6e6d8 strb r6,[r5]).
  assert.equal(w(0x6e68c), 0xe3a06001);
  assert.equal(w(0x6e6d8), 0xe5c56000);
  assert.equal(w(0x53e60), 0xe2211001, 'keyLR on/off arm: eor r1,r1,#1');
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  const text = (id) => `T:0:${id}`;
  const maxFrame = () => 3;
  // Native call list -> comparable ops (HF/fg pens folded in).
  const nativeOps = (calls) => {
    let pen = null; let fg = null; const out = [];
    for (const c of calls) {
      const [n, ...a] = c;
      if (n === 'HF_SetColor') pen = a[0];
      else if (n === 'DM_SetFgColor') fg = a[0];
      else if (n === 'DM_FillRectRGB') out.push(['rect', a[1], a[2], a[3], a[4], a[5]]);
      else if (n === 'DM_FillRect') out.push(['rect', a[1], a[2], a[3], a[4], fg, 'fg']);
      else if (n === 'HF_DrawText') out.push(['text', a[1], a[2], a[3], pen]);
      else if (n === 'HF_DrawTextOutline') out.push(['text', a[1], a[2], a[3], pen, a[4]]);
      else if (n === 'HF_DrawText2') out.push(['page', a[1], a[2], a[3], a[4], pen]);
      else if (n === 'CMEff') out.push(['cm', a[0], a[1], a[2]]);
      else if (n === 'Constant_drawBorderRect') out.push(['border', ...a.slice(0, 7)]);
      else if (n === 'DM_FillRectBlendingRGB') out.push(['blend', a[1], a[2], a[3], a[4], a[5], a[6]]);
      else if (n === 'Gbm_DrawGbmImg') out.push(['gbm', a[1], a[2], a[3], a[4]]);
      else if (n === 'DM_DrawEffect') out.push(['fx', ...a.slice(0, 6)]);
      else throw new Error(`unmapped native call ${n}`);
    }
    return out;
  };
  const portOps = (draws) => draws.map((d) => {
    if (d.kind === 'rect') return d.fg ? ['rect', d.x, d.y, d.w, d.h, d.color, 'fg'] : ['rect', d.x, d.y, d.w, d.h, d.color];
    if (d.kind === 'hftext') return Number.isInteger(d.outline) ? ['text', d.x, d.y, d.text, d.color, d.outline] : ['text', d.x, d.y, d.text, d.color];
    if (d.kind === 'hfpage') return ['page', d.x, d.y, d.w, d.text, d.color];
    if (d.kind === 'sprite') return ['cm', d.slot, d.x, d.y];
    if (d.kind === 'border') return ['border', d.x, d.y, d.w, d.h, d.t, d.color, d.pct];
    if (d.kind === 'fillBlend') return ['blend', d.x, d.y, d.w, d.h, d.mode, d.color];
    if (d.kind === 'gbm' && d.flip) return ['fx', d.child, d.x, d.y, d.flip, d.alpha255, d.anchor];
    if (d.kind === 'gbm') return ['gbm', d.child, d.x, d.y, d.anchor];
    throw new Error(`unmapped port op ${d.kind}`);
  });
  for (const r of V.renders) {
    // MainFrame_Initialize @0x6e68c/@0x6e6d8 sets _isSndVolOnOffMode = 1 on the
    // shipped build: the vector's sound rows are the compact CY-12+22*i ladder.
    const st = O.createRoP3OptState({ sel: r.sel, inGame: r.inGame === 1, onoff: 1 });
    st.page = r.page;
    st.cur[r.page] = r.cur;
    const draws = r.page === 'main'
      ? O.describeRoP3OptMain({ st, paperMot: r.paper, maxFrame, lcd, text })
      : O.describeRoP3OptSub({ st, paperMot: r.paper, maxFrame, lcd, text });
    assert.deepEqual(portOps(draws), nativeOps(r.calls), `render ${r.page} inGame:${r.inGame} paper:${r.paper} cur:${r.cur} sel:${r.sel}`);
  }
  // Keys + taps: cursor, cells, CMEff slots and the side-effect trace.
  const IGNORE = new Set(['MainFrame_ElementAt', 'stuSetPage', 'stuAttachPage', 'MainFrame_initTouchPoint']);
  const sameCalls = (port, native, label) => {
    const nat = native.filter((c) => !IGNORE.has(c[0]));
    assert.deepEqual(port.map((c) => c[0]), nat.map((c) => c[0]), `${label}: call names`);
    port.forEach((c, i) => { if (c.length > 1) assert.equal(c[1], nat[i][1], `${label}: ${c[0]} arg`); });
  };
  assert.equal(w(0x558c4), 0xe3a0000f, 'OptMainMenu_OnMsgOpen(1) out of game: mov r0,#0xf @0x558c4');
  assert.equal(w(0x558a0), 0xe3a00011, 'OptMainMenu_OnMsgOpen(0) out of game: mov r0,#0x11 @0x558a0');
  assert.equal(w(0x558b0), 0xe3a01005, 'OptMainMenu_OnMsgOpen(1) out of game: 5 rows @0x558b0');
  assert.equal(w(0x55890), 0xe3a00015, 'OptMainMenu stuSetPage(0x15) @0x55890');
  assert.equal(w(0x53c28), 0xe3a00017, 'OptSndMenu stuSetPage(0x17) @0x53c28');
  assert.equal(w(0x52fd8), 0xe3a00018, 'OptGrpMenu stuSetPage(0x18) @0x52fd8');
  assert.equal(w(0x52ea0), 0xe3a00019, 'OptSpdMenu stuSetPage(0x19) @0x52ea0');
  assert.deepEqual(O.ROP3_OPT_TD_PAGES_OUT, { main: 0x15, snd: 0x17, grp: 0x18, spd: 0x19 });
  for (const v of V.inputs) {
    const st = O.createRoP3OptState({ sel: v.sel, inGame: v.inGame !== 0 });
    st.page = v.page;
    st.cur[v.page] = v.cur;
    st.cm = v.cm.map((c) => [...c]);
    const label = `${v.kind} ${v.page} inGame:${v.inGame ?? 1} cur:${v.cur} ${v.kind === 'key' ? `key:${v.key} paper:${v.paper}` : `act:${v.act}`}`;
    const calls = v.kind === 'key'
      ? O.rop3OptKey(st, v.key, { paperMot: v.paper, isMoving: isMovingPaperMot })
      : O.rop3OptTap(st, v.act);
    assert.equal(st.cur[v.page], v.out.cur, `${label}: cursor`);
    assert.deepEqual(st.sel, v.out.sel, `${label}: _iOptionSel`);
    assert.deepEqual(st.cm, v.out.cm, `${label}: _cEffSprMot`);
    sameCalls(calls, v.calls, label);
  }
  for (const v of V.opens) {
    const st = O.createRoP3OptState({ sel: v.sel, inGame: v.inGame !== 0 });
    st.cur[v.page] = 2;
    st.cm = Array.from({ length: 5 }, () => [0x13, 2]);
    const calls = v.page === 'main' ? O.rop3OptOpenMain(st, v.arg === 1) : O.rop3OptOpenSub(st, v.page);
    const label = `open ${v.page}(${v.arg}) inGame:${v.inGame ?? 1}`;
    assert.equal(st.cur[v.page], v.out.cur, `${label} cursor`);
    assert.deepEqual(st.cm, v.out.cm, `${label} CMEff`);
    sameCalls(calls, v.calls, label);
  }
  assert.ok(V.renders.length === 108 && V.inputs.length === 1188 && V.opens.length === 30 && V.inputs.some((v) => v.inGame === 0 && v.kind === 'touch'));
});

/* ---------------- QuickMenu (HUD '3' item bag) — Unicorn vectors ---------------- */

test('QuickMenu: Render draw lists, the eight-state keys, taps, setState/OnMsgOpen replay the guest (rop3-quickmenu-cpu.py)', async () => {
  const Q = await import('../src/render/rop3/quickmenu.js');
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-title-menu', 'quickmenu-vectors.json'), 'utf8'));
  assert.equal(w(0x6da7c), 0xe3a00001, 'MainFrame_IsTouchPhone: mov r0,#1 (touch carousel + GUI 0x1c)');
  assert.equal(w(0x5111c), 0xeb00e326, 'GameFrame_KeyProc 3 arm: bl QuickMenu_OnMsgOpen');
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  const pm = (a, b) => ((a % b) + b) % b;
  const DIS = (item) => (pm(item, 3) === 0 ? -1 : pm(item * 7, 11));
  const REC = { '&_cQMImage': 'i/MGR_QUICK', '&_cCMImage': 'i/MGR_CM', '&_cGUIImage': 'i/MGR_GUI', '&_cItemImage': 'i/MGR_I' };
  const ch255 = Q.rop3Change255Alpha;
  function nativeOps(calls) {
    let pen = null; let fg = null; const out = [];
    for (const [n, ...a] of calls) {
      if (n === 'Map_drawMap' || n === 'MainFrame_KeyPressed') continue;
      if (n === 'HF_SetColor') pen = a[0];
      else if (n === 'DM_SetFgColor') fg = a[0];
      else if (n === 'DM_FillRectAlphaRGB') out.push(['fillAlpha', a[1], a[2], a[3], a[4], a[5], a[6]]);
      else if (n === 'SP_drawSprite') out.push(['sprite', a[2], a[4], a[5], a[6], a[7]]);
      else if (n === 'DM_FillRectBlendingAlphaRGB') out.push(['fba', a[1], a[2], a[3], a[4], a[5], a[6], a[7]]);
      else if (n === 'Gbm_DrawGbmImg') out.push(['gbm', REC[a[0]], a[1], a[2], a[3], a[4]]);
      else if (n === 'DM_DrawEffect' || n === 'GM_DrawEffect') out.push(['fx', REC[a[0][0]], a[0][1], a[1], a[2], a[3], a[7], a[8], a[10]]);
      else if (n === 'Item_drawItemIcon') { if (a[2] >= 0) out.push(['fx', 'i/MGR_I', a[2], a[0], a[1], 0x10, 0, ch255(a[3]), 0x12]); }
      else if (n === 'DM_FillRect') out.push(['rect', a[1], a[2], a[3], a[4], fg]);
      else if (n === 'HF_DrawText' || n === 'ItemData_DrawText') out.push(['text', a[1], a[2], a[3], pen, null, 0]);
      else if (n === 'HF_DrawTextAnchorH') out.push(['text', a[1], a[2], a[3], pen, null, a[5]]);
      else if (n === 'HF_DrawTextOutline' || n === 'ItemData_DrawOutlineTextAnchor') out.push(['text', a[1], a[2], a[3], pen, a[4], a[5]]);
      else if (n === 'ItemData_DrawOutlineText') out.push(['text', a[1], a[2], a[3], pen, a[4], 0]);
      else if (n === 'ItemData_DrawTextAnchor') out.push(['page', a[1], a[2], a[3], a[4], pen]);
      else if (n === 'CMEff') out.push(['cm', a[0], a[1], a[2]]);
      else if (n === 'MenuFrame_drawScrollBar') out.push(['scroll', a[0], a[1], a[2], a[3], a[4]]);
      else if (n === 'EventMgr_drawEvtPopup') out.push(['evt']);
      else throw new Error('unmapped ' + n);
    }
    return out;
  }
  function portOps(draws) {
    return draws.map((d) => {
      if (d.kind === 'fillAlpha') return ['fillAlpha', d.x, d.y, d.w, d.h, d.pct, d.color];
      if (d.kind === 'sprite' && d.sprite === 'GMP') return ['sprite', d.action, d.cell, d.x, d.y, d.flags];
      if (d.kind === 'sprite') return ['cm', d.slot, d.x, d.y];
      if (d.kind === 'fillBlendAlpha') return ['fba', d.x, d.y, d.w, d.h, d.mode, d.alpha, d.color];
      if (d.kind === 'gbm' && Number.isInteger(d.flip)) return ['fx', d.record, d.child, d.x, d.y, d.flip, d.blend, d.alpha255, d.anchor];
      if (d.kind === 'gbm') return ['gbm', d.record, d.child, d.x, d.y, d.anchor];
      if (d.kind === 'rect') return ['rect', d.x, d.y, d.w, d.h, d.color];
      if (d.kind === 'hftext') return ['text', d.x, d.y, d.text, d.color, Number.isInteger(d.outline) ? d.outline : null, d.anchor];
      if (d.kind === 'hfpage') return ['page', d.x, d.y, d.w, d.text, d.color];
      if (d.kind === 'scrollbar') return ['scroll', d.x, d.y, d.count, d.index, d.h];
      if (d.kind === 'evtPopup') return ['evt'];
      throw new Error('unmapped port ' + d.kind);
    });
  }
  const mkq = (v) => ({ ...v, bag: [...v.bag], cm: v.cm.map((c) => [...c]) });
  const ctxOf = (v) => ({
    lcd, nt: v.nt === 1, maxFrame: () => 3, disasmOf: DIS, charAt: (i) => (i * 2 + 1) & 0xff,
    text: (b, id) => `T:${b}:${id}`, itemName: (i) => `N:${i}`, itemDsc: (i) => `D:${i}`, charName: (i) => `C:${i}`, charJob: (i) => `J:${i}`,
  });
  const OUTF = ['cur0', 'sel', 'count4', 'held6', 'init8', 'state', 'anim', 'disasm', 'mergeItem', 'partner', 'menuCur', 'passCur', 'loop', 'frame'];
  const stateOf = (q) => Object.fromEntries(OUTF.map((k) => [k, q[k]]));
  const nstate = (o) => Object.fromEntries(OUTF.map((k) => [k, o[k]]));
  function fail(tag, a, b) { assert.deepEqual(a, b, tag); }
  for (const r of V.renders) {
    const q = mkq(r.in);
    const { draws, calls } = Q.describeRoP3QuickMenu(q, ctxOf(r.in));
    const p = portOps(draws); const n = nativeOps(r.calls);
    assert.deepEqual(p, n, `render st${r.in.state} ${JSON.stringify({ ...r.in, bag: undefined, cm: undefined })}`);
    const keys = r.calls.filter((c) => c[0] === 'MainFrame_KeyPressed').map((c) => c[1]);
    if (JSON.stringify(keys) !== JSON.stringify(calls.map((c) => c[1]))) fail('render keys', calls, keys);
    const so = stateOf(q); const no = nstate(r.out);
    if (JSON.stringify(so) !== JSON.stringify(no)) fail(`render state st${r.in.state}`, so, no);
  }
  const SEM = new Set(['MainFrame_ElementAt', 'MainFrame_ElementPointXY', 'stuSetPage', 'stuAttachPage', 'MainFrame_initTouchPoint']);
  for (const v of V.inputs) {
    const q = mkq(v.in); q.chars = v.in.chars;
    const ctx = ctxOf(v.in);
    const calls = v.kind === 'key' ? Q.rop3QmKey(q, v.key, ctx) : Q.rop3QmTap(q, v.act, ctx);
    const so = stateOf(q); const no = nstate(v.out);
    const nat = v.calls.filter((c) => !SEM.has(c[0])).map((c) => c[0]);
    const prt = calls.filter((c) => !c[0].startsWith('_')).map((c) => c[0]);
    const tag = `${v.kind} ${v.key ?? v.act} st${v.in.state}`;
    assert.deepEqual(so, no, tag); assert.deepEqual(prt, nat, tag); assert.deepEqual(q.cm, v.out.cm, tag);
  }
  for (const v of V.opens) {
    const q = mkq(v.in); q.chars = v.in.chars;
    const ctx = ctxOf(v.in);
    const calls = v.fn === 'setState' ? Q.rop3QmSetState(q, v.args[0], v.args[1], ctx) : Q.rop3QmOpen(q, v.args[0], v.args[1], ctx);
    const so = stateOf(q); const no = nstate(v.out);
    const nat = v.calls.filter((c) => !SEM.has(c[0])).map((c) => c[0]);
    const prt = calls.filter((c) => !c[0].startsWith('_')).map((c) => c[0]);
    const tag = `${v.fn}(${v.args})`;
    assert.deepEqual(so, no, tag); assert.deepEqual(prt, nat, tag); assert.deepEqual(q.cm, v.out.cm, tag);
  }
  assert.ok(V.renders.length >= 100 && V.inputs.length >= 500 && V.opens.length >= 50);
});

/* ---------------- options record, frame rate, graphics readers ---------------- */

test('options "o_g": the native 11-byte record (ten cells + SMS byte), load/save/migration through the saves adapter', async () => {
  const S3 = await import('../src/game/rop3/saves3.js');
  const { createRoP3SavesAdapter } = await import('../src/ui/rop3/saves.js');
  // GameData_saveOptData @0x4e228: memcpy(buf, _iOptionSel, #0xa) @0x4e254,
  // buf[10] = _iDidAgreeSmsCnt @0x4e27c, MX_sdSaveData("o_g", buf, #0xb) @0x4e28c.
  assert.equal(w(0x4e254), 0xe3a0200a, 'mov r2,#0xa (ten cells)');
  assert.equal(w(0x4e27c), 0xe5cd300e, 'strb r3,[sp,#0xe] (SMS byte at offset 10)');
  assert.equal(w(0x4e28c), 0xe3a0200b, 'mov r2,#0xb (11 bytes)');
  assert.equal(w(0x4dbcc), 0xe3a0200b, 'GameData_loadOptData reads #0xb');
  assert.equal(w(0x4f17c), 0xeafffc29, 'GameData_saveType(4) -> b GameData_saveOptData');
  assert.equal(S3.OPT_SAVE_BYTES, 11);
  const sel = [0, 1, 0, 1, 0, 1, 2, 0, 1, 0];
  const bytes = S3.encodeOptSave({ sel, didAgreeSmsCnt: 3 });
  assert.deepEqual([...bytes], [...sel, 3]);
  assert.deepEqual(S3.decodeOptSave(bytes), { sel, didAgreeSmsCnt: 3 });
  assert.throws(() => S3.decodeOptSave(new Uint8Array(7)), RangeError);
  // OptMainMenu_setFirst @0x53d50 with the on/off arm @0x53e00 (cell 0 := 1).
  assert.deepEqual(S3.OPT_FIRST_CELLS, [1, 1, 1, 1, 1, 1, 4, 1, 0, 1]);
  assert.deepEqual(S3.migrateLegacyOptionLane([0, 0, 1, 2, 1, 0, 1]), [0, 0, 1, 1, 1, 1, 2, 1, 0, 0]);
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const saves = createRoP3SavesAdapter({ storage, publish: () => {} });
  const { ROP3_PACK } = await import('../src/game/registry.js');
  store.set(ROP3_PACK.storage.profileKey, JSON.stringify({ format: ROP3_PACK.storage.profileFormat, version: 1, options: [5, 1, 0, 3, 0, 1, 0], endings: [0, 0, 0, 0] }));
  const first = saves.loadOptData();
  assert.equal(first.via, 'migrated', 'the pre-native 7-row lane migrates once');
  assert.deepEqual(first.sel, [1, 1, 0, 1, 1, 1, 3, 1, 0, 1]);
  assert.ok(store.has('roomofprey3.save.o_g'), 'the first load writes the native record back');
  assert.equal(saves.saveOptData({ sel, didAgreeSmsCnt: 0 }), true);
  const again = saves.loadOptData();
  assert.equal(again.via, 'o_g');
  assert.deepEqual(again.sel, sel);
});

test('frame rate: GameFrame_SetElementFunc applies 1000/_iOptionSpeed[cell 6]; ShowNotify/setTimer restore 50 ms', async () => {
  const { ROP3_OPTION_SPEED } = await import('../src/render/rop3/optmenu.js');
  assert.equal(w(0x503b8), 0xeb00b955, 'SetElementFunc: bl MyTimer_setFrameRateDefault');
  assert.equal(w(0x7e8d4), 0xe3a00ffa, 'MyTimer_setFrameRate: period = 0x3e8 / fps');
  assert.equal(w(0x7e934), 0xe3a00014, 'setFrameRateMenu: 20 fps');
  assert.equal(w(0x7ea38), 0xeaffffbd, 'MyTimer_setTimer tails setFrameRateMenu');
  assert.deepEqual([...ROP3_OPTION_SPEED], [...ELF.subarray(0xa80f8 - 0x1000, 0xa80fd - 0x1000)], '_iOptionSpeed_Set1 @0xa80f8 (RW segment: file = va - 0x1000)');
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  // [P3-S21-12] the pump runs on the native one-shot deadline: the kernel's
  // 10 ms early window (timerLoop @0x9a7d4/@0x9a8f4) dispatches when
  // now+10 > deadline; MyTimer_setTimerAfterPaint re-arms from the frame start.
  assert.ok(app.includes('const mainFrameDue = (now + 10) > pumpState._hostPumpDeadline;'), 'the pump runs on the MyTimer deadline');
  assert.ok(app.includes('rop3FramePeriodMs = Math.trunc(1000 / fps);'));
});

test('graphics cells 3..5: the native readers gate the fgi/bgi layers, the _cTObj and _cParObj draws', async () => {
  const W3 = await import('../src/game/rop3/world3.js');
  assert.equal(w(0x73750), 0xe5d33003, 'Map_drawFgi: ldrb [_iOptionSel,#3]');
  assert.equal(w(0x72da0), 0xe5d33004, 'Map_drawBgi: ldrb [_iOptionSel,#4]');
  assert.equal(w(0x83b0c), 0xe5d33003, 'Objects_drawObject _cTObj gate: cell 3');
  assert.equal(w(0x83e20), 0xe5d33005, 'Objects_drawObject _cParObj gate: cell 5');
  const world = W3.createRoP3World({});
  const lists = { top: [{ idx: 0, x: 10, y: 10 }], par: 2, col: () => [0, 0, 4, 4] };
  const kinds = (opts) => W3.peekDrawMap(world, 0, lists, opts).filter((o) => o.op === 'object').map((o) => o.kind);
  const on = kinds({ fgiOption: 1, bgiOption: 1 });
  assert.ok(on.includes(1) && on.includes(5));
  assert.equal(kinds({ topObjects: 0 }).includes(1), false, 'cell 3 off: no kind-1 overlays');
  assert.equal(kinds({ parObjects: 0 }).includes(5), false, 'cell 5 off: no particle objects');
});

test('[P3-C27] main-menu Help/Options: selMain rows 1/2, out-of-game opens, HelpMenu keys and taps (Unicorn)', async () => {
  const M = await import('../src/render/rop3/menu.js');
  const O = await import('../src/render/rop3/optmenu.js');
  const { createRoP3HostAdapters } = await import('../src/ui/rop3/index.js');
  const bt = (va) => {
    const word = w(va);
    assert.equal((word & 0x0e000000), 0x0a000000, `branch word at 0x${va.toString(16)}`);
    let off = (word & 0xffffff) << 2;
    if (off & 0x2000000) off -= 0x4000000;
    return va + 8 + off;
  };
  // MainMenu_selMain @0x70f3c: row 1 -> HelpMenu_OnMsgOpen(1), row 2 -> OptMainMenu_OnMsgOpen(1)
  assert.equal(w(0x70f8c), 0xe3a00001);
  assert.equal(bt(0x70f90), 0x52cdc, 'row 1 -> HelpMenu_OnMsgOpen @0x52cdc');
  assert.equal(w(0x70f94), 0xe3a00001);
  assert.equal(bt(0x70f98), 0x557a8, 'row 2 -> OptMainMenu_OnMsgOpen @0x557a8');
  // HelpMenu_OnMsgOpen @0x52cdc (_bInGame 0): paper 0xf, stuSetPage(0x14), Render gate 0x11, -16 -> MainMenu_OnMsgOpen(0)
  assert.equal(w(0x52d6c), 0xe3a0000f);
  assert.equal(bt(0x52d70), 0x52184, 'bl GameMenu_changePaperState(0xf) @0x52d70');
  assert.equal(w(0x52d5c), 0xe3a00014);
  assert.equal(M.ROP3_HELP_TD_PAGE_OUT, 0x14);
  assert.equal(w(0x56d88), 0x03a02011, 'HelpMenu_Render out-of-game gate: moveq r2,#0x11 @0x56d88');
  assert.equal(bt(0x595c0), 0x712e0, 'HelpMenu_freeRes out of game -> MainMenu_OnMsgOpen(0) @0x595c0');
  // HelpMenu_checkTouchPoint @0x528d0 words
  assert.equal(w(0x52904), 0xe281101b);
  assert.equal(w(0x5290c), 0xe2844022);
  assert.equal(w(0x52914), 0x01a02001);
  assert.equal(w(0x52918), 0x01a0c004);
  assert.equal(w(0x52988), 0xe2833018);
  assert.equal(w(0x529e8), 0xe3e0000f);
  assert.equal(w(0x529a8), 0xe283301a);
  assert.equal(w(0x529f4), 0xe3e00001);
  assert.equal(w(0x529c8), 0xe2833019);
  assert.equal(w(0x529dc), 0xe3e00000);

  // rop3HelpTap table (Unicorn: out of game cursor 3, in game cursor 3)
  assert.deepEqual(M.rop3HelpTap(15000, { page: 3, inGame: false }), { kind: 'key', key: -16 });
  assert.deepEqual(M.rop3HelpTap(15001, { page: 3, inGame: false }), { kind: 'key', key: -1 });
  assert.deepEqual(M.rop3HelpTap(15002, { page: 3, inGame: false }), { kind: 'key', key: -2 });
  assert.deepEqual(M.rop3HelpTap(15003, { page: 3, inGame: false }), { kind: 'page', page: 0 });
  assert.deepEqual(M.rop3HelpTap(15006, { page: 3, inGame: false }), { kind: 'none' });
  assert.deepEqual(M.rop3HelpTap(15010, { page: 3, inGame: false }), { kind: 'page', page: 7 });
  for (let a = 15011; a <= 15015; a += 1) {
    assert.deepEqual(M.rop3HelpTap(a, { page: 3, inGame: false }), { kind: 'none' });
  }
  assert.deepEqual(M.rop3HelpTap(15004, { page: 3, inGame: true }), { kind: 'key', key: -16 });
  assert.deepEqual(M.rop3HelpTap(15005, { page: 3, inGame: true }), { kind: 'key', key: -2 });
  assert.deepEqual(M.rop3HelpTap(15006, { page: 3, inGame: true }), { kind: 'key', key: -1 });
  assert.deepEqual(M.rop3HelpTap(15007, { page: 3, inGame: true }), { kind: 'page', page: 0 });
  assert.deepEqual(M.rop3HelpTap(15010, { page: 3, inGame: true }), { kind: 'none' });
  assert.deepEqual(M.rop3HelpTap(15014, { page: 3, inGame: true }), { kind: 'page', page: 7 });
  for (let a = 15000; a <= 15003; a += 1) {
    assert.deepEqual(M.rop3HelpTap(a, { page: 3, inGame: true }), { kind: 'none' });
  }

  // rop3HelpKey (Unicorn keys)
  const h = { page: 0, scroll: 2 };
  assert.deepEqual(M.rop3HelpKey(h, -3), { kind: 'page', page: 7 });
  assert.deepEqual(h, { page: 7, scroll: 0 });
  assert.deepEqual(M.rop3HelpKey(h, -4), { kind: 'page', page: 0 });
  assert.deepEqual(M.rop3HelpKey(h, 0x36), { kind: 'page', page: 1 });
  assert.deepEqual(M.rop3HelpKey(h, 0x34), { kind: 'page', page: 0 });
  for (const k of [-5, 0x35, 0x31]) {
    assert.deepEqual(M.rop3HelpKey(h, k), { kind: 'none' });
  }
  assert.deepEqual(M.rop3HelpKey(h, -1, { lines: 12, step: 2 }), { kind: 'scroll', scroll: 3 });
  assert.deepEqual(M.rop3HelpKey(h, -2, { lines: 12, step: 2 }), { kind: 'scroll', scroll: 0 });
  h.scroll = 1;
  assert.deepEqual(M.rop3HelpKey(h, 0x38, { lines: 12, step: 2 }), { kind: 'scroll', scroll: 2 });
  assert.deepEqual(M.rop3HelpKey(h, -4, { lines: 12, step: 2 }), { kind: 'page', page: 1 });
  assert.equal(h.scroll, 0);

  // describeRoP3TitleLeafFrame: paper 0xf slide -> settled 0x11 (help & opt)
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  const maxFrame = () => 3;
  const paper = M.createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x0f);
  const f0 = M.describeRoP3TitleLeafFrame({
    leaf: { kind: 'help', page: 0, scroll: 0, title: '도움말', pageText: '본문', step: 2 },
    paper, mainSel: 1, bgCell: 0, frameNo: 0, maxFrame, lcd, helpLines: 4,
  });
  assert.equal(f0.draws.some((d) => d.record === 'i/MGR_MM'), false, 'no MainMenu_drawTitle while paper is 0xf');
  assert.equal(f0.draws.some((d) => d.kind === 'hftext'), false, 'no help content while paper is 0xf');
  const gmp0 = f0.draws.find((d) => d.sprite === 'GMP');
  assert.ok(gmp0 && gmp0.action === 0x0f && gmp0.y === 188);
  let settled = f0;
  for (let i = 0; i < 16 && paper.paperMot !== 0x11; i += 1) {
    settled = M.describeRoP3TitleLeafFrame({
      leaf: { kind: 'help', page: 0, scroll: 0, title: '도움말', pageText: '본문', step: 2 },
      paper, mainSel: 1, bgCell: 0, frameNo: i + 1, maxFrame, lcd, helpLines: 4,
    });
  }
  assert.equal(paper.paperMot, 0x11);
  assert.deepEqual(settled.draws.find((d) => d.record === 'i/MGR_MM'), {
    kind: 'gbm', record: 'i/MGR_MM', child: 5, x: 10, y: 120, anchor: 9,
  });
  const helpTitle = settled.draws.find((d) => d.kind === 'hftext' && d.text === '도움말');
  assert.ok(helpTitle && helpTitle.x === 113 && helpTitle.y === 153);

  const optSt = O.createRoP3OptState({ inGame: false });
  const optFrame = M.describeRoP3TitleLeafFrame({
    leaf: { kind: 'opt', st: optSt, text: (id) => `T:${id}` },
    paper, mainSel: 2, bgCell: 0, frameNo: 0, maxFrame, lcd,
  });
  const firstRect = optFrame.draws.find((d) => d.kind === 'rect');
  assert.ok(firstRect && firstRect.x === 12 && firstRect.y === 173);
  assert.equal(optFrame.draws.filter((d) => d.kind === 'hftext').length, 5, '5 row labels');

  // App source pins
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(app, /if \(target === 'help' \|\| target === 'optmain'\) \{ rop3OpenTitleLeaf\(/);
  let releaseLeaf;
  const leafPromise = new Promise((resolve) => { releaseLeaf = resolve; });
  let audioPolls = 0;
  const testLeaf = { kind: 'help', paper: { changePaperState() {} } };
  const mockCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3GameStarted: false, rop3SliceBusy: false,
    rop3Shell: { front: null, collection: null, titleLeaf: testLeaf },
    rop3TitleLeafSlice: () => leafPromise,
    rop3Host: { audio: { poll() { audioPolls += 1; } } },
  };
  const sliceMatch = app.match(/async function rop3GameSlice\(\) \{[\s\S]*?\n    \}/);
  assert.ok(sliceMatch, 'rop3GameSlice definition in app.js');
  // [S19-05/V02] rop3GameSlice reads the live boot object at its top (MainFrame_Process and the
  // deferred LoadFrame leg), so the extraction harness supplies the production binding.
  const sliceFn = new Function('rop3Shell', 'rop3TitleLeafSlice', 'gate', 'token', 'rop3AppHidden', 'rop3Host', 'rop3GameStarted', 'rop3', `
    return (async () => {
      let rop3SliceBusy = false;
      let rop3RoomWallPendingMs;
      let rop3RoomWallFracMs = 0;
      ${sliceMatch[0]}
      return rop3GameSlice();
    })();
  `);
  let sliceSettled = false;
  const p = sliceFn(
    mockCtx.rop3Shell,
    mockCtx.rop3TitleLeafSlice,
    mockCtx.gate,
    mockCtx.token,
    mockCtx.rop3AppHidden,
    mockCtx.rop3Host,
    mockCtx.rop3GameStarted,
    { stepMainFrame() {}, session: {} },
  ).then(() => { sliceSettled = true; });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(audioPolls, 0, 'audio.poll() not called while titleLeaf paint promise is pending');
  assert.equal(sliceSettled, false, 'rop3GameSlice is unsettled while titleLeaf paint promise is pending');
  releaseLeaf();
  await p;
  assert.equal(sliceSettled, true, 'rop3GameSlice settles after titleLeaf paint completes');
  assert.equal(audioPolls, 1, 'audio.poll() called exactly once after titleLeaf paint completes');
  assert.ok(app.includes("rop3BankAct('td/T_D_MM', ROP3_HELP_TD_PAGE_OUT"));
  assert.ok(app.includes('ROP3_OPT_TD_PAGES_OUT[st.page]'));
  assert.ok(app.includes('paper.changePaperState(0x0f); // HelpMenu_OnMsgOpen'));

  // Title adapter: rows 1 and 2 activate help and optmain cleanly
  const calls = [];
  const title = createRoP3HostAdapters({
    session: {
      titleActivate: (t) => calls.push(t),
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleReadData: () => ({ hasKg: false }),
    },
    publish: () => {},
  }).title;
  title.mount();
  title.handleKey('OK'); // -> menu
  title.handleKey('down'); // -> row 1 (help)
  assert.equal(title.handleKey('OK'), 'activate:help');
  assert.deepEqual(calls, ['help']);
  assert.equal(title.status().seamBlocked, false);
  title.handleKey('down'); // -> row 2 (optmain)
  assert.equal(title.handleKey('OK'), 'activate:optmain');
  assert.deepEqual(calls, ['help', 'optmain']);
  assert.equal(title.status().seamBlocked, false);
});

test('[P3-C27 A-01] HelpMenu_setText synchronously updates line count and maxScroll on open and key/tap page change', async () => {
  const M = await import('../src/render/rop3/menu.js');
  const MM = await import('../src/render/rop3/mainmenu.js');
  const T = await import('../src/render/rop3/text.js');
  const { createBitmapFont } = await import('../src/render/font.js');
  const bt = (va) => {
    const word = w(va);
    assert.equal((word & 0x0e000000), 0x0a000000, `branch word at 0x${va.toString(16)}`);
    let off = (word & 0xffffff) << 2;
    if (off & 0x2000000) off -= 0x4000000;
    return va + 8 + off;
  };
  // Native: HelpMenu_OnMsgOpen @0x52dac, HelpMenu_KeyPressed @0x595e0 and HelpMenu_checkTouchPoint @0x5296c
  // all call HelpMenu_setText @0x527fc -> MenuFrame_initPageText @0x781ac -> HF_GetLineCount @0x63250,
  // storing lines @0x782f0, scroll := 0 @0x78250, and maxScroll @0x7828c synchronously before MenuFrame_keyPageText @0x77fec.
  assert.equal(bt(0x52dac), 0x527fc, 'HelpMenu_OnMsgOpen -> HelpMenu_setText(0) @0x52dac');
  assert.equal(bt(0x595e0), 0x527fc, 'HelpMenu_KeyPressed -3/-4/0x34/0x36 -> HelpMenu_setText @0x595e0');
  assert.equal(bt(0x5296c), 0x527fc, 'HelpMenu_checkTouchPoint page act -> HelpMenu_setText @0x5296c');
  assert.equal(bt(0x528b8), 0x781ac, 'HelpMenu_setText -> MenuFrame_initPageText @0x528b8');
  assert.equal(bt(0x782ec), 0x63250, 'MenuFrame_initPageText -> HF_GetLineCount @0x782ec');
  assert.equal(w(0x782f0), 0xe1c600b0, 'strh r0,[r6] (_pageText.lines @0x782f0)');
  assert.equal(w(0x78250), 0xe1c321ba, 'strh r2,[r3,#0x1a] (_pageText.scroll := 0 @0x78250)');
  assert.equal(w(0x7828c), 0xe1c601b8, 'strh r0,[r6,#0x18] (_pageText.maxScroll @0x7828c)');

  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/content.json'), 'utf8'));
  const helpEntries = content.textBanks['t/T_HELP_Android'].entries;
  const lineCounts = [0, 1, 2, 3, 4, 5, 6, 7].map((p) => T.rope3LineCount(helpEntries[p + 1] ?? '', 0xc6));
  assert.deepEqual(lineCounts, [6, 10, 26, 35, 15, 8, 5, 7], 'Unicorn HF_GetLineCount(..., 0xc6) for t/T_HELP_Android pages 0..7');

  const setText = (st, page) => {
    const next = ((page % 8) + 8) % 8;
    st.page = next;
    st.scroll = 0;
    st.lines = lineCounts[next];
    st.maxScroll = M.rop3HelpPageScroll(st.lines, { step: 6 });
    return st;
  };
  const h = setText({ page: 0, scroll: 0, lines: 0 }, 3);
  assert.deepEqual({ page: h.page, lines: h.lines, maxScroll: h.maxScroll, scroll: h.scroll }, { page: 3, lines: 35, maxScroll: 5, scroll: 0 });
  // Rapid Right (-4) then Up (-1) without an intervening paint frame:
  assert.deepEqual(M.rop3HelpKey(h, -4, { step: 6, setText }), { kind: 'page', page: 4 });
  assert.deepEqual(M.rop3HelpKey(h, -1, { step: 6, setText }), { kind: 'scroll', scroll: 2 });
  assert.deepEqual({ page: h.page, lines: h.lines, maxScroll: h.maxScroll, scroll: h.scroll }, { page: 4, lines: 15, maxScroll: 2, scroll: 2 });

  const font = {
    font: createBitmapFont(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/font-glyphs.json'), 'utf8'))),
    layout: T.layoutRoP3Text,
    drawPage: T.drawRoP3Page,
  };
  const px = new Set();
  const ctx = {
    globalAlpha: 1,
    fillStyle: '#fff',
    fillRect(x, y, rw, rh) {
      for (let yy = Math.max(0, y | 0); yy < Math.min(400, (y + rh) | 0); yy += 1) {
        for (let xx = Math.max(0, x | 0); xx < Math.min(240, (x + rw) | 0); xx += 1) px.add(yy * 240 + xx);
      }
    },
  };
  MM.paintRoP3HfPage(ctx, { text: helpEntries[h.page + 1], x: 14, y: 206, w: 0xc6, from: h.scroll * 6, lines: 6, color: 0xffffff }, font);
  assert.equal(px.size, 1173, 'page 4 at scroll 2 paints 1173 body pixels (never blank from=30)');

  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(app.includes('leaf.help = rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0);'));
  assert.ok(app.includes('setText: rop3HelpSetText'));
  assert.ok(app.includes("if (r.kind === 'page') { rop3HelpSetText(leaf.help, r.page);"));
  assert.match(app, /leaf\.help\.page === plan\.page && Number\.isInteger\(r\??\.helpLines\)/);

  const makeSliceCtx = (leaf, paintMock) => ({
    rop3Shell: { titleLeaf: leaf },
    rop3TitleLeafPending: null,
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0, 1], // step = 6
    rop3HelpLines: () => 6,
    rop3HelpPageScroll: (lines, { step }) => M.rop3HelpPageScroll(lines, { step }),
    canvas: { dataset: {} },
    rop3ShellText: () => '',
    rop3: {
      paintTitleLeafFrame: paintMock,
    },
  });

  let leafSliceCode = '';
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3TitleLeafSlice') {
      leafSliceCode = app.slice(...node.range);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(parse(app, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  assert.ok(leafSliceCode.length > 0, 'extracted production rop3TitleLeafSlice');
  const fullCode = `
    let rop3TitleLeafPending = null;
    ${leafSliceCode}
    globalThis.__run = rop3TitleLeafSlice;
  `;

  // Happy path: paint resolves helpLines: 35
  const leaf = { kind: 'help', help: { page: 3, lines: 6, scroll: 0, maxScroll: 0 }, paper: {}, mainSel: 0 };
  const sliceCtx = makeSliceCtx(leaf, async () => ({ helpLines: 35, paperMot: 1 }));
  vm.runInNewContext(fullCode, sliceCtx);
  await sliceCtx.__run();
  assert.equal(leaf.help.lines, 35, 'lines updated from awaited paint result');
  assert.equal(leaf.help.maxScroll, 5, 'maxScroll updated from awaited paint result');

  // (a) page changed before resolving -> lines/maxScroll stay 6/0
  const leafA = { kind: 'help', help: { page: 3, lines: 6, scroll: 0, maxScroll: 0 }, paper: {}, mainSel: 0 };
  const sliceCtxA = makeSliceCtx(leafA, async () => {
    leafA.help.page = 4;
    return { helpLines: 35, paperMot: 1 };
  });
  vm.runInNewContext(fullCode, sliceCtxA);
  await sliceCtxA.__run();
  assert.equal(leafA.help.lines, 6, 'page changed: lines stay unmutated (6)');
  assert.equal(leafA.help.maxScroll, 0, 'page changed: maxScroll stays unmutated (0)');

  // (b) paint resolves without helpLines -> lines/maxScroll stay 6/0
  const leafB = { kind: 'help', help: { page: 3, lines: 6, scroll: 0, maxScroll: 0 }, paper: {}, mainSel: 0 };
  const sliceCtxB = makeSliceCtx(leafB, async () => ({ paperMot: 1 }));
  vm.runInNewContext(fullCode, sliceCtxB);
  await sliceCtxB.__run();
  assert.equal(leafB.help.lines, 6, 'missing helpLines: lines stay unmutated (6)');
  assert.equal(leafB.help.maxScroll, 0, 'missing helpLines: maxScroll stays unmutated (0)');

  // (c) rop3Shell.titleLeaf cleared before resolving -> lines/maxScroll stay 6/0
  const leafC = { kind: 'help', help: { page: 3, lines: 6, scroll: 0, maxScroll: 0 }, paper: {}, mainSel: 0 };
  let sliceCtxC;
  sliceCtxC = makeSliceCtx(leafC, async () => {
    sliceCtxC.rop3Shell.titleLeaf = null;
    return { helpLines: 35, paperMot: 1 };
  });
  vm.runInNewContext(fullCode, sliceCtxC);
  await sliceCtxC.__run();
  assert.equal(leafC.help.lines, 6, 'titleLeaf cleared: lines stay unmutated (6)');
  assert.equal(leafC.help.maxScroll, 0, 'titleLeaf cleared: maxScroll stays unmutated (0)');
});

test('[SB-13] the start paper honours the menu speed (GameMenu_changePaperState @0x52198/@0x521c4; Unicorn 0xf -> 0x11)', async () => {
  const { createRoP3Boot } = await import('../src/game/rop3/boot.js');
  const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3', p), 'utf8'));
  const boot = await createRoP3Boot({ renderer: { ctx: { canvas: { width: 240, height: 400 } }, loadImage: async () => ({ width: 0, height: 0 }) },
    fetchJson: async (p) => read(p), href: 'http://localhost/?game=3' });
  boot.openStartMenu(true); assert.equal(boot.startPaperMot(), 0x0f); assert.equal(boot.startMenuReady(), false);
  boot.openStartMenu(true, { skipAnim: () => true }); assert.equal(boot.startPaperMot(), 0x11); assert.equal(boot.startMenuReady(), true);
  boot.openStartMenu(true); assert.equal(boot.startPaperMot(), 0x11, 'the supplier is kept for the lazy and collection opens');
  boot.openStartMenu(true, { skipAnim: () => false }); assert.equal(boot.startPaperMot(), 0x0f);
});

test('[P3-C43] Map_drawMap(drawCursor): only GameFrame_Render passes 1; the bag passes 0 every frame and hides the cursor at open', () => {
  assert.deepEqual([w(0x758e4), w(0x758e8), w(0x758ec), w(0x7633c)], [0xe59d205c, 0xe3520000, 0x1a000292, 0xebfefeb3], 'the drawCursor gate -> Cursor_drawCursor');
  assert.equal(w(0x51e08), 0xe3a00001, 'GameFrame_Render: Map_drawMap(1)');
  for (const a of [0x89b78, 0x5915c, 0x87870, 0x86bdc, 0x58fe4]) assert.equal(w(a), 0xe3a00000, `@0x${a.toString(16)}: Map_drawMap(0)`);
  assert.deepEqual([w(0x89de0), w(0x89dec)], [0xe5d32022, 0xe5d33012], 'OnMsgOpen gate: SHOW / TYPE');
  assert.deepEqual([w(0x89e3c), w(0x89e40), w(0x34ffc)], [0xe3a00000, 0xebfeac68, 0xe5c30022], 'Cursor_setShow(0): strb r0,[cursor,#0x22]');
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-title-menu', 'quickmenu-vectors.json'), 'utf8'));
  const draws = V.renders.flatMap((r) => r.calls.filter((c) => c[0] === 'Map_drawMap'));
  assert.equal(draws.length, 112);
  assert.ok(draws.every((c) => c[1] === 0), 'every QuickMenu_Render vector: Map_drawMap(0)');
  const shows = V.opens.flatMap((o) => o.calls.filter((c) => c[0] === 'Cursor_setShow'));
  assert.equal(shows.length, 8);
  assert.ok(shows.every((c) => c[1] === 0), 'every OnMsgOpen vector: Cursor_setShow(0)');
});

test('[SB-19] OptMainMenu row 4 emits changeNetState(1, 0x1e) with the state argument (@0x55780-@0x55798)', async () => {
  const O = await import('../src/render/rop3/optmenu.js');
  assert.deepEqual(
    O.rop3OptSelect(O.createRoP3OptState({ inGame: false }), 4),
    [['SM_ReleaseMenuSnd'], ['NetMenu_setConnType', 7], ['NetMenu_changeNetState', 1, 0x1e]],
  );
});
