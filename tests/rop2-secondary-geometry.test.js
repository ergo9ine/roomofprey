/** RoP2 render-pack SECONDARY geometry contract (options / system / save /
 *  help / quit surfaces): every row, anchor, hit zone, default and art
 *  binding pinned to a cited native address in
 *  assets/guest/libroomofprey2.arm32 (spec .analysis/rop2/spec-port/
 *  options-secondary.md). Art sizes are checked against NUMERIC manifest
 *  dimensions only (public/assets2/manifest.json) — rasters are NEVER
 *  opened. Includes ABSENCE assertions for the policy-excluded network row
 *  (row 7 draws no widget, no arrows, navigates nowhere) and the two
 *  EXCLUDED title rows, plus the alpha-PERCENT regression guard (step 23a).
 *  Pure node:test — no browser, no canvas. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ROP2_SECONDARY_SURFACES,
  ROP2_LEAF_TABS,
  ROP2_OPT_TAB,
  ROP2_SYS_TAB,
  ROP2_OPTMENU,
  ROP2_SYSMENU,
  ROP2_SAVE_POPUP,
  ROP2_QUIT_CONFIRM,
  ROP2_HELPMENU,
  ROP2_SECONDARY_CANCEL_ZONES,
  ROP2_SUBTITLE_ZONE,
  ROP2_SECONDARY_ART_SIZES,
  rop2OptRowY,
  rop2LevelSegments,
  rop2PopupMsgFrame,
  rop2HelpMaxPage,
  rop2OptValueText,
  describeRoP2OptMenuDraw,
  describeRoP2SysMenuDraw,
  describeRoP2QuikSaveDraw,
  describeRoP2PopupMsgDraw,
  describeRoP2QuitConfirmDraw,
  describeRoP2HelpMenuDraw,
  validateRoP2SecondaryAssets,
} from '../src/render/rop2/secondary.js';
import {
  secondaryCancelZoneAt,
  secondarySubtitleAt,
  secondaryLeafTabAt,
  leafTabOutcome,
  optMenuRowAt,
  optMenuArrowAt,
  optMenuTapOutcome,
  sysMenuRowAt,
  sysMenuTapOutcome,
  sysMenuSelectAction,
  saveFlowSelect,
  saveFlowTick,
  saveFlowGate,
  quikSaveKeyOutcome,
  quitConfirmTapOutcome,
  quitConfirmToggle,
  quitConfirmOkOutcome,
  helpTabAt,
  helpTabOutcome,
  helpKeyOutcome,
  secondaryCursorShift,
  optMenuKeyVerdict,
  ROP2_LEAF_SURFACE_BY_TAB,
  ROP2_SELF_TAB,
  ROP2_TITLE_SECONDARY_TARGETS,
} from '../src/ui/rop2/secondary.js';
import { ROP2_SEL_RECT_COLORS } from '../src/render/rop2/title.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const content = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));

function bank(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => manifest.images.find((i) => i.id === id));
}
function texts(bankName) {
  const b = content.textBanks[bankName];
  return b.entries ?? b;
}

// 8 row labels t/T_SYS[2..9] + the ON/OFF/기본/단어 widget strings, straight
// from the shipped catalog (bank 0 = t/T_SYS, OptMenu_Render 0x49110 label
// loop Text_getText(0, 2+row)).
const OPT_LABELS = texts('t/T_SYS').slice(2, 10);
const VALUE_STRINGS = {
  on: texts('t/T_SYS')[10], off: texts('t/T_SYS')[11],
  basic: texts('t/T_SYS')[12], word: texts('t/T_SYS')[13],
};
const CMENU_BANK = { CMENU: Array.from({ length: 25 }, (_, i) => {
  const size = ROP2_SECONDARY_ART_SIZES.CMENU[i];
  return size ? { width: size[0], height: size[1] } : { width: 1, height: 1 };
}) };

/* ------------------------------------------------------------ leaf table -- */

test('GameMenu_select 0x47438 leaf table: six LEAF ids, opt=4 sys=5 (jump table at PC+8 = 0x4744c, NOT 0x47448)', () => {
  assert.deepEqual([...ROP2_LEAF_TABS], ['item', 'char', 'keyword', 'map', 'opt', 'sys']);
  assert.equal(ROP2_OPT_TAB, 4); // 0x47460 -> 0x474bc OptMenu_OnMsgOpen(1,0)
  assert.equal(ROP2_SYS_TAB, 5); // 0x47464 -> 0x47468 SysMenu_OnMsgOpen(1)
  assert.deepEqual({ ...ROP2_LEAF_SURFACE_BY_TAB }, {
    0: 'item-menu', 1: 'char-menu', 2: 'keyword-menu', 3: 'minimap', 4: 'opt-menu', 5: 'sys-menu',
  });
  // Two INDEPENDENT native proofs of the numbering (not just the jump table):
  // each leaf ignores a tap on its OWN tab — OptMenu cmp r6,#4 @0x47520,
  // SysMenu cmp r0,#5 @0x49ae0.
  assert.deepEqual({ ...ROP2_SELF_TAB }, { 'opt-menu': 4, 'sys-menu': 5 });
  assert.deepEqual(leafTabOutcome(4, 4), { action: 'consume-self' });
  assert.deepEqual(leafTabOutcome(5, 4), { action: 'switch-tab', tab: 5 });
  assert.deepEqual(leafTabOutcome(-1, 4), { action: 'none' });
});

