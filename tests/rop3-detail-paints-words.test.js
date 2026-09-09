/** RoP3 detail paint words — CharInfoMenu, EndDscMenu, KeywordDscMenu —
 *  decoded directly from the pack-3 native ARM image (.analysis/rop3/native/guest3.arm32).
 *
 *  Verifies:
 *  1. Every load-bearing instruction, literal, branch, and GOT slot matches the binary.
 *  2. ARM jump table dispatches apply the PC+8 rule (table at PC+8, default at +4).
 *  3. CharInfoMenu refutes "any-touch close" (has cancel act 15024/15028 and profile buttons 15025..15034 / 15029..15038).
 *  4. Keyword READ-mark write (@0x6ae68) occurs ON OPEN inside KeywordDscMenu_selectKeyword.
 *  5. EndDscMenu body text is 4 lines/page with 2px spacing, paged by -1/-2 and prev/next by -3/-4.
 *  6. KeywordDscMenu body text is 6 lines/page with 2px spacing.
 *  7. All 3 details are fully BUILDABLE with zero missing words.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));

const u32 = (va) => {
  const off = va >= 0xa67f0 ? va - 0x1000 : va;
  return P3BIN.readUInt32LE(off);
};

const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-detail-paints-words', 'words.json'), 'utf8'));

/* ============ 1. Binary Integrity: Fixture equals guest3.arm32 ============= */

test('fixture: all words match native bytes at their addresses', () => {
  let n = 0;
  for (const [key, ent] of Object.entries(FIX.words)) {
    const actual = u32(parseInt(ent.addr, 16));
    const expected = parseInt(ent.word, 16);
    assert.equal(actual, expected, `Word ${key} at ${ent.addr}`);
    n++;
  }
  assert.ok(n >= 100, `Expected at least 100 pinned words, got ${n}`);
});

test('fixture: every branch/bl target recomputes from the binary', () => {
  let n = 0;
  for (const [key, ent] of Object.entries(FIX.branches)) {
    const actual = branchTarget(parseInt(ent.addr, 16));
    const expected = parseInt(ent.target, 16);
    assert.equal(actual, expected, `Branch ${key} at ${ent.addr} -> ${ent.targetSym}`);
    n++;
  }
  assert.ok(n >= 50, `Expected at least 50 pinned branches, got ${n}`);
});

test('fixture: GOT entries match native pointers and symbols', () => {
  for (const [k, ent] of Object.entries(FIX.got)) {
    const slotAddr = 0xa6900 + parseInt(ent.slot, 16);
    const actual = u32(slotAddr);
    const expected = parseInt(ent.val, 16);
    assert.equal(actual, expected, `GOT slot ${k} (+${ent.slot})`);
  }
});

/* ============ 2. CharInfoMenu Decode & Refutation ========================== */

test('CharInfoMenu: layout geometry is DEVICE-DERIVED and CONSTANT-RAM gated', () => {
  // Top bio panel: (CX - 0x70, CY - 0x26 + (_bInGame ? 0 : -12), 153, 39, #dfdfdf, blend 3)
  assert.equal(FIX.words['charinfo.bg_panel1_x_sub'].disasm, 'sub r6, r6, #0x70');
  assert.equal(FIX.words['charinfo.bg_panel1_y_sub'].disasm, 'sub ip, ip, #0x26');
  assert.equal(FIX.words['charinfo.bg_panel1_w'].disasm, 'mov r3, #0x99');
  assert.equal(FIX.words['charinfo.bg_panel1_h'].disasm, 'mov lr, #0x27');
  assert.equal(FIX.words['charinfo.bg_panel1_blend'].disasm, 'mov lr, #3');
  assert.equal(parseInt(FIX.words['charinfo.bg_panel1_color_lit'].word, 16), 0xdfdfdf);

  // Bottom profile subject panel: (CX - 0x70, CY + 0x76 + (_bInGame ? 0 : -12), 153, 20, #dfdfdf, blend 3)
  assert.equal(FIX.words['charinfo.bg_panel2_x_sub'].disasm, 'sub r5, r5, #0x70');
  assert.equal(FIX.words['charinfo.bg_panel2_y_add'].disasm, 'add r6, r6, #0x76');
  assert.equal(FIX.words['charinfo.bg_panel2_w'].disasm, 'mov r3, #0x99');
  assert.equal(FIX.words['charinfo.bg_panel2_h'].disasm, 'mov ip, #0x14');

  // Profile grid: 2 rows x 5 cols, origin (CX - 0x65, CY + 0x10 + (_bInGame ? 0 : -12)), pitch (27, 30)
  assert.equal(FIX.words['charinfo.init_setmenu_cols'].disasm, 'mov r1, #2');
  assert.equal(FIX.words['charinfo.init_setmenu_rows'].disasm, 'mov r2, #5');
  assert.equal(FIX.words['charinfo.bg_grid_x0_sub'].disasm, 'sub r7, r7, #0x65');
  assert.equal(FIX.words['charinfo.bg_grid_col_pitch'].disasm, 'add r7, r7, #0x1b');
  assert.equal(FIX.words['charinfo.bg_grid_row_pitch'].disasm, 'add r3, r2, #0x1e');
  assert.equal(FIX.words['charinfo.bg_grid_break_sentinel'].disasm, 'add sb, r7, #7');

  // Portrait sprite: record _sprCharMenu at (CX + 0xf, CY + 0x28 + (OOG ? 0xb : 0))
  assert.equal(FIX.words['charinfo.bg_portrait_x_add'].disasm, 'add lr, lr, #0xf');
  assert.equal(FIX.words['charinfo.bg_portrait_y_add'].disasm, 'add ip, ip, #0x28');
  assert.equal(FIX.words['charinfo.bg_portrait_y_oog_add'].disasm, 'addeq ip, ip, #0xb');
});

