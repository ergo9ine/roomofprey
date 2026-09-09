/** Pack-2 (검은방 2) parity round 2 — the in-game ITEM menu and what it
 *  reaches: ItemMenu_* / ItemPop_* / Item_* bag verbs / the CharSelMenu
 *  transfer picker, their bands, the notify chain and the leaf chrome.
 *
 *  Golden vectors: tools/rop-audit/rop2-itemmenu-cpu.py runs the REAL
 *  ItemMenu_KeyPressed @0x58a4c / ItemMenu_checkTouchPoint @0x57a64 /
 *  CharSelMenu_KeyPressed @0x2ff7c / CharMenu_checkTouchPoint @0x2f664 (and
 *  everything they reach) under Unicorn over directed + state-guided walks;
 *  tests/fixtures/rop2-parity-items-menus/itemmenu-vectors.json holds the
 *  native state after every key/tap. The port (src/ui/rop2/itemmenu.js via
 *  the owner src/ui/rop2/menu.js) must reproduce every one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { itemLeafInit, itemLeafKey, itemLeafTouch, shiftRow, shiftCurSel3 } from '../src/ui/rop2/itemmenu.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction } from '../src/ui/rop2/menu.js';
import { makeFrameClock } from '../src/ui/rop2/host/contract.js';
import { createRoP2AcquisitionAdapter } from '../src/ui/rop2/host/acquisition.js';
import { describeRoP2MenuDraw, paintRoP2Menu } from '../src/render/rop2/menu.js';
import { paintRoP2QuickMenu } from '../src/render/rop2/quickmenu.js';
import { makeSoftwareCanvas, decodePngRgba } from './rop2-pixel-oracle.mjs';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { ROP2_PACK } from '../src/game/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'itemmenu-vectors.json'), 'utf8'));
const F = Object.fromEntries(VEC.fields.map((k, i) => [k, i]));
const nativeRow = (row) => {
  const bag = new Array(12).fill(-1);
  row[F.bag].forEach((t, i) => { bag[i] = t; });
  return { ...Object.fromEntries(VEC.fields.map((k, i) => [k, row[i]])), bag };
};

test('guest words: the item-menu decisions the port mirrors', () => {
  // ItemMenu_keyPressed_SelectItem: OK → existItem → the ItemPop at once.
  assert.equal(branchTarget(0x57da8), 0x56f28, 'OK row: bl ItemMenu_existItem');
  assert.equal(branchTarget(0x57df0), 0x57760, 'then ItemPop_initItemPopupList(1)');
  // The ItemPop is ONE row of four: UP/DOWN run shiftRow, which returns on
  // getMaxLine <= 1 before touching the cursor.
  assert.equal(branchTarget(0x577bc), 0x61390, 'bl MenuFrame_setPopupList(popup, 1, 4, 4) — one row of four');
  assert.equal(u32(0x615ec), 0xe3500001, 'shiftRow: cmp maxLine,#1');
  assert.equal(u32(0x615f0), 0xda000008, 'ble return');
  // Merge pick: only the held slot itself is refused; a non-partner FAILS.
  assert.equal(branchTarget(0x581b0), 0x5723c, 'bl ItemPop_isSelectedMergeItem (the held slot)');
  assert.equal(branchTarget(0x581d4), 0x57f4c, 'else b ItemPop_processItemMerge');
  assert.equal(u32(0x57fa4), 0xe3a00003, 'no partner row: mov r0,#3');
  assert.equal(branchTarget(0x57fb0), 0x56dd8, '→ ItemMenu_setState(3) — the 조합에 실패 band');
  // The merge arm homes the cursor on slot 0.
  assert.equal(u32(0x573cc), 0xe5c39000, 'setMergedItem: strb sb(=0),[_itemMenu]');
  // Success: cursor := count-1, _iWarningText := 6, state 0, NO cursor arm
  // (QuickMenu_MergeDisasmSuc only on the quick branch @0x580c8).
  assert.equal(u32(0x580f0), 0xe2401001, 'sub r1,r0,#1 (Item_getCountAll - 1)');
  assert.equal(u32(0x58108), 0xe3a02006, 'mov r2,#6 → _iWarningText');
  assert.equal(u32(0x580b8), 0x0a00000a, 'beq @0x580e8 — the menu branch skips MergeDisasmSuc');
  assert.equal(u32(0x57ec4), 0x1a00001a, 'processItemDisAsm: bne @0x57f34 only for the quick branch');
  // Disassembly refused → state 4; any key closes a band.
  assert.equal(u32(0x57f24), 0xe3a00004, 'mov r0,#4');
  assert.equal(branchTarget(0x58ac8), 0x572c8, 'KeyPressed states 3/4: b ItemPop_close');
  // The notify ack advances the cursor with the next item.
  assert.equal(u32(0x58b18), 0xe2822001, 'add r2,r2,#1 on _itemMenu[0]');
  // ItemPop_select runs GameData_initUseData before every row.
  assert.equal(branchTarget(0x588e8), 0x41fd0, 'bl GameData_initUseData');
  // CharSelMenu CLR comes back to the item element without ItemMenu_init.
  assert.equal(u32(0x2ffd0), 0xe1a00005, 'mov r0,r5 (=0)');
  assert.equal(branchTarget(0x2ffd8), 0x58b4c, 'b ItemMenu_OnMsgOpen(0)');
});

/** Replay one native case through ./itemmenu.js with a native bag. */
function replayModule(c) {
  const st = {};
  itemLeafInit(st, { fresh: true });
  let bag = nativeRow(c.steps[0]).bag;
  const ctx = {
    bag: () => bag, content, enableChars: () => c.chars,
    roster: () => Array.from({ length: c.chars }, (_, i) => i), gameTab: () => 0, quick: () => false, inGame: () => true,
  };
  for (let i = 1; i < c.steps.length; i += 1) {
    const ev = c.events[i - 1];
    const r = ev[0] === 'key' ? itemLeafKey(st, ev[1], ctx) : itemLeafTouch(st, ev[1], ev[2], ctx);
    if (r.intent?.bag) bag = r.intent.bag.slice();
    let element;
    if (r.leave === 'root') element = 'GameMenu_SetElementFunc';
    else if (r.leave === 'close') element = 'GameMenu_Close';
    else if (r.leave === 'game') element = 'GameFrame_SetElementFunc';
    else if (r.leave && typeof r.leave === 'object') element = `GameMenu_select:${r.leave.tab}`;
    else element = st.transferMode ? 'charsel' : 'item';
    const n = nativeRow(c.steps[i]);
    const where = `bag ${JSON.stringify(c.bag)} chars ${c.chars} step ${i} ${JSON.stringify(ev)}`;
    assert.equal(element, n.element, `element: ${where}`);
    assert.deepEqual(bag, n.bag, `bag: ${where}`);
    if (element !== 'item' && element !== 'charsel') return;
    const got = {
      itemState: st.itemState, sel: st.transferMode ? st.transferItemSel : st.sel, popupSel: st.popupSel, popupSlot: st.popupSlot,
      mergeCount: st.mergeCount, popupDisAsm: st.popupDisAsm, transferFlag: st.transferFlag, warningText: st.warningText,
      cntGetItem: st.cntGetItem, mixedItem: st.mixedItem, notify: st.notifyItem ?? -1, sfx: r.sfx ?? 0,
    };
    const want = Object.fromEntries(Object.keys(got).map((k) => [k, n[k]]));
    assert.deepEqual(got, want, `state: ${where}`);
    if (element === 'charsel') assert.equal(st.sel, n.charSel, `picker cursor: ${where}`);
  }
}

test('Unicorn vectors: every ItemMenu/ItemPop/CharSel key and tap (4k+ events) replays through itemmenu.js', () => {
  assert.equal(VEC.format, 'rop2-itemmenu-native-vectors-v2');
  assert.ok(VEC.cases.length >= 400);
  let events = 0;
  for (const c of VEC.cases) { replayModule(c); events += c.events.length; }
  assert.ok(events > 4000);
  // Coverage: every state, the notify chain, both-result merges, the picker.
  const seen = new Set();
  for (const c of VEC.cases) for (const row of c.steps) {
    const n = nativeRow(row);
    seen.add(`state${n.itemState}`);
    if (n.notify !== -1) seen.add('notify');
    if (n.mixedItem !== -1) seen.add('mixed');
    if (n.element === 'charsel') seen.add('charsel');
    if (n.transferFlag === -2) seen.add('transfer-dead');
  }
  for (const k of ['state0', 'state1', 'state2', 'state3', 'state4', 'notify', 'mixed', 'charsel', 'transfer-dead']) assert.ok(seen.has(k), `vectors cover ${k}`);
});

/** The same vectors through the OWNER (createRoP2NativeMenu.key/touch with
 *  native key codes) and a host that applies the owner's bag intents. */
test('Unicorn vectors through the menu owner: element swaps, bag writes and the item cursor match', () => {
  for (const c of VEC.cases) {
    let inv = c.bag.slice();
    const m = createRoP2NativeMenu({
      getSnapshot: () => ({ inventory: inv }),
      getRoster: () => Array.from({ length: c.chars }, (_, i) => i),
      getContent: () => content,
    });
    m.open(0);
    m.syncExternal({ inGame: true });
    let closed = null;
    for (let i = 1; i < c.steps.length; i += 1) {
      const ev = c.events[i - 1];
      const res = ev[0] === 'key' ? m.key(ev[1]) : m.touch(ev[1], ev[2]);
      const it = res.intent;
      if (it?.bag) inv = it.bag.filter((t) => t !== -1);
      if (it?.type === 'use') closed = 'GameMenu_Close';
      if (it?.type === 'transfer-char') closed = 'GameFrame_SetElementFunc';
      const s = m.snapshot();
      const element = closed ?? (s.overview ? 'GameMenu_SetElementFunc'
        : s.transferMode ? 'charsel' : s.installed !== 0 ? `GameMenu_select:${s.installed}` : 'item');
      const n = nativeRow(c.steps[i]);
      const where = `bag ${JSON.stringify(c.bag)} chars ${c.chars} step ${i} ${JSON.stringify(ev)}`;
      assert.equal(element, n.element, `element: ${where}`);
      const bag = new Array(12).fill(-1); inv.forEach((t, k) => { bag[k] = t; });
      assert.deepEqual(bag, n.bag, `bag: ${where}`);
      if (element !== 'item' && element !== 'charsel') break;
      assert.equal(s.itemState, n.itemState, `itemState: ${where}`);
      assert.equal(s.transferMode ? m.state.transferItemSel : s.sel, n.sel, `cursor: ${where}`);
      assert.equal(s.popupOpen, n.itemState === 1, `popupOpen view: ${where}`);
      assert.equal(s.mergeFirst, n.itemState === 2 ? n.popupSlot : null, `mergeFirst view: ${where}`);
      assert.equal(s.notifyItem ?? -1, n.notify, `notify: ${where}`);
      assert.equal(s.warningText, n.warningText, `warning: ${where}`);
      assert.equal(s.transferDisabled, n.transferFlag === -2, `transfer column: ${where}`);
    }
  }
});