test('leaf tab hit zones (41+27i, 0, 23, 24) — selectUpSel 0x47110, inclusive edges', () => {
  assert.equal(secondaryLeafTabAt(41, 0), 0);      // left/top corner inclusive
  assert.equal(secondaryLeafTabAt(64, 24), 0);     // right/bottom corner inclusive (41+23, 0+24)
  assert.equal(secondaryLeafTabAt(68, 0), 1);      // 41+27
  assert.equal(secondaryLeafTabAt(41 + 27 * 5 + 23, 24), 5); // last tab far corner
  assert.equal(secondaryLeafTabAt(65, 0), -1);     // inter-zone gap
  assert.equal(secondaryLeafTabAt(41, 25), -1);    // below the strip
});

/* ------------------------------------------------------------- OptMenu --- */

test('OptMenu rows: 8 rows at y = 134 + 20r (CY-0x42 @0x491d4, step 0x14 @0x49354)', () => {
  assert.equal(ROP2_OPTMENU.rows, 8); // _optMenu[1] = 8
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(rop2OptRowY), [134, 154, 174, 194, 214, 234, 254, 274]);
  assert.throws(() => rop2OptRowY(8), RangeError);
  assert.throws(() => rop2OptRowY(-1), RangeError);
});

test('OptMenu sel-rect + label + value anchors (0x49140 CX-0x22 = 86 is an X; 0x491d4 CY-0x42 = 134 is the Y)', () => {
  assert.equal(ROP2_OPTMENU.y0, 200 - 0x42);
  assert.deepEqual({ ...ROP2_OPTMENU.rect }, {
    x: 120, wSelected: 0x9a, wUnselected: 0x8c, h: 0x10, anchor: 0x11, colors: ROP2_SEL_RECT_COLORS,
  });
  assert.equal(ROP2_OPTMENU.label.x, 120 - 0x22); // 86 — the spec prose "=98" is a hex/arithmetic slip; 0x49140 literal is #0x22
  assert.equal(ROP2_OPTMENU.label.xRow7, 120);    // row 7 label centres at CX
  assert.equal(ROP2_OPTMENU.value.x, 120 + 0x1d); // 149 — 0x4915c
  assert.equal(ROP2_OPTMENU.arrows.left.child, 0x17); // 23 — 0x493e0
  assert.equal(ROP2_OPTMENU.arrows.right.child, 0x18); // 24 — 0x49408
  assert.deepEqual({ ...ROP2_OPTMENU.arrows.left }, { child: 0x17, x: 122, dy: 5, w: 5, h: 7, anchor: 0x11 }); // (CX+2, rowY+5) 0x49160
  assert.deepEqual({ ...ROP2_OPTMENU.arrows.right }, { child: 0x18, x: 173, dy: 5, w: 5, h: 7, anchor: 0x11 }); // (CX+0x35, rowY+5) 0x49138
});

