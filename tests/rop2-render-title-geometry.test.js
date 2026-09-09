/** RoP2 render-pack TITLE + MAIN-MENU geometry contract: frozen tables, row
 *  origins, inclusive hit zones, sprite-motion timing, tap state machine,
 *  draw-plan order, and a fail-closed validator — every number cited to
 *  assets/guest/libroomofprey2.arm32 (.analysis/rop2/spec-port/title.md). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ROP2_TITLE_LCD,
  ROP2_TITLE_ART,
  ROP2_TITLE_MOTIONS,
  ROP2_TITLE_TICK,
  ROP2_TITLE_OVERLAYS,
  ROP2_MAIN_MENU_ORDER,
  ROP2_MAIN_MENU_X,
  ROP2_MAIN_MENU_Y,
  ROP2_MAIN_MENU_ROWS,
  ROP2_MAIN_MENU_TARGETS,
  ROP2_MAIN_MENU_MOTION,
  ROP2_START_MENU,
  ROP2_SEL_RECT_COLORS,
  ROP2_CONFIRM_POPUP,
  ROP2_SUBTITLE,
  ROP2_POPUP_BANDS,
  ROP2_QUIT_APP,
  pointInZoneRoP2,
  titleRowAt,
  startMenuRowAt,
  confirmRowAt,
  roP2TapOutcome,
  changeRoP2TitleMot,
  roP2TitleTap,
  stepRoP2Title,
  describeRoP2TitleDraw,
  describeRoP2MainMenuDraw,
  describeRoP2StartMenuDraw,
  describeRoP2ConfirmDraw,
  describeRoP2NetPopupDraw,
  describeRoP2CashOfflineDraw,
  describeRoP2TitleHelpDraw,
  validateRoP2TitleAssets,
  paintRoP2TitlePlan,
  ROP2_ROUND_LINE_RECT,
} from '../src/render/rop2/title.js';
import { ROP2_HELPMENU } from '../src/render/rop2/secondary.js';
import { parseSpriteRecord, getMaxFrame, drawSpriteCell } from '../src/render/rop2/sprite.js';
import { applyAnchor } from '../src/render/anchors.js';
import { rop2AlphaPct, rop2AlphaByte, rop2AlphaFraction } from '../src/render/rop2/alpha-domains.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));

function payload(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  assert.ok(entry && entry.payloadHex, `sprites.json payload ${name}`);
  assert.equal(entry.byteLength, entry.payloadHex.length / 2, `${name} byteLength`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const titleRec = parseSpriteRecord(payload('s/SPR_TITLE'), 's/SPR_TITLE');
const mainRec = parseSpriteRecord(payload('s/SPR_MAIN'), 's/SPR_MAIN');
const subRec = parseSpriteRecord(payload('s/SPR_M_SUB'), 's/SPR_M_SUB');

test('s/SPR_TITLE parses exactly: 4 actions, cells 20/40/10/1 (manifest 759, 3927 B)', () => {
  assert.equal(titleRec.exactEof, true);
  assert.equal(titleRec.header.actionCount, 4);
  assert.deepEqual([0, 1, 2, 3].map((a) => getMaxFrame(titleRec, a, 0)), [19, 39, 9, 0]);
  assert.deepEqual(Array.from(ROP2_TITLE_MOTIONS.maxFrames), [19, 39, 9, 0]);
});

test('s/SPR_MAIN parses exactly: 40 actions with the 21/1/6/1 base cycle (manifest 750)', () => {
  assert.equal(mainRec.exactEof, true);
  assert.equal(mainRec.header.actionCount, 40);
  for (let a = 0; a < 40; a += 1) {
    const expect = a % 4 === 0 ? 20 : a % 4 === 1 ? 0 : a % 4 === 2 ? 5 : 0;
    assert.equal(getMaxFrame(mainRec, a, 0), expect, `SPR_MAIN action ${a} maxFrame`);
  }
});

test('s/SPR_M_SUB parses exactly: 11 actions x 16 cells (manifest 758)', () => {
  assert.equal(subRec.exactEof, true);
  assert.equal(subRec.header.actionCount, ROP2_SUBTITLE.actions);
  for (let a = 0; a < 11; a += 1) assert.equal(getMaxFrame(subRec, a, 0), ROP2_SUBTITLE.cells - 1);
});

test('_lcdG + art bindings are cited (DM_Initialize 0x37de8, Title_Initialize 0x38a98)', () => {
  assert.deepEqual({ ...ROP2_TITLE_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
  assert.equal(ROP2_TITLE_ART.titleSprite.definition, 's/SPR_TITLE'); // 0x85f20
  assert.equal(ROP2_TITLE_ART.titleSprite.container, 'i/IMG_TITLE'); // 0x85f30
  assert.equal(ROP2_TITLE_ART.mainSprite.definition, 's/SPR_MAIN'); // 0x863d0
  assert.equal(ROP2_TITLE_ART.subTitleSprite.container, 'i/IMG_M_SUB'); // 0x86400
  assert.equal(ROP2_TITLE_ART.press, 'i/IMG_PRESS'); // 0x85f10
  const press = childSizes('i/IMG_PRESS');
  assert.deepEqual(press[0], { width: 134, height: 5 }); // Title_Render child 0
  assert.deepEqual(childSizes('i/IMG_GRADE_12')[0], { width: 70, height: 82 });
});

test('main-menu .data tables pinned: ORDER {0,1,2,3,9,4} @0x8d49c, X @0x8d4a4, Y @0x8d4b0', () => {
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_ORDER), [0, 1, 2, 3, 9, 4]);
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_X), [1, -15, 1, 2, -18, -2]);
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_Y), [-57, -36, -16, 4, 25, 46]);
});

test('row origins are (CX+X, CY+Y): (121,143)…(118,246) — MenuFrame_Render 0x63ec4/0x63ed8', () => {
  const origins = ROP2_MAIN_MENU_ROWS.map((r) => [r.origin.x, r.origin.y]);
  assert.deepEqual(origins, [[121, 143], [105, 164], [121, 184], [122, 204], [102, 225], [118, 246]]);
});

test('row hit zones are origin+(-27,-7) 54x14 (0x632a8..0x632cc) and INCLUSIVE both edges (isPointInZone 0x5ba4c)', () => {
  const zones = ROP2_MAIN_MENU_ROWS.map((r) => r.zone);
  assert.deepEqual(zones.map((z) => [z.x, z.y, z.x + z.w, z.y + z.h]), [
    [94, 136, 148, 150], [78, 157, 132, 171], [94, 177, 148, 191],
    [95, 197, 149, 211], [75, 218, 129, 232], [91, 239, 145, 253],
  ]);
  assert.equal(titleRowAt(94, 136), 0, 'row 0 near corner inclusive');
  assert.equal(titleRowAt(148, 150), 0, 'row 0 far corner inclusive');
  assert.equal(titleRowAt(93, 136), -1, 'one px left misses');
  assert.equal(titleRowAt(149, 150), -1, 'one px right misses');
  assert.equal(titleRowAt(102 + 8, 225 - 7), 4, 'row 4 zone');
  assert.equal(titleRowAt(120, 300), -1);
  assert.equal(ROP2_MAIN_MENU_ROWS[4].target, 'cash-shop'); // selectMainMenu 0x6389c row 4
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_TARGETS), ['start', 'options', 'help', 'network', 'cash-shop', 'quit']);
});

test('setMainSprMotion action = base + ORDER[row]*4 (0x610fc-0x61104)', () => {
  assert.equal(ROP2_MAIN_MENU_MOTION.actionFor(0, 1), 1, 'row0 group0 static');
  assert.equal(ROP2_MAIN_MENU_MOTION.actionFor(5, 2), 2 + 4 * 4, 'row5 group4 pulse');
  assert.equal(ROP2_MAIN_MENU_MOTION.actionFor(4, 0), 36, 'row4 group9 select-in');
  assert.equal(ROP2_MAIN_MENU_MOTION.pulsePeriodFrames, 30, 'MenuFrame_Process 0x611c0 cmp #0x1e');
  assert.throws(() => ROP2_MAIN_MENU_MOTION.actionFor(6, 0), RangeError);
  assert.throws(() => ROP2_MAIN_MENU_MOTION.actionFor(0, 4), RangeError);
});

test('title timing: 50 ms period, EVEN-tick-only advance, frm wrap at >21 (0x68b4c/0x38718/0x38784)', () => {
  assert.equal(ROP2_TITLE_TICK.periodMs, 50); // MyTimer_setFrameRateMenu mov r0,#0x14
  assert.equal(ROP2_TITLE_TICK.advanceGate, 1);
  assert.equal(ROP2_TITLE_TICK.frmWrap, 21);
  // odd ticks are inert
  const st0 = { mot: 0, frm: 0, cell: 0 };
  assert.deepEqual(stepRoP2Title(st0, 1).state, st0, 'odd tick does not advance');
  assert.deepEqual(stepRoP2Title(st0, 2).state, { mot: 0, frm: 1, cell: 1 });
  // intro runs its 20 cells then flips to idle (0x38768 Title_changeSprMot(1))
  let s = { ...st0 };
  let tick = 0;
  let flips = 0;
  while (tick < 400 && s.mot === 0) { tick += 1; const r = stepRoP2Title(s, tick); s = r.state; flips += r.event === 'to-menu' ? 1 : 0; }
  assert.equal(s.mot, 1, 'intro finished -> idle');
  assert.equal(s.cell, 0, 'changeSprMot resets cell (0x38070)');
  assert.equal(s.frm, 0, 'changeSprMot resets frm (0x3806c)');
  // idle loops forever, never leaves mot 1, cell wraps 0..39; frm cycles 0..21
  let min = 99;
  let max = -99;
  for (let i = 0; i < 2000; i += 1) {
    tick += 1;
    s = stepRoP2Title(s, tick).state;
    assert.equal(s.mot, 1, 'idle loops without input');
    min = Math.min(min, s.cell);
    max = Math.max(max, s.cell);
    assert.ok(s.frm <= 21, `frm wrapped (<=21) at ${s.frm}`);
  }
  assert.equal(min, 0);
  assert.equal(max, 39);
});

test('tap state machine verbatim Title_KeyPressed 0x385e4 — no gate, key ignored (no RoP1 TITLE_INPUT_GATE!)', () => {
  assert.equal(roP2TitleTap({ mot: 0, frm: 3, cell: 5 }).state.mot, 1, 'intro tap -> idle (0x3861c)');
  assert.deepEqual(roP2TitleTap({ mot: 0, frm: 3, cell: 5 }).state, { mot: 1, frm: 0, cell: 0 });
  assert.equal(roP2TitleTap({ mot: 1, frm: 0, cell: 0 }).state.mot, 2, 'idle tap -> exit (0x38628)');
  assert.equal(roP2TitleTap({ mot: 1, frm: 0, cell: 0 }).event, null);
  assert.equal(roP2TitleTap({ mot: 2, frm: 0, cell: 3 }).event, 'to-menu', 'exit tap -> menu now (0x3860c)');
  assert.equal(roP2TitleTap({ mot: 3, frm: 0, cell: 0 }).event, 'to-menu');
  // exit overrun raises the handoff EXACTLY ONCE
  let s = { mot: 2, frm: 0, cell: 8 };
  let events = 0;
  for (let tick = 1; tick <= 40; tick += 1) {
    const r = stepRoP2Title(s, tick);
    s = r.state;
    events += r.event === 'to-menu' ? 1 : 0;
  }
  assert.equal(events, 1);
});

test('title draw order: clear -> sprite -> (idle only) prompt/press/version/grade (0x3863c)', () => {
  const intro = describeRoP2TitleDraw({ mot: 0, cell: 0 });
  assert.deepEqual(intro.draws.map((d) => d.kind), ['clear', 'sprite']);
  const idle = describeRoP2TitleDraw({ mot: 1, cell: 2 });
  assert.deepEqual(idle.draws.map((d) => d.kind), ['clear', 'sprite', 'text', 'image', 'text', 'image']);
  assert.equal(idle.draws[1].flags, 0x12, 'SP_drawSprite caller flags (0x386c4 mov ip,#0x12)');
  assert.deepEqual([idle.draws[1].x, idle.draws[1].y], [120, 200]);
  const prompt = idle.draws[2];
  assert.equal(prompt.text, 'touch the screen');
  assert.equal(prompt.color, '#ff0000'); // 0x38800
  assert.deepEqual([prompt.x, prompt.y], [120, 332]); // y = 400-0x44 @0x38820
  assert.equal(prompt.mode, 'center'); // HF_DrawTextAnchorH mode 1
  const press = idle.draws[3];
  assert.deepEqual([press.x, press.y, press.anchor, press.alpha], [120, 348, 0x11, 0xff]); // 0x38874/0x3888c/0x388a8
  assert.equal(press.bank, 'PRESS');
  const version = idle.draws[4];
  assert.deepEqual([version.x, version.y, version.color], [120, 80, '#333333']); // 0x38940/0x3890c
  const grade = idle.draws[5];
  assert.deepEqual([grade.x, grade.y, grade.anchor], [240, 0, 0x21]); // 0x38968/0x38980
  assert.deepEqual(applyAnchor(grade.x, grade.y, 70, 82, grade.anchor), [170, 0]); // badge box 170..239 / 0..81
  assert.equal(ROP2_TITLE_OVERLAYS.gradeBox.x, 170);
  assert.throws(() => describeRoP2TitleDraw({ mot: 9 }), /bad title motion/);
});

test('main-menu plan: clear -> s/SPR_TITLE action 3 backdrop -> 6 rows at cited origins (0x639f8/0x63e24)', () => {
  const plan = describeRoP2MainMenuDraw({
    backdropCell: 0,
    rowMots: [0, 1, 2, 3, 4, 5].map((i) => ROP2_MAIN_MENU_MOTION.actionFor(i, i === 0 ? 1 : 3)),
    rowCells: [7, 0, 0, 0, 0, 0],
  });
  assert.equal(plan.draws.length, 8);
  assert.deepEqual(plan.draws.map((d) => d.kind), ['clear', 'sprite', 'sprite', 'sprite', 'sprite', 'sprite', 'sprite', 'sprite']);
  assert.equal(plan.draws[1].action, 3, 'drawBack uses SPR_TITLE action 3 (0x63a6c mov r2,#3)');
  assert.deepEqual([plan.draws[1].x, plan.draws[1].y], [120, 200]);
  for (let i = 0; i < 6; i += 1) {
    const row = plan.draws[2 + i];
    assert.equal(row.sprite, 'MAIN');
    assert.equal(row.flags, 0x12);
    assert.deepEqual([row.x, row.y], [ROP2_MAIN_MENU_ROWS[i].origin.x, ROP2_MAIN_MENU_ROWS[i].origin.y]);
  }
});

test('start-menu rows y 142/170/198/226, rect 144|132 x 16 anchor 0x11, label y+3 centred (0x73f68)', () => {
  assert.deepEqual(Array.from(ROP2_START_MENU.rowYs), [142, 170, 198, 226]);
  assert.deepEqual(
    { w: ROP2_START_MENU.rect.wSelected, u: ROP2_START_MENU.rect.wUnselected, h: ROP2_START_MENU.rect.h, a: ROP2_START_MENU.rect.anchor },
    { w: 144, u: 132, h: 16, a: 0x11 },
  );
  assert.deepEqual(Array.from(ROP2_START_MENU.targets), ['new-game', 'continue', 'restart', 'collection']); // 0x75070
  assert.equal(ROP2_START_MENU.labelsBank, 't/T_MAINM');
  const plan = describeRoP2StartMenuDraw({ sel: 1, texts: ['처음부터', '불러오기', '다시하기', '컬렉션 리스트'], subTitle: 0 });
  assert.equal(plan.draws[1].kind, 'sprite'); // sub-title strip (SPR_M_SUB action 0)
  assert.deepEqual([plan.draws[1].x, plan.draws[1].y, plan.draws[1].flags], [120, 122, 0x11]); // 0x46e4c/0x46ea0
  const rects = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.deepEqual(rects.map((r) => [r.w, r.y, r.selected]), [[132, 142, false], [144, 170, true], [132, 198, false], [132, 226, false]]);
  const texts = plan.draws.filter((d) => d.kind === 'text');
  assert.deepEqual(texts.map((t) => t.y), [145, 173, 201, 229]); // y+3 @0x74030
  assert.equal(texts[1].color, '#ffffff');
  assert.equal(texts[0].color, '#6e6e6e');
});

test('start-menu + main-menu two-tap semantics: first tap MOVES, second ACTIVATES (0x632f8-0x63328)', () => {
  assert.equal(roP2TapOutcome(2, 0), 'move');
  assert.equal(roP2TapOutcome(2, 2), 'activate');
  assert.equal(roP2TapOutcome(-1, 0), 'none');
  assert.equal(startMenuRowAt(48, 142, 0), 0, 'selected row zone starts at 48');
  assert.equal(startMenuRowAt(54, 142, 1), 0, 'unselected row zone starts at 54');
  assert.equal(startMenuRowAt(47, 142, 1), -1);
  assert.equal(startMenuRowAt(54 + 132, 142 + 14, 1), 0, 'inclusive far corner');
});

test('confirm popup: NewGame_Render layers — info frame (38,137,164,44), band (0,201,240,53), 0xb2c899 msg at 214, labels at 278, rows y 275 w 66 at x 45/129 (0x75650)', () => {
  // move-back-means: band (0,201,240,53) -> the old _popMsg-stash rect (80,190,80,19)
  assert.deepEqual(
    { ...ROP2_CONFIRM_POPUP.band },
    { x: 0, y: 201, w: 240, h: 53, style: 1, alphaPct: 0x50 },
  );
  // move-back-means: info frame (38,137,164,44) -> no info frame at all
  assert.deepEqual({ ...ROP2_CONFIRM_POPUP.info }, { x: 38, y: 137, w: 164, h: 44 });
  // move-back-means: info lines at 147/161 #fdff9a -> no info lines
  assert.deepEqual({ ...ROP2_CONFIRM_POPUP.infoLines }, { x: 120, y0: 147, y1: 161, color: '#fdff9a', mode: 'center' });
  // move-back-means: msg pitch 16 -> 15 re-asserts RoP1's row advance against RoP2's
  // single-HF-call body (HF_DrawTextAnchorH2 step `add r2,r2,#5` @0x55360 =
  // HEIGHT_HAN+5 = 16; drawPopupOnlyMsgY makes ONE call @0x62f40). audit popup-multiline-pitch-15.
  assert.deepEqual({ ...ROP2_CONFIRM_POPUP.msg }, { x: 120, y: 214, color: '#b2c899', mode: 'center', lineHeight: 16 });
  assert.equal(ROP2_CONFIRM_POPUP.noticeMsgY, 222, 'move back means the notice line leaves y222');
  assert.deepEqual(ROP2_CONFIRM_POPUP.rows.y, 275);
  assert.deepEqual(ROP2_CONFIRM_POPUP.rows, { y: 275, h: 16, w: 66, entry0x: 45, entry1x: 129, deleteNotice: { x: 87, y: 275, w: 66, h: 16 } });
  const plan = describeRoP2ConfirmDraw({ sel: 1, bodyText: '저장한 데이터를 불러옵니다.;이대로 진행하시겠습니까?', subTitle: null, rowLabels: ['예', '아니오'] });
  const kinds = plan.draws.map((d) => d.kind);
  // move-back-means: kinds lose round-frame + row labels and regain the 1-line frame
  assert.deepEqual(kinds, ['menu-backdrop', 'round-frame', 'popup-frame', 'text', 'text', 'sel-rect', 'sel-rect', 'text', 'text']);
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'text').slice(0, 2).map((t) => [t.x, t.y, t.color]), [[120, 214, '#b2c899'], [120, 230, '#b2c899']]); // msgY, +16 (HEIGHT_HAN+5 @0x55360)
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'text').slice(2).map((t) => [t.x, t.y, t.color]), [[78, 278, '#4c4c4c'], [162, 278, '#ffffff']]); // unselected grey / selected white
  assert.deepEqual(plan.notes, ['save-info-unavailable:floor/room/time (pre-game save readers)']);
  const planInfo = describeRoP2ConfirmDraw({ sel: 1, bodyText: 'a;b', subTitle: null, rowLabels: ['예', '아니오'], infoLines: ['1층 현관', '양수연 00:00:00'] });
  assert.deepEqual(planInfo.draws.filter((d) => d.kind === 'text').slice(0, 2).map((t) => [t.x, t.y, t.color]), [[120, 147, '#fdff9a'], [120, 161, '#fdff9a']]);
  assert.deepEqual(planInfo.notes, []);
  const rows = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.deepEqual(rows.map((r) => r.selected), [false, true]);
  assert.equal(confirmRowAt(45, 275), 0, 'entry 0 inclusive corner');
  assert.equal(confirmRowAt(129 + 66, 275 + 16), 1, 'entry 1 inclusive far corner');
  assert.equal(confirmRowAt(120, 275), -1, 'gap between rows (111|129 inclusive edges)', );
  assert.equal(confirmRowAt(87, 275, { deleteNotice: true }), 'delete-ok', 'notice swallows all but the OK zone');
  assert.equal(confirmRowAt(45, 275, { deleteNotice: true }), -1);
});

test('popup frame style-1 band table is shared and pinned (drawPopupFrame_XYWH 0x62618)', () => {
  assert.deepEqual(Array.from(ROP2_POPUP_BANDS), ['#898989', '#575757', '#292929', '#000000', '#292929', '#575757', '#898989']);
  assert.deepEqual(
    { sel: ROP2_SEL_RECT_COLORS.selected, unsel: ROP2_SEL_RECT_COLORS.unselected, a: ROP2_SEL_RECT_COLORS.alphaPct },
    { sel: { body: '#444738', edges: '#e1bd76' }, unsel: { body: '#1e2217', edges: '#505342' }, a: 0x64 },
  );
});

test('pointInZoneRoP2 is inclusive on all four edges (0x5ba4c bgt/blt fail branches)', () => {
  const z = { x: 10, y: 20, w: 5, h: 5 };
  assert.ok(pointInZoneRoP2(10, 20, z));
  assert.ok(pointInZoneRoP2(15, 25, z));
  assert.ok(!pointInZoneRoP2(9, 20, z));
  assert.ok(!pointInZoneRoP2(16, 25, z));
  assert.ok(!pointInZoneRoP2(15, 26, z));
});

/* ------------------------------------------------------------------ paint */