test('OK on the cursor slot opens the ItemPop at once; the one-row ItemPop ignores UP/DOWN', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [7, 8] }), getRoster: () => [0], getContent: () => content });
  m.open(0);
  const opened = m.confirm();
  assert.deepEqual(opened, { type: 'open-popup', slot: 0 }, 'ItemMenu_existItem @0x57da8 → initItemPopupList(1) — never a second OK');
  assert.equal(m.snapshot().popupOpen, true);
  m.move('down');
  m.move('up');
  assert.equal(m.snapshot().popupSel, 0, 'shiftRow @0x615ec: getMaxLine 1 → no move');
  m.move('right');
  assert.equal(m.snapshot().popupSel, 1);
});

test('merge: the arm homes the cursor on slot 0; a non-partner is the state-3 failure band; any key closes it back onto the held slot', () => {
  const inv = [5, 1, 0];
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: inv }), getRoster: () => [], getContent: () => content });
  m.open(0);
  m.move('right'); // slot 1 = item 1
  m.confirm(); // ItemPop
  m.move('right');
  const arm = m.confirm();
  assert.equal(arm.type, 'combine-arm');
  assert.equal(arm.initUseData, true, 'ItemPop_select @0x588e8 initUseData on every row');
  assert.equal(m.snapshot().sel, 0, 'setMergedItem @0x573cc: _itemMenu[0] := 0');
  assert.equal(m.snapshot().mergeFirst, 1);
  const draws = describeRoP2MenuDraw(m.snapshot(), { inventory: inv }, content).draws;
  assert.deepEqual(draws.filter((d) => d.band === 'warning' && d.kind === 'text').map((d) => d.text), ['조합할 아이템을 선택하세요.'], 'state 2 band T_GM[9] (@0x58818)');
  assert.ok(!draws.some((d) => d.kind === 'up-pill'), 'no pill outside state 0 (@0x58810)');
  m.move('right');
  m.move('right'); // slot 2 = item 0, not a partner of item 1
  const fail = m.confirm();
  assert.equal(fail, null, 'no bag verb');
  assert.equal(m.snapshot().itemState, 3, 'processItemMerge @0x57fa4 → setState(3)');
  const band = describeRoP2MenuDraw(m.snapshot(), { inventory: inv }, content).draws.filter((d) => d.band === 'warning');
  assert.deepEqual(band.map((d) => d.kind), ['popup-frame', 'text']);
  assert.deepEqual([band[0].x, band[0].y, band[0].w, band[0].h, band[0].alphaPct, band[0].mode], [0, 257, 240, 24, 0x3c, 2], 'drawBackLine @0x573e8: (0, popup.y, W, 0x18, mode 2, 0x3c)');
  assert.deepEqual([band[1].text, band[1].x, band[1].y, band[1].anchor], ['조합에 실패하였습니다.', 120, 265, 1], 'T_GM[7] centred at (CX, popup.y+8)');
  m.move('left'); // ANY key
  assert.equal(m.snapshot().itemState, 0, '@0x58ac0 ItemPop_close');
  assert.equal(m.snapshot().sel, 1, 'the cursor returns to the held slot');
});

test('merge success: the owner writes the native bag, homes the cursor on the last item, raises the 6 band and the notify; OK acks', () => {
  let inv = [5, 1, 2];
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: inv }), getRoster: () => [], getContent: () => content });
  m.open(0);
  m.move('right');
  m.confirm();
  m.move('right');
  m.confirm(); // arm on slot 1 (item 1)
  m.move('right');
  m.move('right'); // slot 2 = item 2 (recipe 0: 1+2 → 3)
  const merged = m.confirm();
  assert.equal(merged.type, 'combine');
  assert.deepEqual(merged.bag.slice(0, 3), [5, 3, -1], 'Item_removeItem by SLOT (max first @0x5804c) then insert (@0x5807c)');
  assert.equal(merged.sfx, 1, 'setNotifyItem @0x57e08 → SM_PlayEff');
  assert.deepEqual(resolveRoP2MenuAction(merged), { op: 'facade', facade: 'combineSlots', args: [1, 2] });
  inv = merged.bag.filter((t) => t !== -1);
  const s = m.snapshot();
  assert.deepEqual([s.sel, s.warningText, s.notifyItem, s.itemState], [1, 6, 3, 0]);
  const draws = describeRoP2MenuDraw(s, { inventory: inv }, content).draws;
  assert.deepEqual(draws.filter((d) => d.band === 'warning' && d.kind === 'text').map((d) => d.text), ['아이템이 조합되었습니다.'], '_iWarningText 6 in the browse state (@0x587f4)');
  assert.deepEqual(draws.find((d) => d.kind === 'evt-popup'), { kind: 'evt-popup', type: 0, itemId: 3, alphaPct: 0x3c }, 'EventMgr_drawEvtPopup(0x3c) @0x587b0');
  assert.equal(m.cancel().verdict, 'notify-hold', 'CLR is ignored while the notify stands (@0x58afc)');
  m.touch(10, 10); // any tap = OK (@0x57a98)
  const after = m.snapshot();
  assert.deepEqual([after.notifyItem, after.warningText], [null, -1], '@0x58b24 _iWarningText := -1 + closeEvtPopup');
});

test('S11-04: Two-result notebook combinations advance selection past the produced items (ItemPop_processItemMerge @0x57f4c, ItemMenu_KeyPressed @0x58a4c)', () => {
  const inv = [13, 19]; // lighter + wire (recipe 3 -> straight wire 25 + lighter 13)
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: inv }), getRoster: () => [], getContent: () => content });
  m.open(0);
  m.confirm();
  m.move('right');
  m.confirm(); // arm on slot 0 (item 13)
  m.move('right'); // slot 1 (item 19)
  const merged = m.confirm();
  assert.equal(merged.type, 'combine');
  assert.deepEqual(merged.results, [25, 13]);
  assert.equal(m.snapshot().sel, 1, 'selection starts on last result item index (countAll - 1 = 1)');
  assert.equal(m.snapshot().notifyItem, 25, 'first notice shows result 0 (straight wire 25)');
  m.confirm(); // ack first notice
  assert.equal(m.snapshot().sel, 2, 'selection advances to slot 2 (empty slot) on notice-next');
  assert.equal(m.snapshot().notifyItem, 13, 'second notice shows result 1 (lighter 13)');
  m.confirm(); // ack second notice
  assert.equal(m.snapshot().sel, 2, 'second notice close leaves empty slot 2 selected');
  assert.equal(m.snapshot().notifyItem, null);
});

test('S11-05: Bottom-right touch acknowledges notebook acquisition notices (ItemMenu_checkTouchPoint @0x57a64, ItemMenu_KeyPressed @0x58a4c)', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const tapRoute = appSrc.slice(appSrc.indexOf('async function routeRoP2LogicalTap'), appSrc.indexOf('function runRoP2SoftkeyTap'));
  assert.doesNotMatch(tapRoute.slice(0, tapRoute.indexOf('rop2Menu.setTouchPoint')), /hitTestRoP2IdleBottom/,
    'open notebook touches must not be intercepted by idle HUD hit test before setTouchPoint');

  const inv = [1, 2];
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: inv }), getRoster: () => [], getContent: () => content });
  m.open(0);
  m.confirm();
  m.move('right');
  m.confirm(); // arm on slot 0 (item 1)
  m.move('right'); // slot 1 (item 2)
  const merged = m.confirm(); // recipe 0: 1+2 -> 3
  assert.equal(merged.type, 'combine');
  assert.equal(m.snapshot().notifyItem, 3);

  // Bottom-right touch at (220, 390) inside cancel zone [200..240, 384..400]
  assert.equal(m.setTouchPoint(220, 390), true, 'touch parks');
  const res = m.endRender();
  assert.equal(res.verdict, 'notify', 'ItemMenu_checkTouchPoint @0x57a6c tests EventMgr_isNtPopup first and posts OK (-5)');
  assert.equal(m.snapshot().notifyItem, null, 'notice acknowledged and closed');
});

test('S11-06: Quick inventory refuses to open while cursor is a foot over an open door (QuickMenu_OnMsgOpen @0x7090c, Cursor_checkObject @0x30bfc)', () => {
  // QuickMenu_OnMsgOpen @0x7090c:
  // 0x7092c ldrb r2, [r3, #0x20] (cursor shown)
  // 0x70930 cmp r2, #0 -> beq 0x7096c (refuse)
  // 0x70938 ldrb r3, [r3, #0x12] (cursor type)
  // 0x7093c cmp r3, #2 (foot cursor) -> beq 0x7096c (refuse)
  assert.equal(u32(0x70930), 0xe3520000, 'cmp r2, #0 @0x70930');
  assert.equal(branchTarget(0x70934), 0x7096c, 'beq 0x7096c @0x70934');
  assert.equal(u32(0x7093c), 0xe3530002, 'cmp r3, #2 @0x7093c');
  assert.equal(branchTarget(0x70940), 0x7096c, 'beq 0x7096c @0x70940');

  // Verify app.js rop2QmWorld supplies live roomCursorVisual().type and roomCursorShown()
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const worldM = /function rop2QmWorld\(\) \{([\s\S]*?)\n {4}\}/.exec(appSrc);
  assert.ok(worldM, 'rop2QmWorld present');
  const body = worldM[1];
  assert.match(body, /roomCursorVisual/, 'rop2QmWorld must read live cursor visual');
  assert.match(body, /roomCursorShown/, 'rop2QmWorld must read live cursor shown');

  const evalWorld = (vis, shown, gCursor = 0) => {
    const fn = new Function('rop2', 'nativeBag', `${worldM[0]}; return rop2QmWorld();`);
    const mockRop2 = {
      session: { game: { itemSlots: [0], useData: [-1, -1], useDataChar: 0, heroChar: 0, cursorType: gCursor } },
      routeCharRoster: () => [],
      content,
      roomCursorVisual: () => vis,
      roomCursorShown: () => shown,
    };
    return fn(mockRop2, (slots) => slots.slice());
  };

  const stFoot = createRoP2QuickMenu();
  const worldFoot = evalWorld({ type: 2 }, true, 0);
  assert.equal(worldFoot.cursor.type, 2, 'cursor type is 2 when foot cursor is active');
  assert.equal(openRoP2QuickMenu(stFoot, worldFoot, 1), false,
    'openRoP2QuickMenu must return false when cursor is foot over open door');

  const stHidden = createRoP2QuickMenu();
  const worldHidden = evalWorld({ type: 0 }, false, 0);
  assert.equal(worldHidden.cursor.shown, 0, 'cursor shown is 0 when cursor is hidden');
  assert.equal(openRoP2QuickMenu(stHidden, worldHidden, 1), false,
    'openRoP2QuickMenu must return false when cursor is hidden');

  const stNormal = createRoP2QuickMenu();
  const worldNormal = evalWorld({ type: 0 }, true, 0);
  assert.equal(openRoP2QuickMenu(stNormal, worldNormal, 1), true,
    'openRoP2QuickMenu returns true under normal visible examine cursor');
});