test('OptMenu labels/widget bindings per row (t/T_SYS 2..9; ON 10 / OFF 11 @0x4949c-0x494a0; 기본 12 / 단어 13 @0x492e8-0x492ec)', () => {
  assert.deepEqual(OPT_LABELS, ['사운드', '배경음', '효과음', '속도', '맵효과', '진동', '텍스트', '게임데이터관리']);
  assert.deepEqual([...ROP2_OPTMENU.label.ids], [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual({ ...ROP2_OPTMENU.widgetIds }, { on: 10, off: 11, basic: 12, word: 13 });
  assert.equal(rop2OptValueText(0, 0, VALUE_STRINGS), 'OFF');
  assert.equal(rop2OptValueText(0, 1, VALUE_STRINGS), 'ON'); // non-zero renders ON
  assert.equal(rop2OptValueText(4, 0, VALUE_STRINGS), 'OFF');
  assert.equal(rop2OptValueText(6, 0, VALUE_STRINGS), '기본');
  assert.equal(rop2OptValueText(6, 1, VALUE_STRINGS), '단어');
  assert.equal(rop2OptValueText(3, 4, VALUE_STRINGS), null);  // row 3 is the level bar
  assert.equal(rop2OptValueText(7, 0, VALUE_STRINGS), null);  // row 7 has NO widget
  assert.throws(() => rop2OptValueText(1, 1, {}), /t\/T_SYS\[10\]/); // malformed binding THROWS
});

test('OptMenu plan: draw order, row-7 label at CX with NO widget, arrows ONLY on the selected non-7 row', () => {
  const ops = describeRoP2OptMenuDraw({ sel: 3, values: [1, 1, 1, 4, 0, 1, 0, 0], labels: OPT_LABELS, valueStrings: VALUE_STRINGS });
  assert.equal(ops.draws[0].kind, 'menu-backdrop');            // GameMenu_drawBack @0x47fd4
  assert.equal(ops.draws[1].kind, 'leaf-head');                // drawSubMenuTitle @0x46e28
  assert.equal(ops.draws[2].kind, 'leaf-strip');               // in-game drawUpSel @0x47de0
  assert.equal(ops.draws[ops.draws.length - 1].kind, 'cancel-band'); // GameMenu_drawCancel @0x4738c
  // exactly two arrows (23 + 24) and they ride row 3 (y 194): 0x49160 -> 122, 0x49138 -> 173, 0x493e0/0x49408 anchor 0x11, y rowY+5
  const images = ops.draws.filter((d) => d.kind === 'image');
  assert.equal(images.length, 2);
  assert.deepEqual(images.map((d) => [d.child, d.x, d.y, d.anchor]), [[0x17, 122, 199, 0x11], [0x18, 173, 199, 0x11]]);
  // row 0 label centred at 86, row 7 at 120; the bar row 3 has rect segments, not text, at 149
  const row0 = ops.draws.find((d) => d.kind === 'text' && d.y === 138);
  assert.equal(row0.x, 86);
  const row7 = ops.draws.filter((d) => d.kind === 'text' && d.y === 278);
  assert.equal(row7.length, 1);
  assert.equal(row7[0].x, 120);
  assert.equal(row7[0].text, '게임데이터관리');
  // EXCLUDED row 7 must NOT be drawn with a widget or arrows, and no op may route to the network surface:
  assert.equal(ops.draws.filter((d) => d.kind === 'image').some((d) => d.y === 279), false);
  assert.equal(JSON.stringify(ops).toLowerCase().includes('net'), false);
  assert.equal(ops.draws.filter((d) => d.kind === 'sel-rect').length, 8);
});

test('OptMenu plan with the cursor on row 7 draws NO arrows anywhere (0x493e0 gate skips row 7)', () => {
  const ops = describeRoP2OptMenuDraw({ sel: 7, values: [1, 1, 1, 4, 0, 1, 0, 0], labels: OPT_LABELS, valueStrings: VALUE_STRINGS });
  assert.equal(ops.draws.filter((d) => d.kind === 'image').length, 0);
});

test('OptMenu hit zones with the selected/unselected width switch (0x475cc/0x475d0: x 43|50, w 154|140, h 16, inclusive)', () => {
  assert.deepEqual([optMenuRowAt(43, 134, 0), optMenuRowAt(196, 150, 0)], [0, 0]); // selected row 0 corners (43..197, 134..150)
  assert.deepEqual([optMenuRowAt(50, 154, 0), optMenuRowAt(189, 170, 0)], [1, 1]); // unselected row 1 (50..190, 154..170)
  assert.equal(optMenuRowAt(42, 134, 0), -1);   // just outside the selected left edge
  assert.equal(optMenuRowAt(49, 154, 0), -1);   // just outside the unselected left edge
});

test('OptMenu tap verdicts (0x4761c strbne / 0x47624 rows 0&3 arrows / 0x47638 mvn r0,#3 / 0x4768c row 7 inert)', () => {
  assert.deepEqual(optMenuTapOutcome(50, 154, 0), { row: 1, action: 'move-cursor' }); // non-cursor row: cursor only
  assert.deepEqual(optMenuTapOutcome(109, 134, 0), { row: 0, action: 'cycle-left' });  // LEFT zone (109,134,25,16)
  assert.deepEqual(optMenuTapOutcome(155, 134, 0), { row: 0, action: 'cycle-right' }); // RIGHT zone (155,134,25,16)
  // The cited zones (EXACT VALUES of the spec, verified against the raw words
  // at 0x47650-0x4767c: sub r2,r2,#0xb / mov ip,#0x19 / h 0x10) are inclusive,
  // so the zone edges are: LEFT [109,134], RIGHT [155,180], gap [135,154].
  assert.deepEqual(optMenuTapOutcome(134, 134, 0), { row: 0, action: 'cycle-left' });
  assert.deepEqual(optMenuTapOutcome(135, 134, 0), { row: 0, action: 'none-on-arrow-gap' });
  assert.deepEqual(optMenuTapOutcome(180, 194, 3), { row: 3, action: 'cycle-right' }); // row 3 right zone far edge (155..180)
  assert.deepEqual(optMenuTapOutcome(60, 154, 1), { row: 1, action: 'cycle-right' }); // any in-row tap on cursor row -> -4
  assert.deepEqual(optMenuTapOutcome(120, 274, 7), { row: 7, action: 'net-manage' }); // row 7 opens NetMenu state 4 (@0x47690/@0x476a8/@0x476ac)
  assert.deepEqual(optMenuTapOutcome(120, 300, 0), { row: -1, action: 'none' });      // below the last row
  assert.equal(optMenuArrowAt(130, 134, 6), 'none'); // rows outside {0,3} never test arrows
});

test('OptMenu keys (OptMenu_KeyPressed 0x47804 table @0x47824)', () => {
  assert.deepEqual(optMenuKeyVerdict(-16, 0), { action: 'clr' });
  assert.deepEqual(optMenuKeyVerdict(-5, 0), { action: 'noop' });
  assert.deepEqual(optMenuKeyVerdict(0x35, 7), { action: 'net-manage' }); // OK on row 7 opens NetMenu state 4 (@0x47a28..0x47a4c)
  assert.deepEqual(optMenuKeyVerdict(-3, 3), { action: 'cycle', direction: 'left' });
  assert.deepEqual(optMenuKeyVerdict(0x34, 3), { action: 'cycle', direction: 'left' });   // '4' is LEFT @0x4697c
  assert.deepEqual(optMenuKeyVerdict(-4, 7), { action: 'noop' });                          // @0x47a28 return on row 7
  assert.deepEqual(optMenuKeyVerdict(-1, 2), { action: 'cursor', stopSound: true });       // UP — SM_StopSound + keyUpDown
  assert.deepEqual(optMenuKeyVerdict(-4, 2), { action: 'cycle', direction: 'right' });     // RIGHT @0x47638 mvn r0,#3
  assert.deepEqual(optMenuKeyVerdict(0x31, 2, true), { action: 'tab', key: 0x31 });        // '1' in game
  assert.deepEqual(optMenuKeyVerdict(0x31, 2, false), { action: 'ignore' });               // title-side: no GameMenu to cycle
  assert.deepEqual(optMenuKeyVerdict(999, 2), { action: 'ignore' });
});

test('OptMenu cursor wrap over 8 rows (MenuFrame_keyUpDown 0x616e0 -> shiftRow 0x615d0, cols=1)', () => {
  assert.equal(secondaryCursorShift(0, -1, 8), 7); // UP from 0 wraps to the last row
  assert.equal(secondaryCursorShift(7, -2, 8), 0); // DOWN from 7 wraps to 0
  assert.equal(secondaryCursorShift(3, 0x32, 8), 2);
  assert.equal(secondaryCursorShift(3, 0x38, 8), 4);
});

/* ------------------------------------------------------------- level bar -- */

test('속도 bar segments at x=149: 7 rects [[132,y+1,1,5],[133,y,5,7],[139..],[146..],[153..],[160,5,7],[165,y+1,1,5]], filled = value+1 (mode 0, OptMenu_drawLevel 0x46b5c)', () => {
  const y = 199; // row 3 (194) + 5
  const segs = rop2LevelSegments({ x: 149, y, value: 4, hilite: true });
  assert.deepEqual(segs.map((s) => [s.x, s.y, s.w, s.h]), [
    [132, y + 1, 1, 5], [133, y, 5, 7], [139, y, 6, 7], [146, y, 6, 7], [153, y, 6, 7], [160, y, 5, 7], [165, y + 1, 1, 5],
  ]);
  const SEG_OF = [0, 0, 1, 2, 3, 4, 4]; // rect -> segment (caps share seg 0 / seg 4)
  const filledSegments = (list) => new Set(list.map((s) => s.filled).map((f, i) => (f ? SEG_OF[i] : -1)).filter((i) => i >= 0)).size;
  assert.equal(segs.filter((s) => s.filled).length, 7);          // value 4 -> every rect white
  assert.equal(filledSegments(segs), 5);                          // filled SEGMENTS = value + 1
  assert.equal(segs.filter((s) => s.color === '#ffffff').length, 7);
  const v2 = rop2LevelSegments({ x: 149, y, value: 2, hilite: true });
  assert.equal(filledSegments(v2), 3);                            // 2+1 segments
  assert.equal(v2.filter((s) => s.filled).length, 4);             // seg0 caps(2) + seg1 + seg2
  assert.deepEqual(v2.filter((s) => !s.filled).map((s) => s.color), ['#646464', '#646464', '#646464']); // hilite empty 0x646464 @0x46bfc (seg3 + both seg4 rects)
  const plain = rop2LevelSegments({ x: 149, y, value: 0, hilite: false });
  assert.deepEqual([...new Set(plain.filter((s) => s.filled).map((s) => s.color))], ['#9c9c9c']); // 0x46cec
  assert.deepEqual([...new Set(plain.filter((s) => !s.filled).map((s) => s.color))], ['#464646']); // 0x46c8c
  assert.throws(() => rop2LevelSegments({ x: 149, y, value: 5 }), RangeError); // _iOptionSpeed has 5 entries
});

/* -------------------------------------------------------------- SysMenu -- */

test('SysMenu: 4 rows at 170+20r, labels T_GM 14..17, select table 0x49990 -> resume/save/help/quit', () => {
  assert.deepEqual([0, 1, 2, 3].map((r) => ROP2_SYSMENU.y0 + ROP2_SYSMENU.step * r), [170, 190, 210, 230]); // 200-0x1e=170 — the spec prose =182 is a hex slip; 0x49c00 ldrh CY + 0x49c28 sub #0x1e are the evidence
  assert.equal(ROP2_SYSMENU.y0, 200 - 0x1e); // 0x49c28
  assert.equal(ROP2_SYSMENU.label.bank, 't/T_GM');
  assert.equal(ROP2_SYSMENU.label.idBase, 0xe); // 0x49c3c mov r8,#0xe
  const labels = [14, 15, 16, 17].map((id) => texts('t/T_GM')[id]);
  assert.deepEqual(labels, ['게임복귀', '저장하기', '도움말', '게임종료']);
  assert.equal(ROP2_SYSMENU.label.idBase, 0xe); // 0x49c3c
  assert.deepEqual([...ROP2_SYSMENU.select], ['resume', 'save', 'help', 'quit']);
  assert.equal(sysMenuSelectAction(4), null); // default 0x499a4 returns
  assert.deepEqual([sysMenuRowAt(43, 170, 0), sysMenuRowAt(50, 190, 0)], [0, 1]); // same 0x4d/0x46 rule
  assert.deepEqual(sysMenuTapOutcome(120, 170, 1), { row: 0, action: 'move-cursor' });
  assert.deepEqual(sysMenuTapOutcome(120, 190, 1), { row: 1, action: 'activate' }); // SelectTouchMenuList 0x61bfc same row -> -5
  const ops = describeRoP2SysMenuDraw({ sel: 2, labels });
  assert.equal(ops.draws.filter((d) => d.kind === 'sel-rect').length, 4);
  assert.equal(ops.draws[ops.draws.length - 1].kind, 'cancel-band');
});

test('two-phase save (select 0x46148-family / ProcessSave 0x46514 / gate 0x49a28): 저장중 shows one frame BEFORE the save runs', () => {
  const open = saveFlowSelect(0);
  assert.equal(open.step, 3);
  assert.equal(open.popup.id, 14); // T_SYS[14] 저장중
  assert.equal(open.popup.width, 0x50);
  assert.equal(texts('t/T_SYS')[14], '저장중');
  assert.deepEqual(saveFlowTick(3), { step: 2, effect: null, popup: null }); // pending -> saving: NO save this tick
  const done = saveFlowTick(2);
  assert.equal(done.effect, 'save');
  assert.equal(done.popup.id, 15); // 저장완료
  assert.equal(texts('t/T_SYS')[15], '저장완료');
  const col = saveFlowSelect(0, true);
  assert.equal(col.popup.id, 18); // 콜렉션 저장중
  assert.equal(texts('t/T_SYS')[18], '콜렉션 저장중');
  assert.equal(saveFlowTick(2, true).popup.id, 19); // 콜렉션 저장완료
  assert.equal(texts('t/T_SYS')[19], '콜렉션 저장완료');
  // while step > 1 EVERY key/tap is swallowed; step 1 swallows and acks; step 0 passes:
  assert.deepEqual(saveFlowGate(3), { swallow: true, ack: false });
  assert.deepEqual(saveFlowGate(2), { swallow: true, ack: false });
  assert.deepEqual(saveFlowGate(1), { swallow: true, ack: true });
  assert.deepEqual(saveFlowGate(0), { swallow: false, ack: false });
  assert.equal(saveFlowSelect(3).ignored, true);
  assert.deepEqual(saveFlowSelect(1), { step: 0, closePopup: true }); // 완료 popup tap closes + returns to idle
});

test('save popup overlay geometry (0,177,240,40) style 1 alpha 80%, text (120,194) #ffffff; QuikSave reuses it and taps = OK', () => {
  assert.deepEqual({ ...ROP2_SAVE_POPUP.frame }, { x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 80 });
  assert.deepEqual({ ...ROP2_SAVE_POPUP.text }, { x: 120, y: 194, color: '#ffffff', mode: 'center' });
  const sys = describeRoP2SysMenuDraw({ sel: 1, labels: ['게임복귀', '저장하기', '도움말', '게임종료'], saveStep: 3, saveText: '저장중' });
  const frame = sys.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual({ x: frame.x, y: frame.y, w: frame.w, h: frame.h }, { x: 0, y: 177, w: 240, h: 40 });
  assert.ok(sys.draws.some((d) => d.kind === 'text' && d.text === '저장중' && d.x === 120 && d.y === 194));
  const q0 = describeRoP2QuikSaveDraw({ text: '저장완료', quickSaveState: 0 });
  assert.equal(q0.draws[0].layer, 'game');   // 0x465e4: GameFrame_Render underlay
  assert.equal(describeRoP2QuikSaveDraw({ text: 'x', quickSaveState: 1 }).draws[0].layer, 'event');
  assert.deepEqual(quikSaveKeyOutcome(1, 0), { closePopup: true, resume: 'game' });
  assert.deepEqual(quikSaveKeyOutcome(1, 1), { closePopup: true, resume: 'event' }); // _eventManager[0x45c] = 4
  assert.equal(quikSaveKeyOutcome(3, 0), null); // nothing acts before the 완료 popup
});

test('generic 1-line OK popup: setFramePopupList 0x613ac — h = 11+4+4 = 19, y = 190, x = (240-w)/2', () => {
  assert.deepEqual({ ...rop2PopupMsgFrame(80) }, { x: 80, y: 190, w: 80, h: 19, style: 1, alphaPct: 80 });
  assert.equal(rop2PopupMsgFrame(240).x, 0);
  const ops = describeRoP2PopupMsgDraw({ text: '정말 삭제하시겠습니까?', width: 0x50 });
  assert.equal(ops.draws[0].kind, 'popup-frame');
  assert.deepEqual({ x: ops.draws[1].x, y: ops.draws[1].y, strWidth: ops.draws[1].strWidth }, { x: 120, y: 194, strWidth: 0x3e8 });
  assert.throws(() => rop2PopupMsgFrame(0), RangeError);
});

/* ---------------------------------------------------------- quit confirm -- */

/* Move-back-means: 73/167 back to 91/149 re-reads `sub/add r0,r0,#0x2f`
 * (0x2f = 47) as 29 — the exact misdecode sweep-menu-leaves S0/S1 corrected
 * against QuitGame_Render @0x4849c/@0x484d8 and QuitApp @0x63760/@0x6379c. */
test('QuitGame/QuitApp confirm geometry: frame (0,173,240,56), buttons 66x16 at CENTRES 73/167 y251, labels 예/아니오 dy+3', () => {
  assert.deepEqual({ ...ROP2_QUIT_CONFIRM.frame }, { x: 0, y: 173, w: 240, h: 56, style: 1, alphaPct: 80 });
  const b = ROP2_QUIT_CONFIRM.buttons;
  assert.deepEqual([b.yesX, b.noX, b.y, b.w, b.h, b.anchor, b.labelDy], [73, 167, 251, 66, 16, 0x11, 3]);
  assert.deepEqual({ ...ROP2_QUIT_CONFIRM.questions['quit-game'] }, {
    bank: 't/T_GM', id: 40, text: texts('t/T_GM')[40],
  });
  assert.equal(texts('t/T_GM')[40], '현재 진행중인 게임을 중단하고;메인메뉴로 돌아갑니다.');
  assert.deepEqual({ ...ROP2_QUIT_CONFIRM.questions['quit-app'] }, {
    bank: 't/T_MAINM', id: 37, text: texts('t/T_MAINM')[37],
  }); // 0x6371c bank 4 / 0x63720 id 0x25
  assert.equal(texts('t/T_MAINM')[37], '게임을 종료합니다.;종료하시겠습니까?');
  const ops = describeRoP2QuitConfirmDraw({ variant: 'quit-game', sel: 0 });
  const rects = ops.draws.filter((d) => d.kind === 'sel-rect');
  assert.equal(rects.length, 2);
  assert.deepEqual(rects.map((d) => [d.x, d.y, d.w, d.h, d.anchor]), [[73, 251, 66, 16, 0x11], [167, 251, 66, 16, 0x11]]);
  assert.deepEqual(rects.map((d) => d.selected), [false, true]); // DEFAULT cursor = 아니오 (_isQuitGame = 0 OnMsgOpen 0x45bd8)
  const labels = ops.draws.filter((d) => d.kind === 'text' && d.y === 254);
  assert.deepEqual(labels.map((d) => [d.x, d.text]), [[73, '예'], [167, '아니오']]);
  assert.deepEqual(labels.map((d) => d.color), ['#5c6050', '#ffffff']);
});

/* Move-back-means: re-asserting "different" re-lives the 0x2f-read-as-29
 * shadow — anchor 0x11 centres the 66x16 body on 73/167, so the drawn rects
 * ARE the touch zones (QuitGame_checkTouchPoint @0x45dd0 == QuitGame_Render
 * @0x4849c/0x484d8; sweep-menu-leaves S0). */
test('quit TOUCH zones are the native (40,251,66,16)/(134,251,66,16) — the drawn bodies EXACTLY (0x45dd0 == 0x4849c/0x484d8)', () => {
  const q = ROP2_QUIT_CONFIRM.zones;
  assert.deepEqual({ ...q.yes }, { x: 40, y: 251, w: 66, h: 16 });
  assert.deepEqual({ ...q.no }, { x: 134, y: 251, w: 66, h: 16 });
  assert.equal(q.yes.x, ROP2_QUIT_CONFIRM.buttons.yesX - 33); // 40 == 73-33 — the anchored draw body
  assert.equal(q.no.x, ROP2_QUIT_CONFIRM.buttons.noX - 33);   // 134 == 167-33
  assert.deepEqual(quitConfirmTapOutcome(40, 251, 0), { action: 'select', v: 1 });   // first tap on 예 selects
  assert.deepEqual(quitConfirmTapOutcome(40, 251, 1), { action: 'confirm' });        // second tap confirms
  assert.deepEqual(quitConfirmTapOutcome(134, 251, 1), { action: 'select', v: 0 });  // tap 아니오 to back out
  assert.deepEqual(quitConfirmTapOutcome(134, 251, 0), { action: 'confirm' });       // tap 아니오 again = confirm-no
  assert.deepEqual(quitConfirmTapOutcome(120, 240, 1), { action: 'none' });          // between/above the zones
  assert.equal(quitConfirmToggle(0), 1);
  assert.equal(quitConfirmToggle(1), 0);
  assert.deepEqual(quitConfirmOkOutcome('quit-game', 1), { action: 'main-menu' });   // LoadFrame_setLoadWhat(5) @0x46354
  assert.deepEqual(quitConfirmOkOutcome('quit-game', 0), { action: 'sys-menu' });    // SysMenu_OnMsgOpen(0) @0x46314
  assert.deepEqual(quitConfirmOkOutcome('quit-app', 1), { action: 'app-exit-policy' }); // MC_knlExit(0x1b) @0x63ce8 substituted
  assert.deepEqual(quitConfirmOkOutcome('quit-app', 0), { action: 'title-menu' });   // MenuFrame_OnMsgOpen(0) @0x63bb0
  assert.equal(ROP2_QUIT_CONFIRM.targets['quit-game'].hasBackBand, true);  // QuitGame has the subTitle band…
  assert.equal(ROP2_QUIT_CONFIRM.targets['quit-app'].hasBackBand, false);  // …QuitApp does NOT (0x63138)
});

/* ------------------------------------------------------------- HelpMenu -- */

test('HelpMenu: 8 sections, frame (0,145,240,180), header T_HELP[0] at (120,156), tabs CMENU 16|17 at (74+12i,180) anchor 9', () => {
  assert.equal(ROP2_HELPMENU.sections, 8); // setMenu(_helpMenu, 8, 1, 8) @0x46178
  assert.deepEqual({ ...ROP2_HELPMENU.frame }, { x: 0, y: 145, w: 240, h: 180, style: 1, alphaPct: 80 }); // 0x48618/0x48604
  assert.deepEqual({ ...ROP2_HELPMENU.header }, { x: 120, y: 156, color: '#ffffff', mode: 'center', bank: 't/T_HELP', id: 0 }); // 0x48650 ldrh CY + 0x48658 sub r8,r8,#0x2c (prose 172 is a hex slip)
  assert.deepEqual({ ...ROP2_HELPMENU.tabs }, {
    x0: 120 - 0x2e, y: 200 - 0x14, step: 0xc, count: 8, bank: 'CMENU',
    selectedChild: 0x10, plainChild: 0x11, w: 9, h: 14, anchor: 9, zone: { w: 9, h: 14 },
  });
  assert.equal(texts('t/T_HELP')[0], '|도움말&');
  assert.equal(ROP2_HELPMENU.subTitle, 2); // HelpMenu_OnMsgOpen @0x46168
  const ops = describeRoP2HelpMenuDraw({ tab: 2, header: texts('t/T_HELP')[0], lines: ['x'], page: 0, maxPage: 1 });
  const glyph = ops.draws.filter((d) => d.kind === 'image');
  assert.equal(glyph.length, 8);
  assert.deepEqual(glyph.map((d) => [d.child, d.x]), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i === 2 ? 0x10 : 0x11, 74 + 12 * i]));
});