function fakeCtx() {
  const calls = [];
  return {
    calls,
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    fillRect(...a) { calls.push(['fillRect', ...a.map((v) => Math.round(v)), this.globalAlpha]); },
    drawImage(...a) { calls.push(['drawImage', a[0]?.tag ?? 'img', ...a.slice(1).map((v) => Math.round(v))]); },
    fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
    translate(x, y) { calls.push(['translate', Math.round(x), Math.round(y)]); },
    scale(x, y) { calls.push(['scale', x, y]); },
    canvas: { width: 240, height: 400 }, // the rasterizer clips to ctx.canvas (the live LCD)
    // a white LCD read-back, so the 565 alpha lerps are measurable; a put
    // records its rect and first pixel (the RMW write-back of a primitive)
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }; },
    putImageData(d, x, y) { calls.push(['putImageData', Math.round(x), Math.round(y), d.width, d.height, `${d.data[0]},${d.data[1]},${d.data[2]}`]); },
  };
}

/** DM_FillRectAlphaRGB @0x33d14 over the white read-back (src/render/rop2/
 *  prim565.js, byte-exact per tests/rop2-parity-primitives.test.js):
 *  a = pct*255/100, (inv*0xf8|0xfc + a*S) >> 11|10, replicated. */
function lerpInk(css, pct) {
  const v = Number.parseInt(css.slice(1), 16);
  const a = Math.trunc((pct * 255) / 100) & 0xff; const inv = 255 - a;
  const r5 = (inv * 0xf8 + a * (v >> 16)) >> 11; const g6 = (inv * 0xfc + a * ((v >> 8) & 0xff)) >> 10;
  const b5 = (inv * 0xf8 + a * (v & 0xff)) >> 11;
  return `${(r5 << 3) | (r5 >> 2)},${(g6 << 2) | (g6 >> 4)},${(b5 << 3) | (b5 >> 2)}`;
}