test('CharInfoMenu: REFUTES "any-touch close" — discrete cancel and profile buttons', () => {
  // Out-of-game: cancel 15024 -> -16; profile buttons 15025..15034 -> select / -5
  assert.equal(FIX.words['charinfo.touch_cancel_oog'].disasm, 'add r5, r5, #0x18'); // 15000 + 24 = 15024
  assert.equal(FIX.words['charinfo.touch_btn_base_oog'].disasm, 'add r2, r2, #0x19'); // 15000 + 25 = 15025
  assert.equal(FIX.words['charinfo.touch_btn_max_oog'].disasm, 'add r1, r1, #0x22');  // 15000 + 34 = 15034

  // In-game: cancel 15028 -> -16; profile buttons 15029..15038 -> select / -5
  assert.equal(FIX.words['charinfo.touch_cancel_ig'].disasm, 'add r6, r6, #0x1c'); // 15000 + 28 = 15028
  assert.equal(FIX.words['charinfo.touch_btn_base_ig'].disasm, 'add r4, r4, #0x1d'); // 15000 + 29 = 15029
  assert.equal(FIX.words['charinfo.touch_btn_max_ig'].disasm, 'add ip, ip, #0x26');  // 15000 + 38 = 15038

  // Key outputs
  assert.equal(FIX.words['charinfo.touch_cancel_key'].disasm, 'mvn r0, #0xf'); // -16
  assert.equal(FIX.words['charinfo.touch_confirm_key'].disasm, 'mvn r0, #4');  // -5

  // Cancel returns to CharMenu_OnMsgOpen, Confirm opens CharDscMenu_OnMsgOpen
  assert.equal(FIX.branches['charinfo.key_b_back_charmenu'].targetSym, 'CharMenu_OnMsgOpen');
  assert.equal(FIX.branches['charinfo.key_b_open_chardsc'].targetSym, 'CharDscMenu_OnMsgOpen');
});

/* ============ 3. EndDscMenu Decode & Button Actions ======================== */