test('HelpMenu manifest art (NUMERIC dimensions only): CMENU 16/17 = 9x14, 23/24 = 5x7, 4 = 6x7', () => {
  const cmenu = bank('i/IMG_CMENU');
  for (const child of [16, 17]) {
    assert.deepEqual([cmenu[child].width, cmenu[child].height], [9, 14], `CMENU[${child}]`);
  }
  for (const child of [23, 24]) {
    assert.deepEqual([cmenu[child].width, cmenu[child].height], [5, 7], `CMENU[${child}]`);
  }
  assert.deepEqual([cmenu[4].width, cmenu[4].height], [6, 7], 'CMENU[4] (selected-tab marker)');
  assert.deepEqual({ ...ROP2_SECONDARY_ART_SIZES.CMENU }, { 4: [6, 7], 16: [9, 14], 17: [9, 14], 23: [5, 7], 24: [5, 7] });
});

test('HelpMenu paging + tabs: body box (24,212,190,62) @0x45f64-0x45fa0, 6 lines/page, maxPage = floor((lines-1)/6); tab zones switch WITHOUT a confirm tap', () => {
  assert.deepEqual({
    x: ROP2_HELPMENU.body.x, y: ROP2_HELPMENU.body.y, w: ROP2_HELPMENU.body.w, h: ROP2_HELPMENU.body.h, linesPerPage: ROP2_HELPMENU.body.linesPerPage,
  }, { x: 24, y: 212, w: 190, h: 62, linesPerPage: 6 });
  assert.deepEqual({ ...ROP2_HELPMENU.scrollbar }, { x: 222, y: 222, len: 80 }); // 0x45f7c (which 222 is X/Y UNDECODED — they coincide)
  assert.equal(rop2HelpMaxPage(6), 0);
  assert.equal(rop2HelpMaxPage(7), 1);
  assert.equal(rop2HelpMaxPage(12), 1);
  assert.equal(rop2HelpMaxPage(13), 2);
  assert.throws(() => rop2HelpMaxPage(0), RangeError);
  assert.deepEqual(helpTabAt(74, 180), 0);
  assert.deepEqual(helpTabAt(74 + 12 * 7, 180 + 14), 7); // inclusive far corner
  assert.equal(helpTabAt(84, 180), -1);                  // 9-px glyph, next tab at 86 — gap
  assert.deepEqual(helpTabOutcome(3, 2), { action: 'switch', tab: 3 });
  assert.deepEqual(helpTabOutcome(2, 2), { action: 'none' });
  assert.deepEqual(helpKeyOutcome(-4, 0, 1, 4), { action: 'section', section: 1, page: 0 });
  assert.deepEqual(helpKeyOutcome(-3, 0, 1, 4), { action: 'section', section: 7, page: 0 });
  assert.deepEqual(helpKeyOutcome(0x32, 2, 3, 4), { action: 'page', page: 2 });
  assert.deepEqual(helpKeyOutcome(0x38, 2, 4, 4), { action: 'page', page: 0 }); // WRAPS: DOWN at end stores 0 (movle r2,#0 @0x61e48)
  assert.deepEqual(helpKeyOutcome(-16, 2, 0, 4), { action: 'cancel', freeRes: true }); // Text_unloadText(3) then leave
  // All eight shipped sections exist (T_HELP[1..8]); section 5 stays IN the list
  // as inert help TEXT even though the network surface itself is EXCLUDED.
  const help = texts('t/T_HELP');
  assert.equal(help.length, 9);
  assert.ok(help[5].startsWith('|[5.네트워크]&'));
});

