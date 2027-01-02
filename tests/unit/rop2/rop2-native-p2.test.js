// Consolidated unit suite (6 source files): tests/unit/rop2/rop2-native-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { hexToBytes } from '../../../src/platform/classic/opening.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent, setSwitchKeyword } from '../../../src/platform/classic/state.js';
import { createRoP2Boot } from '../../../src/packs/rop2/adapters/boot.js';
import { createCursorBlock } from '../../../src/packs/rop2/domain/camera.js';
import { cursorInitRoP2, cursorMoveToRoP2, cursorOkMotionBusyRoP2, cursorSetMotRoP2, cursorStepRoP2, cursorVisualAfterRefreshRoP2, cursorVisualFrameRoP2, cursorVisualInitRoP2, cursorVisualMoveRoP2, cursorVisualOkDoneRoP2, cursorVisualPressRoP2, ROP2_DIR, ROP2_EDGE_NONE, rop2MapViewRect } from '../../../src/packs/rop2/domain/cursor.js';
import { gaugeFrame } from '../../../src/packs/rop2/domain/minigames/balance.js';
import { ART_CHILD_SIZES, displaySeconds, NOKEY, TIMER_DURATION_MS } from '../../../src/packs/rop2/domain/minigames/contract.js';
import { createMiniGame, KEY, renderMiniGame, stepMiniGame } from '../../../src/packs/rop2/application/minigames/index.js';
import * as rules from '../../../src/packs/rop2/application/minigames/index.js';
import { glyphX, TIMING_OFF } from '../../../src/packs/rop2/domain/minigames/timing.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
import { applyLoad, decodeItemSave, encodeItemSave, encodeRunSave } from '../../../src/packs/rop2/domain/saves.js';
import { decodeRoP2Function, decodeRoP2FunctionBytes, loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { createRoP2Sky, freeRoP2Sky, loadRoP2Sky, rop2SkyBusy, rop2SkyHoldByte, stepRoP2Sky } from '../../../src/packs/rop2/domain/sky.js';
import { createRoP2CameraFx, getSwitchNpcRow, nativeGetSwitch2, setSwitchNpcRow } from '../../../src/packs/rop2/domain/state.js';
import { GAMEDATA_BSS, rop2GameDataByte, Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { describeRoP2CollectionDraw, paintRoP2CollectionPlan } from '../../../src/packs/rop2/presentation/render/collection.js';
import { createFocusLineResolver, effectBlendTableValue, FOCUS_LINE_ANCHOR, FOCUS_LINE_IMAGE, FOCUS_LINE_SPRITE, paintFocusLine, paintRoP2FgiDraws, paintRoP2PTone, paintRoP2SkyOps, planFocusLine, planPinLight, planRoP2SkyDraw } from '../../../src/packs/rop2/presentation/render/effects.js';
import { rop2Change255Alpha } from '../../../src/packs/rop2/domain/effect-math.js';
import { describeRoP2MenuDraw, paintRoP2Menu, paintRoP2MenuSelRect, rop2DscFurniture } from '../../../src/packs/rop2/presentation/render/menu.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame, validateRoP2MinigameArt } from '../../../src/packs/rop2/presentation/render/minigame.js';
import * as P from '../../../src/packs/rop2/presentation/render/prim565.js';
import { paintRoP2QuickMenu } from '../../../src/packs/rop2/presentation/render/quick-menu.js';
import { createRoP2FgiState, overlayResourceNames, planRoomSprites, planRoP2FgiFrame, ROP2_FGI, rop2ObjectCullBounds, rop2ObjectCulled } from '../../../src/packs/rop2/presentation/render/room.js';
import { paintRoP2SelectPlan } from '../../../src/packs/rop2/presentation/render/select.js';
import { ROP2_SELECT } from '../../../src/packs/rop2/domain/select-rules.js';
import { getMaxFrame, parseSpriteRecord, resolveDrawnCell } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text, ROP2_TEXTBOX_SHEET, rop2GlyphInk, rop2HfGetWidth, ROPE2_COLOR, rope2TextWidth } from '../../../src/packs/rop2/presentation/render/text.js';
import { paintRoP2PopupFrameStyle1, paintRoP2RoundLineRect, paintRoP2TitlePlan, ROP2_ROUND_LINE_RECT } from '../../../src/packs/rop2/presentation/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/adapters/ui/acquisition.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/adapters/ui/collection-hub.js';
import { createRoP2GameOverAdapter } from '../../../src/packs/rop2/adapters/ui/game-over.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { itemLeafInit, itemLeafKey, itemLeafTouch, shiftCurSel3, shiftRow } from '../../../src/packs/rop2/presentation/ui/item-menu.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuFrame, rop2QuickMenuKey, rop2QuickMenuTap } from '../../../src/packs/rop2/presentation/ui/quick-menu.js';
import { createRop2QuickMenuHost } from '../../../src/packs/rop2/adapters/quick-menu.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { makeFrameClock } from '../../../src/platform/primitives/frame-clock.js';
import { rop2DisplayGeometry } from '../../../src/platform/classic/rop1-display.js';
import { createRealRoP2HostContext } from '../../helpers/rop2-mini-host.js';
import { decodePngRgba, decodeStaged, makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import { timedHost } from '../../helpers/rop2-s13-r4-host.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs, { existsSync, readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalPolicy(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}

async function withStrictOriginalPolicyAsync(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return await fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}

// --- tests/rop2-parity-items-menus.test.js ---
await __suiteDescribe("rop2-parity-items-menus", async () => {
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


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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

test('Unicorn vectors: every ItemMenu/ItemPop/CharSel key and tap (4k+ events) replays through itemmenu.js', () => withStrictOriginalPolicy(() => {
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
}));

/** The same vectors through the OWNER (createRoP2NativeMenu.key/touch with
 *  native key codes) and a host that applies the owner's bag intents. */
test('Unicorn vectors through the menu owner: element swaps, bag writes and the item cursor match', () => withStrictOriginalPolicy(() => {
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
}));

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

test('S11-04: Two-result notebook combinations advance selection past the produced items (ItemPop_processItemMerge @0x57f4c, ItemMenu_KeyPressed @0x58a4c)', () => withStrictOriginalPolicy(() => {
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
}));

test('S11-05: Bottom-right touch acknowledges notebook acquisition notices (ItemMenu_checkTouchPoint @0x57a64, ItemMenu_KeyPressed @0x58a4c)', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'input-router.js'), 'utf8');
  const tapRoute = appSrc.slice(appSrc.indexOf('async function routeRoP2LogicalTap'), appSrc.indexOf('function runRoP2SoftkeyTap'));
  assert.ok(tapRoute.length > 0, 'routeRoP2LogicalTap..runRoP2SoftkeyTap source slice is non-empty');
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

  // Verify the modular quick-menu lane supplies live roomCursorVisual().type
  // and roomCursorShown() through the real `rop2QmWorld` host helper.
  const c = { rop2: null, state: createRop2HostState(), patchPolicy: null, canvas: { dataset: {} } };
  c.rop2 = {
    session: { game: { itemSlots: [0], useData: [-1, -1], useDataChar: 0, heroChar: 0, cursorType: 0 }, cursorItem: -1 },
    routeCharRoster: () => [],
    content,
    roomCursorVisual: () => ({ type: 2 }),
    roomCursorShown: () => true,
  };
  createRop2QuickMenuHost(c);
  const evalWorld = (vis, shown, gCursor = 0) => {
    c.rop2.roomCursorVisual = () => vis;
    c.rop2.roomCursorShown = () => shown;
    c.rop2.session.game.cursorType = gCursor;
    return c.rop2QmWorld();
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

  // Black-box replacement (Decision 3) for the brittle source-string pin on
  // host/menus.js (retired: its JSDoc cast on the policy arg broke the exact
  // regex without any runtime change — paintRop2MenuEvtPopup still passes
  // c.rop2.session?.gameFrameCount ?? ROP2_DRAW_BACK.frame to
  // describeRoP2AcquisitionDraw). Drive the acquisition adapter, which feeds
  // the same plan from the live session counter, and observe the blink:
  let liveFrame = 0;
  const acqAdapter08 = createRoP2AcquisitionAdapter({
    content: () => content,
    session: {
      popupState: () => ({ type: 0, itemId: 1 }),
      get gameFrameCount() { return liveFrame; },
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
  acqAdapter08.mount();
  liveFrame = 0;
  assert.ok(acqAdapter08.paint()?.audit?.some((d) => d.kind === 'arrow'),
    'notebook acquisition popup blink must read live gameFrameCount per EventMgr_drawDnArrow @0x39ec4 (frame 0: arrow visible)');
  liveFrame = 5;
  assert.equal(acqAdapter08.paint()?.audit?.some((d) => d.kind === 'arrow'), false,
    'arrow must hide at live frame 5 (frame % 10 > 4 @0x39efc)');
  liveFrame = 14;
  assert.ok(acqAdapter08.paint()?.audit?.some((d) => d.kind === 'arrow'),
    'arrow must show again at live frame 14 (14 % 10 <= 4)');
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
  const acqSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'ui', 'acquisition.js'), 'utf8');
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
  const s = new Rop2GameSession({ maps: [map0], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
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
    const st = createRoP2QuickMenu({ policy: STRICT_ORIGINAL_ROP2_POLICY });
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
  const st = createRoP2QuickMenu({ policy: STRICT_ORIGINAL_ROP2_POLICY });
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
  const frameSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
  assert.match(frameSrc, /if\s*\(!c\.state\.qm\.active\?\.open\)\s*paintRop2RoomTimerHud\(/,
    'the port omits the timer repaint under the QuickMenu: black bars, like the original');
});

/* ============================================================== MiniMap === */
// tools/rop-audit/rop2-minimap-cpu.py: MiniMap_OnMsgOpen(1) + MiniMap_Render
// on the real words for _iMiniMapIdx 0..39 — the floor buttons, the title,
// the highlight rect and the SPR_MAP_%d action (_iMiniMapMot) must match.
test('MiniMap: floor, buttons, title, highlight and _iMiniMapMot replay the native vectors', () => withStrictOriginalPolicy(() => {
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
}));

/* ========================================================= item cursor === */
// Cursor_drawCursor @0x31130: cursor type byte 1 → ItemData_DrawItemIcon
// @0x56794 (i/IMG_I child = [cursor+0x16], anchor 0x12) at the cursor
// point; the hover flag adds _sprCursor[0] action 8 on top (@0x3105c).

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
  const s = new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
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
  const st = createRoP2QuickMenu({ policy: STRICT_ORIGINAL_ROP2_POLICY });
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
});

// --- tests/rop2-parity-minigames.test.js ---
await __suiteDescribe("rop2-parity-minigames", async () => {
/** Pack 2 (검은방 2) minigame NATIVE-PARITY regressions.
 *
 *  Every assertion below is pinned to instructions of
 *  .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (addresses cited
 *  inline) and guards one mismatch the 2026-09-30 parity pass fixed:
 *   - P2-TIMING-VARIANT        Initialize 0x67bd0/0x67bd4 (slot 4 short, 8 long)
 *   - P2-MINI-SECOND-ZERO      drawTimer secs==0 (remaining < 1000 ms) ends slots 4/6/8/9
 *   - P2-BALANCE-CLAMP         each sweep direction tests ONE edge (0x67018 / 0x670d4)
 *   - P2-BALANCE-FINAL-STEP    the secs==0 frame verdicts WITHOUT a sweep step
 *   - Balance art              3-segment rows, ticks oy+0x44, cursor oy+0x3a, 17-frame gauge
 *   - P2-TIMING-ANIMATION      per-glyph frame bytes (0x66258/0x662f0/0x66348)
 *   - P2-TIMING-BASE-LAYER     base glyph + progress/settled overlay (0x66264 → 0x665e4/0x6656c)
 *   - Timing pressKey          unbounded pos byte (0x64348..0x643d8)
 *   - Timing HP bar / keypad frame / panel blend 3
 *   - P2-PUZZLE-RECOVERY       command 2→1→0, held cleared twice (0x668f8..0x66904)
 *   - P2-PUZZLE-CURSOR-*       8 blended rects drawn LAST (0x65598, 0x6692c); 34×34 mode-3 held fill
 *   - P2-ANA-SPIN-RENDER       cells 0,1,2 then settle; cursor row strip hidden; marks during spin
 *   - Ana digit clip 10×12     DM_DrawImageClip r3=w, [sp]=h (0x67830 / 0x67808)
 *   - P2-DIGI-PRESS-PHASE      flash drawn once then consumed; OK verdict in the renderer frame
 *   - P2-DIGI-SCREEN-BLEND     blend byte 4 honoured by the painter's 565 leaf
 *   - DrawPopUp result card    title y+0x11 / divider y+0x1e (0x657d0/0x657d4)
 *   - NOKEY                    KeyProc 0x67fb8 returns on −9999
 *   - P2-MINI-KEY-LATCH        MiniGame_KeyPressed 0x640d4 — one key per frame (real app.js host)
 *   - P2-TC-01                 the SetPop(1)→SetPop(2) settle frame banks TWO result-cue requests
 *   - P2-TC-02                 a hidden-gap clock sample fails the Timing countdown (live-clock draw)
 *   - P2-MINI-HUD-FADE         drawUI @0x686f0 settles room-OK debt (95 -> 135/175/215/255 ramp)
 */


const ROOT = resolve(__TESTS_DIR, '..');
const NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const requiresNative = { skip: !existsSync(NATIVE) && 'original ELF not available' };

const tick = (st, nowMs = st.nowMs, frames = 1) => stepMiniGame(st, { type: 'tick', nowMs, frames }).state;
const key = (st, k) => stepMiniGame(st, k).state;
const play = (slot, ctx) => key(createMiniGame(slot, { nowMs: 0, ...ctx }), KEY.OK);

/* ------------------------------------------------------------ ELF reader -- */
function elf() {
  const buf = readFileSync(NATIVE);
  const phoff = buf.readUInt32LE(0x1c); const phnum = buf.readUInt16LE(0x2c); const phent = buf.readUInt16LE(0x2a);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phent;
    if (buf.readUInt32LE(o) === 1) segs.push({ off: buf.readUInt32LE(o + 4), va: buf.readUInt32LE(o + 8), sz: buf.readUInt32LE(o + 16) });
  }
  const word = (va) => { const s = segs.find((g) => va >= g.va && va < g.va + g.sz); return buf.readUInt32LE(s.off + va - s.va); };
  // ARM data-processing immediate (rotated 8-bit)
  const imm = (w) => { const r = ((w >>> 8) & 0xf) * 2; const v = w & 0xff; return ((v >>> r) | (v << (32 - r))) >>> 0; };
  return { word, imm };
}

test('P2-TIMING-VARIANT: slot 4 takes the SHORT arm, slot 8 the LONG one (Initialize 0x67bd0..0x67c74)', requiresNative, () => {
  const { word, imm } = elf();
  assert.equal(word(0x67bd0), 0xe3520301);            // cmp r2, #0x04000000 (slot byte << 24 == 4)
  assert.equal(word(0x67bd4) >>> 24, 0x0a);           // beq → the slot-4 arm
  assert.equal(0x67bd4 + 8 + ((word(0x67bd4) << 8) >> 6), 0x67c40);
  const shortArm = { seqLen: imm(word(0x67c44)), durationMs: imm(word(0x67c48)) + imm(word(0x67c50)), rounds: imm(word(0x67c68)), penalty: imm(word(0x67c70)) };
  const longArm = { seqLen: imm(word(0x67bdc)), durationMs: imm(word(0x67be0)) + imm(word(0x67be8)), rounds: imm(word(0x67c00)), penalty: imm(word(0x67c08)) };
  assert.deepEqual(shortArm, { seqLen: 3, durationMs: 25000, rounds: 5, penalty: 2 });
  assert.deepEqual(longArm, { seqLen: 5, durationMs: 40000, rounds: 8, penalty: 4 });
  for (const [slot, arm] of [[4, shortArm], [8, longArm]]) {
    const st = createMiniGame(slot, { rng: () => 0, nowMs: 0 });
    assert.equal(st.seqLen, arm.seqLen);
    assert.equal(st.timer.durationMs, arm.durationMs);
    assert.equal(TIMER_DURATION_MS[slot], arm.durationMs);
    assert.equal(st.rounds, arm.rounds - 1, 'createNum @0x65c6c already counted the first command');
    assert.equal(st.penalty, arm.penalty);
    assert.equal(st.hp, 10);
  }
});

/* --------------------------------------------------- the seconds clock ---- */
test('P2-MINI-SECOND-ZERO: the timed slots end when the DISPLAYED seconds reach 0 (remaining < 1000 ms)', () => {
  const t = { durationMs: 10000, startMs: 0, accumMs: 0, paused: false };
  assert.equal(displaySeconds(t, 9000), 1);   // remaining 1000
  assert.equal(displaySeconds(t, 9001), 0);   // remaining 999
  assert.equal(displaySeconds(t, 10000), 0);  // duration ≤ elapsed
  assert.equal(displaySeconds({ ...t, paused: true, accumMs: 4500 }, 99999), 5); // paused: accum only
  // (each state gets its own countdown: the ctx timer object is shared by
  // reducer clones, and a verdict pauses it)
  for (const slot of [4, 8, 6, 9]) {
    const d = TIMER_DURATION_MS[slot];
    const fresh = () => play(slot, { rng: (lo) => (slot === 6 || slot === 9 ? 10 : lo) });
    assert.equal(tick(fresh(), d - 1000).popup, 'play', `slot ${slot} still playing at 1000 ms`);
    const end = tick(tick(fresh(), d - 1000), d - 999);
    if (slot === 4 || slot === 8) assert.equal(end.popup, 'failure', `slot ${slot} fails at 999 ms (0x65fb8 → SetPop(2))`);
    else { assert.notEqual(end.popup, 'play', `slot ${slot} verdicts at 999 ms (0x66cb8)`); assert.equal(end.verdicted, true); }
  }
});

/* ---------------------------------------------------------------- Balance - */
test('P2-BALANCE-CLAMP: after the right bounce the cursor rides 51,52,53 then returns (no pin at 50)', () => withStrictOriginalPolicy(() => {
  let st = play(6, { rng: () => 10 });
  while (st.pos < 50) st = tick(st, 1);
  assert.deepEqual([st.pos, st.mode], [50, -1]); // 0x67024..0x6703c
  const trail = [];
  for (let i = 0; i < 8; i += 1) { st = tick(st, 1); trail.push([st.pos, st.mode]); }
  assert.deepEqual(trail, [[51, -2], [52, -3], [53, -4], [51, -5], [49, -6], [47, -7], [45, -8], [41, -9]]);
  // the left bounce mirrors it: −60 / +1, then the +1 rungs climb
  let l = play(9, { rng: () => -10 });
  while (l.pos > -60) l = tick(l, 1);
  assert.deepEqual([l.pos, l.mode], [-60, 1]);
  l = tick(l, 1);
  assert.deepEqual([l.pos, l.mode], [-59, 2]);
}));

test('S14-01: MiniGame_Balance_drawTimer @0x6709c adds pos for mode -2..-4, moving right for first 3 frames of leftward sweep (ORIGINAL-BUG P2-S14-01)', () => withStrictOriginalPolicy(() => {
  // MiniGame_Balance_drawTimer @0x66944: 0x67078 decrements mode.
  // 0x67094..0x670ac uses ADD position, MINI_BALANCE_DEFAULT_VALUE[0] (0x86444: 1)
  // for mode -2, -3, -4; subsequent rungs use subtraction at 0x67120/0x6718c/0x671dc.
  let st = play(6, { rng: () => 10 });
  while (st.pos < 50) st = tick(st, 1);
  assert.deepEqual([st.pos, st.mode], [50, -1]); // 0x67024..0x6703c
  const trail = [];
  for (let i = 0; i < 8; i += 1) { st = tick(st, 1); trail.push([st.pos, st.mode]); }
  assert.deepEqual(trail, [[51, -2], [52, -3], [53, -4], [51, -5], [49, -6], [47, -7], [45, -8], [41, -9]]);
}));

test('P2-BALANCE-FINAL-STEP: the secs==0 frame verdicts the CURRENT position, with no sweep step', () => {
  // slot 6 zone [−28, 26]; pos 26 moving right at mode 14 (next step: mode 15 ≥ F[3] → +P[3] = 6)
  const at = () => ({ ...play(6, { rng: () => 10 }), pos: 26, mode: 14 });
  const edge = tick(at(), 9001); // remaining 999 → secs 0
  assert.equal(edge.popup, 'success', 'in zone at the verdict frame (0x66e58..0x66f20)');
  assert.equal(edge.pos, 26);
  assert.equal(edge.mode, 14);
  assert.equal(edge.result, 1);
  // one frame earlier (secs 1) the sweep still runs
  const before = tick(at(), 9000);
  assert.equal(before.popup, 'play');
  assert.equal(before.pos, 32);
  assert.equal(before.mode, 15);
});

test('S14-05: Balance ends when less than 1 second remains (ORIGINAL-BUG P2-S14-05 @0x66cb4)', () => {
  // MiniGame_Balance_drawTimer @0x66cb4 tests integer seconds == 0 instead of remaining ms <= 0.
  // At duration-1000ms (9000ms elapsed of 10000ms), remaining is 1000ms -> secs = 1 -> popup stays 'play'.
  // At duration-999ms (9001ms elapsed), remaining is 999ms -> secs = 0 -> evaluates and ends immediately.
  const at = () => ({ ...play(6, { rng: () => 10 }), pos: 0, mode: 1 });
  const stillPlay = tick(at(), 9000);
  assert.equal(stillPlay.popup, 'play');
  const ended = tick(at(), 9001);
  assert.equal(ended.popup, 'success');
  assert.equal(ended.verdicted, true);
});

test('Balance art: 3-segment rows, ticks at oy+0x44, cursor at oy+0x3a, 17-frame gauge, "10" readout', () => {
  const st = tick(play(6, { rng: () => 10 }), 0);
  const ops = renderMiniGame(st);
  const rows = ops.filter((o) => o.op === 'rect' && o.h === 1);
  assert.deepEqual(rows.map((o) => [o.x, o.y, o.w, o.color]), [
    [-0x3a, 0x43, 30, 0x660c0c], [-0x3a + 30, 0x43, 54, 0x515149], [-0x3a + 84, 0x43, 30, 0x660c0c],
    [-0x3a, 0x47, 30, 0x660c0c], [-0x3a + 30, 0x47, 54, 0x515149], [-0x3a + 84, 0x47, 30, 0x660c0c],
  ]);
  assert.deepEqual(ops.filter((o) => o.op === 'rect' && o.h === 3).map((o) => [o.x, o.y]), [[-0x3a, 0x44], [0x37, 0x44]]);
  const cursor = ops.find((o) => o.op === 'cursor');
  assert.deepEqual([cursor.x, cursor.y], [1, 0x3a]); // one +1 step already taken; y = oy+0x40−6
  const digits = ops.filter((o) => o.op === 'effectClip' && o.src === 'i/IMG_STIMER');
  assert.deepEqual(digits.map((o) => o.clipX / 7), [1, 0, 10]); // "10" + cell 10
  // draw order: digits → gauge → cursor → buttons (drawTimer then 0x67448/0x674e0)
  const order = ops.map((o) => o.op + (o.src ? `:${o.src}` : ''));
  assert.ok(order.indexOf('cursor:i/IMG_MINI_06') > order.indexOf('effectClip:i/IMG_MINI_06'));
  assert.ok(order.lastIndexOf('image:i/IMG_MINI_06_T') > order.indexOf('cursor:i/IMG_MINI_06'));
  // gauge frame = 17 + trunc(−17·rem/duration), 17 → 16 (0x66bc4..0x66c14)
  const g = (rem) => gaugeFrame({ durationMs: 10000, startMs: 0, accumMs: 10000 - rem, paused: true }, 0);
  assert.deepEqual([g(10000), g(9999), g(5000), g(1), g(0), g(-5)], [0, 1, 9, 16, 16, 16]);
});

/* ----------------------------------------------------------------- Timing - */
const mem = (st, o) => st.mem[o];

test('P2-TIMING-ANIMATION: the current glyph loops its 8 cells; each glyph keeps its OWN frame byte', () => {
  let st = play(8, { rng: () => 3 });
  const cells = [];
  for (let i = 0; i < 18; i += 1) {
    st = tick(st, 50 * (i + 1));
    cells.push(renderMiniGame(st).find((o) => o.op === 'sprite').cell);
  }
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1]); // SP_drawSprite clamp → frame byte (0x66348)
  // staggered correct keys: glyph 0 keeps animating while glyph 1 starts at 0
  let s = play(8, { rng: () => 3 });
  s = key(s, 0x33); s = tick(s, 50);  // glyph 0: progress cell 0
  s = key(s, 0x33); s = tick(s, 100); // glyph 0: progress cell 1, glyph 1: cell 0
  let glyphs = renderMiniGame(s).filter((o) => o.op === 'sprite');
  assert.deepEqual(glyphs.slice(0, 4).map((o) => [o.x, o.action, o.cell]), [
    [glyphX(5, 0), 6, 0], [glyphX(5, 0), 24, 1], [glyphX(5, 1), 6, 0], [glyphX(5, 1), 24, 0],
  ]);
  s = tick(s, 150);                     // glyph 0 settles (frame 2 > 1), glyph 1 cell 1
  glyphs = renderMiniGame(s).filter((o) => o.op === 'sprite');
  assert.deepEqual(glyphs.slice(0, 4).map((o) => [o.x, o.action, o.cell]), [
    [glyphX(5, 0), 6, 0], [glyphX(5, 0), 25, 0], [glyphX(5, 1), 6, 0], [glyphX(5, 1), 24, 1],
  ]);
});

test('P2-TIMING-BASE-LAYER: flags 2..5 draw the 2·value base glyph UNDER the progress/settled overlay', () => {
  let st = play(4, { rng: () => 7 });
  st = key(st, 0x30); // wrong → flag 3
  const g0 = renderMiniGame(st).filter((o) => o.op === 'sprite' && o.x === glyphX(3, 0));
  assert.deepEqual(g0.map((o) => o.action), [14, 26]);
  st = tick(tick(tick(st, 50), 100), 150);
  const settled = renderMiniGame(st).filter((o) => o.op === 'sprite' && o.x === glyphX(3, 0));
  assert.deepEqual(settled.map((o) => o.action), [14, 27]);
});

test('Timing pressKey keeps its unbounded pos byte: keys during the round roll cost HP / clobber +0x56', () => {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
  // slot 4 (len 3, penalty 2): the last glyph typed → two frames until the roll
  let st = play(4, { rng: () => 1 });
  for (let i = 0; i < 3; i += 1) st = key(st, 0x31);
  assert.equal(st.pos, 3);
  st = key(st, 0x31);                           // pos 3: cmd[3] = byte +0x4a = 0xff → a WRONG key
  assert.deepEqual([st.hp, st.pos, mem(st, 0x54)], [8, 4, 3]);
  st = tick(st, 50); st = tick(st, 100); st = tick(st, 150); // settle + createNum
  assert.equal(st.pos, 0, 'the round still rolls (flag[2] untouched)');
  assert.equal(st.hp, 8, 'the penalty stays');
  // slot 8 (len 5, penalty 4): the flag write at pos 5 IS the HP byte
  let s8 = play(8, { rng: () => 1 });
  for (let i = 0; i < 5; i += 1) s8 = key(s8, 0x31);
  s8 = key(s8, 0x39);                           // v 9 vs byte +0x4c (frame[0]=0) → wrong → HP 6, then flag[5] = 3 → HP 3
  assert.equal(mem(s8, TIMING_OFF.hp), 3);
  assert.equal(s8.hp, 3);
  assert.equal(mem(s8, TIMING_OFF.flag), 0, 'frame[5] = byte +0x51 = flag[0] cleared');
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
});

test('Timing: a success on a secs==0 frame is overwritten by the countdown failure (drawTimer after the glyph loop)', () => withStrictOriginalPolicy(() => {
  const lastCommandTyped = () => {
    let st = play(4, { rng: () => 1 });
    st = { ...st, mem: st.mem.slice() };
    st.mem[TIMING_OFF.rounds] = 0; // last command on screen
    for (let i = 0; i < 3; i += 1) st = key(st, 0x31);
    return tick(tick(st, 50), 100);
  };
  const last = tick(lastCommandTyped(), 25000 - 999); // the settle frame rolls → SetPop(1), then secs 0 → SetPop(2) @0x660a0
  assert.equal(last.popup, 'failure');
  const inTime = tick(lastCommandTyped(), 25000 - 1000);
  assert.equal(inTime.popup, 'success');
}));

test('P2-TC-01: the SetPop(1)→SetPop(2) settle frame banks TWO result-cue requests (createNum @0x65c40 + drawTimer @0x65d2c)', () => withStrictOriginalPolicy(() => {
  const lastCommandTyped = () => {
    let st = play(4, { rng: () => 1 });
    st = { ...st, mem: st.mem.slice() };
    st.mem[TIMING_OFF.rounds] = 0; // last command on screen
    for (let i = 0; i < 3; i += 1) st = key(st, 0x31);
    return tick(tick(st, 50), 100);
  };
  // 999 ms remain: createNum rolls the final round → SetPop(1) @0x65d18, then
  // secs==0 → SetPop(2) @0x660a0. Both change the popup byte so both pass the
  // ldrsb/cmp/beq guard @0x65be0 and both reach the SM_PlayEff(0,0) arm
  // @0x65c10..0x65c18 (PlayEffSound @0x714f8 → MC_mdaPlay @0x7a60c →
  // clipPlaySoundEx @0x7dca0, no same-effect suppression in the dispatch).
  const last = tick(lastCommandTyped(), 25000 - 999);
  assert.equal(last.popup, 'failure');
  assert.equal(last.sfx, 'snd/S_EFF_00');
  assert.equal(displaySeconds(last.timer, last.nowMs), 0);
  assert.equal(last.sfxCount, 2, 'two changed SetPop(1|2) transitions bank two cue requests');
  const inTime = tick(lastCommandTyped(), 25000 - 1000);
  assert.equal(inTime.popup, 'success');
  assert.equal(inTime.sfx, 'snd/S_EFF_00');
  assert.equal(inTime.sfxCount, 1, 'a lone SetPop(1) banks one request');
}));

test('P2-TC-02: a hidden-gap-sized clock sample fails the Timing countdown like the native live-clock draw (MC_knlCurrentTime @0x79b6c)', () => {
  let st = play(4, { rng: () => 1 });
  st = tick(st, 5000);
  assert.equal(st.popup, 'play');
  assert.equal(displaySeconds(st.timer, 5000), 20);
  const fork = (s) => ({ ...s, mem: s.mem.slice(), timer: s.timer.clone() });
  // The uncharged first resumed slice keeps playing (the pre-fix host shape).
  const resumed = tick(fork(st), 5050);
  assert.equal(resumed.popup, 'play');
  assert.equal(displaySeconds(resumed.timer, 5050), 19);
  // The native first returned frame samples the live wall clock (drawTimer
  // @0x660b8/@0x660dc): +30 s hidden puts the sample past the deadline, so
  // secs==0 takes the SetPop(2) failure arm @0x65fb8→@0x660a0.
  const wallSample = tick(fork(st), 35000);
  assert.equal(displaySeconds(wallSample.timer, 35000), 0);
  assert.equal(wallSample.popup, 'failure');
});

test('Timing HP bar / keypad frame / panel blend (0x64da0, 0x66390, 0x661a4)', () => {
  let st = play(4, { rng: () => 1 });
  st = key(st, 0x30); st = key(st, 0x30); st = key(st, 0x30); // HP 10 → 4
  const ops = renderMiniGame(tick(st, 50));
  const fill = ops.filter((o) => o.op === 'rect' && o.color === 0x510808)[0];
  assert.equal(fill.w, 29, 'trunc(4·74/10) = 29 (smull), never rounded to 30');
  assert.deepEqual(ops.filter((o) => o.op === 'strokeRect').map((o) => [o.x, o.y, o.w, o.h, o.color]), [
    [-0x5f, -0x5a, 0x4c, 5, 0x161616], [-0x30, -0x46, 0x61, 0x78, 0x373737],
  ]);
  assert.equal(ops.find((o) => o.src === 'i/IMG_MINI_04').blendMode, 3);
});

/* ----------------------------------------------------------------- Puzzle - */
test('P2-PUZZLE-RECOVERY: 2 → 1 → 0 with held cleared on the cmd-1 frame (a pick-up there is lost)', () => {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
  let st = play(7, {});
  st = tick(key(st, KEY.OK), 50);   // pick up cell 0
  st = tick(key(st, KEY.RIGHT), 100);
  st = key(st, KEY.OK);              // swap command
  assert.equal(st.swapCmd, 2);
  st = tick(st, 150);                // swap frame
  assert.deepEqual([st.swapCmd, st.held], [1, -1]);
  assert.deepEqual(st.tiles.slice(0, 2), [5, 3]);
  st = key(st, KEY.OK);              // immediate re-pick on the cmd-1 frame
  assert.equal(st.held, 1);
  st = tick(st, 200);                // 0x668f8..0x66904 again
  assert.deepEqual([st.swapCmd, st.held], [0, -1], 'the re-pick is cleared natively');
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'fillBlend' && o.mode === 4).length, 0, 'no cursor on the cmd-1 frame');
  st = tick(st, 250);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'fillBlend' && o.mode === 4).length, 8);
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
});

