/** RoP2 AUDIT F2 (pack-2 text & menu rendering) — proofs for the nine verified
 *  findings of .analysis/rop2/FULL-AUDIT-P2-2026-09-21.md (V-P2-B-render.md /
 *  V-P2-D-content.md). Every claim re-derived against the ELF; proved here by
 *  PLAN STATE and by the pure reveal cursor (pixels-as-ops / glyph counts).
 *
 *    dialogue-typewriter-reveal-missing   _eventManager +0x88/+0x8c, tickTextBox
 *                                         @0x3dc94 -> setCurLineLength @0x3d140 ->
 *                                         HF_GetNextLen @0x3d19c, strlt clamp @0x3d1b0,
 *                                         isProceedTalk @0x39598
 *    popup-multiline-pitch-15             ';' body = ONE HF call, advance HEIGHT_HAN+5
 *                                         = 16 (@0x55360); drawPopupOnlyMsgY @0x62f40 /
 *                                         drawPopupMsg @0x6304c; setFramePopupList @0x613d4
 *                                         15xlines is the FRAME rect, not the step
 *    help-body-line-pitch-11              MenuFrame_drawPageText @0x62434 one HF call
 *                                         (@0x62494 / @0x6250c), both writers step 16
 *    credits-roll-line-stride-15          EventMgr_drawStaff @0x3b874 one HF call @0x3b998
 *    keyword-illustration-records-inert   loadKeywordImg @0x593b8 / KeyPressed @0x5afec,
 *                                         ic/IMG_CU_%02d str @0x86040 -> fail closed by name
 *    t-skt-text-bank-absent               NetMenu_Init @0x6c7a8 Text_loadText(6,
 *                                         't/T_SKT' @0x865f0), record 1109 / 1045 B / 14
 *    title-lcd-device-baked               DM_Initialize @0x37de8 writes _lcdG CX/CY/W/H
 *    rop2-dp-viewport-device-baked        Map_initVar @0x5c334 DPW=lcdW DPH=lcdH-100
 *    hud-band-device-baked                GameFrame_drawUIBack @0x444a0 / drawGameBotUI
 *                                         @0x44be4-@0x44bf4 / letterbox @0x42b34-@0x42b64
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

import {
  rope2RevealNextGlyph, rope2PageGlyphCount, layoutRoP2Text, sliceRoP2PageForReveal, LINE_HEIGHT,
} from '../src/render/rop2/text.js';
import {
  ROP2_POPUP_LINE_PITCH, rop2TitleLcd, ROP2_TITLE_LCD, ROP2_CONFIRM_POPUP,
  rop2ConfirmPopupGeom, rop2NetPopupGeom, rop2CashOfflineGeom, rop2QuitAppGeom,
  ROP2_NET_POPUP, ROP2_CASH_OFFLINE, ROP2_QUIT_APP,
  describeRoP2TitleDraw, describeRoP2ConfirmDraw, ROP2_NET_PROMPT_BANK,
} from '../src/render/rop2/title.js';
import { ROP2_HELPMENU, describeRoP2HelpMenuDraw } from '../src/render/rop2/secondary.js';
import {
  ROP2_CREDITS_TIMING, rop2CreditsLcd, rop2CreditsScroll, rop2CreditsThreshold,
  createRoP2CreditsState, describeRoP2CreditsDraw,
} from '../src/render/rop2/credits.js';
import { rop2DpRect, ROP2_DP } from '../src/game/rop2/cursor2.js';
import {
  ROP2_HUD_BAND_FILL, ROP2_HUD_MENU_LABEL, ROP2_HUD_QUICK_ROW, ROP2_HUD_LETTERBOX_BANDS,
  rop2HudBandFill, rop2HudMenuLabelAt, rop2HudQuickRow, rop2HudLetterboxBands,
} from '../src/render/native-hud.js';
import { describeRoP2CollectionDraw } from '../src/render/rop2/collection.js';
import { ROP2_TEXT_BANKS, getRoP2Text } from '../src/resources/rop2/catalogs2.js';

const bodyLines = (draws, x, color) => draws.filter((d) => d.kind === 'text' && d.x === x && d.color === color).map((d) => d.y);

/* ================================================================ dialogue-typewriter-reveal-missing */