test('S11-08: Notebook background and acquisition blink use native frame clock and 1002-frame wrap (GameMenu_drawBack @0x47fd4, EventMgr_drawDnArrow @0x39ec4, MainFrame_Process @0x5bf9c)', () => {
  // MainFrame_Process @0x5bf9c:
  // 0x5bfac cmp r3, #0x3e8 (1000)
  // 0x5bfbc ble 0x5bfcc
  // 0x5bfc4 mov r3, #0 (wraps after 1001 to 0)
  assert.equal(u32(0x5bfac), 0xe3530ffa, 'cmp r3, #0x3e8 @0x5bfac');
  assert.equal(branchTarget(0x5bfbc), 0x5bfcc, 'ble 0x5bfcc @0x5bfbc');
  assert.equal(u32(0x5bfc4), 0xe3a03000, 'mov r3, #0 @0x5bfc4');

  // GameMenu_drawBack @0x47fd4:
  // 0x48024 ands r3, r3, #1 (even frame parity test for lineFrm advance)
  // 0x48028 beq 0x48384
  assert.equal(u32(0x48024), 0xe2133001, 'ands r3, r3, #1 @0x48024');
  assert.equal(branchTarget(0x48028), 0x48384, 'beq 0x48384 @0x48028');

  // EventMgr_drawDnArrow @0x39ec4:
  // 0x39efc cmp r2, #4 (frame % 10 <= 4)
  // 0x39f04 bgt 0x39f44 (skip arrow draw when > 4)
  assert.equal(u32(0x39efc), 0xe3520004, 'cmp r2, #4 @0x39efc');
  assert.equal(branchTarget(0x39f04), 0x39f44, 'bgt 0x39f44 @0x39f04');

  // Verify the session's gameFrameCount implements the native 1002-frame wrap (> 1000 -> 0).
  // The wrap lives in vm-rop2.js advanceGameFrame, NOT in the generic makeFrameClock
  // (which is used by title/title-banner/other adapters that have independent counters
  // like MenuFrame_Process @0x611a8's halfword, unaffected by MainFrame wrap).
  const clock = makeFrameClock({ gameTickMs: 50 });
  for (let i = 0; i < 1001; i += 1) {
    clock.advance(50);
  }
  assert.equal(clock.frames, 1001, 'generic clock reaches 1001 (no premature wrap)');
  clock.advance(50);
  assert.equal(clock.frames, 1002, 'generic clock continues past 1001 (adapter-private counters are independent)');

  // Verify app.js passes live gameFrameCount to notebook acquisition popup draw:
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /describeRoP2AcquisitionDraw\(\{ type: 0, itemId: evtOp\.itemId \},[\s\S]*?rop2\.session\?\.gameFrameCount \?\? ROP2_DRAW_BACK\.frame\);/,
    'notebook acquisition popup blink must read live gameFrameCount per EventMgr_drawDnArrow @0x39ec4');
});

test('S11-08 title regression: selected-row pulse continues past frame 1002 (MenuFrame_Process @0x611a8 uses an independent halfword counter, not MainFrame)', () => {
  // MenuFrame_Process @0x611a8:
  // 0x611b4 add r1, r1, #1    — independent halfword increment
  // 0x611b8-0x611bc lsl/lsr   — u16 wrap (at 65535, not 1002)
  // 0x611c0 cmp r1, #0x1e     — pulses at 30
  assert.equal(u32(0x611b4), 0xe2811001, 'add r1, r1, #1 @0x611b4');
  assert.equal(u32(0x611c0), 0xe351001e, 'cmp r1, #0x1e @0x611c0');

  // The adapter's makeFrameClock must NOT wrap at 1002 — doing so would make
  // frameIndex - pulseAt negative after the wrap, permanently stopping the pulse.
  const clock = makeFrameClock({ gameTickMs: 50 });
  // Run past 1002:
  for (let i = 0; i < 1100; i += 1) {
    clock.advance(50);
  }
  assert.equal(clock.frames, 1100,
    'adapter clock does not wrap at 1002 — title pulse arithmetic (frameIndex - pulseAt) stays correct');

  // Verify the pulse-at arithmetic works past frame 1002:
  const pulseAt = 1050; // stored when selectedStatic was set
  const pulsePeriodFrames = 30;
  assert.ok(clock.frames - pulseAt >= pulsePeriodFrames,
    'pulse fires at frame 1100 with pulseAt=1050 (would have failed with 1002 wrap)');

  // Verify acquisition adapter reads session.gameFrameCount for the arrow blink:
  const acqSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop2', 'host', 'acquisition.js'), 'utf8');
  assert.match(acqSrc, /ctx\.session\?\.(gameFrameCount)/,
    'acquisition adapter must read session.gameFrameCount (the common MainFrame[0] counter reset by QuickMenu_initFrame @0x6ee78)');

  // Verify the adapter actually feeds session.gameFrameCount to the acquisition draw plan
  // instead of its private frame clock (EventMgr_drawDnArrow @0x39ed4 reads common MainFrame_Get):
  let frameVal = 0;
  const acqAdapter = createRoP2AcquisitionAdapter({
    content: () => content,
    session: {
      popupState: () => ({ type: 0, itemId: 1 }),
      get gameFrameCount() { return frameVal; },
    },
    ctx: {
      globalAlpha: 1, save() {}, restore() {}, fillRect() {}, drawImage() {}, fillText() {},
    },
    assets: () => ({
      banks: {
        I: { 1: { width: 19, height: 16 } },
        GUI: { 13: { width: 13, height: 7 }, 14: { width: 5, height: 3 } },
      },
      font: { font: {}, layout: () => ({ pages: [{ lines: [] }] }), drawPage() {} },
    }),
  });
  acqAdapter.mount();
  acqAdapter.tick(250); // advance private frames = 5 (would hide arrow if private clock were used)
  frameVal = 0; // common0 per QuickMenu_initFrame @0x6ee78
  const auditCommon0 = acqAdapter.paint();
  assert.ok(auditCommon0?.audit?.some((d) => d.kind === 'arrow'),
    'arrow must be visible at common frame 0 despite private clock at 5 (EventMgr_drawDnArrow @0x39ed4)');
  frameVal = 5; // common5 (remainder > 4 hides arrow per 0x39efc cmp r2, #4)
  const auditCommon5 = acqAdapter.paint();
  assert.equal(auditCommon5?.audit?.some((d) => d.kind === 'arrow'), false,
    'arrow must be hidden when session common frame reaches 5');
});

test('disassembly: refused rows raise the state-4 band; outputs notify one by one with the cursor following', () => {
  let inv = [0, 118, 1];
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: inv }), getRoster: () => [], getContent: () => content });
  m.open(0);
  m.confirm(); // item 0 has no DI_4 row
  m.move('right'); m.move('right');
  assert.equal(m.confirm().type, 'disassemble-refused');
  assert.equal(m.snapshot().itemState, 4, '@0x57f24 setState(4)');
  assert.deepEqual(describeRoP2MenuDraw(m.snapshot(), { inventory: inv }, content).draws.filter((d) => d.band === 'warning' && d.kind === 'text').map((d) => d.text), ['분해가 불가능합니다.']);
  m.confirm(); // close
  m.move('right');
  m.confirm();
  m.move('right'); m.move('right');
  const dis = m.confirm();
  assert.equal(dis.type, 'disassemble');
  assert.deepEqual(dis.outputs, [115, 116, 117]);
  inv = dis.bag.filter((t) => t !== -1);
  assert.deepEqual(inv, [0, 1, 115, 116, 117]);
  const seen = [];
  for (let k = 0; k < 4; k += 1) {
    const s = m.snapshot();
    seen.push([s.sel, s.notifyItem]);
    m.confirm();
  }
  assert.deepEqual(seen, [[2, 115], [3, 116], [4, 117], [4, null]], 'cursor = count - n (@0x57ef4), +1 per ack (@0x58b18); the last ack closes');
  assert.equal(m.snapshot().notifyItem, null);
  assert.equal(describeRoP2MenuDraw(m.snapshot(), { inventory: inv }, content).draws.some((d) => d.band === 'warning'), false, 'disassembly raises no warning text (only merges set _iWarningText)');
});

test('the transfer column: dead (grey, no cursor, skipped by keys and taps) without a passable char; the picker keeps the item cursor and draws no pill', () => {
  const inv = [0, 1];
  const dead = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: inv }), getRoster: () => [], getContent: () => content });
  dead.open(0);
  dead.confirm();
  assert.equal(dead.snapshot().transferDisabled, true, 'setSelectItemIndex @0x57744: count <= 0 → [6] := -2');
  dead.state.popupSel = 3; // an impossible state natively — the paint rule still tests the column first
  const labels = describeRoP2MenuDraw(dead.snapshot(), { inventory: inv }, content).draws.filter((d) => d.kind === 'popup-label');
  assert.equal(labels[3].color, '#2f2f2f', 'drawItemPopup @0x5754c/0x575cc: the dead column is grey before any cursor test');
  assert.equal(describeRoP2MenuDraw(dead.snapshot(), { inventory: inv }, content).draws.filter((d) => d.kind === 'popup-cursor').length, 0);
  const live = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: inv }), getRoster: () => [4, 7], getContent: () => content });
  live.open(0);
  live.move('right');
  live.confirm();
  live.move('left');
  const enter = live.confirm();
  assert.deepEqual([enter.type, enter.slot, enter.itemType, enter.initUseData], ['enter-transfer-char', 1, 1, true]);
  const s = live.snapshot();
  assert.deepEqual([s.transferMode, s.tab, s.installed, s.sel], [true, 0, 1, 0], 'CharSelMenu_OnMsgOpen @0x2fef8: _gameMenu[0] stays on the item leaf; the list cursor starts at 0');
  const ops = describeRoP2MenuDraw(s, { inventory: inv }, content, { rosterIds: [4, 7] });
  assert.equal(ops.tabKey, 'char');
  assert.ok(!ops.draws.some((d) => d.kind === 'up-pill'), 'CharMenu_Render @0x2fd30: no drawUpSel while _isCharMenu == 0');
  assert.equal(ops.draws.find((d) => d.kind === 'sub-title').action, 0, 'drawSubMenuTitle @0x46ed8 reads _gameMenu[0] (item)');
  assert.equal(live.touch(41 + 27 * 2 + 5, 10).verdict, 'consume', 'CharMenu_checkTouchPoint @0x2f6b8: pills are dead in the picker');
  assert.equal(live.snapshot().transferMode, true);
  live.move('left');
  assert.equal(live.snapshot().sel, 0, 'CharSelMenu keys: keyUpDown only (@0x2ffb8)');
  live.move('down');
  assert.equal(live.snapshot().sel, 1);
  live.cancel();
  assert.deepEqual([live.snapshot().transferMode, live.snapshot().installed, live.snapshot().sel, live.snapshot().itemState], [false, 0, 1, 0], '@0x2ffd8 ItemMenu_OnMsgOpen(0): the item cursor comes back unchanged');
  live.confirm();
  live.move('left');
  live.confirm();
  live.move('down');
  assert.deepEqual(live.confirm(), { type: 'transfer-char', charId: 7, slot: 1, itemType: 1 });
});