/* -------------------------------------------------------------------- Ana - */
test('P2-ANA-SPIN-RENDER: cells 0,1,2 then a blank settle frame; the cursor row strip is replaced; marks stay', () => withStrictOriginalPolicy(() => {
  let st = play(1, { answer: [1, 2, 3, 4], rng: (lo) => lo });
  st = key(st, KEY.RIGHT);
  const seen = [];
  for (let i = 0; i < 5; i += 1) {
    st = tick(st, 50 * (i + 1));
    const ops = renderMiniGame(st);
    seen.push({
      sprite: ops.find((o) => o.op === 'sprite')?.cell ?? null,
      row0: ops.some((o) => o.op === 'imageClip' && o.y === -0x18),
      marks: ops.filter((o) => o.op === 'image').length,
    });
  }
  assert.deepEqual(seen, [
    { sprite: 0, row0: false, marks: 2 }, { sprite: 1, row0: false, marks: 2 }, { sprite: 2, row0: false, marks: 2 },
    { sprite: null, row0: false, marks: 2 }, // frame 3 ≥ max 3: settle (0x67940), strip still skipped this frame
    { sprite: null, row0: true, marks: 2 },
  ]);
  const clip = renderMiniGame(st).find((o) => o.op === 'imageClip' && o.y === -0x18);
  assert.deepEqual([clip.w, clip.h, clip.clipX], [10, 12, 10]);
}));

/* ------------------------------------------------------------------- Digi - */
test('P2-DIGI-PRESS-PHASE: the flash is drawn by exactly ONE frame; OK flash + result card share the verdict frame', () => {
  let st = play(2, {});
  st = key(st, 0x39);
  st = tick(st, 50);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'pressFlash').length, 1);
  st = tick(st, 100);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'pressFlash').length, 0);
  st = key(key(st, 0x36), 0x31);
  st = key(st, KEY.OK);
  assert.equal(st.popup, 'play', 'KeyProc only raises flag [5] (0x6848c)');
  st = tick(st, 150);
  assert.equal(st.popup, 'success');
  const plan = describeRoP2MinigameDraw(st, {});
  assert.ok(plan.draws.some((d) => d.op === 'pressFlash' && d.digit === 0x64), 'OK flash in the verdict frame');
  assert.equal(plan.draws.at(-1).op, 'popup');
  st = tick(st, 200);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'pressFlash').length, 0, 'never again under the card');
});

/* ----------------------------------------------------------------- popups - */
test('DrawPopUp result card: title y+0x11, divider y+0x1e of the card (0x657d0/0x657d4)', () => {
  let st = tick(key(play(2, {}), KEY.OK), 50);
  const pop = describeRoP2MinigameDraw(st, {}).draws.at(-1);
  assert.deepEqual([pop.y, pop.titleY, pop.dividerY], [200 - 0x24, 200 - 0x24 + 0x11, 200 - 0x24 + 0x1e]);
});

test('NOKEY (−9999) is returned on by KeyProc before any dispatch (0x67fb8)', () => {
  const st = play(8, { rng: () => 0 });
  const after = stepMiniGame(st, NOKEY).state;
  assert.deepEqual([after.hp, after.pos, after.flags[0]], [10, 0, 1]);
});

/* ---------------------------------------------------------------- painter - */
/** A tiny RGBA software context (get/putImageData) for the exact 565 paths. */
function pixelCtx(w, h, rgb) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) { data[i * 4] = rgb[0]; data[i * 4 + 1] = rgb[1]; data[i * 4 + 2] = rgb[2]; data[i * 4 + 3] = 255; }
  const ctx = {
    canvas: { width: w, height: h }, globalAlpha: 1, fillStyle: '#000',
    save() {}, restore() {},
    getImageData(x, y, cw, ch) {
      const out = new Uint8ClampedArray(cw * ch * 4);
      for (let yy = 0; yy < ch; yy += 1) out.set(data.subarray(((y + yy) * w + x) * 4, ((y + yy) * w + x + cw) * 4), yy * cw * 4);
      return { data: out, width: cw, height: ch };
    },
    putImageData(img, x, y) {
      for (let yy = 0; yy < img.height; yy += 1) data.set(img.data.subarray(yy * img.width * 4, (yy + 1) * img.width * 4), ((y + yy) * w + x) * 4);
    },
    fillRect() { throw new Error('opaque fillRect not expected'); },
    drawImage() { throw new Error('plain blit not expected'); },
  };
  const px = (x, y) => [...data.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];
  return { ctx, px };
}
const up5 = (v) => (v << 3) | (v >> 2);
const up6 = (v) => (v << 2) | (v >> 4);

test('fillBlend = DM_FillRectBlendingRGB 565 arm (0x33c48): table lookup per channel, top-5 green, opaque', () => {
  const dst = [up5(10), up6(40), up5(20)];
  const { ctx, px } = pixelCtx(240, 400, dst);
  const plan = { kind: 'rop2-minigame', slot: 7, family: 'Puzzle', popup: 'play', origin: { ox: 120, oy: 200 }, draws: [
    { op: 'fillBlend', x: -0x44, y: -0x53, w: 34, h: 34, mode: 3, rgb: 0x717171, ox: 120, oy: 200 },
  ] };
  paintRoP2Minigame(ctx, plan, {});
  const s5 = 0x71 >> 3;
  const want = [up5(effectBlendTableValue(3, s5, 10)), up6((effectBlendTableValue(3, s5, 40 >> 1) << 1) & 0x3f), up5(effectBlendTableValue(3, s5, 20))];
  assert.deepEqual(px(52, 117), want);
  assert.deepEqual(px(52 + 33, 117 + 33), want, 'the full 34×34 cell');
  assert.deepEqual(px(52 + 34, 117), dst, 'nothing outside');
});

test('P2-DIGI-SCREEN-BLEND: blend-4 clips go through the 565 blending leaf (screen), not source-over', () => {
  const dst = [up5(4), up6(8), up5(2)];
  const { ctx, px } = pixelCtx(240, 400, dst);
  const src = { width: 108, height: 16, px: new Uint8ClampedArray(108 * 16 * 4) };
  for (let i = 0; i < 108 * 16; i += 1) src.px.set([up5(16), up6(32), up5(8), 255], i * 4);
  const plan = { kind: 'rop2-minigame', slot: 2, family: 'Digi', popup: 'play', origin: { ox: 120, oy: 200 }, draws: [
    { op: 'imageClip', src: 'i/IMG_MINI_02', child: 6, anchor: 9, mirror: 0x10, rot: 0, blendMode: 4, alpha255: 0xff, x: 13, y: -48, clipX: 0, clipY: 0, w: 12, h: 16, ox: 120, oy: 200 },
  ] };
  const audit = paintRoP2Minigame(ctx, plan, { images: { 'i/IMG_MINI_02': [null, null, null, null, null, null, src] } });
  assert.equal(audit.images[0].how, 'exact');
  const want = [up5(effectBlendTableValue(4, 16, 4)), up6((effectBlendTableValue(4, 16, 4) << 1) & 0x3f), up5(effectBlendTableValue(4, 8, 2))];
  assert.deepEqual(px(133, 152), want);
  assert.notDeepEqual(px(133, 152), [up5(16), up6(32), up5(8)], 'not an opaque copy of the source');
  assert.deepEqual(px(133 + 12, 152), dst, 'exactly 12 px wide');
});

/* --------------------------------------------- the shared strip fade -- */
// HUD-04 / S04-01: MiniGame_Render calls the SAME GameFrame_drawUI @0x42b0c
// (@0x686f0), which reads the SHARED _iSpaceFrm byte and steps it once per
// call. Cursor_doingOkKey @0x30e2c-@0x30e34 arms 4 inside Map_drawMap @0x45858,
// and the confirming GameFrame_Render immediately calls drawUI @0x4585c (alpha
// 95, storing 3 @0x42c8c-@0x42c90). EventMgr frames never call drawUI, so the
// first four minigame frames paint 135/175/215/255.
const ASSETS2 = resolve(ROOT, 'public', 'assets2');
const readJson2 = (name) => JSON.parse(readFileSync(resolve(ASSETS2, name), 'utf8'));
async function bootPack2Mini() {
  if (!existsSync(resolve(ASSETS2, 'manifest.json'))) throw new Error('assets2 must be staged (no silent skip)');
  const manifestJson = readJson2('manifest.json');
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {},
    roundRect() {}, fillText() {}, fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (n) => readJson2(n), href: 'http://localhost/?game=2' });
}
function drainSession(s, { park = false } = {}) {
  for (let n = 0; n < 6000; n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === null && s.funcQueue.length === 0) return;
    if (s.wait === 'minigame' || s.wait === 'gameover' || s.wait === 'credits') {
      if (park || s.wait !== 'minigame') return;
    }
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  throw new Error('drain exceeded 6000 steps');
}
function fakeMiniAssets() {
  const images = {};
  for (const [name, sizes] of Object.entries(ART_CHILD_SIZES)) {
    images[name] = sizes.map(([w, h], i) => ({ width: w, height: h, __name: name, __child: i }));
  }
  images['i/IMG_SPACE'] = [{ width: 240, height: 24, __name: 'i/IMG_SPACE', __child: 0 }];
  images['i/IMG_TIMER'] = [{ width: 99, height: 13, __name: 'i/IMG_TIMER', __child: 0 }];
  return { images, banks: images, sprites: {}, spriteImages: {}, texts: { 't/T_MINI': true } };
}
function alphaCtx(seen) {
  const paint = { globalAlpha: 1, fillStyle: '#000' };
  const c = {
    save: () => {}, restore: () => {}, beginPath: () => {}, fill: () => {}, stroke: () => {},
    moveTo: () => {}, lineTo: () => {}, roundRect: () => {}, rect: () => {}, fillRect: () => {},
    drawImage: (img, ...rest) => seen.push([(img && img.__name) || 'surface', paint.globalAlpha, ...rest]),
    translate: () => {}, rotate: () => {}, scale: () => {},
  };
  Object.defineProperty(c, 'globalAlpha', { get: () => paint.globalAlpha, set: (v) => { paint.globalAlpha = v; } });
  Object.defineProperty(c, 'fillStyle', { get: () => paint.fillStyle, set: (v) => { paint.fillStyle = v; } });
  return c;
}

test('P2-MINI-HUD-FADE: confirming room OK paints 95 and minigame frames run 135/175/215/255', requiresNative, async () => {
  const { word } = elf();
  assert.equal(word(0x30e2c), 0xe3a02004, 'Cursor_doingOkKey arms _iSpaceFrm = 4 on accept');
  assert.equal(word(0x45858), 0xeb006612, 'GameFrame_Render calls Map_drawMap (@0x5f0a8) before drawUI');
  assert.equal(word(0x4585c), 0xebfff4aa, 'GameFrame_Render immediately calls GameFrame_drawUI (@0x42b0c)');
  assert.equal(word(0x686f0), 0xebff6905, 'MiniGame_Render calls the shared drawUI @0x42b0c');
  assert.equal(word(0x42c8c), 0xc2433001, 'drawUI steps the byte once per call (subgt)');
  assert.equal(word(0x42c90), 0xc5c93000, '... and stores it back (strbgt)');
  // the real route: scene 93 door event 2 accepts OK and hands to scene 92 slot 8
  const boot = await bootPack2Mini();
  const s = boot.session;
  boot.enterScene(93);
  drainSession(s);
  assert.equal(s.wait, null, 'scene 93 settles to idle');
  assert.equal(s.dispatchEvent(2, 2), true, 'door event 2 accepts the OK');
  boot.noteSpaceFlash(); // the host arm (app.js mirrors Cursor_doingOkKey @0x30e34)
  const okRoom = await boot.renderRoom({ frameOwnerHold: true });
  assert.equal(okRoom.drawUI.alpha255, 95, 'confirming GameFrame_Render @0x4585c paints alpha 95');
  drainSession(s, { park: true });
  assert.equal(s.wait, 'minigame');
  assert.equal(s.pendingRequest.slot, 8);
  assert.equal(boot.spaceFlashFrames(), 4, 'EventMgr frames never call drawUI: room-OK decrement debt stays pending until next drawUI');
  // Drive four rendered minigame frames through the real app.js host (mountRoP2Minigame + rop2GameSlice + paintRoP2MiniFrame):
  const seen = [];
  const host = createRealRoP2HostContext({
    session: s,
    customRenderer: { ctx: alphaCtx(seen) },
    customBoot: boot,
    artDelivery: 'deferred',
    initialPumpTs: 1000,
  });
  host.mount();
  await host.deliverArt(fakeMiniAssets());
  const paintAlphas = [];
  const planAlphas = [];
  let ts = 1000;
  for (let k = 0; k < 4; k += 1) {
    seen.length = 0;
    ts += 50;
    host.pump(ts);
    const audit = JSON.parse(host.canvas.dataset.rop2MiniPaint);
    assert.ok(audit, `minigame frame ${k}: painted`);
    const frameStripDraws = seen.filter((e) => e[0] === 'i/IMG_SPACE').map((e) => e[1]);
    assert.equal(frameStripDraws.length, 2, `minigame frame ${k}: top and bottom strips drawn`);
    paintAlphas.push(...frameStripDraws);
    planAlphas.push(...frameStripDraws.map((a) => Math.round(a * 255)));
  }
  assert.deepEqual(planAlphas, [135, 135, 175, 175, 215, 215, 255, 255], 'the first four minigame frames run 135/175/215/255 after room OK 95');
  assert.deepEqual(paintAlphas, planAlphas.map((a) => a / 255), 'both blits ride at the live alpha on every frame');
  assert.equal(boot.spaceFlashFrames(), 0, 'consumed: nothing leaks a stale flash into the returning room (steady 255 by the pinned formula)');
});