/* ----------------------------------------------------- shared + policy ---- */

test('both cancel zones fire on every surface; inclusive edges; the (189,369) miss / (190,370) hit boundary (selectClear 0x61c28)', () => {
  assert.deepEqual({ ...ROP2_SECONDARY_CANCEL_ZONES[0] }, { x: 0, y: 391, w: 240, h: 9 });   // (0, H-9, W, 9) @0x61c64
  assert.deepEqual({ ...ROP2_SECONDARY_CANCEL_ZONES[1] }, { x: 190, y: 370, w: 50, h: 30 }); // (W-0x32, H-0x1e, 50, 30) @0x61c94
  for (const [x, y] of [[0, 391], [240, 400], [190, 370], [120, 391]]) {
    assert.notEqual(secondaryCancelZoneAt(x, y), -1, `(${x},${y}) must hit a cancel zone`);
  }
  assert.equal(secondaryCancelZoneAt(189, 369), -1);
  assert.equal(secondaryCancelZoneAt(120, 200), -1);
  assert.deepEqual({ ...ROP2_SUBTITLE_ZONE }, { x: 0, y: 106, w: 240, h: 16 }); // 0x45d88 sub #0x5e = 200-94 (menu.js:93 agrees; prose 142 is a hex slip)
  assert.ok(secondarySubtitleAt(120, 106) && secondarySubtitleAt(120, 122));
  assert.ok(!secondarySubtitleAt(120, 105) && !secondarySubtitleAt(120, 123));
});