test('S11-11: Notebook transfer displays passable roster instead of profile roster (CharSelMenu_OnMsgOpen @0x2fef8, GameData_getCountEnableChar @0x40a20)', () => {
  // CharSelMenu_OnMsgOpen @0x2fef8 calls CharMenu_init(0,0) at 0x2ff10:
  assert.equal(u32(0x2ff04), 0xe3a00000, 'mov r0, #0 @0x2ff04');
  assert.equal(u32(0x2ff08), 0xe1a01000, 'mov r1, r0 @0x2ff08');
  assert.equal(branchTarget(0x2ff10), 0x2fe8c, 'bl CharMenu_init @0x2ff10');

  // CharMenu_init @0x2fe8c calls GameData_getCountEnableChar(mode 0):
  assert.equal(u32(0x2febc), 0xe5c20000, 'strb r0, [r2] (mode 0) @0x2febc');
  assert.equal(branchTarget(0x2fec0), 0x40a20, 'bl GameData_getCountEnableChar @0x2fec0');

  // In starting scene SCR_M_00 after first coin pickup:
  // Profile roster (mode 1) is [0, 1, 2, 3] (Yang Suyeon, Kang Suhyeok, Seo Junyong, Jang Hyejin).
  // Passable roster (mode 0) is [1, 2, 3] (Kang Suhyeok, Seo Junyong, Jang Hyejin).
  const passableRoster = [1, 2, 3];
  const profileRoster = [0, 1, 2, 3];
  const inv = [0]; // coin
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: inv }),
    getRoster: () => passableRoster,
    getContent: () => content,
  });
  m.open(0);
  m.confirm(); // arm on slot 0
  m.move('left'); // move to transfer column
  const enter = m.confirm();
  assert.equal(enter.type, 'enter-transfer-char');
  const snap = m.snapshot();
  assert.equal(snap.transferMode, true);

  // Even if extra.rosterIds carries the mode-1 profile roster [0, 1, 2, 3],
  // the transfer picker draws only the passable roster [1, 2, 3]:
  const ops = describeRoP2MenuDraw(snap, { inventory: inv }, content, { rosterIds: profileRoster });
  const names = ops.draws.filter((d) => d.kind === 'char-name').map((d) => d.text);
  assert.deepEqual(names, ['강수혁', '서준용', '장혜진'],
    'transfer picker must draw passable characters [1,2,3], starting with Kang Suhyeok');
  // First input row selects charId 1:
  assert.deepEqual(m.confirm(), { type: 'transfer-char', charId: 1, slot: 0, itemType: 0 });
});

test('S11-18: Acknowledging an acquired item parks until next frame tick (EventMgr_KeyPressed @0x3d29c, EventMgr_closeEvtPopup @0x39780, EventMgr_tickEvent @0x3fa04)', () => {
  // EventMgr_KeyPressed @0x3d29c OK key branch:
  // 0x3d3f0 cmp r0, #0
  // 0x3d3f4 bne 0x3d470
  // 0x3d474 b 0x39780 (EventMgr_closeEvtPopup)
  assert.equal(u32(0x3d3f0), 0xe3500000, 'cmp r0, #0 @0x3d3f0');
  assert.equal(branchTarget(0x3d3f4), 0x3d470, 'bne 0x3d470 @0x3d3f4');
  assert.equal(branchTarget(0x3d474), 0x39780, 'b 0x39780 (EventMgr_closeEvtPopup) @0x3d474');

  // EventMgr_closeEvtPopup @0x39780: only writes -1 to popup fields and returns
  assert.equal(u32(0x39788), 0xe3e01000, 'mvn r1, #0 @0x39788');
  assert.equal(u32(0x397a0), 0xe12fff1e, 'bx lr @0x397a0 (no interpreter tick in closeEvtPopup)');

  // In shipped scene 00 SCR_M_00 function 2:
  // Instruction 16 is op31[0] (offset 54, acquire coin).
  // Instruction 17 is op69[2,1] (offset 56, register char 2).
  const mapsPath = path.join(ROOT, 'public', 'assets2', 'maps.json');
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsPath, 'utf8')));
  const scene0 = scenario.byScene.get(0);
  const map0 = { ...scene0, id: scene0.sceneId };
  const s = new RoP2GameSession({ maps: [map0], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  s.loadMap(0);
  s.funcQueue = [];
  s.wait = null;

  const ins = s.decodeFunction(map0, 2);
  assert.equal(ins[16].opcode, 31, 'instruction 16 is op31');
  assert.equal(ins[16].offset, 54, 'op31 at offset 54');
  assert.equal(ins[17].opcode, 69, 'instruction 17 is op69');
  assert.equal(ins[17].offset, 56, 'op69 at offset 56');

  // Queue function 2 starting at op31 (offset 54):
  s.funcQueue.push({ id: 2, pc: 16, instructions: ins });
  s.pump();
  assert.equal(s.wait, 'popup', 'waiting for popup acknowledgement');
  assert.equal(s.popup?.itemId, 0, 'coin popup open');
  assert.equal(s.funcQueue[0].pc, 17, 'next pc is 17 (op69 at offset 56)');

  // Acknowledging the popup MUST park the script until the next game frame:
  s.dismissPopup();
  assert.equal(s.popup, null, 'popup is closed');
  assert.equal(s.wait, 'yield', 'script is parked on yield, not synchronously pumped inside input callback');
  assert.equal(s.funcQueue[0].id, 2, 'function 2 is still head of queue');
  assert.equal(s.funcQueue[0].pc, 17, 'pc remains at 17; op69 must not execute before next frame tick');

  // Next frame tick executes op69 and enters the queued transition:
  s.tick(50);
  assert.equal(s.wait, 'screenFx', 'frame tick 1 advances past op69 into screenFx wait');
  assert.equal(s.funcQueue[0]?.id, 24, 'tick 1 queues function 24');
  assert.equal(s.funcQueue[0]?.pc, 3, 'tick 1 reaches pc 3');
  assert.equal(s.screenFx?.active, true, 'tick 1 screenFx is active');

  // Second frame: holds active screenFx animation without stalling or desyncing
  s.tick(50);
  assert.equal(s.wait, 'screenFx', 'tick 2 holds in screenFx wait');
  assert.equal(s.funcQueue[0]?.id, 24, 'function 24 remains active head');
  assert.equal(s.funcQueue[0]?.pc, 3, 'pc remains parked at 3 during screenFx');
  assert.equal(s.screenFx?.active, true, 'screenFx remains active during second frame');

  // Drive to a stable observable point: tick 3 completes screenFx (yield), tick 4 reaches delay
  s.tick(50);
  assert.equal(s.wait, 'yield', 'tick 3 completes screenFx animation and yields');
  assert.equal(s.screenFx?.active, false, 'screenFx is no longer active');

  s.tick(50);
  assert.equal(s.wait, 'delay', 'tick 4 advances to delay wait');
  assert.equal(s.funcQueue[0]?.id, 24, 'function 24 head');
  assert.equal(s.funcQueue[0]?.pc, 4, 'pc advances to 4');
});

test('leaf chrome: no title motion on any leaf, and the char list ignores LEFT/RIGHT', () => {
  for (const tab of [0, 1, 2, 3, 4, 5]) {
    const ops = describeRoP2MenuDraw({ open: true, tab, installed: tab, sel: 0 }, { inventory: [] }, content, { rosterIds: [0, 1] });
    assert.ok(!ops.draws.some((d) => d.kind === 'title-motion'), `leaf ${tab}: GameMenu_drawTitleIcon @0x47a9c has one caller, GameMenu_Render`);
  }
  assert.ok(describeRoP2MenuDraw({ open: true, overview: true, tab: 0 }, { inventory: [] }, content).draws.some((d) => d.kind === 'title-motion'), 'the root keeps it');
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => [0, 1, 2], getContent: () => content });
  m.open(1);
  m.move('right');
  assert.equal(m.snapshot().sel, 0, 'CharMenu_KeyPressed @0x2fc24: LEFT/RIGHT fall to keyUpDown — no arm');
  m.move('down');
  assert.equal(m.snapshot().sel, 1);
});

test('MenuFrame math mirrors: shiftCurSel3 sends every non-6/-4 key left; shiftRow wraps by the byte rules', () => {
  assert.equal(shiftCurSel3(0, 3, 0x31), 2, "'1' shifts LEFT (the fall-through @0x61288)");
  assert.equal(shiftCurSel3(2, 3, -4), 0);
  const e = { sel: 3, total: 12, cols: 6 };
  shiftRow(e, -3);
  assert.equal(e.sel, 9, 'up from row 0 wraps to the last row (@0x61628 mla)');
  shiftRow(e, -4);
  assert.equal(e.sel, 3, 'down from the last row wraps up');
  const one = { sel: 1, total: 4, cols: 4 };
  shiftRow(one, -4);
  assert.equal(one.sel, 1, 'one row: inert');
});

/* ============================================================ QuickMenu === */
// tools/rop-audit/rop2-quickmenu-cpu.py runs QuickMenu_OnMsgOpen(1) @0x7090c,
// QuickMenu_KeyPressed @0x70a84, MainFrame_setTouchPoint @0x5be18 and one
// MainFrame_Process + QuickMenu_Render @0x70bfc per frame on the real words;
// the port must match the element state after EVERY event and the draw-leaf
// list of EVERY frame.
import {
  createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuKey, rop2QuickMenuTap, rop2QuickMenuFrame,
} from '../src/ui/rop2/quickmenu.js';