test('P2-MINI-HUD-FADE-HOST: minigame frame steps spaceFlash per rendered frame, not per raw game slice or rAF repaint (MiniGame_Render @0x686f0 -> GameFrame_drawUI @0x42c80)', async () => {
  const appSrc = readFileSync(resolve(ROOT, 'src', 'packs', 'rop2', 'adapters', 'minigames.js'), 'utf8');
  assert.match(appSrc, /spaceFrm:\s*spaceFrm\s*\?\?\s*0,/,
    'the minigame feed passes the retained pre-decrement frame counter into describeRoP2MinigameDraw');
  assert.match(appSrc, /mini\.lastDrawnSlice\s*!==\s*currentSlice[\s\S]*?c\.rop2\.stepSpaceFlash\?\.\(\)/,
    'paintRoP2MiniFrame steps spaceFlash only when a new game slice is rendered');
  const frameSrc = readFileSync(resolve(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
  assert.match(frameSrc, /if \(mini\.artPending\) return/,
    'rop2GameSlice does not consume render steps while art is pending');

  // Multiple paints without game slices retain the same alpha across repeated browser rAF repaints
  const boot = await bootPack2Mini();
  boot.noteSpaceFlash();
  assert.equal(boot.spaceFlashFrames(), 4);
  const mg = createMiniGame(8, boot.session.minigameCreateCtx(8));
  const assets = fakeMiniAssets();
  const seenAlphas = [];
  for (let rep = 0; rep < 5; rep += 1) {
    const plan = describeRoP2MinigameDraw(mg, { spaceFrm: boot.spaceFlashFrames() });
    paintRoP2Minigame(alphaCtx([]), plan, assets);
    seenAlphas.push(boot.spaceFlashFrames());
  }
  assert.deepEqual(seenAlphas, [4, 4, 4, 4, 4], 'repeated browser repaints without a game slice do not consume space flash');

  // Actual mount/pump/slice/painter ordering test:
  // Evaluates actual mountRoP2Minigame, deferred-art completion, rop2Pump, rop2GameSlice, and paintRoP2MiniFrame (GameFrame_drawUI @0x42ba0-0x42c90)
  function createTestHostContext({ initialSpaceFrm = 4, artDelivery = 'deferred' } = {}) {
    let sf = initialSpaceFrm;
    const seenDraws = [];
    const ctx = alphaCtx(seenDraws);
    const renderer = { ctx };
    const session = new Rop2GameSession({
      maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK, clearCount: 0,
    });
    session.pendingRequest = { type: 'minigame', slot: 8 };
    session.wait = 'minigame';

    const host = createRealRoP2HostContext({
      session,
      customRenderer: renderer,
      customBoot: {
        spaceFlashFrames: () => sf,
        stepSpaceFlash: () => { if (sf > 0) sf -= 1; return sf; },
      },
      artDelivery,
      initialPumpTs: 1000,
    });

    const lastAlpha = () => {
      if (host.canvas.dataset.rop2MiniArt === 'pending') return null;
      const spaceDraws = seenDraws.filter((e) => e[0] === 'i/IMG_SPACE');
      if (spaceDraws.length === 0) return null;
      return Math.round(spaceDraws[spaceDraws.length - 1][1] * 255);
    };

    return {
      host,
      spaceFlashFrames: () => sf,
      lastAlpha,
      seenDraws,
    };
  }

  // 1. Two pending-art slices occur while art is loading:
  const t1 = createTestHostContext({ initialSpaceFrm: 4, artDelivery: 'deferred' });
  t1.host.mount();
  t1.host.slice();
  t1.host.slice();
  assert.equal(t1.spaceFlashFrames(), 4, 'pending art slices do not consume flash counter');
  t1.host.paint();
  assert.equal(t1.lastAlpha(), null, 'paint skipped while art is pending');

  // 2. Art delivered, then 100 ms pump intervals (two slices before first drawable paint, two slices per paint):
  await t1.host.deliverArt(assets);
  const alphasAt100ms = [];
  let ts = 1000;
  for (let pump = 0; pump < 5; pump++) {
    ts += 100;
    t1.host.pump(ts);
    alphasAt100ms.push(t1.lastAlpha());
  }
  assert.deepEqual(alphasAt100ms, [95, 135, 175, 215, 255],
    'two slices before first drawable paint still yields pre-decrement 95, then 135, 175, 215, 255 at 100ms pump intervals');
  assert.equal(t1.spaceFlashFrames(), 0, 'fully consumed to 0 after fade ramp');

  // 3. Early paint before any slices run + repeated early paint:
  const t2 = createTestHostContext({ initialSpaceFrm: 4, artDelivery: 'immediate' });
  await t2.host.mount();
  t2.host.getMini().art = assets;
  t2.host.paint();
  assert.equal(t2.lastAlpha(), 95, 'early paint draws pre-decrement 95 on its first call (GameFrame_drawUI @0x42ba0)');
  assert.equal(t2.spaceFlashFrames(), 3, 'stores counter 3 (@0x42c90)');
  t2.host.paint();
  assert.equal(t2.lastAlpha(), 95, 'repeated early paint retains 95 across repaints without new slice');
  assert.equal(t2.spaceFlashFrames(), 3, 'counter remains 3');
  const earlyThenSlices = [];
  for (let f = 0; f < 4; f++) {
    t2.host.slice();
    t2.host.paint();
    earlyThenSlices.push(t2.lastAlpha());
  }
  assert.deepEqual(earlyThenSlices, [135, 175, 215, 255], 'subsequent sliced frames proceed through 135, 175, 215, 255 without repeating 95');

  // 4. Repeated browser repaints on the same slice:
  const t3 = createTestHostContext({ initialSpaceFrm: 4, artDelivery: 'immediate' });
  await t3.host.mount();
  t3.host.getMini().art = assets;
  t3.host.slice();
  const repeatedOnSlice = [];
  for (let rep = 0; rep < 5; rep++) {
    t3.host.paint();
    repeatedOnSlice.push(t3.lastAlpha());
  }
  assert.deepEqual(repeatedOnSlice, [95, 95, 95, 95, 95], 'repeated paints on same slice retain pre-decrement 95');
  assert.equal(t3.spaceFlashFrames(), 3, 'counter consumed only once for the frame');

  // 5. Guard: the modular slice owner never blindly consumes the flash
  // counter per slice; only the paint owner (readRop2MiniSpaceFrame) steps it.
  const frameSrc2 = readFileSync(resolve(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
  assert.doesNotMatch(frameSrc2, /if \(mini\.slices > 0\)[^\n]*stepSpaceFlash/,
    'no blind slice consumption remains in the modular frame loop');
});

/* ------------------------------------------------------------------- host - */
test('P2-MTC-01: the host charges uncapped stall wall time into the minigame ctx clock under PLAY', () => {
  // MiniGame_Timing_drawTimer's running arm @0x660b0-0x660dc samples
  // MC_knlCurrentTime TWICE per draw (wall clock, no cap): a 1000 ms
  // foreground stall sheds nothing natively. The ctx model
  // (displaySeconds/remainingMs from the fed nowMs) is arithmetically exact;
  // only the host feed was capped (50 ms slices of a 250 ms-clamped pump),
  // so the MFX-001 spillover rides rop2Mini.clockMs while PLAY is up.
  const appSrc = readFileSync(resolve(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
  assert.match(appSrc, /mini\.clockMs \+= sliceMs;/,
    'the admitted frame interval rides the ctx clock feed');
  // S18-R3-02: the per-slot drawTimer samples the Render clock (after
  // Process/KeyProc), so the frame-head clock feed and the PLAY advance now
  // differ by the Process/Render span of the same frame.
  assert.match(appSrc, /c\.rop2MiniStep\(\{ type: 'tick', nowMs: active\.clockMs \+ Math\.floor\(readRop2WallMs\(c\) - frameHeadAt\), frames: 1 \}\);/,
    'the per-slot renderer ticks with the Render-time clock sample');
  // MiniGame_Timing_drawTimer 0x660b8/0x660dc and GameFrame_getCurRemainTime
  // 0x43094 read wall time without capping a delayed callback. Exercise the
  // real Process+paint path instead of bounding the distance between strings.
  const host = timedHost({ slot: 8, start: 1000, head: 1050 });
  host.frame();
  host.now = 3050;
  host.frame(2000);
  assert.equal(host.state.nowMs, 3050, 'ctx retains the full 2000 ms stall');
  assert.equal(host.state.popup, 'play');
  assert.equal(host.session.game.timer2.elapsedMs, 102050, 'chapter charges the same uncapped stall');
  assert.equal(host.session.game.playTimeMs, 102050, 'playtime charges the same uncapped stall');
  assert.doesNotMatch(appSrc, /rop2ChargeStallSpillover/, 'no capped spillover branch remains');
});

test('P2-MTC-01 launch sites: shipped content mounts Timing slots 4 (scene 41) and 8 (scene 92)', () => {
  // Reachability anchor for the countdown fix: scene 41 chunk 12 runs
  // op20 [4,255] and scene 92 chunk 0 runs op20 [8,255] (raw operand bytes;
  // room 13/37 in the verify report's regenerated maps.json numbering).
  const mapsFile = resolve(ROOT, 'public/assets2/maps.json');
  if (!existsSync(mapsFile)) return;
  const mapsJson = JSON.parse(readFileSync(mapsFile, 'utf8'));
  const op20Of = (sceneId, chunkId) => {
    const scene = mapsJson.scenes.find((s) => s.id === sceneId);
    const chunk = scene.functions.chunks.find((c) => c.id === chunkId);
    const ins = decodeRoP2Function(chunk.hex, { mapId: sceneId, chunkId });
    return ins.find((i) => i.opcode === 20);
  };
  assert.deepEqual([...op20Of(41, 12).operands], [4, 255]);
  assert.deepEqual([...op20Of(92, 0).operands], [8, 255]);
});

test('P2-MINI-KEY-LATCH: the real modular host keeps ONE key per frame (MiniGame_KeyPressed @0x640d4)', async () => {
  const session = new (await import('../../../src/packs/rop2/application/vm.js')).Rop2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: (await import('../../../src/game/registry.js')).ROP2_PACK, clearCount: 0,
  });
  session.pendingRequest = { type: 'minigame', slot: 2 };
  session.wait = 'minigame';
  const h = createRealRoP2HostContext({ session });
  await h.mount();
  h.paint(); // draw the intro frame once: firstRenderDone gates the loader's key drop
  h.getMini().state = stepMiniGame(h.getMini().state, KEY.OK).state; // dismiss the intro popup
  h.key('9'); h.key('6');                 // two keydowns before one frame
  assert.deepEqual(h.getMini().state.digits, [-1, -1, -1], 'nothing applied before the frame');
  h.slice();
  assert.deepEqual(h.getMini().state.digits, [9, -1, -1], 'only the first latched key survives');
  h.key('6'); h.slice();
  assert.deepEqual(h.getMini().state.digits, [9, 6, -1]);
});

/* --------------------------------- ANA-01 / P2-BALPUZ-01: the popup arrow
 * blinks on the GLOBAL MainFrame[0], not a per-mount counter.
 * EventMgr_drawDnArrow @0x39ec4 samples the live word every call
 * (bl MainFrame_Get @0x2e61c + ldr r2,[r0] @0x39edc; %10 via smull
 * @0x39ee0/magic 0x66666667 @0x39f4c, visible iff <= 4 @0x39efc), and
 * LoadMiniGame @0x67ce0 / LoadRes / Initialize / SetPop never reset it —
 * the phase continues across the mount. MainFrame_Process @0x5bf9c steps
 * it every main-loop frame (timerCB @0x68c80 calls Process before Render)
 * with old > 1000 -> 0 (cmp #0x3e8 @0x5bfac). */
test('ANA-01/P2-BALPUZ-01: createMiniGame seeds the popup blink from the live MainFrame[0]', () => {
  const ana = createMiniGame(1, { answer: [1, 2, 3, 4], nowMs: 0, gameFrameCount: 7 });
  assert.equal(ana.frameCount, 7, 'Ana slot 1 inherits the mount-time counter');
  const puzzle = createMiniGame(7, { nowMs: 0, gameFrameCount: 123 });
  assert.equal(puzzle.frameCount, 123, 'Puzzle slot 7 inherits the mount-time counter');
  const balance = createMiniGame(6, { rng: () => 0, nowMs: 0, gameFrameCount: 1001 });
  assert.equal(balance.frameCount, 1001, 'Balance slot 6 inherits the mount-time counter');
  assert.equal(createMiniGame(7, { nowMs: 0 }).frameCount, 0, 'an unseeded mount still starts at 0');
});

test('ANA-01: the minigame frame counter wraps >1000 -> 0 (MainFrame_Process @0x5bf9c parity)', () => {
  let st = createMiniGame(7, { nowMs: 0, gameFrameCount: 1000 });
  st = stepMiniGame(st, { type: 'tick', nowMs: 0, frames: 1 }).state;
  assert.equal(st.frameCount, 1001);
  st = stepMiniGame(st, { type: 'tick', nowMs: 0, frames: 1 }).state;
  assert.equal(st.frameCount, 0, 'old > 1000 wraps to 0, like stepMainFrame');
  st = stepMiniGame(st, { type: 'tick', nowMs: 0, frames: 1 }).state;
  assert.equal(st.frameCount, 1);
});

test('ANA-01/P2-BALPUZ-01: the popup arrow blinks on the LIVE session counter (%10<=4 @0x39efc)', () => {
  // Mount slot 1 with session frame 7, advance one frame: native MainFrame
  // is 8 -> 8%10=8 > 4 -> hidden; the per-mount counter showed it (1%10<=4).
  const s = new Rop2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  for (let i = 0; i < 7; i += 1) s.stepMainFrame();
  assert.equal(s.gameFrameCount, 7);
  assert.equal(s.minigameCreateCtx(1).gameFrameCount, 7, 'the mount ctx carries the live counter');
  let mg = createMiniGame(1, { ...s.minigameCreateCtx(1), nowMs: 0 });
  assert.equal(mg.frameCount, 7, 'the mount inherits the live counter');
  s.stepMainFrame();
  mg = stepMiniGame(mg, { type: 'tick', nowMs: 0, frames: 1 }).state;
  assert.equal(s.gameFrameCount, 8);
  assert.equal(mg.frameCount, 8, 'seeded counter stays in lockstep with the session');
  const popupOf = (state, env) => describeRoP2MinigameDraw(state, env).draws.find((d) => d.op === 'popup');
  assert.equal(popupOf(mg, { gameFrameCount: s.gameFrameCount }).arrow.visible, false, '8%10=8 > 4: hidden like the original');
  assert.equal(popupOf(mg, { gameFrameCount: 3 }).arrow.visible, true, '3%10<=4: visible');
  assert.equal(popupOf(mg, {}).arrow.visible, false, 'the seeded local count drives the blink when the host feeds nothing');
  // The live feed overrides a stale local count (done-dwell: local ticks
  // stop while MainFrame_Process keeps stepping).
  const stale = { ...mg, frameCount: 1 };
  assert.equal(popupOf(stale, { gameFrameCount: 8 }).arrow.visible, false, 'live 8 wins over stale local 1');
});

test('ANA-01-HOST: paintRoP2MiniFrame feeds the live MainFrame counter into the popup plan', () => {
  const appSrc = readFileSync(resolve(ROOT, 'src', 'packs', 'rop2', 'adapters', 'minigames.js'), 'utf8');
  assert.match(appSrc, /gameFrameCount: c\.rop2\.session\?\.gameFrameCount/,
    'the minigame paint feed reads the live session counter into describeRoP2MinigameDraw');
});

/* --------------------------------- DGI-001: the generated answers draw
 * from the native UM_Random ring, not an LCG.
 * UM_Random @0x75e6c: 31-word ring @[0x8d4e4,0x8d560), front *0x8d560 =
 * 0x8d4f0 (idx 3), rear *0x8d564 = 0x8d4e4 (idx 0), step *front += *rear
 * (0x75e9c add / 0x75ea0 str), out = sum>>1 (0x75ea8 lsr); both pointers
 * wrap at end *0x8bc78 = 0x8d560 back to base *0x8bc7c = 0x8d4e4.
 * UM_Rand(lo,hi) @0x75ef0 = lo + raw%(hi-lo+1) via __aeabi_uidivmod
 * (0x75f00 rsb / 0x75f04 add / 0x75f08 bl / 0x75f0c add). No seed routine
 * exists (no Srand/Seed symbol; only UM_Rand calls UM_Random) — the
 * stream is fixed from process start. All vectors below were executed
 * from the shipped words on Unicorn (pristine state). */
const RO_P2_RNG_VECTORS = Object.freeze({
  raw8: Object.freeze([0x7be9c1bd, 0x088aa102, 0x3d38509b, 0x746b9fbe, 0x2d04417f, 0x775d4351, 0x53c48d96, 0x02b26e0b]),
  r19x8: Object.freeze([7, 1, 2, 9, 2, 4, 1, 8]),
  camPairs: Object.freeze([[-2, 2], [-4, 5], [-4, 4], [-5, 1]]), // 4x [UM_Rand(-5,0), UM_Rand(-5,5)]
  bal: Object.freeze([-7, -4, -6, -2]), // 4x UM_Rand(-10,10)
  tim: Object.freeze([9, 6, 7, 2, 7, 9]), // 6x UM_Rand(0,11)
  wrapRaw24: Object.freeze([0x3a6ab4bf, 0x3c4bc289, 0x2657a9a9, 0x4e68589b, 0x09648aa6, 0x3fc489bb, 0x1c1b715c, 0x054e4c63, 0x484f2abd, 0x5953c1f8, 0x79b9ec22, 0x75536c3d]), // raw[24:36]: front wraps at draw 28
  ana: Object.freeze([1, 0, 1, 2]),
  digi: Object.freeze([2, 4, 1]),
});
const freshRoP2Rng = () => new Rop2GameSession({
  maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: ROP2_PACK, clearCount: 0,
}).rng;

test('P2-DIGI-ANSWER-STREAM: pristine answers match the executed ring (Ana [1,0,1,2], Digi [2,4,1])', () => {
  // Reached via scene 49 chunk 15 off 85 op71[50,0,1] (switch-50 tail:
  // bl Ana_CreateNumber @0x41c90 then b Digi_CreateNumber @0x41c98) and
  // consumed at chunk 16 off 9 op20[3,1] (Digi) / scene 51 op20[1,0] (Ana).
  const s = new Rop2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.ensureRop2Answers();
  assert.deepEqual([...s.game.analogKey0], [...RO_P2_RNG_VECTORS.ana], 'Ana_CreateNumber @0x64b34 on the pristine ring');
  assert.deepEqual([...s.game.digitKey0], [...RO_P2_RNG_VECTORS.digi], 'Digi_CreateNumber @0x64ca4 on the pristine ring');
});

test('P2-UMRAND-STREAM: the session RNG replays the executed UM_Rand vectors (raw + ranges + wrap)', () => {
  const raw = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 8 }, () => raw.next()), [...RO_P2_RNG_VECTORS.raw8], 'UM_Random @0x75e6c raw words');
  const r19 = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 8 }, () => r19(1, 9)), [...RO_P2_RNG_VECTORS.r19x8]);
  const cam = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 4 }, () => [cam(-5, 0), cam(-5, 5)]), RO_P2_RNG_VECTORS.camPairs.map((p) => [...p]), 'Map_procCamera shake pair @0x60b18/@0x60b2c');
  const bal = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 4 }, () => bal(-10, 10)), [...RO_P2_RNG_VECTORS.bal], 'MiniGame_Initialize @0x67ab8 (slots 6/9)');
  const tim = freshRoP2Rng();
  assert.deepEqual(Array.from({ length: 6 }, () => tim(0, 11)), [...RO_P2_RNG_VECTORS.tim], 'Timing_createNum @0x65c88 (0,11)');
  const wrap = freshRoP2Rng();
  for (let i = 0; i < 24; i += 1) wrap.next();
  assert.deepEqual(Array.from({ length: 12 }, () => wrap.next()), [...RO_P2_RNG_VECTORS.wrapRaw24], 'raw[24:36]: the front wrap at draw 28');
});

test('P2-UMRAND-NATIVE-WORDS: ring mechanics, mapping and init table pinned to the shipped words', requiresNative, async () => {
  const { word } = elf();
  assert.equal(word(0x75e9c), 0xe0870000, '*front += *rear @0x75e9c');
  assert.equal(word(0x75ea0), 0xe4820004, 'store + front++ @0x75ea0');
  assert.equal(word(0x75ea8), 0xe1a000a0, 'out = sum>>1 @0x75ea8');
  assert.equal(word(0x75f00), 0xe0641005, 'span rsb @0x75f00');
  assert.equal(word(0x75f04), 0xe2811001, 'span +1 @0x75f04');
  assert.equal(word(0x75f08), 0xeb002f92, 'bl __aeabi_uidivmod @0x75f08');
  assert.equal(word(0x75f0c), 0xe0810004, 'lo + rem @0x75f0c');
  assert.equal(word(0x8d560), 0x8d4f0, 'front init idx 3');
  assert.equal(word(0x8d564), 0x8d4e4, 'rear init idx 0');
  assert.equal(word(0x8bc78), 0x8d560, 'ring end');
  assert.equal(word(0x8bc7c), 0x8d4e4, 'ring base');
  const { PACK2_NATIVE_RANDOM_INITIAL } = await import("../../../src/packs/rop2/domain/native-random.js");
  assert.deepEqual([...PACK2_NATIVE_RANDOM_INITIAL],
    Array.from({ length: 31 }, (_, i) => word(0x8d4e4 + 4 * i)), 'the init table is the shipped .data');
});

/* --------------------------------- DGI-003: the mode-1 resume frame
 * unpauses WITHOUT accruing.
 * MiniGame_Render PLAY tail past the @0x6878c gate: getTimerPause @0x68790,
 * TimerPause(0) @0x687f0/@0x687f4, fallthrough b drawTimer(1) @0x687f8.
 * TimerPause(0) only stamps MC_knlCurrentTime @0x79b6c into start+0x18
 * (@0x430f4 bl / @0x430f8 strd) — remain is DERIVED by
 * getCurRemainTime @0x43058 as limit-(banked+now-start), so the resume
 * frame accrues ~0. Unreachable at the Digi sites (timer off) but live on
 * other timed minigame routes (e.g. scene 109 op28[3] -> slot 7). */
test('DGI-003: the mode-1 resume frame unpauses without accruing (wall-time stamp, ~0)', () => {
  const s = new Rop2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  const runOp = (op, operands) => s.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
  runOp(28, [3]); // 180000 ms chapter timer, running
  runOp(20, [7, 0]); // parse frame @0x3ec94 parks op20; next tickEvent @0x3fa6c latches TimerPause(1) @0x67cf0/0x67cf4
  assert.equal(s.wait, 'yield', 'parse frame parked on yield');
  assert.equal(s.game.timer2.paused, false);
  s.tick(0);
  assert.equal(s.wait, 'minigame');
  assert.equal(s.game.timer2.paused, true, 'load pause latched');
  assert.equal(s.advanceGameClock(50, 1), null, 'resume frame: unpause + poll, accrue ~0');
  assert.equal(s.game.timer2.paused, false, 'RESUMED @0x687f0');
  assert.equal(s.game.timer2.elapsedMs, 0, 'TimerPause(0) stamps wall time; the derived remain is unchanged');
  assert.equal(s.game.playTimeMs, 50, 'playtime still runs on the resume frame (SP3: no minigame PlaytimePause caller)');
  assert.equal(s.advanceGameClock(50, 1), null, 'the next PLAY frame accrues');
  assert.equal(s.game.timer2.elapsedMs, 50);
});

test('DGI-003-NATIVE-WORDS: resume tail and stamp pinned to the shipped words', requiresNative, () => {
  const { word } = elf();
  assert.equal(word(0x687f0), 0xe3a00000, 'mov r0,#0 @0x687f0');
  assert.equal(word(0x687f4), 0xebff6a31, 'bl GameFrame_TimerPause @0x687f4');
  assert.equal(word(0x687f8), 0xeaffffe7, 'b drawTimer(1) tail @0x687f8 (no accrual between)');
  assert.equal(word(0x430f4), 0xeb00da9c, 'bl MC_knlCurrentTime @0x430f4');
  assert.equal(word(0x430f8), 0xe1c401f8, 'strd start+0x18 @0x430f8');
});
});

// --- tests/rop2-parity-primitives.test.js ---
await __suiteDescribe("rop2-parity-primitives", async () => {
/** Pack-2 (검은방 2) native-parity pins — the DM_* DRAWING PRIMITIVES.
 *
 *  Native: .analysis/rop2/native/assets/guest/libroomofprey2.arm32. Golden
 *  vectors: tests/fixtures/rop2-parity-primitives/native-vectors.json,
 *  produced by tools/rop-audit/rop2-primitives-cpu.py — unicorn running the
 *  guest's own DM_Initialize (565 arm, blend tables) and then each routine on
 *  a 240x400 RGB565 framebuffer seeded with a xorshift32 stream: DM_FillRectRGB,
 *  DM_FillRectAlphaRGB, DM_FillRectBlendingRGB, DM_FillRectBlendingAlphaRGB,
 *  DM_DrawRectRGB, DM_DrawRectAlphaRGB, DM_DrawRectBlendingAlphaRGB,
 *  DM_FillRoundRectRGB, DM_DrawLineRGB (edge/negative/odd/clipped args), the
 *  MenuFrame helpers built on them (drawPopupFrame_XYWH styles 0/1/2,
 *  drawRoundLineRect, drawSelRectColor, drawMenuSelRect, drawEdgeDrawBox,
 *  drawItemDscBox, drawSideGraBox, drawScrollBar, drawArrow),
 *  QuickMenu_drawSelRoundRect, EventMgr_drawDscBox / drawNameBox, plus
 *  DM_ProcPixelBlending on single words and MC_grpGetPixelFromRGB (the pen
 *  every fill and HF glyph stores). src/render/rop2/prim565.js must reproduce
 *  every resulting framebuffer byte for byte (sha256 over the 565 words).
 *
 *  What this file pins as FIXED:
 *   1. every pack-2 fill colour is the packed 565 word, expanded like every
 *      pack-2 raster (bit replication) — '#1e2217' is 0x1902 → '#182010';
 *      no 8-bit colour reaches the canvas un-quantised (glyph pens included);
 *   2. DM_FillRectAlphaRGB is the 565 integer lerp (a = pct*255/100, no
 *      clamp), not canvas source-over — pct 100 is NOT opaque (it
 *      re-quantises: '#444738' paints '#424531');
 *   3. DM_FillRoundRectRGB is the integer arc test + three bands (the arc
 *      pixels ride DM_ProcPixelBlending even at pct 100, losing the low green
 *      bit), never an anti-aliased canvas roundRect;
 *   4. DM_DrawRectRGB / DM_DrawLineRGB are the kernel Bresenham walkers;
 *   5. the MenuFrame composites keep their own band colours and corner rules
 *      (edge boxes / round-line rects never touch their four corners; the
 *      DSC sheet rows sit at y..y+2 with the body from y+3; the popup frame's
 *      style-1 table is 898989/575757/292929 for every caller);
 *   6. the painters (menu / title / select / secondary / collection /
 *      minigame / gameover / credits / quickmenu / boot HUD + dialogue)
 *      reach these primitives — a painted op equals the native vector.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const ELF = fs.readFileSync(BIN);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-primitives', 'native-vectors.json'), 'utf8'));
const u32 = (va) => ELF.readUInt32LE(va);
const W = 240; const H = 400;

/* ------------------------------------------------------------ harness */

const seedCache = new Map();
/** The generator's framebuffer seed: xorshift32 (13/17/5), word = state >>> 16. */
function seedWords(seed) {
  if (!seedCache.has(seed)) {
    let s = (seed >>> 0) || 1;
    const out = new Uint16Array(W * H);
    for (let i = 0; i < W * H; i += 1) {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      out[i] = s >>> 16;
    }
    seedCache.set(seed, out);
  }
  return seedCache.get(seed).slice();
}
const sha = (words) => crypto.createHash('sha256').update(Buffer.from(words.buffer, words.byteOffset, words.byteLength)).digest('hex');

/** UM_Rand replay: the harness recorded every native UM_Rand(lo, hi) call as
 *  [lo, hi, value]; the port must ask for the same inclusive ranges, in the
 *  same order, and gets the recorded values back. */
let currentCase = null;
function replayRand() {
  const log = currentCase?.rand ?? [];
  let k = 0;
  return (lo, hi) => {
    assert.ok(k < log.length, `UM_Rand call #${k} beyond the native log`);
    const [elo, ehi, v] = log[k];
    assert.deepEqual([lo, hi], [elo, ehi], `UM_Rand call #${k} range`);
    k += 1;
    return v;
  };
}

const FN = {
  DM_ProdLcdMosaic: (fb, x, y, w, h, block) => P.dmProdLcdMosaic(fb, x, y, w, h, block, replayRand()),
  DM_FillRectRGB: P.dmFillRectRGB,
  DM_FillRectAlphaRGB: P.dmFillRectAlphaRGB,
  DM_FillRectBlendingRGB: P.dmFillRectBlendingRGB,
  DM_FillRectBlendingAlphaRGB: P.dmFillRectBlendingAlphaRGB,
  DM_DrawRectRGB: P.dmDrawRectRGB,
  DM_DrawRectAlphaRGB: P.dmDrawRectAlphaRGB,
  DM_DrawRectBlendingAlphaRGB: P.dmDrawRectBlendingAlphaRGB,
  DM_FillRoundRectRGB: P.dmFillRoundRectRGB,
  DM_DrawLineRGB: P.dmDrawLineRGB,
  MenuFrame_drawPopupFrame_XYWH: P.rop2MenuFramePopupXYWH,
  MenuFrame_drawRoundLineRect: P.rop2MenuFrameRoundLineRect,
  MenuFrame_drawSelRectColor: P.rop2MenuFrameSelRectColor,
  MenuFrame_drawMenuSelRect: P.rop2MenuFrameMenuSelRect,
  MenuFrame_drawEdgeDrawBox: P.rop2MenuFrameEdgeDrawBox,
  MenuFrame_drawItemDscBox: P.rop2MenuFrameItemDscBox,
  MenuFrame_drawSideGraBox: P.rop2MenuFrameSideGraBox,
  MenuFrame_drawScrollBar: P.rop2MenuFrameScrollBar,
  MenuFrame_drawArrow: P.rop2MenuFrameArrow,
  QuickMenu_drawSelRoundRect: P.rop2QuickMenuSelRoundRect,
  EventMgr_drawDscBox: P.rop2EventMgrDscBox,
  EventMgr_drawNameBox: (fb, x, y, _nameId, side, fade) => P.rop2EventMgrNameBox(fb, x, y, side, fade),
};

/** A strict 240x400 raster canvas double: opaque source-over fills only
 *  (a translucent canvas fill in the exact path is a bug and throws),
 *  getImageData/putImageData over the backing bytes, pure translations. */
class RasterCtx {
  constructor(words, { w = W, h = H } = {}) {
    this.canvas = { width: w, height: h };
    this.data = new Uint8ClampedArray(w * h * 4);
    if (words) {
      for (let i = 0; i < w * h; i += 1) {
        const [r, g, b] = P.rop2Expand565(words[i]);
        this.data.set([r, g, b, 255], i * 4);
      }
    }
    this.fillStyle = '#000000'; this.globalAlpha = 1; this.globalCompositeOperation = 'source-over';
    this.tx = 0; this.ty = 0; this.stack = []; this.fills = []; this.puts = [];
  }
  save() { this.stack.push([this.fillStyle, this.globalAlpha, this.globalCompositeOperation, this.tx, this.ty]); }
  restore() { const s = this.stack.pop(); if (s) [this.fillStyle, this.globalAlpha, this.globalCompositeOperation, this.tx, this.ty] = s; }
  translate(x, y) { this.tx += x; this.ty += y; }
  getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: this.tx, f: this.ty }; }
  fillRect(x, y, w, h) {
    if (this.globalAlpha !== 1 || this.globalCompositeOperation !== 'source-over') throw new Error(`raster double: translucent/composited fill (${this.globalAlpha}, ${this.globalCompositeOperation})`);
    const m = /^#([0-9a-f]{6})$/i.exec(this.fillStyle);
    if (!m) throw new Error(`raster double: fillStyle ${this.fillStyle}`);
    const v = parseInt(m[1], 16);
    let x0 = x + this.tx; let y0 = y + this.ty; let x1 = x0 + w; let y1 = y0 + h;
    if (x1 < x0) [x0, x1] = [x1, x0];
    if (y1 < y0) [y0, y1] = [y1, y0];
    this.fills.push([x, y, w, h, this.fillStyle]);
    for (let yy = Math.max(0, y0); yy < Math.min(this.canvas.height, y1); yy += 1) {
      for (let xx = Math.max(0, x0); xx < Math.min(this.canvas.width, x1); xx += 1) {
        this.data.set([v >> 16, (v >> 8) & 0xff, v & 0xff, 255], (yy * this.canvas.width + xx) * 4);
      }
    }
  }
  getImageData(x, y, w, h) {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let yy = 0; yy < h; yy += 1) {
      for (let xx = 0; xx < w; xx += 1) {
        const si = ((y + yy) * this.canvas.width + (x + xx)) * 4;
        out.set(this.data.subarray(si, si + 4), (yy * w + xx) * 4);
      }
    }
    return { width: w, height: h, data: out };
  }
  putImageData(img, x, y) {
    this.puts.push([x, y, img.width, img.height]);
    for (let yy = 0; yy < img.height; yy += 1) {
      for (let xx = 0; xx < img.width; xx += 1) {
        const di = ((y + yy) * this.canvas.width + (x + xx)) * 4;
        this.data.set(img.data.subarray((yy * img.width + xx) * 4, (yy * img.width + xx) * 4 + 4), di);
      }
    }
  }
  drawImage() {}
  beginPath() {}
  /** The framebuffer as 565 words (exact inverse of the replication). */
  words() {
    const n = this.canvas.width * this.canvas.height;
    const out = new Uint16Array(n);
    for (let i = 0; i < n; i += 1) {
      const d = this.data;
      out[i] = ((d[i * 4] >> 3) << 11) | ((d[i * 4 + 1] >> 2) << 5) | (d[i * 4 + 2] >> 3);
    }
    return out;
  }
}

const casesOf = (fn) => V.cases.filter((c) => c.fn === fn);
const findCase = (fn, args) => {
  const c = V.cases.find((k) => k.fn === fn && JSON.stringify(k.args) === JSON.stringify(args));
  assert.ok(c, `fixture carries ${fn}(${args.join(', ')})`);
  return c;
};

/* ------------------------------------------------------------ guest words */