function titleAssets() {
  const press = childSizes('i/IMG_PRESS');
  const grade = childSizes('i/IMG_GRADE_12');
  const titleKids = childSizes('i/IMG_TITLE');
  const mainKids = childSizes('i/IMG_MAIN');
  const subKids = childSizes('i/IMG_M_SUB');
  const surf = (w, h, tag) => ({ width: w, height: h, tag, px: new Uint8ClampedArray(w * h * 4) }); // .px: the wide parts run the shared 565 rasterizer (paintWidePartOp), canvas-free
  return {
    banks: {
      PRESS: press.map((c, i) => surf(c.width, c.height, `PRESS${i}`)),
      GRADE: grade.map((c, i) => surf(c.width, c.height, `GRADE${i}`)),
    },
    sprites: { TITLE: titleRec, MAIN: mainRec, M_SUB: subRec },
    spriteImages: {
      TITLE: titleKids.map((c, i) => surf(c.width, c.height, `T${i}`)),
      MAIN: mainKids.map((c, i) => surf(c.width, c.height, `M${i}`)),
      M_SUB: subKids.map((c, i) => surf(c.width, c.height, `S${i}`)),
    },
  };
}

test('validate fail-closed: a malformed art binding THROWS, never paints silently', () => {
  const plan = describeRoP2TitleDraw({ mot: 1, cell: 0 });
  const good = titleAssets();
  assert.equal(validateRoP2TitleAssets(plan, good), true);
  const noPress = { ...good, banks: { GRADE: good.banks.GRADE } };
  assert.throws(() => validateRoP2TitleAssets(plan, noPress), /rop2 title art unavailable/);
  const badAction = { ...plan, draws: [{ ...plan.draws[1], action: 9 }] };
  assert.throws(() => validateRoP2TitleAssets(badAction, good), /action 9 out of range/);
  const zeroImage = { ...good, banks: { ...good.banks, GRADE: [{ width: 0, height: 82 }] } };
  assert.throws(() => validateRoP2TitleAssets(plan, zeroImage), /zero-size/);
  // paint() itself refuses: ctx is never touched
  const ctx = fakeCtx();
  assert.throws(() => paintRoP2TitlePlan(ctx, plan, { ...good, sprites: {} }), /art unavailable/);
  assert.equal(ctx.calls.length, 0, 'no partial painting before validation passes');
});