test('QuickMenu: state + every draw leaf replay the native vectors', () => {
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'quickmenu-vectors.json'), 'utf8'));
  assert.equal(V.format, 'rop2-quickmenu-native-vectors-v1');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
  const row = (a) => Object.fromEntries(V.fields.map((k, i) => [k, a[i]]));
  const snap = (st, left) => {
    const bag = st.bag.slice(); while (bag.length && bag[bag.length - 1] === -1) bag.pop();
    return {
      element: left ? 'left' : 'quick', q: st.q, qh: st.qh, menu: [st.menu.sel, st.menu.total], loop: st.loop, bag,
      cursor: [st.cursor.type, st.cursor.mot, st.cursor.itemType, st.cursor.slot, st.cursor.shown], useData: st.useData,
      notify: st.notifyItem ?? -1, cnt: st.cntGetItem, mixed: st.mixedItem, frameWord: st.frame, pop: st.pop, mergeIdx: st.mergeIdx, touch: st.touch,
    };
  };
  const expect = (r) => ({ ...Object.fromEntries(Object.keys(snap(createRoP2QuickMenu(), false)).map((k) => [k, r[k]])), element: r.element === 'quick' ? 'quick' : 'left', menu: r.menu.slice(0, 2) });
  let steps = 0; let frames = 0;
  for (const [ci, c] of V.cases.entries()) {
    const st = createRoP2QuickMenu();
    const s0 = row(c.steps[0]);
    st.q[1] = c.preQ1; st.pop = s0.pop.slice(); st.mergeIdx = s0.mergeIdx.slice();
    const bag = c.bag.slice(0, 12); while (bag.length < 12) bag.push(-1);
    const cursor = { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 };
    if (c.armed !== null) Object.assign(cursor, { type: 1, itemType: bag[c.armed], slot: c.armed });
    let left = !openRoP2QuickMenu(st, { bag, roster: c.roster, cursor, useData: [-1, -1, c.hero], hero: c.hero, content });
    assert.deepEqual(snap(st, left), expect(s0), `case ${ci} open`);
    c.events.forEach((ev, i) => {
      let out = {};
      if (ev[0] === 'key') out = rop2QuickMenuKey(st, ev[1]);
      else if (ev[0] === 'tap') rop2QuickMenuTap(st, ev[1], ev[2]);
      else out = rop2QuickMenuFrame(st);
      if (out.left) left = true;
      const r = row(c.steps[i + 1]);
      assert.deepEqual(snap(st, left), expect(r), `case ${ci} event ${i} ${JSON.stringify(ev)}`);
      if (ev[0] === 'frame') { assert.deepEqual(out.draws ?? [], r.draws, `case ${ci} event ${i} draws`); frames += 1; }
      steps += 1;
    });
  }
  assert.ok(steps > 2500 && frames > 1000, `coverage ${steps} steps / ${frames} frames`);
});

test('QuickMenu: guest words behind the port quirks', () => {
  assert.equal(u32(0x6e438), 0x4280000b, 'getItemIdx @0x6e438 addmi r0,r0,#0xb: a negative slot wraps by 11');
  assert.equal(u32(0x6f8cc), 0xe3500034, 'PassKey @0x6f8cc cmp r0,#0x34: only 4 steps the item back');
  assert.equal(u32(0x6ed68), 0xe19230d3, 'checkTouchPoint @0x6ed68 ldrsb [_bag + [1]]: byte-indexed halfword bag');
  assert.equal(u32(0x709c8), 0xe58dc000, 'OnMsgOpen @0x709c8 str ip(=1),[sp]: command sel starts at 1');
  assert.equal(u32(0x708e8), 0xe3a02001, 'MainKey OK @0x708e8: [7]=1 — the Render runs the command');
  assert.equal(u32(0x6eac0), 0xe5c21000, 'checkTouchPoint @0x6eac0 strb _iQuickLoopCnt = k-5');
  // The bag-row zone loop checks k=1..9 (all nine drawn cells are zones).
  assert.equal(u32(0x6ea50), 0xe3a05001, 'mov r5,#1: the cell counter starts at 1');
  assert.equal(u32(0x6ea28), 0xe1d324ba, 'ldrh CY [_lcdG,#0x4a]');
  assert.equal(u32(0x6ea2c), 0xe1d374b8, 'ldrh CX [_lcdG,#0x48]');
  assert.equal(u32(0x6ea34), 0xe2423008, 'sub y,CY,#8');
  assert.equal(u32(0x6ea38), 0xe247705e, 'sub x,CX,#0x5e — k=9 is [194,214]x[192,212] at 240x400');
  assert.equal(u32(0x6ea5c), 0xe3a0a014, 'mov zone,#0x14: 20x20 cells');
  assert.equal(u32(0x6ea6c), 0xe2877015, 'add x,#0x15: 21 px per cell');
  assert.equal(branchTarget(0x6ea9c), 0x5ba4c, 'bl MainFrame_isPointInZone (inclusive bounds)');
  assert.equal(u32(0x6eaa4), 0xe1a03c05, 'lsl r3,r5,#0x18 ahead of the bound test');
  assert.equal(u32(0x6eac4), 0xe3530302, 'cmp r3,#0x8000000: taken through k=8, fails only at k=9');
  assert.equal(u32(0x6eac8), 0xdaffffe7, 'ble back to the add — k=9 is still checked');
  assert.equal(branchTarget(0x6eac8), 0x6ea6c, 'the ble lands on the x-advance');
});

test('S11-19: Original quick-inventory negative wrap skips slot 11 (QuickMenu_getItemIdx @0x6e3f4, QuickMenu_drawInven @0x6f40c)', () => {
  // QuickMenu_getItemIdx @0x6e3f4:
  // 0x6e438 addmi r0, r0, #0xb (negative wrap adds 11)
  // 0x6e448 subgt r0, r0, #0xc (positive wrap subtracts 12)
  assert.equal(u32(0x6e438), 0x4280000b, 'addmi r0, r0, #0xb @0x6e438');
  assert.equal(u32(0x6e448), 0xc240000c, 'subgt r0, r0, #0xc @0x6e448');

  // Verify behavior: with selection 0, offsets -4..4 produce [7, 8, 9, 10, 0, 1, 2, 3, 4]
  const bag12 = [100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111];
  const st = createRoP2QuickMenu();
  openRoP2QuickMenu(st, {
    bag: bag12, roster: [], cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 },
    useData: [-1, -1, 0], hero: 0, content,
  }, 1);
  const out = rop2QuickMenuFrame(st);
  const drawnIcons = out.draws.filter((d) => d[0] === 'icon2').map((d) => d[3]);
  // 9 drawn icons correspond to slots: [7, 8, 9, 10, 0, 1, 2, 3, 4]
  // With bag [100..111], this yields items [107, 108, 109, 110, 100, 101, 102, 103, 104]
  assert.deepEqual(drawnIcons, [107, 108, 109, 110, 100, 101, 102, 103, 104],
    'slots 7,8,9,10 drawn on left (slot 11 skipped due to negative wrap adding 11)');
});

test('QuickMenu: every bag-row cell incl. the 9th is a live touch zone', () => {
  const bag12 = [1, 2, 102, 84, 5, 6, 7, 8, 9, 10, 11, 12];
  const open12 = () => {
    const st = createRoP2QuickMenu();
    const ok = openRoP2QuickMenu(st, {
      bag: bag12, roster: [], cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 },
      useData: [-1, -1, 0], hero: 0, content,
    });
    assert.equal(ok, true);
    assert.equal(st.q[5], 1, 'mode-1 open lands in the bag state');
    return st;
  };
  for (let k = 1; k <= 9; k += 1) {
    const st = open12();
    rop2QuickMenuFrame(st);
    assert.equal(rop2QuickMenuTap(st, 26 + 21 * (k - 1) + 10, 202), true, `cell ${k} parks`);
    const out = rop2QuickMenuFrame(st);
    if (k === 5) assert.equal(out.left, true, 'the centre cell posts OK and closes');
    else assert.equal(st.loop, k - 5, `cell ${k} parks _iQuickLoopCnt = ${k - 5}`);
  }
  const ctrl = open12(); // the control tap inside zone 8 ([168,188]x[192,212])
  rop2QuickMenuFrame(ctrl);
  rop2QuickMenuTap(ctrl, 173, 202);
  rop2QuickMenuFrame(ctrl);
  assert.equal(ctrl.loop, 3);
  // The record's probe: (204,202) is cell 9's centre — loop 4, then four
  // right-scroll steps scroll the cursor 0 → 4.
  const st = open12();
  rop2QuickMenuFrame(st);
  rop2QuickMenuTap(st, 204, 202);
  rop2QuickMenuFrame(st);
  assert.equal(st.loop, 4);
  for (let want = 3; want >= 0; want -= 1) {
    rop2QuickMenuFrame(st);
    assert.equal(st.loop, want);
  }
  assert.equal(st.q[1], 4);
});

/* ============================================== HUD-02 (refuted) ======= */
// HUD-02 claimed the QuickMenu repaint wrongly erases frozen chapter-timer
// digits. Re-derivation refutes it: Map_drawMap's normal path opens with a
// FULL-LCD black DM_FillRectRGB (@0x5f15c-0x5f188) BEFORE the map blit, the
// timer cells live inside the wiped top bar (showY 50, y = showY-0x13), and
// nothing redraws them under the QuickMenu (drawTimer's only callers are
// GameFrame_Render @0x45880 and the minigame play tail @0x687a8). The
// original QuickMenu frame shows plain black bars with NO digits — the
// port's clear + skipped timer already matches, so there is no re-blit to
// add. This test pins that resolved behaviour (H-001's gate owns the bars).

test('HUD-02 refuted: the QuickMenu map repaint wipes the full LCD, so no frozen digits persist', () => {
  assert.equal(u32(0x5f0cc), 0x0a000022, 'beq to the fill path while the map shows');
  assert.equal(branchTarget(0x5f0cc), 0x5f15c);
  assert.equal(u32(0x5f160), 0xe1a0200c, 'y = the flag byte (0)');
  assert.equal(u32(0x5f16c), 0xe1a0100c, 'x = 0');
  assert.equal(u32(0x5f174), 0xe1de34fc, 'w = _lcdG lcdW [+0x4c]');
  assert.equal(u32(0x5f17c), 0xe1dee4fe, 'h = _lcdG lcdH [+0x4e]');
  assert.equal(u32(0x5f180), 0xe58dc004, 'colour = 0 (black)');
  assert.equal(branchTarget(0x5f188), 0x36abc, 'DM_FillRectRGB: the whole LCD goes black first');
  assert.equal(branchTarget(0x5f150), 0x5f190, '... then the map-blit path');
  assert.equal(branchTarget(0x5f1e0), 0x5ec18, 'Map_drawMapImg (clipped to the map window)');
  assert.equal(u32(0x5c34c), 0xe3a0c032, 'mov ip,#50');
  assert.equal(u32(0x5c35c), 0xe1c3c0b2, 'showY = 50');
  assert.equal(u32(0x4523c), 0xe2488013, 'timer y = showY - 0x13: rows 31..43 inside the wiped top bar');
  assert.equal(branchTarget(0x70c50), 0x5f0a8, 'QuickMenu_Render runs the fill+blit and no drawTimer');
  assert.equal(branchTarget(0x45880), 0x45108, 'room frames redraw the digits via GameFrame_Render ...');
  assert.equal(branchTarget(0x687a8), 0x45108, '... and the minigame play tail reaches them - the two non-QM owners');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /if\s*\(!rop2Qm\.open\)\s*paintRoP2RoomTimerHud\(\)/,
    'the port omits the timer repaint under the QuickMenu: black bars, like the original');
});