test('guest words: the fixture is this ELF; DM_Initialize selects the 565 arm; the primitive leaves are the pinned bytes', () => {
  assert.equal(V.guestSha256, crypto.createHash('sha256').update(ELF).digest('hex'), 'vectors were generated from this guest');
  assert.equal(V.framebuffer.format, 'rgb565le');
  // DM_Initialize: strb #1 -> [_lcdG+0x86] (the 565 arm flag every leaf tests)
  assert.equal(u32(0x37f98), 0xe3a03001, 'mov r3,#1');
  assert.equal(u32(0x37fa4), 0xe5ce3086, 'strb r3,[lr,#0x86]');
  // MC_grpGetPixelFromRGB depth-16 arm: (R>>3)<<11 | (G>>2)<<5 | B>>3
  assert.deepEqual([u32(0x77eb8), u32(0x77ebc), u32(0x77ec0), u32(0x77ec4), u32(0x77ec8)],
    [0xe1a04144, 0xe1a051c5, 0xe1a061c6, 0xe1854284, 0xe1840586]);
  // DM_FillRectAlphaRGB: pct byte, 0 returns, a = pct*0xff*0x51eb851f>>37 & 0xff
  assert.equal(u32(0x33d1c), 0xe5dd704c, 'ldrb r7,[sp,#0x4c] (percent BYTE)');
  assert.equal(u32(0x33d68), 0xe00c0c97, 'mul ip,r7,ip (pct*0xff)');
  assert.equal(u32(0x33f74), 0x51eb851f, '/100 magic');
  assert.equal(u32(0x33e00), 0xe20cc0ff, 'and ip,ip,#0xff (no clamp)');
  // 565 arm: R (inv*R8 + a*S) & 0xf800, G >>5 & 0x7e0, B <<16 >>27
  assert.deepEqual([u32(0x33f1c), u32(0x33f2c), u32(0x33f38), u32(0x33f48)], [0xe2011b3e, 0xe021a19c, 0xe2066e7e, 0xe1815da5]);
  // DM_FillRoundRectRGB: arc pixels via memcpy (pct 0xff) or DM_ProcPixelBlending(mode 0)
  assert.equal(u32(0x37210), 0xe35300ff, 'cmp pct,#0xff');
  assert.equal(u32(0x3720c), 0xe3a02000, 'mode 0 into DM_ProcPixelBlending');
  assert.equal(u32(0x37240) >>> 24, 0xeb, 'bl DM_ProcPixelBlending');
  assert.equal(u32(0x371b8), 0xe1530009, 'cmp dx*dx+dy*dy, r*r (strict <)');
  // DM_ProcPixelBlending 565 arm: opaque iff alpha == 0xff; a6 = (alpha & 0xf8) >> 2
  assert.equal(u32(0x3334c), 0xe35500ff);
  assert.deepEqual([u32(0x33360), u32(0x33368)], [0xe20500f8, 0xe1a00120]);
  // DM_FillRectBlendingAlphaRGB: opaque iff alpha>>3 > 30
  assert.equal(u32(0x34304), 0xe359001e);
  // DM_DrawRectRGB -> MC_grpDrawRect(x, y, w-1, h-1)
  assert.deepEqual([u32(0x36a44), u32(0x36a60)], [0xe2455001, 0xe2473001]);
  // MenuFrame_drawPopupFrame_XYWH style-1 literals + style-2 edge
  assert.deepEqual([u32(0x62774), u32(0x62778), u32(0x6277c), u32(0x62780)], [0x383838, 0x898989, 0x575757, 0x292929]);
  // drawMenuSelRect palette + PERCENT 100
  assert.deepEqual([u32(0x62eac), u32(0x62eb0), u32(0x62eb4), u32(0x62eb8)], [0x444738, 0xe1bd76, 0x1e2217, 0x505342]);
  assert.equal(u32(0x62e94), 0xe3a0c064);
  // drawItemDscBox / EventMgr_drawDscBox: the same five literals
  assert.deepEqual([0x62a38, 0x62a3c, 0x62a40, 0x62a44, 0x62a48].map(u32), [0x4b4d4b, 0x898989, 0x575757, 0x292929, 0x080808]);
  assert.deepEqual([0x39d94, 0x39d98, 0x39d9c, 0x39da0, 0x39da4].map(u32), [0x4b4d4b, 0x898989, 0x575757, 0x292929, 0x080808]);
  // QuickMenu_drawSelRoundRect colours
  assert.deepEqual([u32(0x6ee70), u32(0x6ee74)], [0x151611, 0x9a9d8d]);
  // HF_SetColor packs the pen through MC_grpGetPixelFromRGB; HF_DrawPixel memcpys it
  assert.equal(u32(0x52c88), 0xeb009476, 'bl MC_grpGetPixelFromRGB');
});

/* ------------------------------------------------------------ vectors */

test('every native framebuffer vector replays byte-exact through prim565 (array framebuffer)', () => {
  assert.ok(V.cases.length >= 900, `${V.cases.length} vectors`);
  const byFn = new Map();
  for (const c of V.cases) {
    const f = FN[c.fn];
    assert.ok(f, `a prim565 twin for ${c.fn}`);
    const words = seedWords(c.seed);
    currentCase = c;
    f(P.rop2ArrayFb565(W, H, words), ...c.args);
    const got = sha(words);
    if (got !== c.sha256) {
      const seed = seedWords(c.seed);
      let changed = 0;
      for (let i = 0; i < W * H; i += 1) if (seed[i] !== words[i]) changed += 1;
      assert.fail(`${c.fn}(${c.args.join(', ')}) seed ${c.seed}: native changed ${c.changed} words (box ${c.box}), prim565 changed ${changed}`);
    }
    byFn.set(c.fn, (byFn.get(c.fn) ?? 0) + 1);
  }
  for (const fn of Object.keys(FN)) assert.ok(byFn.get(fn) > 0, `${fn} has vectors`);
  // the vectors actually exercise pixels (not a no-op fixture)
  assert.ok(V.cases.filter((c) => c.changed > 0).length > 750);
});

test('DM_ProcPixelBlending: 3000 single-word native results (18 modes, alpha 0..255 incl. 247/248/254/255)', () => {
  assert.equal(V.procPixelBlending.length, 3000);
  for (const [src, dst, mode, alpha, out] of V.procPixelBlending) {
    assert.equal(P.rop2ProcPixelBlending(src, dst, mode, alpha), out, `src ${src} dst ${dst} mode ${mode} alpha ${alpha}`);
  }
});

test('MC_grpGetPixelFromRGB: every pack-2 fill / pen colour packs to the native word; the canvas colour is its replication', () => {
  assert.ok(V.pack565.length > 200);
  for (const [rgb, word] of V.pack565) {
    assert.equal(P.rop2Pack565(rgb), word, `0x${rgb.toString(16)}`);
    const [r, g, b] = P.rop2Expand565(word);
    assert.equal(P.rop2Quantize888(rgb), (r << 16) | (g << 8) | b);
    assert.equal(P.rop2Pack565(P.rop2Quantize888(rgb)), word, 'the expansion round-trips to the same word');
  }
  assert.equal(P.rop2Pack565(0x1e2217), 0x1902);
  assert.equal(P.rop2Css565('#1e2217'), '#182010');
  assert.equal(P.rop2Css565('#ffffff'), '#ffffff');
  assert.equal(P.rop2Css565('#000000'), '#000000');
  assert.equal(P.rop2Css565('#e1bd76'), '#e7be73', '0xe1bd76 -> 0xe5ee -> (28,47,14) replicated');
  assert.equal(P.rop2Css565('rgb(14,17,12)'), '#081008', 'the HUD band colour 0x0e110c');
});

/* ------------------------------------------------------------ canvas path */

test('the canvas target (getImageData/putImageData, pure translation) paints the same words as the array framebuffer', () => {
  const sample = V.cases.filter((_, i) => i % 7 === 0);
  for (const c of sample) {
    const words = seedWords(c.seed);
    const ctx = new RasterCtx(words);
    currentCase = c;
    FN[c.fn](ctx, ...c.args);
    assert.equal(sha(ctx.words()), c.sha256, `${c.fn}(${c.args.join(', ')}) through a canvas`);
  }
  // a translated context: logical coords + (tx, ty) clip in DEVICE space
  const c = V.cases.find((k) => k.fn === 'DM_FillRoundRectRGB' && k.args[0] === -3 && k.args[1] === -3);
  assert.ok(c, 'a clipped round-rect vector');
  const ctx = new RasterCtx(seedWords(c.seed));
  ctx.translate(5, 7);
  P.dmFillRoundRectRGB(ctx, c.args[0] - 5, c.args[1] - 7, ...c.args.slice(2));
  assert.equal(sha(ctx.words()), c.sha256, 'translation folds into the device clip');
});

test('pct 100 is not opaque, pct 0 draws nothing, pct > 100 wraps (DM_FillRectAlphaRGB), and the round rect never anti-aliases', () => {
  const ctx = new RasterCtx(new Uint16Array(W * H));
  P.dmFillRectAlphaRGB(ctx, 0, 0, 1, 1, 100, 0x444738);
  P.dmFillRectRGB(ctx, 1, 0, 1, 1, 0x444738);
  P.dmFillRectAlphaRGB(ctx, 2, 0, 1, 1, 0, 0xffffff);
  const w = ctx.words();
  assert.equal(P.rop2Expand565(w[0]).map((v) => v.toString(16).padStart(2, '0')).join(''), '424531', 'pct 100 = (255*S)>>11 per channel');
  assert.equal(w[1], P.rop2Pack565(0x444738), 'the opaque fill is the packed word');
  assert.equal(w[2], 0, 'pct 0 returns before touching the LCD (@0x33d28)');
  assert.equal(P.rop2PctToAlpha(0xff), 138, '0xff percent wraps to alpha 138');
  // round rect: every pixel is either untouched or one of the exact outputs
  const rr = new RasterCtx(new Uint16Array(W * H));
  P.dmFillRoundRectRGB(rr, 10, 10, 20, 12, 4, 100, 0xffffff);
  const vals = new Set(rr.words());
  assert.deepEqual([...vals].sort((a, b) => a - b), [0, 0xffdf, 0xffff], 'bands 0xffff, arcs 0xffdf (ProcPixelBlending drops the low green bit), nothing in between');
});

test('without pixel access the primitives paint the SAME native coverage as canvas fills (percent opacity, quantised colour)', () => {
  const log = [];
  const ctx = {
    globalAlpha: 1, fillStyle: '#000000', canvas: { width: W, height: H },
    fillRect(x, y, w, h) { log.push([x, y, w, h, this.fillStyle, this.globalAlpha]); },
  };
  assert.equal(P.dmFillRectAlphaRGB(ctx, 0, 391, 240, 9, 0x50, 0x0e110c), 'fallback');
  assert.deepEqual(log.pop(), [0, 391, 240, 9, P.rop2Css565(0x0e110c), 0.8]);
  P.rop2MenuFrameEdgeDrawBox(ctx, 10, 10, 20, 8, 0, 0x64, 0x383838, 0);
  assert.deepEqual(log.slice(-5).map((c) => c.slice(0, 4)), [[10, 11, 1, 6], [11, 10, 18, 1], [11, 17, 18, 1], [29, 11, 1, 6], [11, 11, 18, 6]], 'edge box corners are never covered');
  log.length = 0;
  P.dmFillRoundRectRGB(ctx, 0, 0, 12, 12, 4, 0xff, 0xffffff);
  const covered = new Set(log.map((c) => `${c[0]},${c[1]},${c[2]},${c[3]}`));
  assert.ok(!covered.has('0,0,1,1') && covered.has('1,0,1,1') && covered.has('0,1,1,1'), 'r4: only the corner pixel stays uncovered');
  assert.equal(ctx.globalAlpha, 1, 'no alpha leaks out of a primitive');
});

/* ------------------------------------------------------------ painters */

test('menu painter: dsc-box / popup-frame / sel pill / edge box / scrollbar ops land on the native vectors', () => {
  const paint = (c, draws) => {
    const ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2Menu(ctx, { tab: 0, tabKey: 'item', draws }, { banks: {}, sprites: {}, spriteImages: {} });
    return sha(ctx.words());
  };
  for (const y of [346, 300]) {
    const c = findCase('MenuFrame_drawItemDscBox', [y]);
    assert.equal(paint(c, [{ kind: 'dsc-box', y }]), c.sha256, `dsc-box ${y}: rows y..y+2, body from y+3 (the old port was one pixel low)`);
  }
  for (const [style, mode] of [[1, 1], [2, 2]]) {
    const c = findCase('MenuFrame_drawPopupFrame_XYWH', [0, 137, 240, 196, style, 0x3c]);
    assert.equal(paint(c, [{ kind: 'popup-frame', x: 0, y: 137, w: 240, h: 196, mode, alphaPct: 0x3c, lines: ['#575757', '#292929', '#292929'], bottom: ['#292929', '#292929', '#898989'] }]), c.sha256,
      `popup style ${style}: the routine's own band table regardless of op decoration`);
  }
  for (const c of casesOf('MenuFrame_drawMenuSelRect').filter((k) => [0, 9, 0x11, 0x12, 0x14, 0x24].includes(k.args[4]))) {
    const [x, y, w, h, align, sel] = c.args;
    const ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2MenuSelRect(ctx, { x, y, w, h, anchor: align, selected: sel === 1 });
    assert.equal(sha(ctx.words()), c.sha256, `menu sel pill anchor 0x${align.toString(16)}`);
  }
  for (const c of casesOf('MenuFrame_drawEdgeDrawBox').filter((k) => k.args[0] === 120)) {
    const [x, y, w, h, align, pct] = c.args;
    assert.equal(paint(c, [{ kind: 'edge-box', x, y, w, h, anchor: align, alphaPct: pct, edge: '#4b4d4b', fill: '#151611' }]), c.sha256, `edge box anchor 0x${align.toString(16)}`);
  }
  for (const c of casesOf('MenuFrame_drawScrollBar').filter((k) => k.args[3] <= k.args[2] && k.args[3] >= 1)) {
    const [x, y, total, cur, len] = c.args;
    assert.equal(paint(c, [{ kind: 'scrollbar', x, y, len, total, cur }]), c.sha256, `scrollbar ${total}/${cur}`);
  }
});

test('title / select / minigame painters and the shared frame helpers reach the native primitives', () => {
  const pop = findCase('MenuFrame_drawPopupFrame_XYWH', [0, 177, 240, 40, 1, 0x50]);
  let ctx = new RasterCtx(seedWords(pop.seed));
  paintRoP2PopupFrameStyle1(ctx, { x: 0, y: 177, w: 240, h: 40, alphaPct: 0x50 });
  assert.equal(sha(ctx.words()), pop.sha256, 'paintRoP2PopupFrameStyle1 = drawPopupFrame_XYWH style 1');

  const rl = findCase('MenuFrame_drawRoundLineRect', [55, 150, 130, 50, 0x374430, 0x7d846a, 0x32]);
  assert.deepEqual([ROP2_ROUND_LINE_RECT.edge, ROP2_ROUND_LINE_RECT.fill, ROP2_ROUND_LINE_RECT.alphaPct], ['#374430', '#7d846a', 0x32]);
  ctx = new RasterCtx(seedWords(rl.seed));
  paintRoP2RoundLineRect(ctx, { x: 55, y: 150, w: 130, h: 50 });
  assert.equal(sha(ctx.words()), rl.sha256, 'round-frame corners stay untouched');

  const dsc = findCase('MenuFrame_drawItemDscBox', [0x154]);
  ctx = new RasterCtx(seedWords(dsc.seed));
  paintRoP2TitlePlan(ctx, { kind: 'probe', draws: [{ kind: 'dsc-box', x: 0, y: 0x154, w: 240, h: 400 - 0x154 }] }, {});
  assert.equal(sha(ctx.words()), dsc.sha256, 'title dsc-box = drawItemDscBox(H-0x3b)');

  for (const pct of [100, 0x50, 0x3c, 20]) {
    const c = findCase('MenuFrame_drawSelRectColor', [39, 250, 161, 16, 9, 0x6d7867, 0xdeead3, pct]);
    assert.deepEqual([ROP2_SELECT.rowColors.selectedBody, ROP2_SELECT.rowColors.selectedEdges], ['#6d7867', '#deead3']);
    ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2SelectPlan(ctx, { kind: 'probe', draws: [{ kind: 'select-frame', x: 39, y: 250, w: 161, h: 16, alphaPct: pct }] }, { banks: { STIMER: [{ width: 77, height: 9 }] } });
    assert.equal(sha(ctx.words()), c.sha256, `select frame at ${pct}%`);
  }

  for (const c of casesOf('DM_FillRoundRectRGB').filter((k) => k.args[5] === 0x50 && k.args[4] > 0).slice(0, 4)) {
    const [x, y, w, h, r, pct, rgb] = c.args;
    ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2Minigame(ctx, { draws: [{ op: 'roundRect', x, y, w, h, r, rgb: `#${rgb.toString(16).padStart(6, '0')}`, alphaPct: pct, ox: 0, oy: 0 }] }, {});
    assert.equal(sha(ctx.words()), c.sha256, `minigame roundRect r${r}`);
  }
  for (const c of casesOf('DM_DrawRectRGB').slice(0, 6)) {
    const [x, y, w, h, rgb] = c.args;
    ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2Minigame(ctx, { draws: [{ op: 'strokeRect', x, y, w, h, color: rgb, ox: 0, oy: 0 }] }, {});
    assert.equal(sha(ctx.words()), c.sha256, `minigame strokeRect (${c.args.slice(0, 4).join(',')})`);
  }
});

test('dialogue DSC sheet: EventMgr_drawDscBox pct = (60 - min(20*[+0xbe], 60)) & 0xff over the native sheet; the name tag rows', () => {
  for (const dsc of [0, 1, 2, 3]) {
    const fade = 20 * dsc;
    const c = findCase('EventMgr_drawDscBox', [326, fade]);
    assert.equal(ROP2_TEXTBOX_SHEET.alphaPct(dsc), (0x3c - Math.min(fade, 0x3c)) & 0xff);
    const ctx = new RasterCtx(seedWords(c.seed));
    P.rop2DscBox(ctx, 326, ROP2_TEXTBOX_SHEET.alphaPct(dsc));
    assert.equal(sha(ctx.words()), c.sha256, `sheet at +0xbe = ${dsc}`);
  }
  for (const side of [0, 1]) {
    const c = findCase('EventMgr_drawNameBox', [0, 310, 7, side, 20]);
    const ctx = new RasterCtx(seedWords(c.seed));
    const tag = P.rop2EventMgrNameBox(ctx, 0, 310, side, 20);
    assert.equal(sha(ctx.words()), c.sha256, `name tag side ${side}`);
    assert.deepEqual([tag.x, tag.y, tag.pct], [side ? 0 : W - 57, 294, 60]);
  }
});

test('HF glyph pens are the 565 words: every CTT colour and the name-tag tints paint their packed colour', () => {
  for (const [ch, css] of Object.entries(ROPE2_COLOR)) {
    const rgb = parseInt(css.slice(1), 16);
    const word = V.pack565.find(([c]) => c === rgb)?.[1];
    assert.ok(Number.isInteger(word), `native pack for CTT '${ch}'`);
    const [r, g, b] = P.rop2Expand565(word);
    assert.equal(rop2GlyphInk(css), `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`, `CTT '${ch}' ${css}`);
  }
  assert.equal(rop2GlyphInk('#c69f59'), '#c69e5a', 'the current-player name tint (@0x3b840)');
  assert.equal(rop2GlyphInk('#ffffff'), '#ffffff');
});

test('ptone: mode 0 = DM_FillRectAlphaRGB(level); modes 1..17 blend at Change255Alpha(level); s8(target) > 100 takes the OPAQUE DM_FillRectBlendingRGB branch', () => {
  const seed = 0x1234567;
  const run = (ptone) => { const ctx = new RasterCtx(seedWords(seed)); const audit = paintRoP2PTone(ctx, ptone, W, H); return [sha(ctx.words()), audit]; };
  const ref = (fn) => { const words = seedWords(seed); fn(P.rop2ArrayFb565(W, H, words)); return sha(words); };
  const color = 0x5a3c8f;
  assert.equal(run({ mode: 0, level: 40, color, target: 0 })[0], ref((fb) => P.dmFillRectAlphaRGB(fb, 0, 0, W, H, 40, color)), 'mode 0');
  for (const mode of [1, 5, 11, 17]) {
    const [alpha, a1] = run({ mode, level: 40, color, target: 60 });
    assert.equal(alpha, ref((fb) => P.dmFillRectBlendingAlphaRGB(fb, 0, 0, W, H, mode, rop2Change255Alpha(40), color)), `mode ${mode} alpha`);
    assert.ok(!a1.opaque);
    for (const target of [101, 0x7f]) {
      const [opaque, a2] = run({ mode, level: 40, color, target });
      assert.equal(opaque, ref((fb) => P.dmFillRectBlendingRGB(fb, 0, 0, W, H, mode, color)), `mode ${mode} target ${target} opaque`);
      assert.ok(a2.opaque);
      assert.notEqual(opaque, alpha, 'the >100 branch ignores the level');
    }
    // target is a signed byte: 0xff = -1 stays on the alpha branch
    assert.equal(run({ mode, level: 40, color, target: 0xff })[0], alpha, `mode ${mode} target 0xff (s8 -1)`);
    assert.equal(run({ mode, level: 40, color, target: 100 })[0], alpha, `mode ${mode} target 100 is not > 100`);
  }
});

test('keyword hub: the description box is drawItemDscBox(H - 0x36) = 346 (KeywordMenu_drawBg @0x5a100), byte-exact', () => {
  const c = findCase('MenuFrame_drawItemDscBox', [346]);
  const content = { textBanks: {}, keywordById: new Map(), keywordsByCat: [[], [], [], []] };
  for (const gridFocus of [false, true]) {
    const plan = describeRoP2CollectionDraw({ view: 'keyword', heading: 'H', openTotal: 0, cat: 0, sel: 0, gridFocus, content, kwSwitch: () => 0, mapIndex: 0 });
    const boxes = plan.draws.filter((d) => d.kind === 'dsc-box');
    assert.deepEqual(boxes, [{ kind: 'dsc-box', y: 346 }], `gridFocus ${gridFocus}`);
    const ctx = new RasterCtx(seedWords(c.seed));
    paintRoP2CollectionPlan(ctx, { ...plan, draws: boxes });
    assert.equal(sha(ctx.words()), c.sha256, `gridFocus ${gridFocus}: the painted box is the native one`);
  }
});

test('collection text goes through the HF bitmap font (no canvas fillText): mode-1 runs centre on x - HF_GetWidth/2, glyph ink is the 565 word', () => {
  const glyphs = [];
  const font = { drawGlyph(_ctx, ch, x, y, ink) { glyphs.push({ ch, x, y, ink }); } };
  const assets = { font: { font, layout: layoutRoP2Text, drawPage: drawRoP2Page } };
  const plan = {
    kind: 'rop2-collection',
    draws: [
      { kind: 'text', text: 'AB', x: 120, y: 145, color: '#fdff9a', mode: 'center', anchor: 1 },
      { kind: 'text', text: 'L', x: 10, y: 20, color: '#00cea35d' },
      { kind: 'num-title', number: 4, text: 'K', cx: 120, y: 300, color: '#ffffff' },
      { kind: 'ci-field', text: 'F', x: 30, y: 40, color: '#c69f59' },
      { kind: 'char-name', text: 'N', x: 60, y: 50, color: '#ffffff', anchor: 1 },
      { kind: 'desc', text: 'D', x: 26, y: 200, width: 188, color: '#cea35d' },
    ],
  };
  const ctx = new RasterCtx(seedWords(1));
  ctx.fillText = () => { throw new Error('collection text must not use canvas fillText'); };
  paintRoP2CollectionPlan(ctx, plan, assets);
  const at = (ch) => glyphs.filter((g) => g.ch === ch);
  assert.equal(at('A')[0].x, 120 - (rope2TextWidth('AB') >> 1));
  assert.equal(at('A')[0].y, 145);
  assert.equal(at('A')[0].ink, rop2GlyphInk('#fdff9a'));
  assert.equal(at('L')[0].x, 10, 'mode 0 draws at x');
  assert.equal(at('L')[0].ink, rop2GlyphInk('#cea35d'), 'ARGB words drop the alpha byte');
  // KeywordMenu_drawTitle @0x59530/0x59550 calls HF_GetWidth for the '%02d.'
  // prefix and then for the subject separately (each returns 1 + advances),
  // sums the two and centres on cx - sum/2 @0x59568-0x59570.
  assert.equal(at('0')[0].x, 120 - ((rop2HfGetWidth('05.') + rop2HfGetWidth('K')) >> 1),
    'num-title "%02d.%s" centred from the two separate native widths');
  assert.equal(at('F')[0].x, 30);
  assert.equal(at('F')[0].ink, '#c69e5a');
  assert.equal(at('N')[0].x, 60 - (rope2TextWidth('N') >> 1));
  assert.deepEqual([at('D')[0].x, at('D')[0].y, at('D')[0].ink], [26, 200, rop2GlyphInk('#cea35d')], 'desc page line 0');
});
});