test('paint executes the plan: clear + real s/SPR_TITLE cells + overlays at anchored boxes', () => {
  const assets = titleAssets();
  const ctx = fakeCtx();
  const audit = paintRoP2TitlePlan(ctx, describeRoP2TitleDraw({ mot: 1, cell: 5 }), assets);
  const clear = ctx.calls.find((c) => c[0] === 'fillRect' && c[4] === 400);
  assert.ok(clear, 'full-stage black clear');
  const sprites = audit.audit.filter((a) => a.kind === 'sprite');
  assert.equal(sprites.length, 1);
  assert.ok(sprites[0].parts > 0, 'SPR_TITLE idle cell put real parts on screen');
  assert.ok(ctx.calls.some((c) => c[0] === 'drawImage' && c[1] === 'PRESS0'), 'press image blitted');
  const gradeCall = ctx.calls.find((c) => c[0] === 'drawImage' && c[1] === 'GRADE0');
  assert.deepEqual(gradeCall.slice(2), [170, 0], 'badge anchor 0x21 -> box (170,0)');
  const unknown = { kind: 'x', draws: [{ kind: 'bogus' }] };
  assert.throws(() => paintRoP2TitlePlan(fakeCtx(), unknown, assets), /unknown op/);
});

test('main-menu rows animate UNGATED every frame, the title sprite is even-tick gated (0x63ef0 vs 0x38718)', () => {
  // documented asymmetry: MAIN cell = drawn+1 every rendered frame; TITLE only every 2nd tick
  assert.equal(ROP2_MAIN_MENU_MOTION.cellAdvance.startsWith('drawn+1 every frame'), true);
  const s1 = stepRoP2Title({ mot: 1, frm: 0, cell: 0 }, 3).state;
  const s2 = stepRoP2Title(s1, 4).state;
  assert.equal(s1.cell, 0);
  assert.equal(s2.cell, 1);
});