/* ============================================================== MiniMap === */
// tools/rop-audit/rop2-minimap-cpu.py: MiniMap_OnMsgOpen(1) + MiniMap_Render
// on the real words for _iMiniMapIdx 0..39 — the floor buttons, the title,
// the highlight rect and the SPR_MAP_%d action (_iMiniMapMot) must match.
test('MiniMap: floor, buttons, title, highlight and _iMiniMapMot replay the native vectors', () => {
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'minimap-vectors.json'), 'utf8'));
  const hex = (c) => Number.parseInt(String(c).slice(1), 16);
  for (const c of V.cases) {
    const titles = new Map([[c.titleIdx, { name: `R:${c.titleIdx}` }]]);
    const content = { roomTitleByMap: titles, textBanks: {} };
    const draws = describeRoP2MenuDraw({ open: true, tab: 3, sel: 0 }, { inventory: [], mapId: 0 }, content,
      { miniMapIdx: c.miniMapIdx, titleMapIdx: c.titleIdx, mapSprite: c.loadedFloor !== null }).draws;
    const nat = c.draws;
    const natRects = nat.filter((d) => d[0] === 'rrect').map((d) => [d[1], d[2], d[3], d[4], d[7]]);
    const rects = draws.filter((d) => d.kind === 'round-rect' && d.x === 10).map((d) => [d.x, d.y, d.w, d.h, hex(d.rgb)]);
    assert.deepEqual(rects, natRects, `idx ${c.miniMapIdx} floor buttons`);
    const natTitle = nat.find((d) => d[0] === 'text' && d[1] === 120);
    const title = draws.find((d) => d.kind === 'text' && d.x === 120 && d.y === 145);
    assert.deepEqual([title?.text, title?.y], [natTitle[3], natTitle[2]], `idx ${c.miniMapIdx} title`);
    const natHl = nat.find((d) => d[0] === 'frect');
    const hl = draws.find((d) => d.kind === 'rect' && d.rgb === '#7d846a');
    assert.deepEqual(hl ? [hl.x, hl.y, hl.w, hl.h] : null, natHl ? natHl.slice(1, 5) : null, `idx ${c.miniMapIdx} highlight`);
    const natSpr = nat.find((d) => d[0] === 'sprite');
    const spr = draws.find((d) => d.kind === 'sprite-anchor' && String(d.sprite).startsWith('MAP_'));
    assert.deepEqual(spr ? [spr.sprite, spr.action, spr.x, spr.y, spr.anchor] : null,
      natSpr ? [`MAP_${c.loadedFloor}`, c.mot, natSpr[4], natSpr[5], natSpr[6]] : null, `idx ${c.miniMapIdx} sprite`);
    if (natSpr) assert.equal(natSpr[1], c.mot, 'SP_drawSprite action = _iMiniMapMot');
  }
});

/* ========================================================= item cursor === */
// Cursor_drawCursor @0x31130: cursor type byte 1 → ItemData_DrawItemIcon
// @0x56794 (i/IMG_I child = [cursor+0x16], anchor 0x12) at the cursor
// point; the hover flag adds _sprCursor[0] action 8 on top (@0x3105c).
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { rop2MapViewRect, cursorInitRoP2, ROP2_EDGE_NONE } from '../src/game/rop2/cursor2.js';

test('world cursor type 1 draws the armed item icon (IMG_I child = type, anchor 0x12)', async () => {
  const ASSETS = path.join(ROOT, 'public', 'assets2');
  const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: () => {},
    drawImage: (img, ...args) => ops.push(['drawImage', img?.__id ?? 'img', ...args]),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const renderer = { ctx, loadImage: async (src) => { const d = dims.get(src) ?? { width: 0, height: 0 }; return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) }; } };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(99);
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue(); else if (s.wait === 'popup') s.dismissPopup(); else if (s.wait === 'select') s.respondSelect(0); else s.tick(50);
  }
  boot.setRoomCursorGate(() => true);
  const c = cursorInitRoP2(rop2MapViewRect(320, 220));
  boot.setRoomCursor({ sceneId: 99, x: c.x, y: c.y, verb: 'init' });
  s.game.cursorType = 1;
  s.game.useData = [5, 0];
  ops.length = 0;
  const r = await boot.renderRoom();
  assert.equal(r.cursor.bank, 'item');
  const iconSrc = manifestJson.images.find((i) => i.id === manifestJson.records.find((rec) => rec.name === 'i/IMG_I').imageIds[5]).src;
  const d = dims.get(iconSrc);
  const drawn = ops.find((o) => o[1] === iconSrc);
  assert.ok(drawn, 'IMG_I child 5 blitted');
  assert.deepEqual([drawn[2], drawn[3]], [Math.round(r.cursor.x - (d.width >> 1)), Math.round(r.cursor.y - (d.height >> 1))], 'anchor 0x12 on the cursor point');
  s.game.cursorType = 0;
  const r2 = await boot.renderRoom();
  assert.equal(r2.cursor.bank, 0, 'type 0 is the examine sprite again');
});

test('S11-07: Using an item on a room object processes OK on frame 1 without sprite wait (Cursor_setItemCursor @0x30280, Cursor_drawCursor @0x30eb8)', async () => {
  // Cursor_setItemCursor @0x30280:
  // 0x30298 movne r2, #1
  // 0x302a4 strbne r2, [r3, #0x12] (sets live type 1 when arming item)
  assert.equal(u32(0x30298), 0x13a02001, 'movne r2, #1 @0x30298');
  assert.equal(u32(0x302a4), 0x15c32012, 'strbne r2, [r3, #0x12] @0x302a4');

  // Cursor_drawCursor @0x30eb8:
  // 0x30f74 cmp r0, #1 -> beq 0x31130
  // 0x31148 cmp r2, #1 -> beq 0x31170 (bl Cursor_doingOkKey @0x30dd4 on frame 1)
  assert.equal(u32(0x30f74), 0xe3500001, 'cmp r0, #1 @0x30f74');
  assert.equal(branchTarget(0x30f84), 0x31130, 'beq 0x31130 @0x30f84');
  assert.equal(u32(0x31148), 0xe3520001, 'cmp r2, #1 @0x31148');
  assert.equal(branchTarget(0x3114c), 0x31170, 'beq 0x31170 @0x3114c');

  const ASSETS = path.join(ROOT, 'public', 'assets2');
  const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: () => {}, drawImage: () => {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData: () => {},
  };
  const renderer = { ctx, loadImage: async () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) }) };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(99);
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue(); else if (s.wait === 'popup') s.dismissPopup(); else if (s.wait === 'select') s.respondSelect(0); else s.tick(50);
  }
  boot.setRoomCursorGate(() => true);
  const c = cursorInitRoP2(rop2MapViewRect(320, 220));
  boot.setRoomCursor({ sceneId: 99, x: c.x, y: c.y, verb: 'init' });

  // Arm item in session:
  s.game.cursorType = 1;
  s.game.useData = [0, 0];

  // Visual type must synchronize to 1:
  assert.equal(boot.roomCursorVisual().type, 1, 'cursor visual type synchronizes to 1 when item armed');

  // Press OK on room object:
  boot.setRoomCursor({ sceneId: 99, x: c.x, y: c.y, verb: 'press' });

  // Advance 1 room frame:
  boot.advanceRoomTick();

  // takeRoomCursorOkDone must be true on frame 1:
  assert.equal(boot.takeRoomCursorOkDone(), true,
    'Cursor_doingOkKey must complete on frame 1 for armed item without waiting 4 sprite frames');

  // Verify foot cursor backup preserves armed type:
  // Move over open door (edgeDir 1 simulates edge/door foot cursor):
  boot.setRoomCursor({
    sceneId: 99, x: c.x, y: c.y, verb: 'refresh',
    refreshed: { edgeDir: 1, hover: { kind: 'door', index: 0 } },
    doors: [{ state: 1 }],
  });
  assert.equal(boot.roomCursorVisual().type, 2, 'over door/edge switches to foot cursor');
  // Move back away from door/edge:
  boot.setRoomCursor({
    sceneId: 99, x: c.x, y: c.y, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: null },
    doors: [{ state: 1 }],
  });
  assert.equal(boot.roomCursorVisual().type, 1, 'moving away restores armed item cursor type 1');
});

test('S11-07 equip-while-foot: arming an item while cursor is already a foot forces type 1 (Cursor_setItemCursor @0x30280 unconditionally sets [+0x12]:=1)', async () => {
  // Cursor_setItemCursor @0x30280:
  // 0x30298 movne r2, #1       — r2 = 1
  // 0x302a4 strbne r2, [r3, #0x12] — type := 1, unconditionally over any prior type
  // savedType (+0x19) is NOT written during arm: a foot (type 2) is overridden to type 1
  // with savedType preserved as-is.
  assert.equal(u32(0x30298), 0x13a02001, 'movne r2, #1 @0x30298');
  assert.equal(u32(0x302a4), 0x15c32012, 'strbne r2, [r3, #0x12] @0x302a4');

  const ASSETS = path.join(ROOT, 'public', 'assets2');
  const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: () => {}, drawImage: () => {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData: () => {},
  };
  const renderer = { ctx, loadImage: async () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) }) };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(99);
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue(); else if (s.wait === 'popup') s.dismissPopup(); else if (s.wait === 'select') s.respondSelect(0); else s.tick(50);
  }
  boot.setRoomCursorGate(() => true);
  const c = cursorInitRoP2(rop2MapViewRect(320, 220));
  boot.setRoomCursor({ sceneId: 99, x: c.x, y: c.y, verb: 'init' });

  // Step 1: move cursor to door to set foot (type 2):
  boot.setRoomCursor({
    sceneId: 99, x: c.x, y: c.y, verb: 'refresh',
    refreshed: { edgeDir: 1, hover: { kind: 'door', index: 0 } },
    doors: [{ state: 1 }],
  });
  assert.equal(boot.roomCursorVisual().type, 2, 'cursor is foot (type 2) over open door');
  assert.equal(boot.roomCursorVisual().savedType, 0, 'savedType starts at 0');

  // Step 2: arm item WHILE cursor is still a foot:
  s.game.cursorType = 1;
  s.game.useData = [132, 0];

  // The arm transition must force type 1 even over a foot (type 2).
  // Native: type2/saved0 → arm → type1/saved0 (not type2/saved1).
  const vis = boot.roomCursorVisual();
  assert.equal(vis.type, 1,
    'Cursor_setItemCursor unconditionally sets type=1 even over foot: type2→type1');
  assert.equal(vis.savedType, 0,
    'savedType is NOT written during arm: stays 0');

  // Step 3: a subsequent door refresh does NOT set type 2 because savedType=0
  // (cursorChangeFoot @0x30108 checks savedType != CURSOR_NONE(100) → already
  // has a saved type → skips foot change). Type stays armed at 1.
  boot.setRoomCursor({
    sceneId: 99, x: c.x, y: c.y, verb: 'refresh',
    refreshed: { edgeDir: 1, hover: { kind: 'door', index: 0 } },
    doors: [{ state: 1 }],
  });
  assert.equal(boot.roomCursorVisual().type, 1,
    'door refresh cannot re-enter foot while savedType is occupied (cursorChangeFoot @0x30108 guard)');

  // Step 4: move away from door edge (clears save for type 1 → savedType=CURSOR_NONE)
  boot.setRoomCursor({
    sceneId: 99, x: c.x, y: c.y, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: null },
    doors: [{ state: 1 }],
  });
  assert.equal(boot.roomCursorVisual().type, 1,
    'armed type 1 is preserved after moving away from door');

  // Step 5: disarm
  s.game.cursorType = 0;
  s.game.useData = [-1, -1, -1];
  const disVis = boot.roomCursorVisual();
  assert.equal(disVis.type, 0, 'disarm clears type 1 → type 0');
});