// --- tests/rop2-parity-room-visuals.test.js ---
await __suiteDescribe("rop2-parity-room-visuals", async () => {
/** RoP2 (pack 2) native-parity pins, round 2 — room visuals and timing
 *  (cursor OK timing, the op25 sky, the fgi foreground layer, Map_drawMap's
 *  object cull / show gate / layer order).
 *
 *  Native: .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (text VA ==
 *  file offset). Golden vectors: tests/fixtures/rop2-parity-room-visuals/
 *  native-vectors.json, written by tools/rop-audit/rop2-room-visuals-cpu.py
 *  (Unicorn over the real routines: Cursor_pressOkKey + Cursor_drawCursor,
 *  EventMgr_loadSkyImg + tickMovie + drawSkyImg, Map_setFgi + setFgiRgbType +
 *  Map_drawFgi, Map_drawMap with the real Objects_getEvtObjCol).
 *
 *  Differences this file pins as FIXED:
 *   1. the world OK dispatched at the press → it waits for the cursor's OK
 *      motion: Cursor_doingOkKey runs on the frame Cursor_drawCursor draws the
 *      action-1 last cell (4 frames examine, 10-11 foot, next frame item icon),
 *      and the [+0x21] latch swallows touches/moves/a second OK meanwhile;
 *   2. op25 was a one-frame yield → the four-phase sky (white fade-in over
 *      IMG_SKY_0, hold, cross-fade to IMG_SKY_1, sky 1) with tickMovie's busy
 *      rule, the u8 hold byte, the skip release and the EventMgr_Render gate;
 *   3. the fgi layer (Map_drawFgi, condition 12's blend/alpha) was never
 *      drawn → drawn after the object lists while 맵효과 is on, scrolling
 *      exactly like the guest (200 native cases, full wrap cycles);
 *   4. every object was drawn and walked → Map_drawMap's cull (2x+col box)
 *      and Objects_drawObject's op36 show gate skip the draw AND the walk;
 *   5. draw order: bg → objects → overlays → fgi → flashlight → cursor →
 *      camera switch → zoom latch → tone → udada, against the emulated call
 *      list for 5 real scenes x their camera range x 10 camera states.
 *   6. op48 held the title wait with no painter → GameFrame_drawTitle's
 *      25-frame card (fade, G_T bands/floor art, white room title) paints
 *      last in renderRoom (TS-01).
 *   7. op56 journaled a `focusLine` effect no Pack-2 painter consumed →
 *      EventMgr_loadFocusLine stages SPR_CCTR ([ev+0x45f] latch, [ev+0x4a0]
 *      counter), each event-frame Render draws action 0 at the LCD centre
 *      with anchor 0x12 and stores return+1, op56[0]/map load frees it.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const V = readJson(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-room-visuals', 'native-vectors.json'));
const appSrc = [
  'world-input.js',
  'input-router.js',
  'frame-loop.js',
].map((name) => fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'host', name), 'utf8')).join('\n');
const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

const MANIFEST = readJson(path.join(ASSETS, 'manifest.json'));
const IMAGES = new Map(MANIFEST.images.map((i) => [i.id, i]));
const recordImage = (name) => {
  const rec = MANIFEST.records.find((r) => r.name === name);
  return rec ? IMAGES.get(rec.imageIds[0]) : null;
};
const SPRITES = readJson(path.join(ASSETS, 'sprites.json'));
const RAW = new Map((SPRITES.raw?.sprites ?? SPRITES.sprites ?? []).map((e) => [e.name, e]));
const record = (name) => {
  const e = RAW.get(name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g).map((h) => parseInt(h, 16))), name);
};

test('the vectors were emulated from the staged binary', () => {
  assert.equal(V.binSha, crypto.createHash('sha256').update(P2BIN).digest('hex'));
});

/* ------------------------------------------------------ 1. the OK timing */

test('native words: the OK latch, the motion-end dispatch and the gates it holds', () => {
  assert.equal(u32(0x30c44), 0xe5d35021, 'Cursor_pressOkKey: ldrb r5,[r3,#0x21] (latched → return)');
  assert.equal(u32(0x30c68), 0xe3a02001, 'mov r2,#1');
  assert.equal(u32(0x30c6c), 0xe5c32021, 'strb r2,[r3,#0x21] — the latch');
  assert.equal(u32(0x31124), 0xebffff2a, 'Cursor_drawCursor: bl Cursor_doingOkKey (drawn cell >= maxFrame)');
  assert.equal(u32(0x3111c), 0xe1530c40, 'cmp r3,r0,asr #24 — the drawn cell vs SP_getMaxFrame(action 1)');
  assert.equal(u32(0x30e54), 0xe5c32021, 'Cursor_doingOkKey: strb 0,[+0x21]');
  assert.equal(u32(0x31618), 0xe5d32021, 'Cursor_forTouchMoveY: ldrb [+0x21]');
  assert.equal(u32(0x31628), 0xe3520001, 'cmp motion,#1');
  assert.equal(u32(0x3162c), 0x0a000005, 'beq → return 0 (the touch is swallowed)');
  assert.equal(u32(0x31cb8), 0xe5d32021, 'Cursor_moveAndCheck: ldrb [+0x21]');
  assert.equal(u32(0x31cc8), 0xe3520001, 'cmp motion,#1 → return (no move)');
  assert.equal(u32(0x5f6e4), 0xebff45f3, 'Map_drawMap: bl Cursor_drawCursor (once per room frame)');
});

function cursorArt() {
  const banks = [record('s/SPR_C_0'), record('s/SPR_C_1')];
  return {
    maxFrame: (bank, action, dir) => getMaxFrame(banks[bank], action, dir),
    drawnCellOf: (bank, action, dir, cell) => resolveDrawnCell(banks[bank], action, dir, cell).drawnCell,
  };
}

test('Unicorn cursorOk: press → the drawn cells and the Cursor_doingOkKey frame, all 48 native cases', () => {
  const art = cursorArt();
  let checked = 0;
  for (const c of V.cursorOk) {
    let vis = cursorVisualInitRoP2();
    if (c.type === 2) vis = cursorSetMotRoP2(vis, 2, 0, 0);
    if (c.type === 1) vis = { ...vis, type: 1 };
    vis = { ...vis, hover: c.hover };
    for (let i = 0; i < c.pre; i += 1) vis = cursorVisualFrameRoP2(vis, art).vis;
    assert.deepEqual({ half: vis.halfToggle, cells: vis.cells }, c.preState, `pre-press cells (${JSON.stringify(c)})`);
    vis = cursorVisualPressRoP2(vis);
    assert.deepEqual({ motion: vis.motion, latch: vis.okLatch }, c.afterPress);
    c.frames.forEach((f, i) => {
      const before = vis;
      const fr = cursorVisualFrameRoP2(vis, art);
      const bank = before.type === 2 ? 1 : 0;
      const draws = fr.draw
        ? [[fr.draw.action, fr.draw.dir, before.cells[bank], fr.draw.cell]]
        : (fr.overlay ? [[fr.overlay.action, fr.overlay.dir, fr.overlay.cell, art.drawnCellOf(0, 8, 0, fr.overlay.cell)]] : []);
      vis = fr.vis;
      const where = `type ${c.type} hover ${c.hover} pre ${c.pre} frame ${i}`;
      assert.deepEqual(draws, f.draws, `${where}: SP_drawSprite (action, dir, cell arg, drawn)`);
      assert.equal(fr.okDone, f.okDone, `${where}: Cursor_doingOkKey on this frame`);
      assert.deepEqual([vis.motion, vis.type, vis.okLatch, vis.cells, vis.halfToggle], [f.motion, f.type, f.latch, f.cells, f.half], `${where}: cursor cells after`);
      if (i === 1 && c.blocked) {
        const busy = cursorOkMotionBusyRoP2(vis);
        assert.equal(busy, c.blocked.touchY === 0, `${where}: forTouchMoveY swallows while the motion plays`);
        assert.equal(busy, c.blocked.moved[0] === 0 && c.blocked.moved[1] === 0, `${where}: moveAndCheck blocked`);
        const again = cursorVisualPressRoP2(vis);
        assert.equal(again.motion, c.blocked.repress[1], `${where}: a second OK`);
        if (busy) assert.equal(again, vis, 'a latched second OK changes nothing (@0x30c48)');
      }
      checked += 1;
    });
  }
  assert.ok(checked > 250, `frames checked ${checked}`);
  // the headline numbers: examine = 4th frame, foot = 10th-11th, item = next
  const okAt = (t, h, p) => V.cursorOk.find((c) => c.type === t && c.hover === h && c.pre === p && c.edge === 100).frames.findIndex((f) => f.okDone);
  assert.equal(okAt(0, 0, 0), 3);
  assert.equal(okAt(0, 1, 0), 3, 'hover draws action 5 but ends on action 1\'s maxFrame');
  assert.equal(okAt(2, 0, 0), 10);
  assert.equal(okAt(2, 0, 1), 9, 'the half-rate toggle phase moves the foot cursor by a frame');
  assert.equal(okAt(1, 0, 0), 0);
});

test('the latch arms: move clears a latch whose motion was replaced; doingOkKey clears it', () => {
  let v = cursorVisualPressRoP2(cursorVisualInitRoP2());
  assert.equal(cursorOkMotionBusyRoP2(v), true);
  assert.equal(cursorVisualMoveRoP2(v), v, 'motion 1: the latch stands (the move is refused by the caller)');
  const replaced = cursorSetMotRoP2(v, 2, 0, 0); // e.g. Cursor_changeFootCursor from a checkObject
  assert.equal(cursorOkMotionBusyRoP2(replaced), false);
  assert.equal(cursorVisualMoveRoP2(replaced).okLatch, 0, '@0x31cd0 strb 0,[+0x21]');
  v = cursorVisualOkDoneRoP2(v);
  assert.deepEqual([v.motion, v.okLatch], [0, 0]);
});

test('host: the press arms the motion, the room frame dispatches, a busy touch/OK is swallowed', () => {
  const body = (name) => {
    const start = appSrc.indexOf(name);
    assert.ok(start >= 0, name);
    const end = appSrc.indexOf('\n}\n', start);
    return appSrc.slice(start, end < 0 ? undefined : end);
  };
  const tap = body('async function handleRoP2WorldTap(') + '\n' + body('async function runRop2WorldTapPress(');
  assert.match(tap, /c\.rop2\.roomCursorOkBusy\?\.\(\) === true[\s\S]*consume-ok-anim/, 'forTouchMoveY @0x3162c gate first');
  assert.match(tap, /return runRop2WorldTapPress\(c, nav, verdict, tapBase, cameraMoved\);/,
    'the press is delegated to the modular press owner');
  const press = body('async function runRop2WorldTapPress(');
  assert.match(press, /rop2PublishRoomCursor\(c, nav, 'press'\)/);
  assert.doesNotMatch(press, /session\.dispatchEvent\(|session\.moveEdge\(/, 'no dispatch at the press');
  assert.doesNotMatch(press, /'okDone'/, 'no synchronous doingOkKey');
  assert.match(press, /c\.state\.world\.okPending = \{/);
  const ok = body('async function rop2IdlePressOk(');
  assert.match(ok, /return 'world:ok-latched'/, 'a latched OK is swallowed (@0x30c48)');
  assert.match(ok, /const hover = hitTestRoP2\(nav\.cursor/, 'pressOkKey @0x30c50 still re-runs checkObject');
  assert.doesNotMatch(ok, /session\.dispatchEvent\(|session\.moveEdge\(|'okDone'/);
  const run = body('function rop2RunWorldOkDone(');
  assert.match(run, /void dispatchRop2WorldOkDone\(c, session, pending\)/);
  const dispatch = body('async function dispatchRop2WorldOkDone(');
  assert.match(dispatch, /session\.moveEdge\(pending\.edge\)/);
  assert.match(dispatch, /session\.dispatchEvent\(pending\.trigger, pending\.eventId\)/);
  assert.match(dispatch, /noteSpaceFlash/, '_iSpaceFrm := 4 (@0x30e34) on both paths');
  // The OK-done dispatch still rides the room frame right after the walk;
  // the S06-01 event-return marker sits between them (EventMgr_Render
  // @0x3fb64 must be marked before any of the slice's repaints, including
  // the dispatch's own rop2DrainWorldDispatch paint).
  assert.match(appSrc, /rop2\.advanceRoomTick\(\);[\s\S]{0,500}?if \(!eventFrameDrained && \(rop2\.takeRoomCursorOkDone\?\.\(\) === true \|\| c\.state\.world\.okDue\)\) \{\s*c\.rop2RunWorldOkDone\(\);/,
    'the dispatch rides the room frame right after the walk');
});

/* -------------------------------------------------------------- 2. op25 sky */

const SKY0 = { w: recordImage('i/IMG_SKY_0').width, h: recordImage('i/IMG_SKY_0').height };
const SKY1 = { w: recordImage('i/IMG_SKY_1').width, h: recordImage('i/IMG_SKY_1').height };

test('native words: the sky cells, tickMovie case 25, the Render gate, initValue frees it', () => withStrictOriginalPolicy(() => {
  assert.equal(u32(0x3dd2c + 4 * 25), (0xea000000 | (((0x3df50 - (0x3dd2c + 4 * 25) - 8) >> 2) & 0xffffff)) >>> 0, 'tickMovie case 25 → @0x3df50');
  assert.equal(u32(0x3df60), 0xe5d334e1, 'ldrb [ev+0x4e1]');
  assert.equal(u32(0x3df64), 0xe3530003, 'cmp #3 (busy until phase 3)');
  assert.equal(u32(0x3b4f4), 0xea000034, 'movieSkip case 25 → @0x3b5cc (done at once)');
  assert.equal(u32(0x3e2f4), 0xe5db14c4, 'loadSkyImg: ldrb sky-0 height LOW byte');
  assert.equal(u32(0x3e308), 0xe5d2204e, 'ldrb _lcdG+0x4e LOW byte');
  assert.equal(u32(0x3e314), 0xe0623001, 'rsb → [ev+0x4e2] hold');
  assert.equal(u32(0x3c260), 0xe3510413, 'cmp counter,#0x13 (20 frames per fade)');
  assert.equal(u32(0x3c298), 0xe1520c01, 'cmp hold,counter (s8)');
  assert.equal(u32(0x3fbcc), 0xe5d634e0, 'EventMgr_Render: ldrb [ev+0x4e0]');
  assert.equal(u32(0x3fbd8), 0xebfff174, 'bl EventMgr_drawSkyImg');
  assert.equal(u32(0x3fbe0), 0xe3530002, 'cmp phase,#2');
  assert.equal(u32(0x3fbe4), 0x9a00002b, 'bls → the frame ends (no EvtSpr/text/ptone/mosaic)');
  assert.equal(u32(0x3e724), 0xebffef45, 'EventMgr_initValue: bl EventMgr_freeSkyImg (map load)');
  assert.deepEqual([SKY0, SKY1], [{ w: 240, h: 370 }, { w: 240, h: 340 }], 'staged i/IMG_SKY_0/1');
  assert.equal(rop2SkyHoldByte(370, 400), 0xe2, 'u8 0x72 - 0x90 = s8 -30: the hold phase lasts ONE frame');
}));

test('Unicorn sky: load, busy frames, draw calls, skip and free — all 12 native cases (4 LCDs x 3 skip modes)', () => withStrictOriginalPolicy(() => {
  for (const c of V.sky) {
    const [lw, lh] = c.lcd;
    const sky = loadRoP2Sky(createRoP2Sky(), rop2SkyHoldByte(SKY0.h, lh));
    assert.deepEqual({ loaded: sky.loaded, phase: s8(sky.phase), hold: s8(sky.hold), counter: sky.counter }, c.load, `load ${c.lcd}`);
    let skipping = false;
    c.frames.forEach((f, i) => {
      let busy = null;
      if (i > 0) {
        if (c.skipAt !== null && i === c.skipAt) skipping = true;
        busy = skipping ? 0 : (rop2SkyBusy(sky) ? 1 : 0);
      }
      let draws = [];
      if (!skipping) {
        stepRoP2Sky(sky);
        draws = planRoP2SkyDraw(sky.drawn, { lcdW: lw, lcdH: lh, sky0: SKY0, sky1: SKY1 });
      }
      const where = `${c.lcd} skip@${c.skipAt} frame ${i}`;
      assert.equal(busy, f.busy, `${where}: tickMovie busy`);
      assert.deepEqual(draws, f.draws, `${where}: drawSkyImg calls`);
      assert.deepEqual([s8(sky.phase), sky.counter], [f.phase, f.counter], `${where}: [ev+0x4e1]/[+0x4e3]`);
    });
    freeRoP2Sky(sky);
    assert.deepEqual({ loaded: sky.loaded, phase: s8(sky.phase) }, c.freed);
    assert.equal(rop2SkyBusy(sky) ? 1 : 0, c.afterFreeBusy);
  }
}));

function bare(opts = {}) {
  return new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0, ...opts });
}
const ins = (opcode, operands = []) => ({ opcode, operands: Uint8Array.from(operands), offset: 0 });

test('VM op25: the load parks 41 frames (the corpus site), skip releases it, op25[0] frees, the op12 flag keeps running', () => withStrictOriginalPolicy(() => {
  const s = bare();
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(25, [1]), ins(71, [5, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'screenFx');
  assert.equal(s.skyWait, true);
  assert.deepEqual(s.sky.drawn, { phase: 0, counter: 0 }, 'the load frame draws phase 0 (@0x3f0e0 yields, Render draws)');
  let frames = 0;
  while (s.wait === 'screenFx' && frames < 100) { s.tick(50); frames += 1; }
  assert.equal(frames, 41, '20 fade-in + 1 hold + 20 cross-fade frames, released on the 41st');
  assert.equal(s.wait, null);
  assert.equal(s.sky.phase, 3);
  assert.deepEqual(s.sky.drawn, { phase: 3, counter: 0 }, 'the release frame draws sky 1');
  // skip mid-way: movieSkip reports done at once, nothing more is drawn
  const k = bare();
  k.funcQueue = [{ id: 0, pc: 0, instructions: [ins(25, [1]), ins(25, [0])] }];
  k.pump();
  for (let i = 0; i < 5; i += 1) k.tick(50);
  const frozen = { ...k.sky.drawn };
  k.skipping = true;
  k.tick(50);
  assert.equal(k.skyWait, false);
  assert.equal(k.sky.loaded, 0, 'the skipped script reached op25[0] (freeSkyImg)');
  assert.deepEqual(frozen, { phase: 0, counter: 5 }, 'the load frame drew counter 0, the five frames after it 1..5');
  // a device whose hold byte is positive holds sky 0 that many frames
  const h = bare({ skyHoldByte: () => rop2SkyHoldByte(370, 320) }); // 0x72 - 0x40 = 50
  h.funcQueue = [{ id: 0, pc: 0, instructions: [ins(25, [1])] }];
  h.pump();
  frames = 0;
  while (h.wait === 'screenFx' && frames < 200) { h.tick(50); frames += 1; }
  assert.equal(frames, 20 + 50 + 20);
}));

test('VM: a map load frees the sky (EventMgr_initValue @0x3e724) and resets the show / fgi cells', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  s.sky = loadRoP2Sky(s.sky, 0xe2);
  s.objShow.set('1:0', 0);
  s.fgiRgb = { blend: 7, alpha: 1 };
  boot.enterScene(1);
  assert.equal(s.sky.loaded, 0);
  assert.equal(s.objShow.get('1:0'), undefined);
  // scene 1's C0 runs condition 12 [2,50] on the load (Map_setFgiRgbType(0,2,50))
  assert.deepEqual(s.fgiRgb, { blend: 2, alpha: rop2Change255Alpha(50) });
});

test('sky paint: phase 0 = sky 0 centred under a white 565 fade, phase 3 = sky 1', () => {
  const sky0 = decodeStaged(recordImage('i/IMG_SKY_0').src);
  const sky1 = decodeStaged(recordImage('i/IMG_SKY_1').src);
  const cv = makeSoftwareCanvas(240, 400);
  const ops0 = planRoP2SkyDraw({ phase: 0, counter: 19 }, { lcdW: 240, lcdH: 400, sky0: SKY0, sky1: SKY1 });
  paintRoP2SkyOps(cv.ctx, ops0, { sky0, sky1 });
  assert.deepEqual(pixelAt(cv.px, 240, 5, 5), [0, 0, 0, 255].map((v, i) => (i < 3 ? Math.min(255, pixelAt(cv.px, 240, 5, 5)[i]) : 255)), 'above the sky: black under the 5% white');
  const top = (400 - 370) >> 1; // anchor 0x12 on (120,200)
  const src = pixelAt(sky0.px, 240, 100, 50);
  const got = pixelAt(cv.px, 240, 100, top + 50);
  for (let i = 0; i < 3; i += 1) assert.ok(got[i] >= (src[i] & 0xf8) - 1, `phase 0 keeps sky 0 under a 5% white (${got} vs ${src})`);
  const cv3 = makeSoftwareCanvas(240, 400);
  paintRoP2SkyOps(cv3.ctx, planRoP2SkyDraw({ phase: 3, counter: 7 }, { lcdW: 240, lcdH: 400, sky0: SKY0, sky1: SKY1 }), { sky0, sky1 });
  const s1 = pixelAt(sky1.px, 240, 60, 40);
  if (s1[3] > 0) assert.deepEqual(pixelAt(cv3.px, 240, 60, 30 + 40).slice(0, 3), s1.slice(0, 3), 'sky 1 at (0,30)');
  assert.deepEqual(pixelAt(cv3.px, 240, 60, 10), [0, 0, 0, 255], 'the black fill around it');
});

/* ------------------------------------------------------------- 3. the fgi */

test('native words: Map_drawFgi runs from Map_drawMap only while _iOptionSel[4] is set', () => {
  assert.equal(u32(0x5f6c0), 0xe5d33004, 'Map_drawMap: ldrb [_iOptionSel,#4] (맵효과)');
  assert.equal(u32(0x5f6c8), 0x1a00034a, 'bne → @0x603f8');
  assert.equal(u32(0x603f8), 0xebfff417, 'bl Map_drawFgi (after the lists, before the flashlight + cursor)');
  assert.equal(u32(0x5d47c), 0xe5d33004, 'Map_drawFgi re-tests the option byte');
  assert.equal(u32(0x5d740), 0xe2133001, 'ands counter,#1 — the walk runs on even MainFrame frames');
  assert.equal(u32(0x5de24), 0xebffff9b, 'Map_setFgi: bl Map_setFgiRgbType(1,0,0)');
  assert.equal(u32(0x3f478), 0xeb007a06, 'condition 12: bl Map_setFgiRgbType(0, op0, op1)');
  assert.equal(u32(0x5dce0), 0xebff5b87, 'the alpha through DM_change255Alpha');
  assert.equal(ROP2_FGI.record(0), 'fgi/IMG_FGI_00');
});

test('Unicorn fgi: 200 native cases (types 0/2/3/4/5, 4 sizes, 4 show rects, blend/alpha) match frame for frame over full wrap cycles', () => {
  for (const c of V.fgi.cases) {
    const st = createRoP2FgiState({ id: 0, type: c.type, w: c.img[0], h: c.img[1] });
    assert.deepEqual([st.offset, 0, 255], c.init, `Map_setFgi init type ${c.type}`);
    const rgb = c.rgb[0] === null ? { blend: 0, alpha: 0xff } : { blend: c.rgb[0] & 0xff, alpha: rop2Change255Alpha(c.rgb[1]) };
    assert.deepEqual([rgb.blend, rgb.alpha], c.setRgb, 'Map_setFgiRgbType');
    const frames = [];
    for (let f = 0; f < c.nframes; f += 1) {
      for (const on of (f % 7 === 3 ? [0, 1] : [1])) {
        const r = planRoP2FgiFrame(st, { optionOn: on === 1, counter: f, show: c.show, ...rgb });
        st.offset = r.offset;
        frames.push([f, on, s16(st.offset), r.draws]);
      }
    }
    assert.equal(frames.length, c.frameCount);
    assert.deepEqual(frames.slice(0, 12), c.head, `type ${c.type} ${c.img} ${c.show}: first frames`);
    assert.equal(crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex'), c.sha,
      `type ${c.type} img ${c.img} show ${c.show} rgb ${c.rgb}: every draw call + offset`);
  }
  assert.deepEqual(planRoP2FgiFrame(createRoP2FgiState({ id: 0xff, type: 4, w: 293, h: 220 }), { optionOn: true, show: [0, 90, 240, 220] }).draws, V.fgi.noFgi, 'fgi id 0xff draws nothing');
});

test('corpus fgi: 9 scenes (types 4/5, fgi 00), cond 12 sets the blend/alpha each scene paints', () => {
  const maps = readJson(path.join(ASSETS, 'maps.json'));
  const scenes = maps.scenes.filter((s) => s.header.b5 !== 0xff).map((s) => [s.id, s.header.b5, s.header.b6]);
  assert.deepEqual(scenes, [[0, 0, 4], [1, 0, 5], [109, 0, 4], [110, 0, 4], [111, 0, 4], [112, 0, 4], [113, 0, 4], [114, 0, 4], [115, 0, 4]]);
  assert.deepEqual([recordImage('fgi/IMG_FGI_00').width, recordImage('fgi/IMG_FGI_00').height], [293, 220]);
});

test('fgi paint: the plain ribbon lands at (W-off) with the image\'s own pixels', () => {
  const img = decodeStaged(recordImage('fgi/IMG_FGI_00').src);
  const cv = makeSoftwareCanvas(240, 400);
  const st = createRoP2FgiState({ id: 0, type: 5, w: 293, h: 220 });
  st.offset = 100;
  const { draws } = planRoP2FgiFrame(st, { optionOn: true, counter: 1, show: [0, 90, 240, 220] });
  assert.deepEqual(draws.map((d) => d.slice(0, 7)), [['clip', 0, 90, 193, 220, 100, 0], ['clip', 193, 90, 47, 220, 0, 0]]);
  paintRoP2FgiDraws(cv.ctx, draws, img);
  for (const [x, y, sx, sy] of [[10, 100, 110, 10], [200, 150, 7, 60]]) {
    const src = pixelAt(img.px, 293, sx, sy);
    if (src[3] === 0) continue;
    assert.deepEqual(pixelAt(cv.px, 240, x, y).slice(0, 3), src.slice(0, 3), `(${x},${y}) = fgi (${sx},${sy})`);
  }
});

/* ------------------------------------------------ 4/5. cull, show, order */

test('native words: the cull box, the 2x quirk and the show gate', () => {
  assert.equal(u32(0x5f2e8), 0xe1d231f4, 'ldrsh r3,[camera,#0x14] — the LIVE camX');
  assert.equal(u32(0x5f2f0), 0xda00000d, 'ble → draw (camX <= left)');
  assert.equal(u32(0x5f39c), 0xe080b006, 'add fp,r0,r6 — getEvtObjCol(0) already holds x: left = 2x + colX');
  assert.equal(u32(0x5f3b8), 0xe080a00a, 'add sl,r0,sl — top = 2y + colY');
  assert.equal(u32(0x5f328), 0xdaffffd7, 'ble → skip (camY + showH <= bottom)');
  assert.equal(u32(0x5f600), 0xe1d311f4, 'the top list: the same camX compare');
  assert.equal(u32(0x5e854), 0xe1d211f4, 'Map_EffdrawMap (op18): the same live-camX compare');
  assert.equal(u32(0x5e85c), 0xda00000c, 'ble → draw — op18 culls its object redraw the same way');
  assert.equal(u32(0x5f6d4), 0xe5d3302f, 'after the fgi: the flashlight byte [camera+0x2f]');
  assert.equal(u32(0x6d50c), 0xe3a00801, 'getEvtObjCol: a kind-1 object reads 0xffff for every field');
  assert.equal(u32(0x6d708), 0xe5d3300a, 'Objects_drawObject kind 3: ldrb [rec,#0xa] (shown?)');
  assert.equal(u32(0x6d88c), 0xe5d3300a, 'Objects_drawObject kind 1: ldrb [rec,#0xa]');
});

const DM_SCENES = V.drawMapScenes;

function nativeObjectCalls(c) {
  return c.calls.filter((x) => x[0] === 'obj').map((x) => ({ kind: x[1], index: x[2], x: x[3], y: x[4], effect: x[5], alpha: x[6] }));
}

test('Unicorn Map_drawMap: the cull predicate reproduces every object call (5 corpus scenes + the Y-scrolling cull room)', () => {
  let cases = 0;
  for (const c of V.drawMap) {
    if (c.variant === 'covered' || c.variant === 'mapDelete') continue;
    const sc = DM_SCENES[c.scene];
    const cam = { camX: c.cam[0], camY: c.cam[1], showW: sc.view.showW, showH: sc.view.showH };
    const acts = c.scene === 'cull' ? { 4: 1 } : {};
    const sortY = (a) => a.map((e, i) => ({ e, i })).sort((p, q) => (s16(p.e.y) - s16(q.e.y)) || (p.i - q.i)).map((w) => w.e);
    const def = sortY([
      ...sc.sprites.slice(0, 20).map((s) => ({ kind: 3, index: s.i, y: s.y, b: rop2ObjectCullBounds(3, s.x, s.y, s.col?.[acts[s.i] ?? 0] ?? null) })),
      ...sc.doors.slice(0, 10).map((d, i) => ({ kind: 2, index: i, y: d.y, b: rop2ObjectCullBounds(2, d.x, d.y, null, { w: 0, h: 0 }) })),
    ]);
    const top = sortY(sc.overlays.slice(0, 10).map((o, i) => ({ kind: 1, index: i, y: o.y, b: rop2ObjectCullBounds(1, o.x, o.y) })));
    const want = [...def, ...top].filter((e) => !rop2ObjectCulled(e.b, cam)).map((e) => `${e.kind}:${e.index}`);
    const got = nativeObjectCalls(c).map((o) => `${o.kind}:${o.index}`);
    assert.deepEqual(want, got, `scene ${c.scene} cam ${c.cam} ${c.variant}`);
    for (const o of nativeObjectCalls(c)) {
      assert.equal(o.effect, c.variant === 'reverse' ? 0x11 : -1, 'reverse → effect 0x11 (@0x5f26c)');
      assert.equal(o.alpha, 0xff);
    }
    cases += 1;
  }
  assert.equal(cases, 75);
  const culled = V.drawMap.filter((c) => c.scene === 'cull' && c.variant === 'idle')
    .map((c) => 7 - nativeObjectCalls(c).filter((o) => o.kind === 3).length);
  assert.ok(culled.every((n) => n > 0), `the cull room culls sprites at every camera (${culled})`);
});

async function bootPack2() {
  const dims = new Map(MANIFEST.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage: (img, ...args) => ops.push(['drawImage', img?.__id ?? 'img', ...args]),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, ops };
}

function settle(s) {
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
}

/** The port's overlay ops → the native DM/GM calls each one makes. */
function nativeCallsOfOverlay(op) {
  if (op.kind === 'pinlight') {
    return op.steps.map((st) => ({ GM_DrawEffect: 'effect', DM_FillRectRGB: 'fill', DM_FillRectBlendingRGB: 'blendFill', DM_FillRectAlphaRGB: 'alphaFill' })[st.prim]);
  }
  if (op.kind === 'tone') return [op.mode === 0 ? 'alphaFill' : (op.alpha255 === 0xff && op.mode ? 'blendFill' : 'blendAlphaFill')];
  if (op.kind === 'udada') return ['blendFill'];
  if (op.mask) return ['mask'];
  if (op.rects) return op.rects.map(() => 'fill');
  return ['fill'];
}

test('boot renderRoom against the Unicorn Map_drawMap call list: objects, fgi, flashlight, cursor, camera layer — every corpus case', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.setRoomCursorGate(() => true);
  let compared = 0;
  for (const c of V.drawMap) {
    if (c.scene === 'cull') continue;
    const sceneId = Number(c.scene);
    // the loader frame only (Map_loadMap + Map_initVar): the entry script of
    // some scenes walks on to another map, and the vectors are a room frame
    boot.enterScene(sceneId);
    s.funcQueue = [];
    s.wait = null;
    s.skipping = false;
    boot.setRoomCamera({ sceneId, x: c.cam[0], y: c.cam[1] });
    const f = s.camFx;
    Object.assign(f, { state: c.state, flashLight: 0, zoomHold: 0, reverse: 0, shakeX: 0, shakeY: 0, covered: 0, udadaDrawn: -1, pinArt: false, progress: 0 });
    f.tone = { ...f.tone, on: 0 };
    s.mapDelete = { on: 0, color: 0 };
    s.rop2Options[4] = 0;
    if (c.variant === 'fgiOption') s.rop2Options[4] = 1;
    if (c.variant === 'flashlight') { s.rop2Options[4] = 1; f.flashLight = 1; f.flashRadius = 70; }
    if (c.variant === 'tone+udada') { f.tone = { ...f.tone, on: 1, tail: 0, alpha: 40, color: 0xff0000 }; f.udadaDrawn = 2; }
    if (c.variant === 'pinlight') { f.progress = 12; f.pinArt = true; }
    if (c.variant === 'zoomHold') { f.zoomHold = 1; f.zoomX = 150; f.zoomY = 100; }
    if (c.variant === 'reverse') f.reverse = 1;
    if (c.variant === 'shake') { f.shakeX = 3; f.shakeY = -2; }
    if (c.variant === 'covered') f.covered = 1;
    if (c.variant === 'mapDelete') s.mapDelete = { on: 1, color: 0x123456 };
    const r = await boot.renderRoom();
    const where = `scene ${c.scene} cam ${c.cam} ${c.variant}`;
    const nativeNames = c.calls.map((x) => x[0]);
    if (c.variant === 'covered' || c.variant === 'mapDelete') {
      assert.deepEqual(nativeNames, ['fill'], `${where}: native early return`);
      assert.deepEqual(r.order, [], `${where}: nothing of the map is painted`);
      continue;
    }
    // objects: the native walk (kinds 1/3), minus the overlays without art
    // (the port never plans an id-0 / pool-less overlay; natively
    // Objects_drawObject draws nothing for them either).
    const scene = boot.pack2.scenario.byScene.get(sceneId);
    const overlays = [];
    for (const g of ['default', 'top', 'bottom']) for (const o of scene.objects?.[g] ?? []) overlays.push(o);
    const nativeObjs = nativeObjectCalls(c).filter((o) => o.kind === 3 || (o.kind === 1 && overlayResourceNames(overlays[o.index], scene.imageResources)))
      .map((o) => `${o.kind}:${o.index}`);
    const plans = planRoomSprites(scene, {
      parseDefinition: (name) => { const e = RAW.get(name); return e ? Uint8Array.from(e.payloadHex.match(/../g).map((h) => parseInt(h, 16))) : null; },
      containerChildren: (name) => { const rec = MANIFEST.records.find((x) => x.name === name); return rec ? rec.imageIds.map((id) => ({ width: IMAGES.get(id).width, height: IMAGES.get(id).height })) : []; },
      cull: { camX: c.cam[0], camY: c.cam[1], showW: r.showBox[2], showH: r.showBox[3] },
      shown: s.objShow,
      spriteActions: s.game.spriteMotions ?? null,
    });
    const hiddenByScript = [...s.objShow].filter(([, v]) => v === 0).map(([k]) => k);
    const expectObjs = nativeObjs.filter((k) => !hiddenByScript.includes(k)); // the show gate lives inside Objects_drawObject
    assert.deepEqual(plans.map((p) => `${p.kind}:${p.index}`), expectObjs, `${where}: object draw order`);
    // the layer skeleton up to the cursor
    const pre = [];
    for (const name of nativeNames.slice(1)) {
      if (name === 'cursor') { pre.push('cursor'); break; }
      if (name === 'obj') { if (pre[pre.length - 1] !== 'objs') pre.push('objs'); continue; }
      pre.push(name);
    }
    const portPre = [];
    for (const t of r.order) {
      if (t === 'cursor') { portPre.push('cursor'); break; }
      if (t.startsWith('obj:')) { if (portPre[portPre.length - 1] !== 'objs') portPre.push('objs'); continue; }
      portPre.push(t);
    }
    assert.deepEqual(portPre, pre, `${where}: mapImg → objects → fgi → flashlight → cursor`);
    // the camera layer after the cursor, primitive by primitive
    const post = nativeNames.slice(nativeNames.indexOf('cursor') + 1);
    const overlayOps = r.camFx.overlays;
    const portPost = [];
    const planned = (await import("../../../src/packs/rop2/presentation/render/effects.js")).planCameraFxOverlays(f, {
      lcdW: 240, lcdH: 400, showBox: r.showBox, camera: { x: r.camera.x, y: r.camera.y, maxX: 0, maxY: 0 },
      mapFade: { level: s.mapFade.level, color: s.mapDelete.color },
      pinLight: c.variant === 'pinlight' ? { image: null, width: 84, height: 320 } : null,
    });
    for (const op of planned) portPost.push(...nativeCallsOfOverlay(op));
    assert.deepEqual(portPost, post, `${where}: the camera layer calls (${overlayOps})`);
    compared += 1;
  }
  assert.ok(compared >= 50, `compared ${compared}`);
});

test('boot: hidden (op36) and culled objects are neither drawn nor walked', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  const r0 = await boot.renderRoom();
  const keys = r0.order.filter((t) => t.startsWith('obj:ov:'));
  assert.ok(keys.length > 0, 'scene 0 draws overlays');
  s.objShow.set('1:0', 0); // op36[1,0,0] Objects_setShow
  const r1 = await boot.renderRoom();
  assert.equal(r1.order.filter((t) => t.startsWith('obj:ov:')).length, keys.length - 1, 'the hidden overlay is gone');
  s.objShow.set('1:0', 1);
  const r2 = await boot.renderRoom();
  assert.equal(r2.order.filter((t) => t.startsWith('obj:ov:')).length, keys.length);
});

test('boot fgi: scene 0 scrolls fgi/IMG_FGI_00 with cond 12\'s blend 7 only while 맵효과 is on', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  assert.deepEqual(s.fgiRgb, { blend: 7, alpha: 255 }, 'cond 12 [7,100]');
  s.rop2Options[4] = 0;
  let r = await boot.renderRoom();
  assert.equal(r.fgi, null, 'option off: Map_drawFgi is not called');
  assert.ok(!r.order.includes('fgi'));
  const off0 = boot.roomFgiState().offset;
  s.stepMainFrame(); boot.advanceRoomTick();
  s.stepMainFrame(); boot.advanceRoomTick();
  assert.equal(boot.roomFgiState().offset, off0, 'option off: the offset does not walk');
  s.rop2Options[4] = 1;
  const offs = [];
  for (let i = 0; i < 6; i += 1) { s.stepMainFrame(); boot.advanceRoomTick(); offs.push(boot.roomFgiState().offset); }
  assert.deepEqual(offs.map((o, i) => (i === 0 ? 0 : offs[i - 1] - o)).slice(1).filter((d) => d !== 0).length, 3, 'type 4 walks down one step every second frame');
  r = await boot.renderRoom();
  const iFgi = r.order.indexOf('fgi');
  assert.ok(iFgi > r.order.findLastIndex((t) => t.startsWith('obj:')) && iFgi < r.order.indexOf('cursor'), `fgi after the objects, before the cursor (${r.order})`);
  assert.equal(r.fgi.type, 4);
  assert.ok(r.fgi.blits >= 1);
  assert.deepEqual(boot.roomFgiState().drawn.map((d) => d[11]), boot.roomFgiState().drawn.map(() => 7), 'blend 7 on every blit');
});

test('boot sky: an event frame paints the sky over everything and ends the frame while phase <= 2', () => withStrictOriginalPolicyAsync(async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(25, [1]), ins(10, [40]), ins(25, [0])] }];
  s.pump();
  let r = await boot.renderRoom();
  assert.equal(r.sky.phase, 0);
  assert.equal(r.skyGate, true, 'phase 0: EventMgr_Render returns after the sky');
  assert.equal(r.fx.slots ?? 0, 0, 'no EvtSpr under the gate');
  assert.equal(r.order.at(-1), 'sky');
  for (let i = 0; i < 41; i += 1) s.tick(50);
  assert.equal(s.wait, 'delay', 'released onto op10');
  r = await boot.renderRoom();
  assert.equal(r.sky.phase, 3);
  assert.equal(r.skyGate, false, 'phase 3: the event layers draw over sky 1');
  for (let i = 0; i < 45; i += 1) s.tick(50);
  r = await boot.renderRoom();
  assert.equal(r.sky, null, 'op25[0] freed it');
}));