test('presentation contract: every popup frame alpha is a PERCENT 80 (0x50 = 80%, DM_FillRectAlphaRGB 0x33d14 magic 0x51eb851f) and sel-rects 100 (0x62e94 PERCENT 0x64) — never /0xff', () => {
  for (const f of [ROP2_SAVE_POPUP.frame, ROP2_QUIT_CONFIRM.frame, ROP2_HELPMENU.frame, rop2PopupMsgFrame(80)]) {
    assert.equal(f.alphaPct, 80, `${JSON.stringify(f)} alpha must be 80 %`);
    assert.equal(f.style, 1);
  }
  const ops = describeRoP2OptMenuDraw({ sel: 0, values: [1, 1, 1, 4, 0, 1, 0, 0], labels: OPT_LABELS, valueStrings: VALUE_STRINGS });
  for (const d of ops.draws.filter((x) => x.kind === 'sel-rect')) assert.equal(d.alphaPct, 100);
  assert.equal(ROP2_SEL_RECT_COLORS.alphaPct, 0x64); // raw native arg — PERCENT, documented in title.js:160
});

test('validator FAILS CLOSED on malformed art/text bindings and never paints nothing silently', () => {
  const good = describeRoP2OptMenuDraw({ sel: 3, values: [1, 1, 1, 4, 0, 1, 0, 0], labels: OPT_LABELS, valueStrings: VALUE_STRINGS });
  assert.equal(validateRoP2SecondaryAssets(good, { banks: CMENU_BANK }), true);
  assert.throws(() => validateRoP2SecondaryAssets(good, { banks: {} }), /rop2 secondary art unavailable/); // CMENU missing
  const shortBank = { CMENU: CMENU_BANK.CMENU.slice(0, 24) }; // child 24 gone
  assert.throws(() => validateRoP2SecondaryAssets(good, { banks: shortBank }), /CMENU\[24\]/);
  const wrongSize = {
    CMENU: CMENU_BANK.CMENU.map((c, i) => (i === 23 ? { width: 7, height: 5 } : c)), // byte-reversed child
  };
  assert.throws(() => validateRoP2SecondaryAssets(good, { banks: wrongSize }), /CMENU\[23\] 7x5 != 5x7/);
  const badText = { kind: 'x', draws: [{ kind: 'text', x: 0, y: 0, text: '' }] };
  assert.throws(() => validateRoP2SecondaryAssets(badText, {}), /empty text op/);
  const badAlpha = { kind: 'x', draws: [{ kind: 'popup-frame', x: 0, y: 177, w: 240, h: 40, alphaPct: 0x50 / 0xff }] };
  assert.throws(() => validateRoP2SecondaryAssets(badAlpha, {}), /not an integer PERCENT/); // the 31%-class regression (0x50/0xff = 0.313) CANNOT pass
  const unknown = { kind: 'x', draws: [{ kind: 'mystery' }] };
  assert.throws(() => validateRoP2SecondaryAssets(unknown, {}), /unknown op mystery/);
});