test('S11-07 re-arm-while-foot: arm paths already write type=1 and preserve savedType (Cursor_setItemCursor @0x30280)', async () => {
  const ASSETS = path.join(ROOT, 'public', 'assets2');
  const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: () => {}, drawImage: () => {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData: () => {},
  };
  const renderer = { ctx, loadImage: async () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) }) };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(99);
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue(); else if (s.wait === 'popup') s.dismissPopup(); else if (s.wait === 'select') s.respondSelect(0); else s.tick(50);
  }
  boot.setRoomCursorGate(() => true);
  const c = cursorInitRoP2(rop2MapViewRect(320, 220));
  boot.setRoomCursor({ sceneId: 99, x: c.x, y: c.y, verb: 'init' });

  // 1. Give 2 usable items and equip item A (slot 0):
  s.game.itemSlots = [5, 7];
  s.selectUseSlot(0);
  assert.equal(boot.roomCursorVisual().type, 1, 'armed item A: vis type 1');

  // 2. Door refresh swaps to foot (type 2, savedType 1):
  boot.setRoomCursor({
    sceneId: 99, x: c.x, y: c.y, verb: 'refresh',
    refreshed: { edgeDir: 1, hover: { kind: 'door', index: 0 } },
    doors: [{ state: 1 }],
  });
  assert.equal(boot.roomCursorVisual().type, 2, 'cursor is foot (type 2) over door');
  assert.equal(boot.roomCursorVisual().savedType, 1, 'savedType is 1 (prior armed type)');

  // 3. Re-arm item B (slot 1) while already armed and cursor is foot:
  // Native: ItemPop_setUseItemMode @0x588a8 calls Cursor_setItemCursor on every Use confirm.
  // Cursor_setItemCursor @0x30280 unconditionally writes type=1 at +0x12 without touching savedType (+0x19).
  s.selectUseSlot(1);
  const rearmedVis = boot.roomCursorVisual();
  assert.equal(rearmedVis.type, 1, 're-arm forces type 1 even when already armed over foot');
  assert.equal(rearmedVis.savedType, 1, 'savedType is preserved (stays 1)');

  // 4. Stationary door refresh keeps type 1 because savedType == 1 != 100 blocks foot re-entry:
  boot.setRoomCursor({
    sceneId: 99, x: c.x, y: c.y, verb: 'refresh',
    refreshed: { edgeDir: 1, hover: { kind: 'door', index: 0 } },
    doors: [{ state: 1 }],
  });
  const stationaryVis = boot.roomCursorVisual();
  assert.equal(stationaryVis.type, 1, 'stationary door refresh keeps type 1 (savedType != 100 blocks foot)');
  assert.equal(stationaryVis.savedType, 1, 'savedType remains 1');
});

/* ======================================================= KeywordDscMenu === */
// KeywordDscMenu_KeyPressed @0x5af10 in the in-game notebook: OK/CLR tail
// KeywordMenu_OnMsgOpen(0) @0x5b004 (back to the list), LEFT/RIGHT are
// DscLeftRight @0x58fc4 (keyLeftRight over the LIST element → selectKeyword:
// the next entry, page 0, read mark), UP/DOWN MenuFrame_keyPageText @0x61dd4
// (wrap both ways), '0' the ic/IMG_CU_%02d illustration (@0x5afa8).
test('KeywordDsc in-game: OK returns to the list, L/R step ENTRIES, U/D wrap pages, 0 shows the illustration', () => {
  assert.equal(u32(0x5b004), 0xeaffff97, 'OK/CLR → b KeywordMenu_OnMsgOpen @0x5b004');
  assert.equal(u32(0x58fe0), 0xeb0020c3, 'DscLeftRight @0x58fe0 bl MenuFrame_keyLeftRight(_keyWordMenu)');
  assert.equal(u32(0x61e10), 0xd1d321b4, 'keyPageText UP @0x61e10 ldrhle [0x14]: page 0 wraps to the last page');
  assert.equal(u32(0x5afac), 0xe3550030, "'0' @0x5afac cmp r5,#0x30 → loadKeywordImg");
  const withImg = content.keywords.filter((k) => Number.isInteger(k.imgIdx) && k.imgIdx >= 0);
  const cat = withImg[0].category;
  const ids = content.keywords.filter((k) => k.category === cat).map((k) => k.id);
  // In-game order is [sw1 desc][sw2 desc][sw3 desc] (getCountEnableKeywordType
  // @0x41f8c: three getKeywordType @0x41ed4 passes, each scanning 164..0), so
  // the uniform-sw-2 host below lists the category descending, not ascending.
  const nativeIds = [...ids].sort((a, b) => b - a);
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }), getRoster: () => [0], getContent: () => content,
    isKeywordEnabled: () => true, getKeywordSwitch: () => 2,
  });
  m.open(2);
  m.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  assert.equal(cat, 0, 'the first illustrated keyword sits in category 0 (the list the in-game open focuses)');
  const start = nativeIds.indexOf(withImg[0].id);
  for (let i = 0; i < start; i += 1) m.move('right');
  const opened = m.key('OK');
  assert.equal(opened.intent?.type, 'open-keyword-dsc');
  assert.equal(m.snapshot().dscIdx, withImg[0].id);
  const step = m.key('right');
  assert.equal(m.snapshot().dscIdx, nativeIds[(start + 1) % nativeIds.length], 'RIGHT is the next ENTRY');
  assert.deepEqual(step.intent, { type: 'open-keyword-dsc', kwId: nativeIds[(start + 1) % nativeIds.length], cat }, 'selectKeyword re-reads (read mark)');
  m.key('left');
  const pages = m.snapshot().dscSel;
  m.key('up');
  assert.ok(m.snapshot().dscSel >= pages, 'UP from page 0 wraps to the last page');
  const img = m.key('0');
  assert.deepEqual(img.intent, { type: 'kw-img', img: withImg[0].imgIdx });
  assert.equal(m.key('right').verdict, 'consume', 'every other key is eaten while it stands');
  m.key('CLR');
  assert.equal(m.snapshot().kwImg, null, 'CLR releases the illustration only');
  assert.equal(m.snapshot().sub, 'keyword-dsc');
  m.key('OK');
  assert.equal(m.snapshot().sub, null, 'OK → KeywordMenu_OnMsgOpen: back to the list');
});

/* ====================================================== CharInfo/CharDsc === */
// CharInfoMenu_Init @0x2f4e4 lists GameData_getCountEnableProfile @0x40354
// (switch != 0 only); OK @0x2fbb8 tails CharDscMenu_OnMsgOpen(sel) — the
// profile detail; there OK/CLR → CharInfoMenu_OnMsgOpen(0) (cursor kept),
// L/R step the grid entry (DscLeftRight @0x2e8d8 → selectInfo read mark).
test('CharInfo in-game: enabled-only profiles, OK opens CharDsc, entries step, OK/CLR return with the cursor', () => {
  assert.equal(u32(0x403a0), 0xc7961008, 'getCountEnableProfile @0x403a0 ldrgt: only switch > 0 enters _enAbledProfileIdx');
  assert.equal(u32(0x2fbb8), 0xeafffb28, 'CharInfo OK → b CharDscMenu_OnMsgOpen @0x2fbb8');
  assert.equal(u32(0x2f648), 0xeaffffbb, 'CharDsc OK/CLR → b CharInfoMenu_OnMsgOpen @0x2f648');
  const charId = content.profiles[0].char;
  const all = content.profiles.filter((p) => p.char === charId).map((p) => p.id);
  const on = new Set([all[1], all[3], all[4]]);
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }), getRoster: () => [charId], getContent: () => content,
    getProfileSwitch: (id) => (on.has(id) ? 2 : 0),
  });
  m.open(1);
  m.syncExternal({ inGame: true });
  m.key('OK'); // char list → CharInfo
  assert.equal(m.snapshot().sub, 'char-info');
  const opened = m.key('OK');
  assert.deepEqual(opened.intent, { type: 'open-char-dsc', profileId: all[1], charId }, 'sel 0 is the first ENABLED profile');
  const step = m.key('right');
  assert.deepEqual(step.intent, { type: 'open-char-dsc', profileId: all[3], charId });
  m.key('right'); m.key('right');
  assert.equal(m.snapshot().dscIdx, all[1], 'wraps over the 3 enabled entries');
  m.key('right');
  m.key('OK');
  assert.deepEqual([m.snapshot().sub, m.snapshot().subSel], ['char-info', 1], 'back to the grid with the stepped cursor');
  m.key('OK');
  m.key('CLR');
  assert.equal(m.snapshot().sub, 'char-info', 'CLR is the same return');
  const plan = describeRoP2MenuDraw(m.snapshot(), { inventory: [] }, content, { profileEnabled: (id) => on.has(id), profileSwitch: () => 2 });
  assert.equal(plan.draws.filter((d) => d.kind === 'ci-cell').length, 3, 'the grid draws 3 enabled cells');
});

/* ======================================================= dsc backgrounds === */
import { rop2DscFurniture } from '../src/render/rop2/menu.js';

test('dsc furniture: KeywordDsc/EndDsc and CharDsc backgrounds replay the native vectors (arrows by list total, dot rows)', () => {
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'dsc-vectors.json'), 'utf8'));
  const bank = { _cGMImage: 'GMEM', _cCMImage: 'CMENU' };
  for (const c of V.cases) {
    const ops = rop2DscFurniture(c.kind, c.total);
    const mine = [];
    for (const d of ops) {
      if (d.kind === 'popup-frame') mine.push(['popup', d.x, d.y, d.w, d.h, d.mode, d.alphaPct]);
      else if (d.kind === 'rect') mine.push(['frect', d.x, d.y, d.w, d.h, Number.parseInt(d.rgb.slice(1), 16)]);
      else if (d.kind !== 'dsc-arrow' || d.visible) mine.push(['img', d.bank, d.child, d.x, d.y, d.anchor]);
    }
    const nat = c.draws.map((d) => (d[0] === 'img' ? ['img', bank[d[1]], d[2], d[3], d[4], d[5]] : d));
    assert.deepEqual(mine, nat, `${c.kind} total ${c.total}`);
  }
});