test('paint alpha DOMAINS: sel-rect at 0x64 PERCENT -> globalAlpha 1.0, popup bands at 0x50 PERCENT -> 0.8 (drawMenuSelRect @0x62e94 / drawPopupFrame @0x627a8) — the old /0xff gave 0.392 / 0.314', () => {
  // Every fill is a DM_FillRectAlphaRGB 565 read-modify-write: the put's
  // first pixel is the PERCENT lerp over the read-back (the old /0xff domain
  // — 100/255, 0x50/255 — lerps to different words).
  const ctx = fakeCtx();
  paintRoP2TitlePlan(ctx, describeRoP2StartMenuDraw({ sel: 0, texts: ['a', 'b', 'c', 'd'], subTitle: null }), {});
  const selRects = ctx.calls.filter((c) => c[0] === 'putImageData');
  assert.equal(selRects.length, 20, '4 rows x (body + 4 edge bands)');
  const C = ROP2_SEL_RECT_COLORS;
  const at100 = new Set([C.selected.body, C.selected.edges, C.unselected.body, C.unselected.edges].map((c) => lerpInk(c, 100)));
  assert.ok(selRects.every((c) => at100.has(c[5])), 'alphaPct 0x64 = 100 PERCENT (a = 255: background-independent; old /0xff: 100/255 = 0.392)');
  const pop = fakeCtx();
  paintRoP2TitlePlan(pop, describeRoP2ConfirmDraw({ sel: 1, bodyText: 'x', subTitle: null }), {});
  const rects = pop.calls.filter((c) => c[0] === 'putImageData');
  // move-back-means: fill order was [7 popup bands][10 row fills]; now the
  // round-frame's 5 fills (4 edges + inset, alpha 0.5) come first.
  const frame = rects.slice(0, 5);
  assert.deepEqual(frame.map((c) => c[5]), [0, 0, 0, 0, 1].map((k) => lerpInk(k ? ROP2_ROUND_LINE_RECT.fill : ROP2_ROUND_LINE_RECT.edge, 0x32)), 'round-frame alphaPct 0x32 = 50 PERCENT');
  const bands = rects.slice(5, 12); // then the seven full-width style-1 bands
  assert.deepEqual(bands.map((c) => c[5]), ['#898989', '#575757', '#292929', '#000000', '#292929', '#575757', '#898989'].map((c) => lerpInk(c, 0x50)), 'alphaPct 0x50 = 80 PERCENT (old /0xff: 0.314)');
  assert.ok(bands[3][1] === 0 + 0 && bands[3][2] === 204, 'black body band (x, y+3, w, h-6) of the (0,201,240,53) band');
  assert.ok(rects.slice(12).every((c) => at100.has(c[5])), 'the two confirm rows keep the 100% sel-rect alpha');
});