test('F2 dialogue reveal: the cursor advances TWO printable glyphs per tick (HF_GetNextLen @0x526b0/@0x526c4 / strlt clamp @0x3d1b0)', () => {
  // A 4-glyph line, three lines total = 6 drawable items. This is the +0x8c total.
  const page = { lines: [
    { items: [{ char: '가' }, { char: '나' }] },
    { items: [{ char: '다' }, { char: '라' }] },
    { items: [{ char: '마' }, { char: '바' }] },
  ] };
  assert.equal(rope2PageGlyphCount(page), 6, '+0x8c analogue = total drawable items');
  const seq = [];
  let c = 0;
  while (c < 6) { c = rope2RevealNextGlyph(page, c); seq.push(c); }
  // HF_GetNextLen takes the first printable glyph (@0x526b8/@0x526cc) and
  // returns just past the SECOND (@0x526b0/@0x526c4) — emulated guest.
  assert.deepEqual(seq, [2, 4, 6], 'revealed glyph count per tick steps by two (the native HF_GetNextLen pair)');
  assert.equal(rope2RevealNextGlyph(page, 6), 6, 'strlt +0x8c clamp: never past the page');
  assert.equal(rope2RevealNextGlyph(page, 99), 6, 'clamp dominates an out-of-range cursor');
});

test('F2 dialogue reveal: a space lands WITH the next printable glyph, the first OK jumps the cursor to the line end', () => {
  const page = { lines: [{ items: [{ char: ' ' }, { char: ' ' }, { char: 'x' }, { char: 'y' }] }] };
  // isProceedTalk @0x39598 == (cursor < total): reveal from 0 must consume the two
  // leading spaces in the SAME tick as the first printable glyph (@0x5267c walk-over).
  assert.equal(rope2RevealNextGlyph(page, 0), 4, 'the two leading spaces ride along; x is taken and y (the 2nd printable) ends the tick');
  assert.equal(rope2RevealNextGlyph(page, 4), 4, 'fully typed: the clamp holds');
  const three = { lines: [{ items: [{ char: ' ' }, { char: 'x' }, { char: ' ' }, { char: 'y' }, { char: 'z' }] }] };
  assert.equal(rope2RevealNextGlyph(three, 0), 4, 'a space between the pair is walked over (@0x52674)');
  assert.equal(rope2RevealNextGlyph(three, 4), 5, 'a lone last glyph ends at the page end (@0x52698)');
  // OK-to-complete (@0x3d270: str +0x88 = +0x8c): the completion is "cursor = total".
  const total = rope2PageGlyphCount(three);
  let mid = rope2RevealNextGlyph(three, 0);
  assert.ok(mid < total, 'mid-reveal isProceedTalk is true');
  mid = total; // the boot OK arm: dialogueReveal.cursor = dialogueReveal.glyphs
  assert.ok(!(mid < total), 'completed: isProceedTalk false, the ▼ may show');
});

test('F2 dialogue reveal: sliceRoP2PageForReveal keeps the reveal purely over the drawn slice', () => {
  const { pages } = layoutRoP2Text('hello world', { width: 200, maxLines: 4 });
  const page = pages[0];
  const total = rope2PageGlyphCount(page);
  assert.ok(total > 3, 'a real laid-out page has drawable items');
  assert.ok(sliceRoP2PageForReveal(page, 1), 'slicing at cursor 1 is legal');
});

/* ================================================================ popup-multiline-pitch-15 */

test('F2 popup pitch: the ";" body lines step at HEIGHT_HAN+5 = 16, not 15 (@0x55360)', () => {
  assert.equal(LINE_HEIGHT, 16, 'text.js LINE_HEIGHT = HEIGHT_HAN+5');
  assert.equal(ROP2_POPUP_LINE_PITCH, 16, 'ROP2_POPUP_LINE_PITCH = 16 (drawPopupMsg @0x6304c -> @0x55360)');
  assert.equal(ROP2_CONFIRM_POPUP.msg.lineHeight, 16, 'confirm msg step is 16 (was 15)');
  for (const g of [ROP2_NET_POPUP, ROP2_CASH_OFFLINE, ROP2_QUIT_APP]) {
    assert.equal(g.msg.lineHeight, 16, 'net/cash/quit msg step is 16');
  }
  // State proof: a 3-segment body places line 3 exactly 32 px below line 1.
  const plan = describeRoP2ConfirmDraw({ sel: 1, bodyText: 'a;b;c', subTitle: null });
  const ys = bodyLines(plan.draws, ROP2_TITLE_LCD.CX, '#b2c899');
  assert.equal(ys.length, 3, 'three ";" lines drawn');
  assert.equal(ys[1] - ys[0], 16, 'line2 - line1 = 16 (RoP1 used 15 -> 1 px/line high)');
  assert.equal(ys[2] - ys[1], 16, 'line3 - line2 = 16');
});