test('POLICY: network/cash/ranking surfaces are EXCLUDED — the model keeps no route to them', () => {
  // Title main-menu rows 3/4 are the network + cash-shop entries @0x6389c:
  // they must resolve to nothing.
  assert.equal(ROP2_TITLE_SECONDARY_TARGETS[3], null);
  assert.equal(ROP2_TITLE_SECONDARY_TARGETS[4], null);
  assert.deepEqual([...ROP2_TITLE_SECONDARY_TARGETS], [null, 'opt-menu', 'help-menu', null, null, 'quit-app']);
  assert.deepEqual({ ...ROP2_SECONDARY_SURFACES }, {
    optMenu: 'opt-menu', sysMenu: 'sys-menu', savePopup: 'save-popup', quikSave: 'quik-save',
    helpMenu: 'help-menu', quitGame: 'quit-game', quitApp: 'quit-app', popupMsg: 'popup-msg',
  });
  // No module in my area references the excluded surfaces outside comments:
  for (const f of ['src/render/rop2/secondary.js', 'src/ui/rop2/secondary.js', 'src/game/rop2/options.js']) {
    const src = fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.equal(/NetMenu|Community_|ResReQ|DSP_|MX_dsp|cash/i.test(code), false, `${f} must not reach the excluded surfaces`);
  }
  // OptMenu stays EIGHT rows for native geometry; row 7 renders (label at CX,
  // cited above) but yields NO intent, NO arrow and NO navigation.
  assert.equal(ROP2_OPTMENU.rows, 8);
  assert.equal(ROP2_OPTMENU.zones.inertRow, 7);
});