test('draw order constants: pinlight/udada/tone stay after the cursor and the state switch (round-1 arms)', () => {
  assert.equal(u32(0x5f954), 0xe5dc303c, 'tone gate after the switch');
  assert.equal(u32(0x5f9b0), 0xe5dc303d, 'udada after the tone');
  const op = planPinLight(12, { lcdW: 240, lcdH: 400, pinLight: { image: null, width: 84, height: 320 } });
  assert.deepEqual(op.steps.map((st) => st.prim), ['GM_DrawEffect', 'GM_DrawEffect', 'DM_FillRectRGB', 'DM_FillRectRGB', 'DM_FillRectBlendingRGB']);
  const native = V.drawMap.find((c) => c.variant === 'pinlight' && c.scene === '0').calls.map((x) => x[0]);
  assert.deepEqual(native.slice(native.indexOf('cursor') + 1), ['effect', 'effect', 'fill', 'fill', 'blendFill']);
});

test('boot title: the opening op48 banner paints floor-0 art + the room name last', async () => {
  const { boot, ops } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  for (let n = 0; n < 20000 && s.wait !== 'title'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else if ((s.wait === null || s.wait === undefined) && !s.busy) break;
    else s.tick(50);
  }
  assert.equal(s.wait, 'title', 'scene 0 chunk 1 offset 12 parks on op48');
  assert.equal(s.game.titleBannerStep, 0);
  ops.length = 0;
  const r0 = await boot.renderRoom();
  assert.equal(r0.order.at(-1), 'title', `banner paints last (${r0.order.join(',')})`);
  assert.equal(r0.title.step, 0);
  const gt = MANIFEST.records.find((r) => r.name === 'i/IMG_G_T');
  const src0 = IMAGES.get(gt.imageIds[0]).src;
  assert.ok(!ops.some((o) => o[0] === 'drawImage' && String(o[1]).endsWith(src0)), 'step 0 draws no floor art (@0x43e68 beq)');
  s.tick(50);
  ops.length = 0;
  const r1 = await boot.renderRoom();
  assert.equal(r1.title.variant, 0, 'b7 0 -> floor 0');
  assert.equal(r1.title.roomTitle, boot.content.roomTitleByMap.get(0).name, 'the shipped room-0 title');
  const art = ops.find((o) => o[0] === 'drawImage' && String(o[1]).endsWith(src0));
  assert.ok(art, 'the G_T floor-0 art draws through DM_DrawImage');
  assert.deepEqual(art.slice(2), [109, 172], '(120,172) anchor 0x11 over the 23x19 child');
  const dots = ops.filter((o) => o[0] === 'fillRect' && o[3] === 1 && o[4] === 1 && o[2] >= 215 && o[2] < 231);
  assert.ok(dots.length > 0, 'the room title reaches the text row (y 215..230)');
  for (let i = 0; i < 24; i += 1) s.tick(50);
  assert.equal(s.game.titleBannerStep, -1, 'step 25 frees (strb -1 @0x43e24)');
  const r2 = await boot.renderRoom();
  assert.ok(!r2.order.includes('title'), 'released: no banner entry');
});

/* --------------------------------- F6: foot→examine restore direction --- */

test('F6 restore-dir: moveAndCheck stamps cursor[+0x1b] on every step; the foot→examine restore reads it (pointer moves preserve it)', async () => {
  assert.equal(u32(0x31d30), 0xe5c3201b, 'moveAndCheck arm: strb dir,[+0x1b]');
  assert.equal(u32(0x31d74), 0xe5c3201b, 'moveAndCheck arm: strb dir,[+0x1b]');
  assert.equal(u32(0x31db8), 0xe5c3201b, 'moveAndCheck arm: strb dir,[+0x1b]');
  assert.equal(u32(0x31dfc), 0xe5c3201b, 'moveAndCheck arm: strb dir,[+0x1b]');
  assert.equal(u32(0x304a8), 0xe5d3201b, 'setBeforeCursor: ldrb [+0x1b]');
  // DOWN step onto an armed DOWN edge, then a pointer tap back into the room.
  const view = rop2MapViewRect(240, 400);
  const world = { doors: [], objects: [], zones: [], edgeMap: [0, 5, 0, 0] };
  const camera = { x: view.camX, y: view.camY };
  const stepped = cursorStepRoP2(ROP2_DIR.DOWN, { ...cursorInitRoP2(view, -1), x: 120, y: 380, step: 6 }, camera, view, world);
  assert.equal(stepped.edgeDir, ROP2_DIR.DOWN);
  assert.equal(stepped.cursor.lastDir, ROP2_DIR.DOWN, 'moveAndCheck stamps [+0x1b]');
  const moving = cursorSetMotRoP2(cursorVisualInitRoP2(), 100, 2, ROP2_DIR.DOWN);
  const foot = cursorVisualAfterRefreshRoP2({ ...moving, lastDir: ROP2_DIR.DOWN }, { edgeDir: ROP2_DIR.DOWN, hover: {} }, []);
  assert.deepEqual([foot.type, foot.savedMotion], [2, 2], 'the DOWN edge left the foot cursor + saved motion 2');
  const tapped = cursorMoveToRoP2(stepped.cursor, stepped.camera, view, 120, 360, world);
  assert.equal(tapped.edgeDir, ROP2_EDGE_NONE);
  assert.equal(tapped.cursor.lastDir, ROP2_DIR.DOWN, 'pointer moves never write [+0x1b] (moveDirectY tails to moveY @0x315f0)');
  const restored = cursorVisualAfterRefreshRoP2({ ...foot, lastDir: ROP2_DIR.DOWN }, { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } }, []);
  assert.deepEqual([restored.type, restored.motion, restored.dir], [0, 2, ROP2_DIR.DOWN], 'setBeforeCursor restores motion 2 facing DOWN');
  // The boot publishes it: step/motion verbs stamp the visual, pointer verbs
  // preserve it, and a map load never resets it (initValue writes no store).
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  s.funcQueue = []; s.wait = null;
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 380, verb: 'init' });
  assert.equal(boot.roomCursorVisual().lastDir, 0);
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 386, verb: 'motion', motion: { act: 2, dir: ROP2_DIR.DOWN }, dir: ROP2_DIR.DOWN });
  assert.equal(boot.roomCursorVisual().lastDir, ROP2_DIR.DOWN, 'the step publish stamps [+0x1b]');
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 360, verb: 'refresh', refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } }, dir: ROP2_DIR.DOWN });
  assert.equal(boot.roomCursorVisual().lastDir, ROP2_DIR.DOWN, 'the refresh publish keeps it');
  boot.enterScene(0); // same-id re-entry: Map_initVar runs again (new block)
  s.funcQueue = []; s.wait = null;
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 200, verb: 'init' });
  assert.equal(boot.roomCursorVisual().lastDir, ROP2_DIR.DOWN, 'Cursor_initValue preserves [+0x1b]');
  // The host threads the moveAndCheck dir into every step/motion publish.
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'boot.js'), 'utf8');
  assert.match(bootSrc, /let roomCursorLastDir = 0;/, 'the [+0x1b] sticky survives map loads');
  assert.match(bootSrc, /lastDir: roomCursorLastDir/, 'fresh visuals seed from it (initValue never resets)');
  assert.match(appSrc, /nav\.cursor\.lastDir \?\? null/, 'step publishes carry the moveAndCheck dir');
});

/* -------------------------------------- 7. the op56 focus-line overlay */

test('native words: op56 dispatch, the focus-line load/draw/free cells, the Render latch, initValue frees it', () => {
  assert.equal(u32(0x3e9e4), 0xe350004d, 'onFunctions: cmp r0,#0x4d');
  assert.equal(u32(0x3e9e8), 0x908ff100, 'addls pc,pc,r0,lsl#2');
  assert.equal(u32(0x3ead0), 0xea000014, 'op56 slot → @0x3eb28');
  assert.equal(0x3ead0 + 8 + (0x14 << 2), 0x3eb28, 'slot target');
  assert.equal(u32(0x3eb3c), 0xe1d630de, 'ldrsb r3,[r6,#0xe] (operand byte 0)');
  assert.equal(u32(0x3eb40), 0xe3530001, 'cmp #1');
  assert.equal(u32(0x3eb44), 0x0a000166, 'beq → the load pair @0x3f0e4');
  assert.equal(0x3eb44 + 8 + (0x166 << 2), 0x3f0e4, 'beq target');
  assert.equal(u32(0x3eb48), 0xebfff42c, 'bl EventMgr_freeFocusLine');
  assert.equal(u32(0x3f0e4), 0xebffe948, 'bl EventMgr_stopSkip');
  assert.equal(u32(0x3f0e8), 0xebfff33e, 'bl EventMgr_loadFocusLine');
  assert.equal(u32(0x3be00), 0xe5903460, 'load: ldr r3,[r0,#0x460] (staged?)');
  assert.equal(u32(0x3be04), 0xe5c0245f, 'strb [r0,#0x45f] := 1 (the latch)');
  assert.equal(u32(0x3be24), 0xeb00db02, 'bl SP_loadSpResS');
  assert.equal(u32(0x3be2c), 0xe3a02000, 'mov r2,#0');
  assert.equal(u32(0x3be30), 0xe5c324a0, 'strb [r3,#0x4a0] := 0 (the counter, always)');
  assert.equal(u32(0x3bc1c), 0xe5c0245f, 'free: strb [r0,#0x45f] := 0');
  assert.equal(u32(0x3bc2c), 0xeb00d9fc, 'bl SP_releaseSpResS');
  assert.equal(u32(0x3bba4), 0xe5d434a0, 'draw: ldrb r3,[r4,#0x4a0] (the counter)');
  assert.equal(u32(0x3bbc0), 0xe1de54f8, 'ldrsh r5,[lr,#0x48] (CX = LCD centre x)');
  assert.equal(u32(0x3bbd0), 0xe1dee4fa, 'ldrsh lr,[lr,#0x4a] (CY = LCD centre y)');
  assert.equal(u32(0x3bbd4), 0xe3a05012, 'mov r5,#0x12 (the anchor)');
  assert.equal(u32(0x3bbe0), 0xeb00d8f7, 'bl SP_drawSprite');
  assert.equal(u32(0x3bbe4), 0xe2800001, 'add r0,r0,#1 (return + 1)');
  assert.equal(u32(0x3bbe8), 0xe5c404a0, 'strb r0,[r4,#0x4a0] (store back)');
  assert.equal(u32(0x3fc24), 0xe5d3345f, 'Render: ldrb r3,[r3,#0x45f]');
  assert.equal(u32(0x3fc28), 0xe3530000, 'cmp #0');
  assert.equal(u32(0x3fc2c), 0x1a000056, 'bne → the draw call');
  assert.equal(0x3fc2c + 8 + (0x56 << 2), 0x3fd8c, 'bne target');
  assert.equal(u32(0x3fd8c), 0xebffef7c, 'bl EventMgr_drawFocusLine');
  assert.equal(u32(0x3e714), 0xebfff539, 'initValue: bl EventMgr_freeFocusLine (map load)');
  // the layer order around the draw: text rejoins before it, the banner calls before it
  assert.equal(u32(0x3fdf8), 0xeaffff7e, 'talk arm rejoins @0x3fbf8 (text first, focus-line once)');
  assert.equal(0x3fdf8 + 8 - (0x82 << 2), 0x3fbf8, 'rejoin target');
  assert.equal(u32(0x3fc1c), 0xeb001048, 'bl GameFrame_drawTitle (the banner, before the latch read)');
  assert.equal(P2BIN.subarray(0x86010, 0x8601a).toString('latin1'), 's/SPR_CCTR');
  assert.equal(P2BIN.subarray(0x86020, 0x8602a).toString('latin1'), 'i/IMG_CCTR');
  assert.equal(getMaxFrame(record('s/SPR_CCTR'), 0, 0), 4, 'staged action 0 holds cells 0..4 (counter 5 wraps)');
});

function focusLineResolver() {
  const rec = record('s/SPR_CCTR');
  return { loadable: () => true, maxFrame: () => getMaxFrame(rec, 0, 0) };
}

test('VM op56: [1] stages SPR_CCTR and parks a yield; the counter walks 0..5 then wraps to 1; [0] frees it', () => {
  const s = bare({ focusLineResolver: focusLineResolver() });
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(56, [1]), ins(10, [12]), ins(56, [0])] }];
  s.pump();
  assert.equal(s.wait, 'yield', 'op56 parks the one-frame yield');
  assert.deepEqual(s.focusLine, { active: true, loaded: true, frame: 0 }, 'load: latch + staged + counter 0');
  assert.ok(s.effects.some((e) => e.type === 'focusLine' && e.load === true), 'the journal entry still lands');
  const counters = [s.focusLine.frame];
  for (let n = 0; n < 30 && s.focusLine.active; n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    s.tick(50);
    counters.push(s.focusLine.frame);
  }
  assert.deepEqual(counters.slice(0, 8), [0, 1, 2, 3, 4, 5, 1, 2],
    'each event frame draws the counter, then stores return+1 (counter 5 > max 4 draws cell 0, stores 0+1)');
  assert.equal(s.focusLine.active, false, 'op56[0] frees it');
  assert.equal(s.focusLine.loaded, false, 'the staged handle is released');
  assert.ok(s.effects.some((e) => e.type === 'focusLine' && e.load === false), 'the free journals too');
  // a reload while staged resets the counter (the @0x3be2c/30 stores run unconditionally)
  const r = bare({ focusLineResolver: focusLineResolver() });
  r.funcQueue = [{ id: 0, pc: 0, instructions: [ins(56, [1])] }];
  r.pump();
  r.focusLine.frame = 3; // a mid-animation counter
  r.wait = null;
  r.funcQueue = [{ id: 0, pc: 0, instructions: [ins(56, [1])] }];
  r.pump();
  assert.deepEqual(r.focusLine, { active: true, loaded: true, frame: 0 }, 'reload resets the counter');
  // op56[1] stopSkips through the skip drain like the other stop-skip yields
  const k = bare({ focusLineResolver: focusLineResolver() });
  k.skipping = true;
  k.funcQueue = [{ id: 0, pc: 0, instructions: [ins(56, [1])] }];
  k.pump();
  assert.equal(k.skipping, false, 'stopSkip @0x3f0e4');
  assert.equal(k.focusLine.active, true);
  assert.equal(k.wait, 'yield', 'the ==1 path yields with the byte freshly cleared');
});

test('focus-line plan: the staged sprite centres on the LCD with anchor 0x12; overrun clamps to cell 0', () => {
  assert.equal(FOCUS_LINE_IMAGE, 'i/IMG_CCTR');
  assert.equal(FOCUS_LINE_SPRITE, 's/SPR_CCTR');
  assert.equal(FOCUS_LINE_ANCHOR, 0x12, 'mov r5,#0x12 @0x3bbd4');
  const rec = record('s/SPR_CCTR');
  const meta = MANIFEST.records.find((r) => r.name === 'i/IMG_CCTR').imageIds.map((id) => IMAGES.get(id));
  const deps = { definition: () => rec, childMeta: () => meta, lcdW: 240, lcdH: 400 };
  const p0 = planFocusLine({ active: true, loaded: true, frame: 0 }, deps);
  assert.ok(!p0.skipped, `staged plans (${p0.skipped ?? 'ok'})`);
  assert.deepEqual([p0.x, p0.y], [120, 200], '_lcdG+0x48/+0x4a: the LCD centre');
  assert.equal(p0.drawn, 0, 's8(counter)');
  assert.equal(p0.drawnCell, 0);
  assert.equal(p0.parts.length, 8, 'cell 0 is eight wide parts');
  assert.ok(p0.parts.every((p) => p.op === 'drawEffect'), 'SP_drawSprite routes wide parts to DM_DrawEffect');
  const p5 = planFocusLine({ active: true, loaded: true, frame: 5 }, deps);
  assert.equal(p5.drawn, 5);
  assert.equal(p5.drawnCell, 0, 'SP_drawSprite clamps overrun to cell 0 (@0x72024-0x72058)');
  assert.equal(p5.parts.length, 8, 'the clamped cell 0 still paints');
  assert.equal(planFocusLine({ active: false, loaded: false, frame: 0 }, deps).skipped, 'empty');
  assert.equal(planFocusLine({ active: true, loaded: false, frame: 0 }, deps).skipped, 'unloaded');
  assert.equal(planFocusLine({ active: true, loaded: true, frame: 0 },
    { ...deps, definition: () => null }).skipped, 'missing-art');
  // the resolver mirrors the EvtSpr one over the fixed CCTR pair
  const names = new Set(MANIFEST.records.map((r) => r.name));
  const resolver = createFocusLineResolver({ containerNames: names, parseDefinition: (n) => (n === 's/SPR_CCTR' ? rec : null) });
  assert.equal(resolver.loadable(), true);
  assert.equal(resolver.maxFrame(), 4);
  const missing = createFocusLineResolver({ containerNames: new Set(), parseDefinition: () => null });
  assert.equal(missing.loadable(), false);
  assert.equal(missing.maxFrame(), -1);
  // the painter folds the single plan through the shared wide-part leaf
  const cv = makeSoftwareCanvas(240, 400);
  const out = paintFocusLine(cv.ctx, p0, () => ({ width: 8, height: 8, px: new Uint8ClampedArray(8 * 8 * 4) }));
  assert.equal(out.painted, true);
  assert.equal(out.parts, 8);
  assert.deepEqual(paintFocusLine(cv.ctx, { skipped: 'empty' }, () => null).painted, false);
});

