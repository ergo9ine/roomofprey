// Consolidated unit suite (2 source files): tests/unit/rop3/rop3-parity.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { changeUseItemRoP3 } from '../../../src/packs/rop3/domain/items.js';
import { getActiveRoP3PatchPolicy, setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import * as W3 from '../../../src/packs/rop3/domain/world.js';
import { createRop3QuickMenuHost } from '../../../src/packs/rop3/adapters/quick-menu.js';
import { createRop3HostState } from '../../../src/packs/rop3/adapters/state.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop3-parity-items.test.js ---
await __suiteDescribe("rop3-parity-items", async () => {
/** Pack-3 item-use parity pins (guest3.arm32).
 *   I1 GameData_changeUseItem @0x4f6d4 copies _iCurPlayerIdx into the using-
 *      character byte (strb [useData,#3] @0x4f710) whenever the u8 bag count
 *      is NOT 1 (`lsl r0,r0,#0x18; cmp r0,#0x1000000 @0x4f6f8; beq @0x4f700`)
 *      — an empty bag copies it too. The port copied it only for count > 0.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

function itemSession(items) {
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] }, functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f3c0001' }] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.game.itemSlots.fill(-1);
  items.forEach((id, slot) => { s.game.itemSlots[slot] = id; });
  return s;
}

const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/content.json'), 'utf8'));
const recipeRows = (item) => content.items.find(r => r.id === item).mix.map(id => {
  const r = id >= 0 ? content.recipes.find(row => row.id === id) : null;
  return r ? { in0: r.in0, in1: r.in1, results: [r.result0, r.result1] } : null;
});

// Execute the shipped host bridge with a real session and catalog. This catches
// discarded result selection / setItemCursor-only early returns in app.js.
function itemMenu(s, held = 0, partner = 1) {
  const q = { bag: Array.from({ length: 16 }, (_, i) => s.game.itemSlots[i] ?? -1),
    sel: held, held6: held, cur0: partner, state: 2, cm: Array.from({ length: 5 }, () => [0, 0]) };
  const shell = { leaf: { kind: 'item', qm: q, cursor: held } };
  // The real Pack-3 host QuickMenu lane (host/quick-menu.js) replaces the old
  // source scrape of `rop3QmExec`: install it on the shared host state and call
  // the same production `rop3QmExec` / `rop3QmKeyNative` seams directly.
  const c = {
    patchPolicy: getActiveRoP3PatchPolicy(),
    canvas: { dataset: {} },
    rop3: { session: s },
    state: createRop3HostState(),
  };
  c.state.session.sessionObj = s;
  c.state.shell.shell = shell;
  c.state.art.itemData = {
    itemById: new Map(content.items.map((r) => [r.id, r])),
    recipeById: new Map(content.recipes.map((r) => [r.id, r])),
    disasmById: new Map(content.disassembly.map((r) => [r.id, r])),
  };
  c.rop3CloseLeaf = () => { shell.leaf = null; return 'closed'; };
  c.rop3RenderRoomWithBand = async () => ({});
  createRop3QuickMenuHost(c);
  return {
    q,
    shell,
    exec: (calls, via) => c.rop3QmExec(calls, via),
    dismiss: () => c.rop3QmKeyNative(-5, 'notice'),
  };
}

test('C13: native result callback calls first-slot lookup, changeItem, and signed disassembly getter', () => {
  if (!BIN) return;
  assert.equal(BIN.readUInt32LE(0x87d98), 0xebff8697, 'bl getItemSlotNum');
  assert.equal(BIN.readUInt32LE(0x87dec), 0xebfeb8e0, 'bl Cursor_changeItem');
  assert.equal(BIN.readUInt32LE(0x36188), 0xeb006551, 'bl changeUseItem');
  assert.equal(BIN.readUInt32LE(0x3619c), 0xe5c32012, 'force TYPE 1');
  assert.equal(BIN.readUInt32LE(0x6a828), 0xe1a00c40, 'asr result,#24: signed disassembly byte');
  assert.equal(BIN.readUInt32LE(0x69e38), 0xe1a00848, 'pass last output despite ignored insert result');
  assert.equal(BIN.readUInt32LE(0x42590), 0xe5d5201a, 'notice icon uses u8');
  assert.equal(BIN.readUInt32LE(0x4259c), 0xe5d5001a, 'notice name uses u8');
});

test('C13: real host arms last result, selects first duplicate, and preserves the native actor rule through notices', () => {
  for (const c of [
    { items: [1, 2], held: 0, partner: 1, kind: 'merge', bag: [3], sel: 0, result: 3, actor: 9, notices: [3] },
    { items: [2, 1], held: 0, partner: 1, kind: 'merge', bag: [3], sel: 0, result: 3, actor: 9, notices: [3] },
    { items: [172, 111, 119], held: 1, partner: 2, kind: 'merge', bag: [172, 172], sel: 0, result: 172, actor: 2, notices: [172] },
    { items: [26], held: 0, kind: 'disasm', bag: [25], sel: 0, result: 25, actor: 9, notices: [25] },
    { items: [3], held: 0, kind: 'disasm', bag: [1, 2], sel: 1, result: 2, actor: 2, notices: [1, 2] },
    { items: [119, 172], held: 1, kind: 'disasm', bag: [119, 111, 119], sel: 0, result: 119, actor: 2, notices: [111, 119] },
  ]) {
    const s = itemSession(c.items);
    s.game.heroChar = 2;
    s.game.useData = [c.items[c.held], 5];
    s.game.useDataChar = 9;
    s.setItemCursor(c.items[c.held], c.held);
    W3.cursorSetShow(s.world3, 0);
    const menu = itemMenu(s, c.held, c.partner);
    const call = c.kind === 'merge' ? ['Item_processItemMerge', c.items[c.partner]] : ['Item_processItemDisAsm', 0, c.held];
    assert.equal(menu.exec([call], 'test'), `qm:${c.kind}:notice`);
    assert.deepEqual(s.game.itemSlots, c.bag);
    assert.equal(menu.q.sel, c.sel);
    assert.equal(menu.shell.leaf.cursor, c.sel);
    assert.deepEqual(s.game.useData, [c.result, 5], 'mode byte is not a selected-slot writer');
    assert.equal(s.game.useDataChar, c.actor);
    assert.equal(s.game.cursorType, 1);
    assert.equal(s.evaluateCondition({ code: 12, operands: [c.result], offset: 0 }, 0), true,
      'the result can immediately take the native item-use branch');
    assert.equal(W3.__bytes.rs16(s.world3.cur, W3.CUR.ITEM), c.result);
    assert.equal(W3.__bytes.rs16(s.world3.cur, W3.CUR.SLOT), c.sel);
    assert.equal(s.world3.cur[W3.CUR.SHOW], 0, 'success does not show the room cursor beneath the notice');
    for (const notice of c.notices) {
      assert.equal(s.popup.itemId, notice);
      menu.dismiss();
    }
    assert.equal(menu.shell.leaf, null);
    assert.deepEqual(s.game.useData, [c.result, 5], 'notice drain does not overwrite the success arm');
    assert.equal(s.game.useDataChar, c.actor);
    assert.equal(s.game.cursorType, 1);
  }
});

test('C13: signed 131/146 keep sel=-1 through the notices, then QuickMenu_KeyPressed re-arms bag[count-1]', () => {
  for (const c of [
    { items: [136], bag: [131], result: -125, notices: [131] },
    { items: [151], bag: [146], result: -110, notices: [146] },
    { items: [172, ...Array.from({ length: 15 }, (_, i) => i + 10)],
      bag: [...Array.from({ length: 15 }, (_, i) => i + 10), 111], result: 119, notices: [111, 119] },
  ]) {
    const s = itemSession(c.items);
    s.game.useData = [c.items[0], 5];
    s.game.useDataChar = 9;
    s.setItemCursor(c.items[0], 0);
    const menu = itemMenu(s);
    assert.equal(menu.exec([['Item_processItemDisAsm', 0, 0]], 'test'), 'qm:disasm:notice');
    assert.deepEqual(s.game.itemSlots, c.bag);
    assert.equal(menu.q.sel, -1);
    assert.equal(menu.shell.leaf.cursor, -1);
    assert.equal(s.game.cursorType, 0);
    assert.equal(W3.__bytes.rs16(s.world3.cur, W3.CUR.ITEM), -1);
    assert.deepEqual(s.game.useData, [c.items[0], 5], 'no fabricated item or actor replaces native adjacent-memory read');
    assert.equal(s.game.useDataChar, 9);
    assert.ok(s.effects.some(e => e.type === 'itemResultUnavailable' && e.result === c.result && e.selection === -1));
    for (const notice of c.notices) {
      assert.equal(s.popup.itemId, notice, 'native notices survive even a dropped insertion');
      menu.dismiss();
    }
    assert.equal(menu.shell.leaf, null);
    // ORIGINAL-BUG S06-06: QuickMenu_KeyPressed @0x89b18-@0x89b54: once the
    // get-list drains the native unconditionally reads Item_getItem(Item_getCountAll()-1)
    // and calls Cursor_setItemCursor(item, count-1) @0x35a68; a non-empty bag
    // therefore arms TYPE 1 with the LAST bag item, whatever the transient
    // signed selection was. useData/useDataChar stay untouched (no
    // changeUseItem on this path).
    const last = c.bag[c.bag.length - 1];
    assert.equal(menu.q.sel, -1, 'the transient MergeDisasmSuc selection was -1');
    assert.equal(s.game.cursorType, 1, 'the final notice tail re-arms an item cursor');
    assert.deepEqual(s.game.useData, [c.items[0], 5], 'Cursor_setItemCursor does not rewrite useData');
    assert.equal(s.game.useDataChar, 9);
    // Code 12 = cursorType==1 && useData.item == op (@0x4b37c). The S06-06
    // tail leaves TYPE 1 armed over the unchanged stale useData, so the
    // original reads this condition TRUE even though the result was dropped.
    assert.equal(s.evaluateCondition({ code: 12, operands: [c.items[0]], offset: 0 }, 0), true,
      'ORIGINAL-BUG S06-06: the re-armed bag tail leaves stale useData armed');
    assert.equal(W3.__bytes.rs16(s.world3.cur, W3.CUR.ITEM), last, 'bag[count-1]');
    assert.equal(W3.__bytes.rs16(s.world3.cur, W3.CUR.SLOT), c.bag.length - 1);
  }
});

test('C12: all 56 native recipes accept both input orders through the held mix slots', () => {
  if (BIN) {
    assert.equal(BIN.readUInt32LE(0x6a7f4), 0xe1500004, 'compare input0 to held');
    assert.equal(BIN.readUInt32LE(0x6a7f8), 0x1a000003, 'otherwise return input0');
    assert.equal(BIN.readUInt32LE(0x6a800), 0xe3a01001, 'equal: read input1');
    assert.equal(BIN.readUInt32LE(0x6a09c), 0xeb0001cd, 'setMergedItem calls getMixedOtherIdx');
  }
  const recipes = content.recipes.filter(r => r.id < 56);
  assert.equal(recipes.length, 56);
  for (const r of recipes) {
    for (const [held, partner] of [[r.in0, r.in1], [r.in1, r.in0]]) {
      const s = itemSession([held, partner]);
      const out = s.confirmItemMerge(0, 1, recipeRows(held));
      assert.equal(out.merged, true, `recipe ${r.id}: ${held}+${partner}`);
      assert.deepEqual(s.game.itemSlots.filter(id => id >= 0), [r.result0, r.result1].filter(id => id !== -1));
      assert.equal(s.game.swMissionBytes[0] & 1, 1, 'native m0 tail');
    }
  }
});

test('C12: first held-slot match wins, using the literal native other-input rule', () => {
  const s = itemSession([2, 1]);
  const rows = [null, { in0: 1, in1: 2, results: [3, -1] }, { in0: 2, in1: 1, results: [9, -1] }];
  assert.equal(s.confirmItemMerge(0, 1, rows).result, 3);
  // getMixedOtherIdx does not validate input1 against held in its != arm.
  const odd = itemSession([99, 1]);
  assert.equal(odd.confirmItemMerge(0, 1, [rows[1]]).result, 3);
  const absent = itemSession([2, 1]);
  assert.equal(absent.confirmItemMerge(0, 1, [null, null, null, null]).merged, false,
    'a recipe in the partner catalog must not supplement the supplied held slots');
  assert.deepEqual(absent.game.itemSlots.filter(id => id >= 0), [2, 1]);
});

test('C12: both results -1 fail before consumption, notices and mission; do not try later slots', () => {
  if (BIN) assert.equal(BIN.readUInt32LE(0x69f30), 0x0affffe9, 'beq state-4 failure before removals');
  const s = itemSession([1, 2]);
  const out = s.confirmItemMerge(0, 1, [
    { in0: 1, in1: 2, results: [-1, -1] }, { in0: 1, in1: 2, results: [3, -1] },
  ]);
  assert.equal(out.merged, false);
  assert.deepEqual(s.game.itemSlots.filter(id => id >= 0), [1, 2]);
  assert.equal(s.wait, null);
  assert.equal(s.game.swMissionBytes[0] & 1, 0);
  assert.ok(!s.effects.some(e => e.type === 'combine' || e.type === 'itemNotify' || e.type === 'missionSwitch'));
});

test('I1: changeUseItem mirrors the hero unless the bag holds exactly one item', (t) => {
  if (BIN) {
    assert.equal(BIN.readUInt32LE(0x4f6ec), 0xe1a00c00, 'lsl r0,r0,#0x18 (u8 count)');
    assert.equal(BIN.readUInt32LE(0x4f6f8), 0xe3500401, 'cmp r0,#0x1000000 (count == 1)');
    assert.equal(BIN.readUInt32LE(0x4f700), 0x0a000003, 'beq @0x4f714 (skip the mirror)');
    assert.equal(BIN.readUInt32LE(0x4f710), 0xe5c23003, 'strb r3,[r2,#3] (useData+3 := _iCurPlayerIdx)');
  } else t.diagnostic('guest ELF not present — word pins skipped');
  const game = (slots) => ({ itemSlots: slots, useData: [-1, -1], useDataChar: 9, heroChar: 2, cursorType: 0 });
  for (const [slots, mirrored] of [[[], true], [[5], false], [[5, 6], true]]) {
    const g = game(slots);
    changeUseItemRoP3(g, 5);
    assert.equal(g.useDataChar, mirrored ? 2 : 9, `bag of ${slots.length}: hero ${mirrored ? 'mirrored' : 'kept'}`);
  }
});

test('I2: a two-result disassembly / merge shows one item-get notice per result (Item_setNotifyItem @0x69ce8 + Item_checkGetItemList @0x69d2c)', async (t) => {
  if (BIN) {
    // disasm: setNotifyItem(count, output0) @0x69e58; merge: setNotifyItem(1, result0) @0x69f98 + _iMixedItem = result1 @0x69fc4
    assert.equal(BIN.readUInt32LE(0x69e58) >>> 24, 0xeb, 'bl Item_setNotifyItem @0x69e58');
    assert.equal(BIN.readUInt32LE(0x69d0c), 0xe5cce000, 'strb lr,[ip] (_cntGetItem := count-1) @0x69d0c');
    assert.equal(BIN.readUInt32LE(0x69fc4), 0xe1c380b0, 'strh r8,[r3] (_iMixedItem := result1) @0x69fc4');
    assert.equal(BIN.readUInt32LE(0x89ab8) >>> 24, 0xeb, 'QuickMenu_KeyPressed OK -> bl Item_checkGetItemList @0x89ab8');
  } else t.diagnostic('guest ELF not present — word pins skipped');
  const { RoP3GameSession } = await import("../../../src/packs/rop3/application/vm.js");
  const { ROP3_PACK } = await import("../../../src/game/registry.js");
  const mk = () => {
    const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] }, functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f3c0001' }] }, strings: { count: 0, entries: [] } };
    const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
    s.enterMap(0);
    s.game.itemSlots.fill(-1);
    s.game.itemSlots[0] = 5;
    s.game.itemSlots[1] = 6;
    return s;
  };
  for (const [label, run, want] of [
    ['disassemble', (s) => s.confirmItemDisassemble(0, { id: 3, outputs: [11, 12] }), [11, 12]],
    ['merge', (s) => s.confirmItemMerge(0, 1, [{ in0: 5, in1: 6, results: [21, 22] }]), [21, 22]],
  ]) {
    const s = mk();
    run(s);
    assert.equal(s.game.useData[0], want[1], `${label}: last result armed before the first notice`);
    assert.equal(s.wait, 'popup', `${label}: the first notice opens`);
    assert.equal(s.popup.itemId, want[0], `${label}: result 0 first`);
    s.dismissPopup();
    assert.equal(s.wait, 'popup', `${label}: the OK opens the second notice (Item_checkGetItemList)`);
    assert.equal(s.popup.itemId, want[1], `${label}: then result 1`);
    s.dismissPopup();
    assert.equal(s.popup, null, `${label}: the last OK closes the descriptor`);
    assert.equal(s.wait, null, `${label}: the wait clears at the key (isNtPopup @0x41a14)`);
    assert.equal(s.game.useData[0], want[1], `${label}: last result arm survives both notices`);
  }
});
});

// --- tests/rop3-select-clock-parity.test.js ---
await __suiteDescribe("rop3-select-clock-parity", async () => {
/** Pack-3 choice close uses the GLOBAL MainFrame frame counter (EventMgr
 *  drawSelect @0x493f8-@0x49420), not a selection-local clock.
 *
 *  Native: drawSelect calls MainFrame_Get @0x84df8 at 0x493f8, loads its first
 *  word (@0x493fc), and only when that word is EVEN (`tst r3,#1` @0x49400)
 *  advances the close phase 1..7 (@0x49408-@0x4941c). EventMgr_initTextBox
 *  @0x48b8c obtains the same MainFrame pointer at 0x48bd4 and stores 0 into its
 *  first word at 0x48bdc. A fully revealed op89/90 prompt confirms through
 *  setSelectOkKey @0x48cdc -> keyPressedInTextBox @0x48c0c, whose close arm
 *  @0x48c84 calls initTextBox, and the first closing draw therefore sees the
 *  reset count 1 (odd) no matter how long the choice was on screen.
 *
 *  Port defect: advanceGameTime used gameFrameCount, a counter advanced only
 *  by selection frames and never reset at the textbox-close boundary.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: the close parity reads MainFrame_Get; initTextBox zeroes it', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x493f8, 0xeb00ee7e, 'drawSelect: bl MainFrame_Get'],
    [0x493fc, 0xe5903000, 'drawSelect: ldr r3,[r0] (global frame count)'],
    [0x49400, 0xe3130001, 'drawSelect: tst r3,#1 (even frames only)'],
    [0x49404, 0x1a000008, 'drawSelect: bne 0x4942c (odd -> no phase step)'],
    [0x49418, 0x92833001, 'drawSelect: addls r3,r3,#1 (phase 1..7)'],
    [0x4941c, 0x9582301c, 'drawSelect: strls r3,[r2,#0x1c]'],
    [0x48bd4, 0xeb00f087, 'initTextBox: bl MainFrame_Get'],
    [0x48bdc, 0xe5805000, 'initTextBox: str r5(=0),[r0] (reset)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

function sessionFor(funcHex, strings = { count: 0, entries: [] }) {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: funcHex.length / 2, hex: funcHex }] },
    strings,
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('a revealed op90 prompt closes its textbox at confirm and resets the close clock', () => {
  // op90 [secs=0][style=1][prompt=1][row1=2][row2=3][group=0]
  const s = sessionFor('5a000101020300', { count: 1, entries: [{ id: 1, text: '어떻게 할까?' }] });
  assert.equal(s.wait, 'select');
  assert.equal(s.select.bodyTextId, 1);
  assert.equal(s.dialogue?.rawText, '어떻게 할까?');
  // S05-15: EventMgr_setSelectOkKey @0x48d3c calls EventMgr_keyPressedInTextBox
  // @0x48c0c, which runs initTextBox (resetting MainFrame) when the prompt box
  // reaches its close arm.
  s.selectPromptOkKey = () => 'close';
  // 101 ordinary selection frames (what a player spends reading the prompt).
  for (let i = 0; i < 101; i += 1) s.tick(50);
  assert.equal(s.wait, 'select');
  assert.equal(s.select.closePhase, 0, 'still open for an answer');
  s.moveSelectCursor(0 - s.select.selected);
  s.beginSelectConfirm(0, s.select.id);
  // keyPressedInTextBox @0x48c84 -> initTextBox @0x48bd4-0x48bdc: word := 0.
  assert.equal(s._mainFrameCount, 0, 'the confirm closed the prompt box and reset MainFrame');
  s.tick(50); // first closing draw: count 1 (odd) -> phase stays 1
  assert.equal(s.select.closePhase, 1, 'the first closing draw sees the reset count 1, not 102');
  s.tick(50); // count 2 (even) -> phase 2
  assert.equal(s.select.closePhase, 2);
});

test('the close parity follows the global frame clock, not the selection frames', () => {
  // op13[3] (3-frame delay) then op87 [0][1][2][3][group 0]. The select opens
  // on global frame 3; the player confirms without waiting a select frame.
  const s = sessionFor('0d03570001020300');
  assert.equal(s.wait, 'delay');
  for (let i = 0; i < 3; i += 1) s.tick(50);
  assert.equal(s.wait, 'select', 'the delay released into the choice');
  assert.equal(s._mainFrameCount, 3, 'three global frames ran before the popup');
  s.moveSelectCursor(0 - s.select.selected);
  s.beginSelectConfirm(0, s.select.id); // op87 has no prompt textbox: no reset
  assert.equal(s._mainFrameCount, 3);
  s.tick(50); // global count 4 is even -> the phase steps on THIS first draw
  assert.equal(s.select.closePhase, 2, 'phase 2 on the first closing draw (count 4)');
});
});