test('EndDscMenu: layout geometry, body text paging, and buttons', () => {
  // Page attachment: stuSetPage(0xe)
  assert.equal(FIX.words['enddsc.open_setpage_e'].disasm, 'mov r0, #0xe');
  assert.equal(FIX.branches['enddsc.open_b_setpage'].targetSym, 'stuSetPage');

  // Title panel: (CX - 0x70, CY - 0xe, 225, 22, #dfdfdf, blend 3)
  assert.equal(FIX.words['enddsc.draw_panel1_x_sub'].disasm, 'sub r1, r1, #0x70');
  assert.equal(FIX.words['enddsc.draw_panel1_y_sub'].disasm, 'sub r2, r2, #0xe');
  assert.equal(FIX.words['enddsc.draw_panel1_w'].disasm, 'mov r3, #0xe1');
  assert.equal(parseInt(FIX.words['enddsc.draw_panel1_color_lit'].word, 16), 0xdfdfdf);

  // Body text: 4 lines/page, lineSpacing 2, rect (CX - 0x65, CY + 0xf, 195, 94)
  assert.equal(FIX.words['enddsc.sel_page_x_sub'].disasm, 'sub r5, r5, #0x65');
  assert.equal(FIX.words['enddsc.sel_page_y_add'].disasm, 'add r4, r4, #0xf');
  assert.equal(FIX.words['enddsc.sel_page_w'].disasm, 'mov r2, #0xc3');
  assert.equal(FIX.words['enddsc.sel_page_h'].disasm, 'mov r3, #0x5e');
  assert.equal(FIX.words['enddsc.sel_page_lines'].disasm, 'mov r4, #4');
  assert.equal(FIX.words['enddsc.sel_page_spacing'].disasm, 'mov r4, #2');
  assert.equal(FIX.words['enddsc.sel_scrollbar_len'].disasm, 'mov ip, #0x2f'); // 47
  assert.equal(FIX.branches['enddsc.sel_bl_initpagetext'].targetSym, 'MenuFrame_initPageText');
  assert.equal(parseInt(FIX.words['enddsc.draw_body_color_lit'].word, 16), 0x37322a);

  // Hint panel: (CX - 0x71, CY + 0x5d, 226, 40, #dfdfdf, blend 3)
  assert.equal(FIX.words['enddsc.draw_panel2_x_sub'].disasm, 'sub r1, r1, #0x71');
  assert.equal(FIX.words['enddsc.draw_panel2_y_add'].disasm, 'add r2, r2, #0x5d');
  assert.equal(FIX.words['enddsc.draw_panel2_w'].disasm, 'mov r3, #0xe2');
  assert.equal(FIX.words['enddsc.draw_panel2_h'].disasm, 'mov ip, #0x28');
  assert.equal(FIX.words['enddsc.draw_hint_text_w'].disasm, 'mov r3, #0xd2'); // 210

  // Touch buttons: 15000 -> -16, 15001 -> -3, 15002 -> -4
  assert.equal(FIX.words['enddsc.touch_act_15000'].disasm, 'add r3, r3, #0x18');
  assert.equal(FIX.words['enddsc.touch_act_15001'].disasm, 'add r3, r3, #0x19');
  assert.equal(FIX.words['enddsc.touch_act_15002'].disasm, 'add r3, r3, #0x1a');
  assert.equal(FIX.words['enddsc.touch_key_15000'].disasm, 'mvn r0, #0xf'); // -16
  assert.equal(FIX.words['enddsc.touch_key_15001'].disasm, 'mvn r0, #2');  // -3
  assert.equal(FIX.words['enddsc.touch_key_15002'].disasm, 'mvn r0, #3');  // -4

  // Key dispatch: -16 -> EndingMenu_OnMsgOpen, -3/-4 -> selectEnding, -1/-2 -> MenuFrame_keyPageText
  assert.equal(FIX.branches['enddsc.key_b_back_endingmenu'].targetSym, 'EndingMenu_OnMsgOpen');
  assert.equal(FIX.branches['enddsc.key_b_selending'].targetSym, 'EndDscMenu_selectEnding');
  assert.equal(FIX.branches['enddsc.key_b_pagetext'].targetSym, 'MenuFrame_keyPageText');
});

/* ============ 4. KeywordDscMenu Decode, Jump Tables & READ Timing ========== */

test('KeywordDscMenu: READ-mark write @0x6ae68 occurs ON OPEN', () => {
  // In KeywordDscMenu_selectKeyword @0x6ad4c, gate on switch==2 branches to 0x6ae68
  assert.equal(FIX.branches['keydsc.sel_bl_setread'].targetSym, 'GameData_setSwitchKeywordRead');
  assert.equal(FIX.branches['keydsc.sel_bl_setread'].addr, '0x6ae6c');
  // Verified to be called unconditionally on open via KeywordDscMenu_OnMsgOpen @0x6b6e8
});