/* ================================================= hub keyword illustration === */
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { setSwitchKeyword } from '../src/game/state.js';

test("hub KeywordDsc: '0' shows the illustration only for an illustrated, switched entry; '0'/CLR release it", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
  const c = loadRoP2Content(raw);
  const g2 = { itemSlots: [], collSwitch: 0, keywordBytes: new Uint8Array(64), profileSwitchBytes: new Uint8Array(64) };
  const cat0 = c.keywords.filter((k) => k.category === 0).map((k) => k.id);
  const target = c.keywords.find((k) => k.category === 0 && k.imgIdx >= 0);
  setSwitchKeyword(g2, target.id, 2);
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
  assert.equal(hub.handleKey('0'), 'kw-img:open');
  assert.deepEqual(asked, [target.imgIdx], 'GM_LoadImage ic/IMG_CU_%02d of the entry');
  assert.equal(hub.handleKey('right'), 'none', 'eaten while shown');
  assert.equal(hub.handleKey('CLR'), 'kw-img:close', 'CLR releases only the image');
  assert.equal(hub.handleKey('0'), 'kw-img:open');
  assert.equal(hub.handleKey('0'), 'kw-img:close');
  hub.handleKey('right'); // next entry: without an illustration or switch, '0' is inert
  const next = c.keywordById.get(cat0[(cat0.indexOf(target.id) + 1) % cat0.length]);
  if (!(next.imgIdx >= 0)) assert.equal(hub.handleKey('0'), 'none');
});

test('VMCOND-1/PC-4: a one-item disassembly preserves the diverted actor, so shipped scene-2 C8 queues F29 (not F28)', (t) => {
  const mapsPath = path.join(ROOT, 'public', 'assets2', 'maps.json');
  if (!fs.existsSync(mapsPath)) return t.skip('RoP2 maps.json not staged');
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsPath, 'utf8')));
  const scene2 = scenario.byScene.get(2);
  const map2 = { ...scene2, id: scene2.sceneId };
  const c8 = scene2.conditions.chunks.find((c) => c.id === 8);
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  // Reachable shape: op22[2] passes actor 2 (SCR_M_00 F2), the player equips
  // the sole item 10, diverts the actor via CharSelMenu, then disassembles
  // (DI_4 row 0: 10 -> 11, the scene-2 hub-door key).
  const op22 = { opcode: 22, operands: Uint8Array.from([2]), offset: 0 };
  s.execute({ id: 0, pc: 0, instructions: [op22] }, op22);
  s.game.itemSlots = [10];
  s.selectUseSlot(0);
  s.charMenuSelect(2);
  assert.equal(s.game.useDataChar, 2, 'CharSelMenu OK diverts the actor (GameData_setUseChar @0x400c0)');
  s.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.deepEqual(s.game.itemSlots, [11], 'sole slot disassembled into the hub key');
  assert.equal(s.game.useDataChar, 2,
    'post-count == 1: GameData_changeUseItem @0x4202c skips the actor store (beq @0x42058) — the port used to re-home to the hero');
  assert.equal(s.game.useData[0], 11, 'the type store @0x42054 still runs');
  assert.equal(s.game.cursorType, 1, 'the cursor still arms');
  assert.equal(s.evaluateCondition({ kind: 'cond', code: 6, operands: Uint8Array.from([2]), offset: 0 }, 8), true,
    'cond6(2) reads the preserved actor (@0x3f360 compares _useData+3)');
  s.evaluateAndQueue(map2, c8, 8);
  assert.deepEqual(s.funcQueue.map((f) => f.id), [29],
    'C8 branch 0 (cond11(11) + cond6(2)) queues F29; the re-homed actor fell through to branch 1 (F28)');
});

test('QuickMenu and notebook image highlights use native RGB565 compositor (QuickMenu_drawInven 0x6f40c, Item_DrawItemIcon2 0x57990, GM_DrawImageBlendingClip565 0x4ff78)', () => {
  // DM_change255Alpha 0x34b04 truncates pct*255/100 to u8: 90 -> 229, 50 -> 127
  // GM_DrawImageBlendingClip565 0x4ff78 quantizes alpha to a5=alpha>>3 and a6=(alpha&248)>>2
  // Over RGB565 0x7bed (123, 125, 107), item 1 pixel (5,1) produces RGB (181, 178, 181) at 90%, and RGB (148, 150, 140) at 50%
  const sc = makeSoftwareCanvas(30, 30);
  sc.ctx.fillStyle = 'rgb(123,125,107)';
  sc.ctx.fillRect(0, 0, 30, 30);
  const itemImg = decodePngRgba('public/assets2/images/ba9144bc8918c4dd76560dc4def4e903176eb9f84883705999eae6eb95ce6f69.png');
  // 1. QuickMenu icon2 at 90%:
  paintRoP2QuickMenu(sc.ctx, [['icon2', 15, 15, 1, 90]], {
    banks: { I: { 1: itemImg } },
  });
  // Item icon is 19x16, anchored with 0x12 -> ax = 15 - 9 = 6, ay = 15 - 8 = 7
  // Probe pixel (5,1) inside the icon -> (6 + 5, 7 + 1) = (11, 8)
  const qmPix = sc.ctx.getImageData(11, 8, 1, 1).data;
  assert.deepEqual([qmPix[0], qmPix[1], qmPix[2]], [181, 178, 181], 'QuickMenu at 90% matches native RGB565 0xb596');

  // 2. Notebook slot-icon at 50%:
  const scMenu = makeSoftwareCanvas(30, 30);
  scMenu.ctx.fillStyle = 'rgb(123,125,107)';
  scMenu.ctx.fillRect(0, 0, 30, 30);
  paintRoP2Menu(scMenu.ctx, {
    tab: 0,
    tabKey: 'item',
    draws: [
      { kind: 'slot-icon', bank: 'I', child: 1, cx: 15, cy: 15, anchor: 0x12, alphaPct: 50 },
    ],
  }, {
    banks: { I: [null, itemImg] },
  });
  const menuPix = scMenu.ctx.getImageData(11, 8, 1, 1).data;
  assert.deepEqual([menuPix[0], menuPix[1], menuPix[2]], [148, 150, 140], 'Notebook icon at 50% matches native RGB565 0x94b1');
});

test('S11-20: Notebook ItemMenu touch actions run at render tail after drawing (MainFrame_setTouchPoint 0x5be18, ItemMenu_Render 0x586cc, ItemMenu_checkTouchPoint 0x587d4)', () => {
  // MainFrame_setTouchPoint @0x5be18: 0x5be28-0x5be40 latches a single point,
  // rejecting any new point while a point with x > 0 is pending.
  // ItemMenu_Render @0x586cc: draws background, grid, and slot first, then
  // 0x587d4-0x587e8 calls ItemMenu_checkTouchPoint at the end of the render.
  const menu = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [1] }),
    getContent: () => ({
      items: [
        { id: 1, name: '동전', dsc: '동전이다.', count: 1 },
      ],
    }),
  });
  menu.open(0); // open ITEM tab (itemState === 0)
  assert.equal(menu.snapshot().itemState, 0, 'initial state is browsing (state 0)');

  // Slot 0 hit point: (63, 139)
  const accepted = menu.setTouchPoint(63, 139);
  assert.equal(accepted, true, 'first touch point is latched');

  // Attempting to latch another point while positive X is pending returns false
  const rejected = menu.setTouchPoint(100, 200);
  assert.equal(rejected, false, 'second point is rejected while positive X is pending');

  // Before endRender(), the menu state is still state 0 (browsing)
  assert.equal(menu.snapshot().itemState, 0, 'state remains 0 before render tail');

  // endRender() executes touch processing after drawing
  const result = menu.endRender();
  assert.ok(result, 'endRender returns action from touch processing');
  assert.equal(menu.snapshot().itemState, 1, 'state advances to 1 (popup opened) at render tail');

  // Second endRender() does nothing because the touch point was consumed
  const result2 = menu.endRender();
  assert.equal(result2, null, 'subsequent endRender does nothing after consuming touch point');
});

test('S11-V01: Quick-transfer left arrow cycles items forward while only 4 key cycles backward (QuickMenu_PassKey 0x6f750, MenuFrame_shiftCurSel3 0x6126c)', () => {
  // QuickMenu_PassKey @0x6f750: jump table entries 0x6f79c/0x6f7a0 route right (-4)
  // and left (-3) to 0x6f8c8. At 0x6f8cc only ASCII 4 (0x34) is compared:
  // 0x6f8d0 passes -3 for 0x34; 0x6f8d4 passes -4 for every other key (including -3).
  // MenuFrame_shiftCurSel3 @0x6126c: -4 increments (+1); -3 decrements (-1).
  const st = createRoP2QuickMenu();
  openRoP2QuickMenu(st, {
    bag: [132, 1, 2],
    roster: [1, 2, 3],
    cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 },
    useData: [-1, -1, 0],
    hero: 0,
    content: {
      items: [
        { id: 132, name: '특전', dsc: '' },
        { id: 1, name: '아이템1', dsc: '' },
        { id: 2, name: '아이템2', dsc: '' },
      ],
    },
  }, 3); // open in state 3: pass mode (QuickMenu_PassKey)
  st.q[2] = 3; // total 3 items in transfer list
  st.q[1] = 0; // selection index 0

  // 1. ArrowLeft (-3) is received: native compares with 0x34, fails, passes -4 (forward +1)
  rop2QuickMenuKey(st, -3);
  assert.equal(st.q[1], 1, 'ArrowLeft (-3) advances selection from 0 to 1 (passes -4)');

  // 2. ArrowRight (-4) is received: passes -4 (forward +1)
  rop2QuickMenuKey(st, -4);
  assert.equal(st.q[1], 2, 'ArrowRight (-4) advances selection from 1 to 2 (passes -4)');

  // 3. Key 4 (0x34) is received: native matches 0x34, passes -3 (backward -1)
  rop2QuickMenuKey(st, 0x34);
  assert.equal(st.q[1], 1, 'Key 4 (0x34) moves selection backward from 2 to 1 (passes -3)');

  // 4. Key 4 (0x34) from 0 wraps to 2
  st.q[1] = 0;
  rop2QuickMenuKey(st, 0x34);
  assert.equal(st.q[1], 2, 'Key 4 (0x34) wraps selection backward from 0 to 2');
});