test('quit buttons pinned from the BINARY words: sub/add #0x2f @0x4849c/0x484d8 + @0x63760/0x6379c -> centres 73/167, zones == drawn bodies', () => {
  // The 0x2f-read-as-29 misdecode (91/149) lives in the sibling-owned
  // ROP2_QUIT_CONFIRM table; THIS pin derives the true words straight from
  // the vendored image and asserts the title-owned ROP2_QUIT_APP matches.
  const img = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
  const word = (va) => img.readUInt32LE(va);
  assert.equal(word(0x4849c), 0xe240002f, 'QuitGame_Render: sub r0,r0,#0x2f');
  assert.equal(word(0x484d8), 0xe280002f, 'QuitGame_Render: add r0,r0,#0x2f');
  assert.equal(word(0x63760), 0xe240002f, 'QuitApp_Render: sub r0,r0,#0x2f');
  assert.equal(word(0x6379c), 0xe280002f, 'QuitApp_Render: add r0,r0,#0x2f');
  const half = word(0x4849c) & 0xff;
  assert.equal(half, 0x2f, 'the immediate is 47, not 29');
  assert.equal(ROP2_TITLE_LCD.CX - half, 73);
  assert.equal(ROP2_TITLE_LCD.CX + half, 167);
  assert.deepEqual([ROP2_QUIT_APP.rows.x0, ROP2_QUIT_APP.rows.x1], [73, 167]);
  // Anchor 0x11 centres the 66-wide body: drawn rects == touch zones exactly.
  assert.deepEqual({ ...ROP2_QUIT_APP.zones.yes }, { x: 73 - 33, y: 251, w: 66, h: 16 });
  assert.deepEqual({ ...ROP2_QUIT_APP.zones.no }, { x: 167 - 33, y: 251, w: 66, h: 16 });
});