test('boot focus-line: scene 1 chunk 0 op56[1] paints the CCTR overlay until op56[0]', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  const drain = (stop) => {
    for (let n = 0; n < 20000 && !stop(); n += 1) {
      if (s.error) throw new Error(`VM halt: ${s.error.message}`);
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === 'popup') s.dismissPopup();
      else if ((s.wait === null || s.wait === undefined) && !s.busy) break;
      else s.tick(50);
    }
  };
  // the shipped bytes, decoded and executed through the real VM (offsets 53/57)
  boot.enterScene(1);
  settle(s);
  const chunk0 = s.decodeFunction(s.mapsById.get(1), 0);
  assert.deepEqual(chunk0.map((i) => i.opcode),
    [33, 54, 43, 39, 40, 2, 10, 10, 39, 43, 40, 39, 43, 10, 43, 40, 1, 56, 10, 56, 43, 39, 43, 71, 48]);
  assert.deepEqual([chunk0[17].operands[0], chunk0[19].operands[0]], [1, 0]);
  s.funcQueue = [{ id: 0, pc: 0, instructions: chunk0 }];
  s.wait = null;
  s.pump();
  drain(() => s.focusLine?.active === true);
  assert.equal(s.focusLine?.active, true, 'offset 53 op56[1] latches the overlay');
  // S04-02: native EventMgr_drawFocusLine @0x3bbe0 paints pre-step frame before
  // incrementing @0x3bbe4, so the drawn frame is drawnFrame (0), not stored frame (1).
  const atPaint = s.focusLine.drawnFrame ?? 0;
  const r = await boot.renderRoom();
  assert.ok(r.order.includes('focusLine'), `the overlay paints (${r.order.join(',')})`);
  assert.ok(r.order.findLastIndex((t) => t.startsWith('obj:')) < r.order.indexOf('focusLine'), 'after the room');
  assert.equal(r.focus.painted, true);
  assert.equal(r.focus.parts, 8, 'cell parts reach the painter');
  assert.equal(r.focus.wide.length, 8, 'all eight through the exact 565 leaf');
  assert.deepEqual(r.focus.wide.map((w) => w.child).every((c) => c === 0 || c === 1), true, 'i/IMG_CCTR children only');
  assert.deepEqual([r.focus.x, r.focus.y], [120, 200], 'the LCD centre');
  assert.equal(r.focus.drawn, atPaint, 'the paint shows the live counter');
  assert.equal(r.focus.drawnCell, atPaint, 'in range: no clamp');
  assert.deepEqual(r.focus.skipped, [], 'no skipped parts');
  assert.deepEqual(r.focus.fallback, [], 'no fallback raster');
  const rAgain = await boot.renderRoom();
  assert.equal(rAgain.focus.drawn, atPaint, 'paint-only calls never move the counter');
  drain(() => s.focusLine?.active !== true);
  assert.equal(s.focusLine?.active, false, 'offset 57 op56[0] frees it');
  const r2 = await boot.renderRoom();
  assert.equal(r2.focus, null, 'released: no focus entry');
  assert.ok(!r2.order.includes('focusLine'), 'released: nothing paints');
  drain(() => s.wait === null && s.funcQueue.length === 0 && !s.busy); // the chunk tail (dialogue/banner) to idle
  // NATIVE ORDER: drawTitle @0x43d44 < drawFocusLine @0x3fd8c < ptone @0x3fc34.
  // The banner never co-occurs with a shipped window (no op48 inside any
  // load→free span), so force the overlap: both paint, banner first.
  boot.enterScene(0);
  settle(s);
  s.funcQueue = [{ id: 90, pc: 0, instructions: [ins(56, [1]), ins(10, [30])] }];
  s.wait = null;
  s.pump();
  assert.equal(s.focusLine?.active, true);
  s.game.titleBannerStep = 5;
  const rb = await boot.renderRoom();
  assert.equal(rb.title?.step, 5);
  assert.ok(rb.order.includes('focusLine'), `latched overlay paints (${rb.order.join(',')})`);
  assert.ok(rb.order.indexOf('title') < rb.order.indexOf('focusLine'),
    `the banner paints before the overlay (${rb.order.join(',')})`);
  // the sky gate ends the frame before the latch read (@0x3fbe4 bls)
  s.game.titleBannerStep = -1;
  s.sky = loadRoP2Sky(s.sky, 0xe2);
  stepRoP2Sky(s.sky); // the load frame's drawSkyImg records phase 0 (as op25[1] does)
  const rg = await boot.renderRoom();
  assert.equal(rg.skyGate, true, 'phase 0 ends the frame');
  assert.equal(rg.focus, null, 'gated: the overlay does not paint');
  assert.ok(!rg.order.includes('focusLine'));
  freeRoP2Sky(s.sky);
  const ru = await boot.renderRoom();
  assert.equal(ru.focus?.painted, true, 'ungated: it paints again');
  // the latch survives to idle (initTemp @0x3bcbc never touches
  // [ev+0x45f]/[ev+0x460]) but the idle GameFrame draws nothing
  drain(() => s.wait === null && s.funcQueue.length === 0 && !s.busy);
  assert.equal(s.focusLine?.active, true, 'still latched at idle');
  const ri = await boot.renderRoom();
  assert.equal(ri.focus, null, 'GameFrame_Render has no latch read: idle paints nothing');
  assert.ok(!ri.order.includes('focusLine'));
  // EventMgr_initValue frees it on every map load (@0x3e714)
  boot.enterScene(1);
  assert.equal(s.focusLine?.active, false, 'the loader frame frees the overlay');
  assert.equal(s.focusLine?.loaded, false);
});

// S04-07: native Map_drawFgi @0x5d978 calls MainFrame_Get @0x2e61c and reads
// the global gameFrameCount word. Bit 0 is tested (@0x5d980): if odd, returns
// without changing offset; if even, advances the scrolling offset.
// Menu frames step MainFrame_Process (session.stepMainFrame()) without stepping
// room animation (advanceRoomTick()), so the offset advance is gated by the
// global frame counter parity rather than the local roomTick.
test('S04-07: foreground scrolling uses global session.gameFrameCount parity (Map_drawFgi @0x5d978)', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  s.rop2Options[4] = 1; // 맵효과 on
  s.gameFrameCount = 0;
  const initialOffset = boot.roomFgiState().offset;

  // Frame 1 (game frame): MainFrame_Process increments to 1 (odd).
  s.stepMainFrame();
  boot.advanceRoomTick();
  assert.equal(boot.roomFgiState().offset, initialOffset, 'frame 1: odd global frame (1) does not advance offset');

  // Frame 2 (menu frame): MainFrame_Process increments to 2 (even).
  // In menu, advanceRoomTick is not called.
  s.stepMainFrame();

  // Frame 3 (game frame): MainFrame_Process increments to 3 (odd).
  s.stepMainFrame();
  boot.advanceRoomTick();
  assert.equal(boot.roomFgiState().offset, initialOffset, 'frame 3: odd global frame (3) does not advance offset');

  // Frame 4 (game frame): MainFrame_Process increments to 4 (even).
  s.stepMainFrame();
  boot.advanceRoomTick();
  assert.notEqual(boot.roomFgiState().offset, initialOffset, 'frame 4: even global frame (4) advances offset');
});

// S04-08: native EventMgr_Render @0x3fb08 proceeds through Map_drawMap @0x3fbb8
// to EventMgr_drawScreenEffect @0x3fbe8 on EVERY normal render. Map deletion
// (opcode 53) only makes Map_drawMap return early; it does not bypass the effect
// painter. In the port, advanceRoomTick must return true when an effect slot's
// frame changes so animation continues during delays even when mapDelete.on is set.
test('S04-08: effect animations request repaint during delay when map is deleted (EventMgr_Render @0x3fb08)', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(0);
  settle(s);

  // Set mapDelete.on = 1 (map hidden)
  s.mapDelete.on = 1;
  s.mapDelete.color = 0;

  // Load a looping effect sprite in slot 0
  s.evtSpr[0] = {
    id: 23, mot: 0, mode: 4, pos: 1, frame: 0, loaded: true,
  };

  // First render to establish painted baseline
  await boot.renderRoom();

  // Without any counter advance, advanceRoomTick() returns false (canvas static)
  assert.equal(boot.advanceRoomTick(), false, 'static effect frame returns false');

  // Step the effect slot to next frame (simulating tick during delay)
  s.stepEvtSprSlots(0);
  assert.notEqual(s.evtSpr[0].frame, 0, 'effect frame advanced');

  // advanceRoomTick() should detect the effect frame movement and return true
  // despite mapDelete.on being set!
  assert.equal(boot.advanceRoomTick(), true, 'animating effect requests repaint despite mapDelete.on');

  // After repainting, painted baseline updates
  await boot.renderRoom();

  // Subsequent advanceRoomTick() without new step returns false
  assert.equal(boot.advanceRoomTick(), false, 'static after repaint returns false');
});

test('boot: [S03-04] same-scene reload resets room motion states and cells (Map_loadMap @0x60f60 / Objects_loadObject @0x6dbb4)', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(102);
  settle(s);
  for (let i = 0; i < 20; i += 1) {
    boot.advanceRoomTick();
  }
  s.loadMap(102);
  settle(s);
  boot.syncSceneFromVm();
  const r = await boot.renderRoom();
  assert.equal(s.mapId, 102);
  assert.equal(r.mapId, 35);
  assert.equal(r.cellsAdvanced, false, 'freshly reloaded scene starts at initial cell without carrying old advance');
});

test('boot renderRoom: [S03-07] live cursor paints pre-step cells across host refresh (Cursor_drawCursor @0x30eb8)', async () => {
  const { boot } = await bootPack2();
  boot.enterScene(0);
  settle(boot.session);
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 150, verb: 'press' });
  const paintedCells = [];
  for (let i = 0; i < 5; i += 1) {
    boot.advanceRoomTick();
    // Regression pin: synchronous host refresh between advance and queued paint must preserve pre-step draw snapshot
    boot.setRoomCursor({ sceneId: 0, x: 120, y: 150, verb: 'refresh', refreshed: { edgeDir: ROP2_EDGE_NONE, hover: false } });
    const r = await boot.renderRoom();
    if (r.cursor) {
      paintedCells.push({ action: r.cursor.action, cell: r.cursor.cell });
    }
  }
  assert.deepEqual(paintedCells, [
    { action: 1, cell: 0 },
    { action: 1, cell: 1 },
    { action: 1, cell: 2 },
    { action: 1, cell: 3 },
    { action: 0, cell: 0 },
  ], 'four successive click frames paint action 1 cells 0,1,2,3 followed by standby 0 even across host refresh');

  // Verify ownership and init invalidation: verb 'init' clears draw snapshot
  boot.advanceRoomTick();
  boot.setRoomCursor({ sceneId: 0, x: 120, y: 150, verb: 'init' });
  const initRender = await boot.renderRoom();
  assert.equal(initRender.cursor.action, 0);
  assert.equal(initRender.cursor.cell, 0);

  // S03-07 follow-up: movement onto / off hotspot invalidates/recomputes retained draw
  // (Cursor_drawCursor @0x310b8-0x310c8 selects highlighted action 4 on hover)
  boot.setRoomCursor({ sceneId: 0, x: 103, y: 107, verb: 'init' });
  boot.advanceRoomTick();
  const standbyRender = await boot.renderRoom();
  assert.equal(standbyRender.cursor.action, 0);

  // Moving onto hotspot: (103, 107) -> (109, 107) with hover=true
  boot.advanceRoomTick();
  boot.setRoomCursor({ sceneId: 0, x: 109, y: 107, verb: 'refresh', refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'ani', index: 1, latched: true } } });
  const hoverRender = await boot.renderRoom();
  assert.equal(hoverRender.cursor.action, 4, 'movement onto hotspot paints highlighted action 4 (Cursor_drawCursor @0x310b8-0x310c8)');
  assert.equal(hoverRender.cursor.cell, 0);

  // Moving off hotspot: (109, 107) -> (103, 107) with hover=false
  boot.advanceRoomTick();
  boot.setRoomCursor({ sceneId: 0, x: 103, y: 107, verb: 'refresh', refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } } });
  const offRender = await boot.renderRoom();
  assert.equal(offRender.cursor.action, 0, 'movement off hotspot restores standby action 0');
  assert.equal(offRender.cursor.cell, 0);

  // Verify host call order: Process (GameFrame_KeyProc) runs before Render (advanceRoomTick)
  // matching native timerCB (@0x68c80/0x68c84: MainFrame_Process before MainFrame_Render)
  assert.match(appSrc, /rop2GameFrameKeyProcFrame\(animSnap\);[\s\S]*?rop2\.advanceRoomTick\(\);/,
    'GameFrame_KeyProc runs before advanceRoomTick matching native timerCB (@0x68c80/0x68c84)');
});

test('boot: [S03-13] half-rate room animations use global session.gameFrameCount parity (Objects_drawObject @0x6d97c)', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(2);
  settle(s);

  // Set global counter to 43 and tick once so room state is established at 43.
  s.gameFrameCount = 43;
  boot.advanceRoomTick();

  // Hide map (mapDelete.on = 1) for 3 frames (44..46).
  // Native MainFrame_Process @0x5bf9c advances global counter on hidden frames,
  // while Map_drawMap returns early and pauses roomTick.
  s.mapDelete.on = 1;
  for (let i = 0; i < 3; i += 1) {
    s.stepMainFrame();
    boot.advanceRoomTick();
  }
  assert.equal(s.gameFrameCount, 46);
  s.mapDelete.on = 0;

  // Frame 47 (odd global frame): Objects_drawObject @0x6d97c tests bit 0 of MainFrame_Get:
  // bit 0 is 1 (odd) -> half-rate gate closed -> overlay cells do not advance.
  s.stepMainFrame();
  assert.equal(s.gameFrameCount, 47);
  const moved47 = boot.advanceRoomTick();
  assert.equal(moved47, false, 'frame 47 (odd global counter): half-rate overlays do not advance');

  // Frame 48 (even global frame): bit 0 is 0 (even) -> half-rate gate open -> overlays step.
  s.stepMainFrame();
  assert.equal(s.gameFrameCount, 48);
  const moved48 = boot.advanceRoomTick();
  assert.equal(moved48, false, 'frame 48 (even global counter): drawnCell is cell 21 due to draw-before-step');

  // Frame 49 (odd global frame): drawn cell reflects the step from frame 48
  s.stepMainFrame();
  assert.equal(s.gameFrameCount, 49);
  const moved49 = boot.advanceRoomTick();
  assert.equal(moved49, true, 'frame 49: drawnCell moved to cell 22');
});
});

// --- tests/rop2-parity-vm-residuals.test.js ---
await __suiteDescribe("rop2-parity-vm-residuals", async () => {
/** RoP2 VM residuals — round-2 native-parity audit (9 items).
 *
 *  Every rule is pinned to `libroomofprey2.arm32` (.text VA == file offset,
 *  .dynsym parsed below) and then driven through the real Rop2GameSession /
 *  host adapters:
 *   1. GameData_setSwitchEndOn @0x40c80 carries `cmp r0,#0x19; beq
 *      setClearCnt(1)` (@0x40ca4/@0x40cc4): op15 GAMEOVER id 25 raises
 *      _iClearCnt exactly like op70.
 *   2. op70 (@0x3eb9c → setSwitch, `mov r0,#0` @0x3eba4) always yields after
 *      its stopSkip (@0x3a964): under a skip drain the tail runs NEXT frame.
 *   3. _switchNPC is keyed by the ROOM (Map_getMapBackImgIdx = s8 [map+4] =
 *      Map_eventSceneInfo @0x60fe8), not the scene; the raw 251-byte bank is
 *      the live store (op33 writer @0x3afa4-0x3afc8, loader replay
 *      GameData_setNpcObjectIdx @0x41d30, time-reset wipe @0x435ec).
 *   4. Map_drawMap paints blind-in/cover-out with [+0x29] and only THEN
 *      increments it (@0x5fe00/@0x601cc); procCamera's 5/7 arm never touches
 *      it. Map_setFadeInOUt under skip only sets the delete flag (@0x5ccf8).
 *   5. `_iCameraState @0xa2d18` is a global Map_initVar never writes: the
 *      camera state survives map loads (Unicorn vectors replayed).
 *   6. unbounded switch getters (conds 0/3/5/7/8) read the neighbouring .bss;
 *      cond 13 stores at 0x36c+s8 slot; ops 15/16/27/47 read s8 operands.
 *   7. saves: ResReQ's 예 runs LoadGame(0) @0x75374; MX_sdRemove("at")
 *      @0x75400 precedes the delete notice; the play clock runs through the
 *      gameover presentation (@0x3fcd0 / @0x45b48); unset lock digits land
 *      as -1; OptMenu_ReadFile memcpy @0x46938 REPLACES the ending bank.
 *   8. the bag holds the u8 type (Item_insertItem `and r4,#0xff` @0x56ee0).
*   9. every map load runs EventMgr_initValue: [ev+0x458] := 0 (@0x3e710)
*      turns the freeAllSpr tail into a no-op (@0x3e694), so the slot
*      records and handles survive while the next op13/14 reuses slot 0.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const ELF = fs.existsSync(BIN) ? fs.readFileSync(BIN) : null;
const VECTORS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-vm-residuals', 'native-vectors.json'), 'utf8'));

const word = (va) => ELF.readUInt32LE(va);
const B = (from, to) => (0xea000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const BL = (from, to) => (0xeb000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const hex = (v) => `0x${(v >>> 0).toString(16)}`;
const s8 = (v) => ((v & 0xff) << 24) >> 24;

function dynsym(buf) {
  const shoff = buf.readUInt32LE(0x20); const shentsize = buf.readUInt16LE(0x2e); const shnum = buf.readUInt16LE(0x30);
  const sh = (i) => {
    const o = shoff + i * shentsize;
    return { type: buf.readUInt32LE(o + 4), offset: buf.readUInt32LE(o + 16), size: buf.readUInt32LE(o + 20), link: buf.readUInt32LE(o + 24) };
  };
  const out = new Map();
  for (let i = 0; i < shnum; i += 1) {
    const s = sh(i);
    if (s.type !== 11) continue; // SHT_DYNSYM
    const str = sh(s.link);
    for (let o = s.offset; o < s.offset + s.size; o += 16) {
      const start = str.offset + buf.readUInt32LE(o);
      let end = start; while (buf[end] !== 0) end += 1;
      out.set(buf.toString('latin1', start, end), { value: buf.readUInt32LE(o + 4), size: buf.readUInt32LE(o + 8) });
    }
  }
  return out;
}

const unit = () => new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
const ins = (opcode, operands = []) => ({ opcode, operands: Uint8Array.from(operands), offset: 0 });
const run = (s, opcode, operands) => { const i = ins(opcode, operands); return s.execute({ id: 0, pc: 0, instructions: [i] }, i); };
const cond = (s, code, operands) => s.evaluateCondition({ kind: 'cond', code, operands: Uint8Array.from(operands), offset: 0 }, 0);

// ---- corpus (optional) ----
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json'].map((p) => path.join(ROOT, p)).find((p) => fs.existsSync(p));
function imageDims() {
  const dims = new Map();
  for (const p of ['public/assets2/manifest.json', '.analysis/rop2/assets/manifest.json'].map((q) => path.join(ROOT, q))) {
    if (!fs.existsSync(p)) continue;
    const manifest = JSON.parse(fs.readFileSync(p, 'utf8'));
    const byId = new Map(manifest.images.map((im) => [im.id, im]));
    for (const r of manifest.records) {
      const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
      const first = m ? (r.imageIds || [])[0] : null;
      if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
    }
    break;
  }
  return dims;
}
function corpusSession() {
  const sc = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [...sc.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  return new Rop2GameSession({ maps, sprites: [], imageDimensions: imageDims(), gamePack: ROP2_PACK, clearCount: 0 });
}
function settle(s, limit = 9000) {
  for (let n = 0; ; n += 1) {
    if (n > limit) throw new Error(`settle stall (wait=${s.wait})`);
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'gameover' || s.wait === 'minigame') return;
    if (s.wait === null && s.funcQueue.length === 0) return;
    s.tick();
  }
}

/* ============================== item 1 ============================== */

test('item 1 words: setSwitchEndOn tails setClearCnt(1) for id 25; op15 and op70 both call it', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x40ca4), 0xe3500019, '@0x40ca4 cmp r0,#0x19');
  assert.equal(word(0x40cb0), 0x0a000001, '@0x40cb0 beq 0x40cbc');
  assert.equal(word(0x40cbc), 0xe1a0000c, '@0x40cbc mov r0,ip (=1)');
  assert.equal(word(0x40cc4), B(0x40cc4, 0x40c44), '@0x40cc4 b GameData_setClearCnt');
  assert.equal(word(0x3ede8), BL(0x3ede8, 0x40c80), 'op15 @0x3ede8 bl setSwitchEndOn');
  assert.equal(word(0x3a970), BL(0x3a970, 0x40c80), 'op70 @0x3a970 bl setSwitchEndOn');
});

test('item 1: op15 GAMEOVER id 25 raises clearCount (was only op70)', () => {
  const s = unit();
  assert.equal(run(s, 15, [25]), 0);
  assert.equal(s.wait, 'gameover');
  assert.equal(s.game.clearCount, 1, 'setClearCnt(1) via the setSwitchEndOn tail');
  assert.equal(s.hasEnding(25), true);
  const other = unit();
  run(other, 15, [24]);
  assert.equal(other.game.clearCount, 0, 'only id 25 takes the tail');
  const unlock = unit();
  run(unlock, 70, [25]);
  assert.equal(unlock.game.clearCount, 1, 'op70 unchanged');
});

/* ============================== item 2 ============================== */

test('item 2 words: op70 = stopSkip + setSwitchEndOn, then the arm returns 0 unconditionally', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  const FN_TABLE = 0x3e9f0;
  assert.equal(word(FN_TABLE + 4 * 70), B(FN_TABLE + 4 * 70, 0x3eb9c), 'op70 → @0x3eb9c');
  assert.equal(word(0x3eba0), BL(0x3eba0, 0x3a840), 'bl EventMgr_setSwitch');
  assert.equal(word(0x3eba4), 0xe3a00000, '@0x3eba4 mov r0,#0 (never the skip-byte epilogue)');
  assert.equal(word(0x3eba8), B(0x3eba8, 0x3eb5c), 'b to the return (not 0x3eb4c)');
  assert.equal(word(0x3a964), BL(0x3a964, 0x3960c), 'op70 leaf @0x3a964 bl EventMgr_stopSkip');
});

test('item 2: under a skip drain op70 parks one frame before its tail runs', () => {
  for (const first of [ins(10, [5]), ins(69, [0, 1])]) {
    const s = unit();
    s.funcQueue = [{ id: 0, pc: 0, instructions: [first, ins(70, [3]), ins(71, [7, 0, 1])] }];
    s.pump();
    s.skipping = true;
    s.tick();
    assert.equal(s.skipping, false, 'op70 stopped the skip');
    assert.equal(s.wait, 'yield', 'parked on op70');
    assert.equal(getSwitchEvent(s.game, 7), 0, 'the tail did NOT run in the same frame');
    s.tick();
    assert.equal(getSwitchEvent(s.game, 7), 1, 'the next frame resumes the tail');
  }
  // Non-skip control: the same one-frame park.
  const c = unit();
  c.funcQueue = [{ id: 0, pc: 0, instructions: [ins(70, [3]), ins(71, [7, 0, 1])] }];
  c.pump();
  assert.equal(getSwitchEvent(c.game, 7), 0);
  c.tick();
  assert.equal(getSwitchEvent(c.game, 7), 1);
});

/* ============================== item 3 ============================== */

test('item 3 words: _switchNPC rows are keyed by s8 [map+4] = the room id; loader replay + time wipe', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x60fe4), BL(0x60fe4, 0x5de70), 'Map_loadMap bl Map_eventSceneInfo');
  assert.equal(word(0x60fe8), 0xe5c90004, '@0x60fe8 strb r0,[sb,#4] (room id → [map+4])');
  assert.equal(word(0x61034), 0xe1d300d4, '@0x61034 ldrsb [map+4] → Map_loadMapImage (IMG_M_room)');
  assert.equal(word(0x5d2b4), 0xe1d300d4, 'Map_getMapBackImgIdx @0x5d2b4 ldrsb [map+4]');
  assert.equal(word(0x3afa8), 0xe5d4400f, 'op33 writer @0x3afa8 ldrb index [+0xf]');
  assert.equal(word(0x3afac), BL(0x3afac, 0x5d2a0), 'op33 writer bl Map_getMapBackImgIdx');
  assert.equal(word(0x3afc8), B(0x3afc8, 0x4046c), 'op33 writer b GameData_setSwitchNpc');
  assert.equal(word(0x40448), 0xe3500031, 'getMapSwitchNpc cmp r0,#0x31');
  assert.equal(word(0x40454), 0xe3a03014, 'getMapSwitchNpc mov r3,#0x14 (20 rows per room)');
  assert.equal(word(0x61050), BL(0x61050, 0x41d30), 'Map_loadMap bl GameData_setNpcObjectIdx');
  assert.equal(word(0x41d48), 0xe3500032, 'setNpcObjectIdx guard cmp r0,#0x32');
  assert.equal(word(0x435f0), 0xe3a06007, 'initTimeGameOver m from 7');
  assert.equal(word(0x43614), BL(0x43614, 0x4046c), 'initTimeGameOver bl setSwitchNpc');
  assert.equal(word(0x43634), 0xe3550601, 'initTimeGameOver m < 16');
});