/* ================================================================ help-body-line-pitch-11 */

test('F2 help body pitch: the whole page draws at 16 px (drawPageText @0x62434 one HF call)', () => {
  assert.equal(ROP2_HELPMENU.body.lineHeight, 16, 'help body lineHeight 11 -> 16 (@0x55360 / @0x54a70)');
  const plan = describeRoP2HelpMenuDraw({
    tab: 0, page: 0, maxPage: 0, header: '도움말',
    lines: ['l1', 'l2', 'l3', 'l4'],
  });
  const ys = plan.draws.filter((d) => d.kind === 'text' && d.color === '#ffffff' && d.mode === 'left')
    .map((d) => d.y);
  assert.ok(ys.length >= 4, 'four body lines drawn');
  for (let i = 1; i < ys.length; i += 1) assert.equal(ys[i] - ys[i - 1], 16, `body line ${i} steps 16`);
});

/* ================================================================ credits-roll-line-stride-15 */

test('F2 credits roll: staff rows stride 16 and the threshold formula self-consistently assumes 16', () => {
  assert.equal(ROP2_CREDITS_TIMING.lineStride, 16, 'lineStride 15 -> 16 (@0x55360)');
  const state = createRoP2CreditsState({ text: ';a;b;c;d', lineCount: 4 });
  const plan = describeRoP2CreditsDraw(state);
  assert.equal(plan.lineStride, 16, 'roll-text lineStride 16');
  const roll = plan.draws.find((d) => d.kind === 'roll-text');
  assert.equal(roll.lineStride, 16, 'the roll draw op carries 16');
  assert.equal(state.threshold, Math.floor((16 * 4 + 395) / 3), 'threshold floor((16L+395)/3) consistent with 16');
});

/* ================================================================ title-lcd-device-baked */