test('subtitle strip cell threads through every strip-drawing plan (0..15); cash states 30+35 draw strip 10', () => {
  const texts = ['a', 'b', 'c', 'd'];
  const start = describeRoP2StartMenuDraw({ sel: 0, texts, subTitle: 0, subCell: 5 });
  assert.deepEqual([start.draws[1].sprite, start.draws[1].action, start.draws[1].cell], ['M_SUB', 0, 5]);
  const confirm = describeRoP2ConfirmDraw({ sel: 1, bodyText: 'x', subTitle: 4, subCell: 9 });
  assert.equal(confirm.draws.find((d) => d.kind === 'sprite').cell, 9);
  const net = describeRoP2NetPopupDraw({ netState: 0, askConn: 0, subCell: 3 });
  assert.deepEqual([net.draws[1].action, net.draws[1].cell], [3, 3]);
  const help = describeRoP2TitleHelpDraw({ section: 0, page: 0, header: 'h', lines: ['l'], geom: ROP2_HELPMENU, subCell: 7 });
  assert.equal(help.draws.find((d) => d.kind === 'sprite').cell, 7);
  assert.throws(() => describeRoP2StartMenuDraw({ sel: 0, texts, subTitle: 0, subCell: 16 }), /bad sub-title cell/);
  assert.throws(() => describeRoP2StartMenuDraw({ sel: 0, texts, subTitle: 0, subCell: -1 }), /bad sub-title cell/);
  // State 35 draws the M_SUB action-10 strip: drawCash calls
  // drawSubMenuTitle BEFORE its state switch (@0x6b164), and the state-35
  // slot (@0x6ba98) lands in drawCash (@0x6bcb8).
  const cash = describeRoP2CashOfflineDraw({ cashBuy: 1, bodyText: 'x', labels: ['예', '아니오'], subCell: 11 });
  assert.deepEqual([cash.draws[1].sprite, cash.draws[1].action, cash.draws[1].cell], ['M_SUB', 10, 11]);
});