test('item 3: an NPC motion written in one scene replays in every scene on the same room', (t) => {
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const control = corpusSession();
  control.loadMap(9); settle(control);
  control.loadMap(1); settle(control);
  assert.equal(control.game.spriteMotions[2], undefined, 'control: scene 1 has no motion on sprite 2');
  const s = corpusSession();
  assert.equal(s.mapsById.get(9).header.scene, 1, 'corpus: scene 9 is drawn on room 1');
  assert.equal(s.mapsById.get(1).header.scene, 1);
  s.loadMap(9); settle(s);
  run(s, 33, [3, 2, 1, 0]); // kind 3, npc 2, motion 1
  assert.equal(getSwitchNpcRow(s.game, 1 * 20 + 2), 1, 'row = room 1 × 20 + 2');
  s.loadMap(1); settle(s);
  assert.equal(s.game.spriteMotions[2], 1, 'setNpcObjectIdx replays the shared room row into scene 1');
});

test('item 3: the view and bank key use the ROOM id, not FILE_M byte 1 (room 39 = scene 94)', (t) => {
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const s = corpusSession();
  const scene = s.mapsById.get(94);
  assert.equal(scene.header.scene, 39, 'corpus: scene 94 is room 39');
  assert.equal(scene.imageId, 0, 'corpus: its FILE_M byte 1 reads 0 (never read by RoP2)');
  const dims = s.imageDims.get(39);
  if (!dims) return t.skip('IMG_M_39 dimensions not staged');
  s.loadMap(94);
  assert.equal(s.camFx.view.mapW, dims.w, 'Map_loadMapImage(IMG_M_39) sizes the view');
  assert.equal(s.camFx.view.mapH, dims.h);
});

test('item 3: checkpoint envelopes carry the raw 251-byte bank verbatim', () => {
  const s = unit();
  setSwitchNpcRow(s.game, 7 * 20 + 3, 2);
  setSwitchNpcRow(s.game, 1003, 3); // last row of the 0xfb-byte bank
  const out = s._exportRunState();
  assert.equal(out.npcBytes.length, 0xfb);
  const t2 = unit();
  const state = t2._importRunState(JSON.parse(JSON.stringify(out)));
  assert.equal(getSwitchNpcRow(state, 7 * 20 + 3), 2);
  assert.equal(getSwitchNpcRow(state, 1003), 3);
});

/* ============================== item 4 ============================== */

test('item 4 words: drawMap increments [+0x29] AFTER painting states 7/5; procCamera 5/7 never does', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x5fdf8), 0xe3520407, '@0x5fdf8 cmp state,#7');
  assert.deepEqual([word(0x5fe00), word(0x5fe08), word(0x5fe0c)].map(hex), ['0xe5d02029', '0xe2822001', '0xe5c02029'].map((v) => v), 'state 7: ldrb/add/strb [+0x29]');
  assert.equal(word(0x601bc), 0xe3530005, '@0x601bc cmp state,#5');
  assert.deepEqual([word(0x601cc), word(0x601d0), word(0x601d4)].map(hex), ['0xe5d21029', '0xe2811001', '0xe5c21029'], 'state 5: ldrb/add/strb [+0x29]');
  // procCamera table (addls pc @0x606c8 → PC+8 = 0x606d0, index state-1).
  for (const st of [5, 7]) assert.equal(word(0x606d0 + 4 * (st - 1)), B(0x606d0 + 4 * (st - 1), 0x60b3c), `state ${st} → @0x60b3c`);
  const isStrb29 = (w) => ((w & 0x0ff00fff) >>> 0) === 0x05c00029;
  for (const [lo, hi] of [[0x60b3c, 0x60b98], [0x60d20, 0x60d44]]) {
    for (let va = lo; va < hi; va += 4) assert.ok(!isStrb29(word(va)), `no strb [+0x29] @${hex(va)}`);
  }
});

test('item 4: blind-in/cover-out paint progress k on ramp frame k, the RAM cell reads k+1 after', () => {
  const s = unit();
  for (const arm of [() => s.setBlind(1, 5), () => s.setCover(1, 2, 5)]) {
    s.camFx = createRoP2CameraFx(rop2MapViewRect(320, 220));
    s.cursorBlock = createCursorBlock(s.camFx);
    arm();
    const painted = []; const ram = [];
    for (let i = 0; i < 6; i += 1) {
      const before = s.camFx.progress;
      s.stepCameraFx();
      assert.equal(s.camFx.progress, before, 'procCamera leaves [+0x29] alone');
      s._drawMapPostPass();
      painted.push(s.snapshot().camFx.progress);
      ram.push(s.camFx.progress);
    }
    assert.deepEqual(painted.slice(0, 5), [0, 1, 2, 3, 4], 'the renderer paints the pre-increment value');
    assert.deepEqual(ram, [1, 2, 3, 4, 5, 5], 'post-paint increment; none once the ramp ended');
    assert.equal(s.camFx.covered, 1);
  }
});

test('item 4 words + behaviour: Map_setFadeInOUt under skip only sets [+0x3b] (no colour, no ramp)', (t) => {
  if (ELF) {
    assert.equal(word(0x5cce4), 0xe5d33017, '@0x5cce4 ldrb skip byte');
    assert.equal(word(0x5ccf4), 0x0a000004, '@0x5ccf4 beq non-skip path @0x5cd0c');
    assert.deepEqual([word(0x5ccfc), word(0x5cd00), word(0x5cd04), word(0x5cd08)].map(hex),
      ['0x13a03001', '0x15c0303b', '0x5c0503b', '0xe8bd87f0'], 'skip arm: [+0x3b] := on!=0; pop');
  } else t.diagnostic('ELF absent: behaviour half only');
  const s = unit();
  s.mapDelete.color = 0x123456;
  s.skipping = true;
  s.setMapFadeInOut(1, 0, 10);
  assert.deepEqual({ ...s.mapDelete }, { on: 1, color: 0x123456 }, 'delete flag set, colour untouched');
  assert.equal(s.camFx.state, 0);
  assert.equal(s.mapFadeWait, false);
  assert.equal(s.mapFade.busy, false);
  s.setMapFadeInOut(0, 1, 10);
  assert.deepEqual({ ...s.mapDelete }, { on: 0, color: 0x123456 });
});

/* ============================== item 5 ============================== */

test('item 5 words: _iCameraState is a separate global Map_initVar never writes', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  const S = dynsym(ELF);
  assert.equal(S.get('_iCameraState').value, 0xa2d18);
  assert.equal(S.get('_iIDCamera').value, 0xa2d10);
  assert.equal(word(0x5c4b8), 0xe5c20000, 'Map_setCameraState @0x5c4b8 strb r0,[_iCameraState]');
  // Map_initVar @0x5c334-0x5c440 loads GOT slot 0x1c0 (_iIDCamera) and 0x858
  // (_iIDMap), never 0x7d4 (_iCameraState).
  for (let va = 0x5c334; va < 0x5c49c; va += 4) assert.notEqual(word(va), 0x000007d4, `no _iCameraState GOT literal @${hex(va)}`);
});

test('item 5: map loads keep the camera state; Unicorn vectors of a carried state replay exactly', () => withStrictOriginalPolicy(() => {
  const tuple = (s) => {
    const c = s.camFx; const k = s.cursorBlock; const t2 = c.tone;
    return [s8(c.state), c.camX, c.camY, c.nextX, c.nextY, c.zoomX, c.zoomY, c.count & 0xff, c.phase & 0xff, c.effOn & 0xff,
      c.zoomHold & 0xff, c.flashLight & 0xff, c.smoothSpeed & 0xff, c.zoomSpeed & 0xff, c.zoomOutTarget & 0xff,
      c.zoomRadius, c.flashRadius, s8(c.flashStep), k.x, k.y, k.targetX, k.targetY, k.moving & 0xff, s8(k.step),
      c.flashMode & 0xff, c.step & 0xff, c.progress & 0xff, c.circleRadius & 0xff, c.coverSpeed & 0xff,
      c.covered & 0xff, c.reverse & 0xff, s.mapDelete.on & 0xff, t2.on & 0xff, t2.alpha & 0xff, s8(t2.step), t2.color >>> 0,
      t2.target & 0xff, s.mapDelete.color >>> 0, s.mapFade.level & 0xff, s8(s.mapFade.step), t2.tail & 0xff,
      c.reveal & 0xff, s8(c.shakeMoveAxis), s8(c.shakeX), s8(c.shakeY), 0];
  };
  assert.equal(VECTORS.fields.length, 46);
  let replayed = 0;
  for (const c of VECTORS.cases) {
    // State 9 is armed only by Map_setFocusSmoothMove, which has no BL/B
    // caller in the binary: unreachable, and not modelled by the port.
    if (c.state === 9) continue;
    const s = new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0, rng: (lo) => lo });
    s.camFx = createRoP2CameraFx(rop2MapViewRect(c.map[0], c.map[1])); // the fresh calloc'd block
    s.cursorBlock = createCursorBlock(s.camFx);
    s.camFx.state = c.state; // what the previous map left in _iCameraState
    const frames = [tuple(s)];
    let zero = 0;
    for (let i = 0; i < VECTORS.source.cap; i += 1) {
      s.stepCameraFx();
      frames.push(tuple(s));
      if (s8(s.camFx.state) === 0 && ++zero >= 2) break;
    }
    assert.deepEqual(frames, c.frames, `map ${c.map} carried state ${c.state}`);
    replayed += 1;
  }
  assert.equal(replayed, 63);
}));

/* ============================== item 6 ============================== */

test('item 6 words: the switch getters take unbounded ids; cond 13 stores at 0x36c + s8 slot', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3f270), 0xe1d500d9, 'cond 0 ldrsb row');
  assert.equal(word(0x3f274), BL(0x3f274, 0x3ff28), 'cond 0 bl getSwitchChar');
  assert.equal(word(0x3fedc), 0xe7d00141, 'getSwitch ldrb [base, id asr #2] — no bound');
  assert.equal(word(0x3f2e4), 0xe5d50009, 'cond 3 ldrb id');
  assert.equal(word(0x4021c), 0xe7d101a0, 'getSwitchEnd ldrb [_switchEnd, id lsr #3] — no bound');
  assert.equal(word(0x3f338), 0xe1d500d9, 'cond 5 ldrsb id');
  assert.equal(word(0x406e0), 0xe7d101a0, 'getSwitchSelect ldrb [bank, id lsr #3] — no bound');
  assert.equal(word(0x3f49c), 0xe1d520d9, 'cond 13 ldrsb slot');
  assert.equal(word(0x3f4a8), 0xe0855002, 'cond 13 add r5,r5,slot');
  assert.equal(word(0x3f4ac), 0xe5c5336c, 'cond 13 strb [r5,#0x36c]');
  for (const [va, why] of [[0x3edbc, 'op15'], [0x3ed68, 'op16'], [0x3ef58, 'op27']]) {
    assert.equal((word(va) & 0xfff00fff) >>> 0, 0xe1d000de, `${why} @${hex(va)} ldrsb rX,[rY,#0xe]`);
  }
  assert.equal(word(0x3eddc), 0xe20330ff, 'op15 and #0xff');
  assert.equal(word(0x3f06c), 0xe1d400de, 'op47 ldrsb [+0xe]');
});

test('item 6 symbols: the port .bss view matches .dynsym exactly (addresses, sizes, no hidden symbol)', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  const S = dynsym(ELF);
  for (const r of GAMEDATA_BSS) {
    assert.deepEqual(S.get(r.name), { value: r.addr, size: r.size }, r.name);
  }
  const lo = GAMEDATA_BSS[0].addr; const last = GAMEDATA_BSS[GAMEDATA_BSS.length - 1];
  const names = new Set(GAMEDATA_BSS.map((r) => r.name));
  for (const [name, v] of S) {
    if (v.value >= lo && v.value < last.addr + last.size) assert.ok(names.has(name), `${name} @${hex(v.value)} is modelled`);
  }
});

test('item 6: out-of-bank condition ids read the neighbouring globals', () => {
  const s = unit();
  const g = s.game;
  // cond 0 row 16 → _switchChar+4 = _switchColl (bits 7:6).
  g.collSwitch = 0xc0;
  assert.equal(cond(s, 0, [16, 3]), true);
  // cond 0 row -8 → _switchChar-2 = _curMapNum low byte.
  s.mapId = 0xc0;
  assert.equal(nativeGetSwitch2((b) => rop2GameDataByte(s, 0xa1620 + b), -8), 3);
  assert.equal(cond(s, 0, [0xf8, 3]), true);
  // cond 3 ids 30/31 = the bank's top bits; id 40 = alignment padding.
  s.profile.endings[3] |= 1 << 6;
  assert.equal(cond(s, 3, [30]), true);
  assert.equal(cond(s, 3, [40]), false);
  // cond 5 id -8 → _switchKeyword-2 = _switchProfile[22]; id -4 → the
  // alignment byte 0xa15db (0).
  g.profileSwitchBytes = Array(23).fill(0); g.profileSwitchBytes[22] = 0xc0;
  assert.equal(cond(s, 5, [0xf8, 3]), true);
  assert.equal(cond(s, 5, [0xfc, 0]), true);
  // cond 7 id 96 → _switchSelect+12 = _switchNPC[0] bit 0 (row 3's low bit).
  setSwitchNpcRow(g, 3, 1);
  assert.equal(cond(s, 7, [96]), true);
  assert.equal(cond(s, 7, [88]), false, 'padding before _switchNPC');
  // cond 8 id 64 → _switchSitu+8 = _switchShowHero low byte.
  g.showHero = 1;
  assert.equal(cond(s, 8, [64]), true);
});

test('item 6: cond 13 slots outside 0..3 write the event struct; ops 15/16/27/47 read s8 operands', () => {
  const s = unit();
  assert.equal(cond(s, 13, [69, 1]), true);
  assert.equal(s.game.mapDrawEffect.on, true, 'slot 69 = [+0x3b1] (the op18 latch)');
  assert.equal(cond(s, 13, [5, 7]), true);
  assert.equal(s.effects.at(-1).unmodelled, 0x36c + 5, 'other bytes journalled by address');
  run(s, 16, [200]);
  assert.equal(s.game.heroChar, 200, 'u8(s8(200) % 100) = 200');
  run(s, 27, [200]);
  assert.equal(s.game.teamIdx, 200);
  run(s, 47, [200]);
  assert.equal(s.game.bgImageId, -56);
  assert.equal(s.effects.at(-1).resource, 'mt/IMG_M_-56', 'sprintf("%02d", -56)');
  run(s, 15, [200]);
  assert.equal(s.pendingRequest.id, 200);
});

/* ============================== item 7 ============================== */

function fakeStorage() {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}
function liveRun() {
  return {
    digitKey0: [-1, -1, -1], analogKey0: [3, -1, 2, -1], mapId: 40, mapTitleIdx: 3, miniMapIdx: 1, heroChar: 2, teamIdx: 0,
    clearCount: 0, compPercent: 12, charBytes: [], keywordBytes: [], profileSwitchBytes: [], selectBytes: [], eventBytes: [],
    npcBytes: [], doorBytes: [], passCharBytes: [], situBytes: [], eachMapSituBytes: [], keywordAccessStatus: [0, 0, 0, 2],
    listUpCharBytes: [], showHero: 0, timerRemainingMs: 0, playTimeMs: 1000, rankTimeMs: 0, timerTickTime: -1, timerTickEvtNum: -1,
    itemSlots: [130, 5], collSwitch: 1,
  };
}

test('item 7 words: ResReQ 예 = LoadGame(0); MX_sdRemove("at") before the notice; playtime pause/resume; sob memcpy', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x75370), 0xe1a00002, 'ResReQ @0x75370 mov r0,r2 (state 0 → 0)');
  assert.equal(word(0x75374), BL(0x75374, 0x42298), 'ResReQ @0x75374 bl GameData_LoadGame');
  assert.equal(word(0x75400), BL(0x75400, 0x2ba38), 'NewGame_selectNewGame @0x75400 bl MX_sdRemove');
  assert.equal(word(0x3fccc), 0xe3a00000, 'EventMgr_Render mov r0,#0');
  assert.equal(word(0x3fcd0), BL(0x3fcd0, 0x42f98), 'EventMgr_Render bl PlaytimePause(0) — resumes each frame');
  assert.equal(word(0x45b44), 0xe3a00001, 'QuikSave_OnMsgOpen mov r0,#1');
  assert.equal(word(0x45b48), BL(0x45b48, 0x42f98), 'QuikSave_OnMsgOpen bl PlaytimePause(1)');
  assert.deepEqual([word(0x4692c), word(0x46930)].map(hex), ['0xe3a02004', '0xe2841007'], 'memcpy(_switchEnd, sob+7, 4)');
  assert.equal(word(0x46938), BL(0x46938, 0x1d56c), 'OptMenu_ReadFile bl memcpy');
});

test('item 7: restart save without handoff; removeRunRecord keeps "ia"; Continue lands unset digits as -1', () => {
  const storage = fakeStorage();
  const live = liveRun();
  const installs = [];
  const adapter = createRoP2SavesAdapter({
    storage, publish: () => {},
    session: { saveGameState: () => live, saveItemState: () => ({ itemSlots: live.itemSlots, collSwitch: live.collSwitch }), installRunSave: (...a) => installs.push(a) },
  });
  adapter.mount();
  assert.equal(adapter.saveRun(), true);
  const before = storage.map.get('roomofprey2.save.at');
  assert.ok(adapter.loadRun({ full: false, handoff: false }), 'LoadGame(0) body');
  assert.equal(installs.length, 0, 'no map handoff on ResReQ 예');
  assert.notEqual(storage.map.get('roomofprey2.save.at'), before, 'the restart auto-save landed');
  assert.equal(adapter.removeRunRecord(), true);
  assert.equal(adapter.hasRunSave(), false, '"at" is gone before any notice');
  assert.equal(typeof JSON.parse(storage.map.get('roomofprey2.save.at')).ia, 'string', '"ia" stays on disk');
  const restored = applyLoad({}, encodeRunSave(liveRun()), { full: true });
  assert.deepEqual(restored.analogKey0, [3, -1, 2, -1]);
  assert.deepEqual(restored.digitKey0, [-1, -1, -1]);
});

test('item 7: the gameover presentation accrues play time every frame except the resume edge', () => {
  const log = [];
  const adapter = createRoP2GameOverAdapter({
    publish: () => {},
    session: {
      gameoverFlushEndings: () => log.push('flush'),
      gameoverPlayFrame: (ms) => log.push(ms),
      gameoverResolve: () => null,
      gameoverFinish: () => null,
    },
  });
  assert.equal(adapter.mount({ endingId: 3 }), true);
  let openAt = -1;
  for (let f = 1; f <= 80; f += 1) {
    const before = log.length;
    // The host pump drives ONE GameFrame_drawGameOver per admitted slice
    // through stepFrame (app.js rop2GameSlice); tick() is the display-rate
    // catch-up path and would charge several native frames per host tick.
    adapter.stepFrame(1000 / 15);
    if (openAt < 0 && adapter.status().lastEvents.includes('modal-open')) openAt = f;
    if (openAt > 0 && f === openAt + 1) assert.equal(log.slice(before).filter((x) => typeof x === 'number').length, 0, 'resume edge skipped');
  }
  assert.ok(openAt > 0, 'the modal opened');
  const played = log.filter((x) => typeof x === 'number').length;
  // [S01-06] Playtime accrues once per outer host frame (dtMs) independently of animation subframes.
  // In 80 host frames, every frame but the resume edge accrues playtime (80 - 1 = 79).
  assert.equal(played, 80 - 1, 'every frame but one');
  assert.ok(log.includes('flush'), 'the ending-bank flush ran');
});

test('item 7: importRoP2Profile replaces the ending bank (memcpy), never merges', () => {
  const s = unit();
  run(s, 70, [5]);
  const r = s.importRoP2Profile({ options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 0, 0, 0] });
  assert.equal(s.hasEnding(5), false);
  assert.equal(s.hasEnding(0), true);
  assert.deepEqual(r.endingsRemoved, [5]);
  assert.deepEqual(r.endingsAdded, [0]);
});

/* ============================== item 8 ============================== */

test('item 8 words: Item_insertItem stores the u8 type; removeItemIndex masks to u8', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x56ee0), 0xe20440ff, '@0x56ee0 and r4,r4,#0xff');
  assert.equal(word(0x56eec), 0xe18340b2, '@0x56eec strh r4');
  assert.equal(word(0x3f040), 0xe1d400de, 'op32 ldrsb operand');
  assert.equal(word(0x3f04c), BL(0x3f04c, 0x56eb4), 'op32 bl Item_insertItem');
  assert.equal(word(0x57118), 0xe20668ff, '@0x57118 and r6,r6,#0xff0000');
});

test('item 8: the bag holds 128..199 as u8; reads/removes also accept a legacy s8 bag', () => {
  const s = unit();
  run(s, 32, [130]);
  run(s, 31, [199]);
  assert.deepEqual(s.game.itemSlots, [130, 199]);
  assert.equal(cond(s, 4, [130]), true);
  assert.deepEqual(decodeItemSave(encodeItemSave({ itemSlots: s.game.itemSlots, collSwitch: 0 })).itemSlots, [130, 199]);
  const legacy = unit();
  legacy.game.itemSlots = [-126];
  assert.equal(cond(legacy, 4, [130]), true, '& 0xff folds the legacy value');
  run(legacy, 30, [130]);
  assert.deepEqual(legacy.game.itemSlots, []);
  const imported = unit()._importRunState({ clearCount: 0, eventBytes: [], itemSlots: [5, -126] });
  assert.deepEqual(imported.itemSlots, [5, 130], 'pre-round-2 envelopes normalise to u8');
});

/* ============================== item 9 ============================== */

test('item 9 words: every map load runs initValue — occupancy := 0 BEFORE the freeAllSpr no-op; loads take slots 0..1', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x6104c), BL(0x6104c, 0x3fe6c), 'Map_loadMap @0x6104c bl EventMgr_setEventData');
  assert.equal(word(0x3fe88), BL(0x3fe88, 0x3e6bc), 'setEventData @0x3fe88 bl EventMgr_initValue');
  assert.equal(word(0x3e710), 0xe5c20458, 'initValue @0x3e710 strb r0,[r2,#0x458]: occupancy := 0');
  assert.equal(word(0x3e720), BL(0x3e720, 0x3e678), 'initValue @0x3e720 bl freeAllSpr');
  assert.equal(word(0x3e68c), 0xe5d43458, 'freeAllSpr @0x3e68c ldrb r3,[r4,#0x458]');
  assert.equal(word(0x3e694), 0x0a000005, 'freeAllSpr @0x3e694 beq: zero occupancy returns — handles stay live');
  assert.equal(word(0x3e6ac), 0xe5c43458, 'freeAllSpr @0x3e6ac strb: the freeing arm re-zeroes (op11 path)');
  assert.equal(word(0x3e7e8), 0xe3560001, 'loadEvtSpr @0x3e7e8 cmp r6,#1');
  assert.equal(word(0x3e7ec), 0xda000001, 'loadEvtSpr @0x3e7ec ble: counts 0/1 load, 2+ refused');
});

test('item 9: enterMap resets EvtSpr occupancy to 0 but keeps the slot records; the next op13 reuses slot 0', (t) => withStrictOriginalPolicy(() => {
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const s = corpusSession();
  s.evtSprResolver = { loadable: () => true, maxFrame: () => 3 };
  // Scene 0 chunk 24 loads EvtSpr ids 23/24; scene 1 chunk 31/32 dispatches
  // op13(id 29) after the map change.
  s.loadEvtSpr(23, 0, 1, 4);
  s.loadEvtSpr(24, 0, 0, 4);
  assert.equal(s.evtSprCount, 2);
  s.enterMap(1);
  assert.equal(s.error, null);
  assert.equal(s.evtSprCount, 0, 'initValue @0x3e710 zeroes [ev+0x458] on the load frame');
  assert.deepEqual(s.evtSpr.map((slot) => slot && slot.id), [23, 24],
    'slot records survive (the freeAllSpr tail is a no-op @0x3e694)');
  assert.deepEqual(s.evtSpr.map((slot) => slot && slot.loaded), [true, true], 'handles stay live');
  const chunk31 = s.mapsById.get(1).functions.chunks.find((c) => c.id === 31);
  const op13 = decodeRoP2FunctionBytes(hexToBytes(chunk31.hex), { mapId: 1, chunkId: 31 })
    .find((f) => f.opcode === 13);
  assert.deepEqual(Array.from(op13.operands), [29, 2, 0, 4], 'corpus: scene-1 chunk-31 op13');
  s.execute({ id: 31, pc: 0, instructions: [op13] }, op13);
  assert.equal(s.evtSprCount, 1);
  assert.equal(s.evtSpr[0].id, 29, 'the freed occupancy reuses slot 0 (count*0x48 @0x3e844)');
  assert.equal(s.evtSpr[1].id, 24, 'slot 1 keeps its live handle until a second load');
  assert.equal(s.evtSprFlag, 1, 'op13 mode-0 sets [ev+0x459] @0x3e974');
}));
});

// --- tests/rop2-s22-display-auto-margin.test.js ---
await __suiteDescribe("rop2-s22-display-auto-margin", async () => {
/** S22-04: Texture2D's automatic vertical centering for a two-pixel letterbox.
 *
 * Native (`libroomofprey2.arm32`):
 *  - MIDASKernelManager::createTextures @0x806f0 calls Texture2D::Texture2D
 *    @0x811e4 with the bridge width/height, its integer draw offsets and the
 *    float scale.
 *  - Texture2D::Texture2D @0x8125c..0x8130c computes
 *    spareH = f2iz(i2f(height) - scaledH); when the supplied Y is <= 0 and
 *    spareH >= 2 it stores spareH >> 1 as the effective vertical origin
 *    (0x812a0/0x8130c). The quad tail @0x81310..0x81378 then uses that origin:
 *    [x, height-y-scaledH, x+scaledW, ..., x, height-y, ...].
 *  - The Java touch projection keeps its own float margin; only the drawn quad
 *    moves.
 *
 * At 384x642 the bridge reports Y=0 (its margin rounds just below 1) while the
 * constructor's float32 scaledH is exactly 640 and spareH is 2, so the native
 * quad starts at physical Y=1 with one black row above and below.
 */


function nativeRows() {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop2-display-native.py'], {
    cwd: new URL('..', __TESTS_URL), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 60000,
  });
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}

test('S22-04 rop2DisplayGeometry applies Texture2D autoMarginH when spareH >= 2', () => {
  for (const row of nativeRows()) {
    const geometry = rop2DisplayGeometry(row.width, row.height);
    assert.equal(geometry.scale, row.scale, `${row.width}x${row.height} bridge scale`);
    assert.equal(geometry.drawX, row.drawX, `${row.width}x${row.height} bridge drawX`);
    const effectiveY = row.drawY + row.autoH;
    assert.equal(geometry.drawY, effectiveY,
      `${row.width}x${row.height} effective vertical origin (autoMarginH 0x812a0/0x8130c)`);
    assert.deepEqual([...geometry.vertices], row.vertices,
      `${row.width}x${row.height} Texture2D quad 0x81310..0x81378`);
  }
});

test('S22-04 384x642 keeps the native two-row letterbox instead of the bridge zero origin', () => {
  const geometry = rop2DisplayGeometry(384, 642);
  assert.equal(geometry.drawY, 1);
  assert.deepEqual([...geometry.vertices], [0, 1, 384, 1, 0, 641, 384, 641]);
  // The Java touch margin stays the bridge float value, not the drawn origin.
  assert.equal(geometry.marginY, 1);
});
});