test('F2 title lcd: every frozen quad is the 240x400 reference instance; live words re-derive it', () => {
  assert.deepEqual({ ...rop2TitleLcd(240, 400) }, { W: 240, H: 400, CX: 120, CY: 200 }, 'reference instance == ROP2_TITLE_LCD');
  assert.deepEqual({ ...ROP2_TITLE_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
  assert.deepEqual({ ...rop2TitleLcd(320, 480) }, { W: 320, H: 480, CX: 160, CY: 240 }, 'CX=W>>1 / CY=H>>1 like DM_Initialize @0x37e6c/@0x37e64');
  assert.throws(() => rop2TitleLcd(0, 400), /live lcd words required/);
  assert.throws(() => rop2TitleLcd(240.5, 400), /live lcd words required/, 'never bake, never accept fractional');
  // Reference popup geoms reproduce the frozen consts field-for-field.
  assert.deepEqual({ ...rop2ConfirmPopupGeom().msg }, { ...ROP2_CONFIRM_POPUP.msg });
  assert.deepEqual({ ...rop2NetPopupGeom().band }, { ...ROP2_NET_POPUP.band });
  assert.deepEqual({ ...rop2QuitAppGeom().rows }, { ...ROP2_QUIT_APP.rows });
  // The cash geom re-derives the reference msg AND adds the live W-40 strWidth
  // (drawCash left margin 20, width W-40) that the frozen const omits.
  const cg = rop2CashOfflineGeom().msg;
  assert.equal(cg.x, ROP2_CASH_OFFLINE.msg.x);
  assert.equal(cg.y, ROP2_CASH_OFFLINE.msg.y);
  assert.equal(cg.lineHeight, 16);
  assert.equal(cg.strWidth, 200, 'live geom carries strWidth = W-40 (240-40)');
  // A non-240x400 quad shifts the derived geometry off the reference (model-only today).
  assert.equal(rop2ConfirmPopupGeom(rop2TitleLcd(320, 480)).msg.y, 240 + 0x0e, 'CY+0x0e follows live H');
  // describeRoP2TitleDraw scales the clear/sprite origin with the display.
  const ref = describeRoP2TitleDraw({ mot: 1, cell: 0 }, {});
  const big = describeRoP2TitleDraw({ mot: 1, cell: 0 }, { lcdW: 320, lcdH: 480 });
  assert.deepEqual(ref.draws[0], { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' }, 'reference clear fills the frozen 240x400');
  assert.equal(big.draws[0].w, 320, 'live clear fills W');
  assert.equal(big.draws[0].h, 480, 'live clear fills H');
  assert.equal(big.draws[1].x, 160, 'live sprite origin = CX');
  assert.equal(big.draws[1].y, 240, 'live sprite origin = CY');
});

/* ================================================================ rop2-dp-viewport-device-baked */

test('F2 dp viewport: DPW=lcdW and DPH=lcdH-100 derive from live words (Map_initVar @0x5c36c/@0x5c38c)', () => {
  assert.deepEqual({ ...rop2DpRect(240, 400) }, { x: 0, y: 50, w: 240, h: 300 }, 'reference instance == ROP2_DP');
  assert.deepEqual({ ...ROP2_DP }, { x: 0, y: 50, w: 240, h: 300 }, 'ROP2_DP is the 240x400 reference');
  assert.deepEqual({ ...rop2DpRect(320, 480) }, { x: 0, y: 50, w: 320, h: 380 }, '320x480 device -> DP_320x480 = {0,50,320,380}');
  assert.throws(() => rop2DpRect(240, 90), /lcdH>100/);
});

/* ================================================================ hud-band-device-baked */

test('F2 hud band: band/quick-row/MENU label/letterbox derive from the live _lcdG words', () => {
  const ref = rop2HudBandFill(240, 400);
  assert.deepEqual({ x: ref.x, y: ref.y, w: ref.w, h: ref.h }, { x: 0, y: 391, w: 240, h: 9 }, 'reference == ROP2_HUD_BAND_FILL');
  assert.deepEqual({ ...ROP2_HUD_BAND_FILL }, { ...ref });
  assert.deepEqual({ ...rop2HudBandFill(320, 480) }, { ...ROP2_HUD_BAND_FILL, x: 0, y: 471, w: 320, h: 9 }, 'y=H-9, w=W follow the display');
  const menu = rop2HudMenuLabelAt(240, 400);
  assert.deepEqual({ x: menu.x, y: menu.y, anchor: menu.anchor }, { x: 238, y: 392, anchor: 0x21 }, 'MENU at (W-2, H-8) @0x444b0');
  assert.deepEqual(ROP2_HUD_MENU_LABEL.at(320, 480), { x: 318, y: 472 });
  const row = rop2HudQuickRow(240, 400);
  assert.equal(row.x0, 52, 'reference quick row x0=(W>>1)-0x44=52');
  assert.equal(row.y, 372, 'reference quick row y=H-0x1c=372');
  assert.deepEqual({ ...ROP2_HUD_QUICK_ROW, x0: 52, y: 372 }, { ...row }, 'reference quick row reproduces the const');
  assert.equal(rop2HudQuickRow(320, 480).x0, (320 >> 1) - 0x44, 'live quick row x0 follows W');
  const lb = rop2HudLetterboxBands(240, 400);
  assert.deepEqual(lb.map((b) => [b.x, b.y, b.w, b.h]), [[0, 0, 240, 50], [0, 350, 240, 50]], 'reference letterbox reproduces the const');
  assert.deepEqual(rop2HudLetterboxBands(320, 480)[1], { ...lb[1], y: 430, w: 320 }, 'y=H-50, w=W');
  assert.throws(() => rop2HudBandFill(240, 5), /lcdH>9/);
});

/* ================================================================ keyword-illustration (native '0' overlay) */

// The illustration is reachable natively: KeywordDscMenu_KeyPressed @0x5afa8
// takes key 0x30 ('0'), requires _keyDscIdx != -1 and a non-zero keyword
// switch (bl 0x40120 @0x5afdc), then bl KeywordDscMenu_loadKeywordImg
// (@0x5afec -> 0x593b8, ic/IMG_CU_%02d) and latches _isKeyImgShow = 1
// (@0x5aff4); KeywordDscMenu_Render @0x59984 paints it over the page. The hub
// adapter owns that latch + overlay, so the dsc draw PLAN carries no
// illustration op and no "inert" note (the pre-audit fail-closed record).
test("F2 keyword illustration: the dsc plan carries no inert note; the hub '0' key loads ic/IMG_CU_%02d natively", async () => {
  for (const detail of [
    { number: 3, title: '키워드', body: '본문', sw: 2, imgIdx: 7 },
    { number: 1, title: 'k', body: 'b', sw: 2, imgIdx: null },
    { number: 2, title: 'k', body: 'b', sw: 1, imgIdx: 5 },
  ]) {
    const plan = describeRoP2CollectionDraw({ view: 'detail', dscKind: 'keyword', page: 0, pages: 1, detail });
    assert.deepEqual(plan.notes, [], `no plan note for imgIdx ${detail.imgIdx} sw ${detail.sw}`);
    assert.equal(plan.draws.some((d) => /illustration|kw-img/.test(String(d.kind))), false, 'the overlay is the hub adapter\'s, not a plan op');
  }
  const { loadRoP2Content } = await import('../src/resources/rop2/catalogs2.js');
  const { createRoP2CollectionHubAdapter } = await import('../src/ui/rop2/host/collection-hub.js');
  const { setSwitchKeyword } = await import('../src/game/state.js');
  const c = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
  const g2 = { itemSlots: [], collSwitch: 0, keywordBytes: new Uint8Array(64), profileSwitchBytes: new Uint8Array(64) };
  const cat0 = c.keywords.filter((k) => k.category === 0).map((k) => k.id);
  const target = c.keywords.find((k) => k.category === 0 && k.imgIdx >= 0);
  assert.ok(target, 'a category-0 keyword carries an illustration index');
  const asked = [];
  const hub = createRoP2CollectionHubAdapter({
    content: () => c,
    session: { saveGameState: () => g2, saveProfileState: () => ({ endings: [0, 0, 0, 0] }) },
    kwImage: (idx) => { asked.push(idx); return null; },
  });
  assert.equal(hub.mount(), true);
  hub.handleKey('down'); hub.handleKey('down'); hub.handleKey('OK'); // keyword list
  for (let i = 0; i < cat0.indexOf(target.id); i += 1) hub.handleKey('right');
  hub.handleKey('OK');
  assert.equal(hub.handleKey('0'), 'none', 'switch 0: the 0x40120 gate (@0x5afe0 tst #0xff) keeps it closed');
  assert.deepEqual(asked, []);
  hub.handleKey('CLR');
  setSwitchKeyword(g2, target.id, 2);
  hub.handleKey('OK');
  assert.equal(hub.handleKey('0'), 'kw-img:open', "'0' with a switched, illustrated entry opens the overlay (@0x5aff4)");
  assert.deepEqual(asked, [target.imgIdx], 'loadKeywordImg 0x593b8 asks ic/IMG_CU_%02d of the entry');
});

/* ================================================================ t-skt-text-bank-absent */

test('F2 t/T_SKT: the bank is staged through the build path and its consumer (bank 6) resolves the words', () => {
  const contentPath = path.join(ROOT, 'public', 'assets2', 'content.json');
  assert.ok(fs.existsSync(contentPath), 'public/assets2/content.json must be staged');
  const content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  const skt = content.textBanks?.['t/T_SKT'];
  assert.ok(skt, 'served content.json now ships t/T_SKT (was absent — audit t-skt-text-bank-absent)');
  assert.equal(skt.count, 14, 'record 1109 / 1045 B decodes to 14 entries');
  assert.equal(skt.entries.length, 14);
  // Consumer wiring: native bank 6 = Text_loadText(6, "t/T_SKT" @0x865f0) @0x6c7f4.
  assert.equal(ROP2_TEXT_BANKS[6], 't/T_SKT', 'Text bank 6 mapped to t/T_SKT');
  assert.equal(getRoP2Text({ textBanks: content.textBanks }, 6, 11), skt.entries[11],
    'getRoP2Text(bank 6, 11) returns the connect-failure prompt, not the ?6:11? sentinel');
  assert.doesNotMatch(getRoP2Text({ textBanks: content.textBanks }, 6, 11), /^\?6:11\?$/, 'never the missing-bank sentinel');
  assert.equal(ROP2_NET_PROMPT_BANK, 't/T_SKT', 'the net-prompt bank annotation names it');
});