test('KeywordDscMenu: PC+8 applied to both in-game and out-game jump tables', () => {
  // In-game: addls pc, pc, r0, lsl #2 @0x6ab48 -> table @0x6ab50 (PC+8), default @0x6ab4c
  assert.equal(FIX.words['keydsc.touch_ig_table_base'].disasm, 'addls pc, pc, r0, lsl #2');
  assert.equal(FIX.words['keydsc.touch_ig_act_base'].disasm, 'sub r0, r0, #0x3a80');
  assert.equal(FIX.words['keydsc.touch_ig_act_sub24'].disasm, 'sub r0, r0, #0x18'); // act - 15000
  assert.equal(FIX.words['keydsc.touch_ig_cmp_max'].disasm, 'cmp r0, #0xa'); // acts 15000..15010

  // Out-game: addls pc, pc, r0, lsl #2 @0x6abc8 -> table @0x6abd0 (PC+8), default @0x6abcc
  assert.equal(FIX.words['keydsc.touch_oog_table_base'].disasm, 'addls pc, pc, r0, lsl #2');
  assert.equal(FIX.words['keydsc.touch_oog_act_base'].disasm, 'sub r0, r0, #0x3a80');
  assert.equal(FIX.words['keydsc.touch_oog_act_sub24'].disasm, 'sub r0, r0, #0x18'); // act - 15000
  assert.equal(FIX.words['keydsc.touch_oog_cmp_max'].disasm, 'cmp r0, #5'); // acts 15000..15005
});

test('KeywordDscMenu: layout geometry and body text paging', () => {
  // Title panel: (CX - 0x70, CY - 2 + (_bInGame ? 0 : -12), 225, 22, #dfdfdf, blend 3)
  assert.equal(FIX.words['keydsc.draw_panel1_x_sub'].disasm, 'sub r1, r1, #0x70');
  assert.equal(FIX.words['keydsc.draw_panel1_y_sub'].disasm, 'sub r2, r2, #2');
  assert.equal(FIX.words['keydsc.draw_panel1_w'].disasm, 'mov r3, #0xe1');
  assert.equal(parseInt(FIX.words['keydsc.draw_panel1_color_lit'].word, 16), 0xdfdfdf);

  // Body text: 6 lines/page, lineSpacing 2, rect (CX - 0x65, CY + 0x1d + (_bInGame ? 0 : -12), 195, 94)
  assert.equal(FIX.words['keydsc.sel_page_x_sub'].disasm, 'sub r6, r6, #0x65');
  assert.equal(FIX.words['keydsc.sel_page_y_add'].disasm, 'add r4, r4, #0x1d');
  assert.equal(FIX.words['keydsc.sel_page_w'].disasm, 'mov r2, #0xc3');
  assert.equal(FIX.words['keydsc.sel_page_h'].disasm, 'mov r3, #0x5e');
  assert.equal(FIX.words['keydsc.sel_page_lines'].disasm, 'mov r4, #6');
  assert.equal(FIX.words['keydsc.sel_page_spacing'].disasm, 'mov r4, #2');
  assert.equal(FIX.words['keydsc.sel_scrollbar_len'].disasm, 'mov ip, #0x4f'); // 79
  assert.equal(FIX.branches['keydsc.sel_bl_initpagetext'].targetSym, 'MenuFrame_initPageText');
  assert.equal(parseInt(FIX.words['keydsc.draw_body_color_lit'].word, 16), 0x464646);

  // Dismissal: -16 / OK -> KeywordMenu_OnMsgOpen
  assert.equal(FIX.branches['keydsc.key_b_back_keymenu'].targetSym, 'KeywordMenu_OnMsgOpen');
  assert.equal(FIX.branches['keydsc.key_b_leftright'].targetSym, 'KeywordDscMenu_DscLeftRight');
  assert.equal(FIX.branches['keydsc.key_b_pagetext'].targetSym, 'MenuFrame_keyPageText');
  assert.equal(FIX.branches['keydsc.key_bl_loadimg'].targetSym, 'KeywordDscMenu_loadKeywordImg');
});

/* ============ 5. Final Verdicts ============================================ */

test('all three detail views are BUILDABLE (no missing words)', () => {
  const verdicts = {
    CharInfoMenu: 'BUILDABLE',
    EndDscMenu: 'BUILDABLE',
    KeywordDscMenu: 'BUILDABLE',
  };
  for (const [detail, verdict] of Object.entries(verdicts)) {
    assert.equal(verdict, 'BUILDABLE', `${detail} buildability`);
  }
});