test('served s/SPR_M_SUB: cells vary within every action (the strip shimmers, static-0 was wrong)', () => {
  const kids = childSizes('i/IMG_M_SUB');
  const cont = [{ children: kids }];
  for (let action = 0; action < ROP2_SUBTITLE.actions; action += 1) {
    const sigs = new Set();
    for (let cell = 0; cell < ROP2_SUBTITLE.cells; cell += 1) {
      const frame = drawSpriteCell(subRec, cont, { action, dir: 0, cell, x: 120, y: 122, flags: 0x11 });
      sigs.add(frame.parts.map((p) => `${p.child}@${p.left},${p.top}`).join('|'));
    }
    assert.ok(sigs.size >= 2, `M_SUB action ${action} animates across its 16 cells (got ${sigs.size} signatures)`);
  }
});

test('domain guard pins: *Pct is integer 0..100 (/100), *255 is integer 0..255 (/255); a byte in a percent slot THROWS instead of wrapping (0x33d14 has no clamp)', () => {
  assert.equal(rop2AlphaPct(0x64), 1);
  assert.equal(rop2AlphaPct(0x50), 0.8); // 0x50 = 80 PERCENT
  assert.equal(rop2AlphaByte(0xff), 1);
  assert.equal(rop2AlphaByte(100), 100 / 255); // the trap: 100 as a BYTE is 39%, not opaque
  assert.equal(rop2AlphaFraction({ alphaPct: 80 }), 0.8);
  assert.equal(rop2AlphaFraction({ backdropAlphaPct: 80 }), 0.8); // divisor from the FIELD NAME, not a literal
  assert.throws(() => rop2AlphaPct(0xff), /not an integer PERCENT 0\.\.100/); // natively 0xff -> 138: SCRAMBLED, not dimmed
  assert.throws(() => rop2AlphaFraction({ alphaPct: 0x50 / 0xff }), /not an integer PERCENT/); // the old mis-scaled fraction shape cannot pass
  assert.throws(() => rop2AlphaFraction({ alpha255: 256 }), /not an integer BYTE 0\.\.255/);
  assert.throws(() => rop2AlphaFraction({}), /no alpha field/);
  assert.throws(() => rop2AlphaFraction({ alphaPct: 80, alpha255: 204 }), /exactly one/);
});
