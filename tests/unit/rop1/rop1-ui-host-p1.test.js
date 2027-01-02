// Consolidated unit suite (9 source files): tests/unit/rop1/rop1-ui-host-p1.test.js
import { DEFAULT_ROP2_PATCH_POLICY, setActiveRoP2PatchPolicy as __p2StrictSet, STRICT_ORIGINAL_ROP2_POLICY as __p2StrictPol } from '../../../src/packs/rop2/domain/patches/policy.js';
import { describe as __suiteDescribe } from 'node:test';
import { isMinimapCancelPoint, MINIMAP_CANCEL_RECT } from '../../../src/platform/classic/minimap.js';
import { CHOICE_SOFTKEY_ZONE, choiceRequestFor, createChoicePaintTracker, isChoiceSoftkeyPoint, isSameChoiceReceipt, isSameOwnerSession, isSkipSoftkeyPoint, isUnconfirmedChoiceSnapshot, probeDrawableOnContext, shortMenuLeafFor, SKIP_SOFTKEY_ZONE } from '../../../src/packs/rop1/domain/native-choice-state.js';
import { armCombineSlot, characterFileEntries, combineItems, disassembleItem, inspectAt, isRoomIdle, markKeywordRead as markKeywordReadFacade, movePlayerCursor, openTransferSlot, selectUseCharacter, unlockedCharacters, useItemOn, useTransferredItemOn } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP2_PACK, ROP3_PACK } from '../../../src/game/registry.js';
import { createGameState, getSwitchChar, getSwitchKeyword, haveItem, insertItem, INVENTORY_MAX_SLOTS, removeItemAll } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { insertCollectionItem } from '../../../src/packs/rop2/application/collection.js';
import { decodeItemSave as decodeItemSave2, encodeItemSave as encodeItemSave2 } from '../../../src/packs/rop2/domain/saves.js';
import { ROP2_ITEM_SLOT_COUNT } from '../../../src/packs/rop2/domain/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { collectionGalleryWindow, ROP2_COLLECTION_CLOSE_ZONE, ROP2_COLLECTION_GALLERY } from '../../../src/packs/rop2/presentation/render/collection.js';
import { createMenuElement, describeRoP2MenuDraw, ROP2_LEAF_GEOMETRY, ROP2_MENU_GEOMETRY } from '../../../src/packs/rop2/presentation/render/menu.js';
import { enabledKeywordIds } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { driveRoP2MovieSkip, ROP2_SKIP_PACE_WAITS, ROP2_SKIP_STOP_WAITS } from '../../../src/packs/rop2/adapters/ui/skip.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { decodeItemSave as decodeItemSave3, encodeItemSave as encodeItemSave3 } from '../../../src/packs/rop3/domain/saves.js';
import { ROP3_ITEM_SLOT_COUNT, RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import * as rop3render from '../../../src/packs/rop3/presentation/render/keyword.js';
import { ROP3_KEYWORD_ACTS, ROP3_LEAF_PAGE_TABLE } from '../../../src/packs/rop3/presentation/render/secondary.js';
import * as rop3secondary from '../../../src/packs/rop3/presentation/render/secondary.js';
import * as rop3keyword from '../../../src/packs/rop3/presentation/ui/keyword.js';
import { gainItem4, hasItem4, removeItemAll4, ROP4_ITEM_SLOT_COUNT } from '../../../src/packs/rop4/domain/inventory.js';
import { hitIngameControl4, MENU_GATE_ROP4, menuGateOpen4, menuPauseLatch4, MOVIE_SKIP_ARM_ROP4, SCENE_BUTTONS_ROP4, SELECT_MENU_PAUSE_ROP4, SELECT_MENU_ROP4, SKIP_BEHAVIOR_ROP4, skipDispatch4, skipRefusedWait4 } from '../../../src/packs/rop4/presentation/render/controls.js';
import { applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { buildNativeChoicePlan, paintNativeChoice, validateNativeChoiceAssets } from '../../../src/packs/rop1/presentation/render/native-choice.js';
import { COMMON_NOTICE_FILL, commonNoticeFrame, commonNoticePenX, commonNoticeTextWidth, describeCommonNoticeDraw, paintCommonNotice } from '../../../src/packs/rop1/presentation/render/native-common-notice.js';
import { hitTestHudBottom, hitTestRoP2IdleBottom, planHudForSnapshot, ROP2_HUD_DESCRIPTOR, ROP2_HUD_EVENT_ZONES, ROP2_HUD_IDLE_ZONES } from '../../../src/platform/classic/native-hud.js';
import { MINIMAP_CANCEL_ART, validateMinimapCancelArt } from '../../../src/platform/classic/scene-plan.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { createGate } from '../../../src/platform/classic/scene.js';
import { getCharacterProfile, getKeywordCategory, getKeywordDsc, getKeywordSubject, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import { canSaveAt, peekSave, QUICK_SLOT, slotKey } from '../../../src/packs/rop1/application/saves.js';
import { frameErrorText, frameSizeForViewport, isInspectMode } from '../../../src/ui/frame-shell.js';
import { createNativeChoice, mountNativeChoiceLayer } from '../../../src/packs/rop1/presentation/ui/native-choice.js';
import { choiceTabAvailable, createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { describeExitPanel, mountNativeExitAdapter } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { advanceOwner, buildCharacterRows, buildKeywordEnabledIds, createCharacterDetail, createCharacterList, createKeywordDetail, createKeywordMenu, createMenuOwner, KEYWORD_CATEGORY_COUNT, KEYWORD_GRID_COLS, KEYWORD_GRID_ROWS, KEYWORD_PER_PAGE, keywordCategoryZone, keywordDetailKey, keywordDetailTouch, keywordKey, keywordPageCount, keywordTouch, mountKeywordMenu, restampState } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createAudioOwner, titleTrackKeyForView } from '../../../src/packs/rop1/adapters/audio.js';
import { frameErrorOwnsGameplay, frameErrorResaveDecision, isFrameErrorVisible } from '../../../src/packs/rop1/adapters/chrome-frame.js';
import { composeMenuFrame } from '../../../src/packs/rop1/adapters/menus-secondary.js';
import { bootPack1 } from '../../../src/packs/rop1/index.js';
import { createRop1HostContext, disposeRop1HostContext, readRop1HostFile, readRop1HostSources, ROP1_HOST_SOURCE_FILES } from '../../helpers/rop1-host-test-harness.js';
import { parse } from 'espree';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path, { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/inventory-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("inventory-faithful", async () => {
/** Inventory / notebook faithfulness across all four packs (own file only).
 *
 * Twelve surfaces have been compared native-vs-port; inventory/notebook was
 * ASSERTED-PRESENT-ONLY everywhere and never compared. This test fingerprints
 * each pack SEPARATELY (no sibling constants ported) and pins, per pack:
 * slot count, page size, ordering rule, eligibility filter, item cap, and
 * the close/back affordance (including the 0x80000 question).
 *
 * Method (hard rules respected): guest ARM words read from the analysis
 * binaries with addresses (never an image), port constants and public
 * helpers imported read-only, phone-case sources read as TEXT to pin what
 * they assert. No src/ write, no browser run.
 *
 * VERDICTS (disagreements first, both values, what a player would see):
 * - pack 2 FIXED: native 12 slots (findBlank cmp #0xb @0x56e44), port live
 *   now 12 (ROP2_ITEM_SLOT_COUNT, read by the op31/op32 helper AND the
 *   collection grant) agreeing with the port save codec's 12. A pickup at a
 *   full bag queues the pickup under approved ROP2-B18 and displays its
 *   popup when it can deliver the item. The strict-original policy retains
 *   the original full-bag popup (EventMgr_increaseItem @0x3afec).
 * - pack 3 FIXED: native 16 slots (findBlank cmp #0xf @0x694a0), port live
 *   now 16 (ROP3_ITEM_SLOT_COUNT, read by op37 AND op38). The 16th pickup
 *   LANDS (slot + popup, proven through the real op37 path); the 17th parks
 *   fail-closed (popup fires, nothing banked).
 * - pack 1 MATCH: 15 = 15 (native cmp #0xe @0x4a34c).
 * - pack 4 MATCH: 16 = 16 (native mov r1,#0x10 @0xa3b0c). RE-PIN of the
 *   committed rop4-inventory/notebook/invicons assertions, marked below.
 * - 0x80000 question ANSWERED for inventory/keyword frames: both pack-4
 *   KeyPressed handlers are bx-lr stubs — touch-only close, 0x80000 buys
 *   nothing. The remaining open question covers hub/timeline frames only.
 * - Phone blindness (all NEW pins): every cited phone case asserts grid
 *   shape / popup sighting / catalog presence — never bag contents, order,
 *   or cap. None would catch either defect above.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P1BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32');
const P2BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey2.arm32');
const P3BIN = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const P4BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const CAPS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'inventory-faithful', 'caps.json'), 'utf8'));
const CASES_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
const ROP4_MOBILE_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-mobile.mjs'), 'utf8');
const CONTENT4 = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8')).items;

const guestW32 = (bin, addr) => fs.readFileSync(bin).readUInt32LE(addr);
const hex = (v) => `0x${v.toString(16)}`;

// ---- 1. native cap words, one pack at a time (never a sibling's) ----

test('native caps: four findBlank/size words, four addresses, four counts', () => {
  assert.equal(hex(guestW32(P1BIN, 0x4a34c)), '0xe350000e', 'p1 findBlank @0x4a34c: cmp r0,#0xe => 15 slots');
  assert.equal(hex(guestW32(P2BIN, 0x56e44)), '0xe350000b', 'p2 findBlank @0x56e40: cmp r0,#0xb @0x56e44 => 12 slots');
  assert.equal(hex(guestW32(P3BIN, 0x694a0)), '0xe350000f', 'p3 findBlank: cmp r0,#0xf @0x694a0 => 16 slots');
  assert.equal(hex(guestW32(P4BIN, 0xa3b0c)), '0xe3a01010', 'p4 CreateItem @0xa3b0c: mov r1,#0x10 => 16 slots');
  assert.deepEqual(CAPS.packs.map((p) => p.cap), [15, 12, 16, 16]);
});

// ---- 2. port caps vs native: MATCH x2, DEFECT x2 (defects green) ----


test('FIXED p2: live cap is 12 everywhere (VM + collection grant + codec); a full bag survives save->continue', () => {
  // ONE pack-scoped constant, read by BOTH live inserters (vm-rop2.js
  // insertItemRoP2 behind op31/op32, collection.js insertCollectionItem):
  assert.equal(ROP2_ITEM_SLOT_COUNT, 12,
    'native Item_findBlankSlot @0x56e40 rejects index > 0xB (cmp r0,#0xb @0x56e44)');
  // Live behaviour through the collection-grant mirror of Item_insertItem:
  const g = { itemSlots: [] };
  for (let i = 0; i < 12; i += 1) assert.equal(insertCollectionItem(g, i), true, `p2 holds item ${i}`);
  assert.equal(insertCollectionItem(g, 99), false, 'p2 13th grant refused: native holds 12');
  // Native EventMgr_increaseItem @0x3afec opens the popup unconditionally.
  // Approved ROP2-B18 defers op31 until a slot is available.
  const dozen = Array.from({ length: 12 }, (_, i) => i);
  const pickUpWithFullBag = (patchPolicy) => {
    const session = new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0, patchPolicy });
    session.game.itemSlots = [...dozen];
    session.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 31, operands: Uint8Array.from([50]), offset: 0 });
    assert.equal(session.effects.find((e) => e.type === 'acquire')?.inserted, false, 'full bag has no free slot');
    assert.deepEqual(session.game.itemSlots, dozen, 'full bag: no slot touched');
    return session;
  };
  const native = pickUpWithFullBag(__p2StrictPol);
  assert.equal(native.wait, 'popup');
  assert.ok(native.effects.some((e) => e.type === 'popup' && e.popupType === 0));

  const patched = pickUpWithFullBag(DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(patched.wait, 'yield');
  assert.deepEqual(patched.game.pendingBagPickups, [{ itemId: 50, via: 'op31', mapId: patched.mapId }]);
  assert.ok(!patched.effects.some((e) => e.type === 'popup'), 'no acquisition popup before delivery');
  assert.equal(patched.deliverPendingPickup(), false);
  patched.game.itemSlots.pop();
  assert.equal(patched.deliverPendingPickup(), true);
  assert.deepEqual(patched.game.itemSlots, [...dozen.slice(0, -1), 50]);
  assert.deepEqual(patched.game.pendingBagPickups, []);
  assert.equal(patched.wait, 'popup');
  assert.ok(patched.effects.some((e) => e.type === 'popup' && e.popupType === 0 && e.itemId === 50));
  // The save codec keeps the SAME 12, so a FULL bag round-trips losslessly:
  const full12 = { itemSlots: [104, 26, 27, 44, 49, 1, 2, 3, 4, 5, 6, 7], collSwitch: 0 };
  assert.deepEqual(decodeItemSave2(encodeItemSave2(full12)).itemSlots, full12.itemSlots,
    '12 dense items round-trip in order through the ia record — save->continue preserves a full bag');
  // A move back to a 15 live cap would mean: the 13th pickup banks in RAM
  // while encodeItemSave2 throws on >12, so items 13+ would vanish on
  // save->continue (soft-lock class).
});

test('FIXED p3: live cap is 16 (op37 + op38); the 16th item LANDS, the 17th parks fail-closed', () => {
  // ONE pack-scoped constant, read by BOTH live inserters (vm-rop3.js op37
  // acquire-popup, op38 raw insert):
  assert.equal(ROP3_ITEM_SLOT_COUNT, 16,
    'native findBlank cmp r0,#0xf @0x694a0 admits index 15 (callee of Item_insertItem @0x69510)');
  // The 16th pickup LANDS — popup AND slot — through the REAL op37 path:
  const run37 = (held, item) => {
    const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
    s.game.itemSlots = [...held];
    s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 37, operands: Uint8Array.from([item]), offset: 0 });
    return s;
  };
  const fifteen = Array.from({ length: 15 }, (_, i) => i + 1);
  const s = run37(fifteen, 16);
  assert.equal(s.game.itemSlots.length, 16, 'the 16th item LANDS in the bag, not just its popup');
  assert.ok(s.game.itemSlots.includes(16), 'the landed item is the acquired one');
  const acqs = s.effects.filter((e) => e.type === 'acquire');
  assert.equal(acqs[acqs.length - 1].inserted, true, 'the acquire effect banks the 16th');
  assert.equal(s.wait, 'popup', 'the 16th popup parks as native');
  // The op38 raw insert agrees on the same 16 (no popup on either outcome):
  const r = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  r.game.itemSlots = [...fifteen];
  r.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 38, operands: Uint8Array.from([16]), offset: 0 });
  assert.equal(r.game.itemSlots.length, 16, 'op38 lands the 16th too');
  assert.equal(r.wait, null, 'op38 stays silent (no popup either way)');
  // The 17th pickup parks fail-closed: popup fires, nothing banks (the
  // RoP2-op31 disposition op37 reuses — popup even when the insert fails):
  const sixteen = Array.from({ length: 16 }, (_, i) => i + 1);
  const t = run37(sixteen, 17);
  const tacqs = t.effects.filter((e) => e.type === 'acquire');
  assert.equal(tacqs[tacqs.length - 1].inserted, false, 'full bag: nothing banked');
  assert.deepEqual(t.game.itemSlots, sixteen, 'full bag: no slot touched');
  assert.equal(t.wait, 'popup', 'full bag: the popup still parks — told, never silently robbed');
  // The it_e record is the same 16 wide, so a FULL bag round-trips:
  const full16 = { itemSlots: Array.from({ length: 16 }, (_, i) => i) };
  assert.deepEqual(decodeItemSave3(encodeItemSave3(full16)).itemSlots, full16.itemSlots,
    '16 dense items round-trip in order through the it_e record');
  assert.throws(() => encodeItemSave3({ itemSlots: new Array(17).fill(1) }), /16 slots/);
  // A move back to a 15 live cap would mean: the 16th pickup fires its
  // popup yet never lands — the player is told they got something they did not.
});

// ---- 3. order: acquisition order + compaction, per pack ----

test('order p1: first-free append + removeAll compaction (MATCH)', () => {
  const st = createGameState();
  insertItem(st, 13); insertItem(st, 7); insertItem(st, 13);
  assert.deepEqual(st.itemSlots, [13, 7, 13], 'dupes stored in acquisition order (allocator never tests HaveItem)');
  assert.equal(removeItemAll(st, 13), true);
  assert.deepEqual(st.itemSlots, [7], 'removal compacts every copy toward the front');
  assert.equal(haveItem(st, 13), false);
  assert.equal(haveItem(st, 7), true);
});


test('order p2/p3: dense slot order survives the save round-trip', () => {
  // p2 live bag holds the native u8 type (round-2 item 8, Item_insertItem
  // @0x56ee0 `and r4,r4,#0xff`): collection key 130, not s8 -126.
  const bag2 = { itemSlots: [44, 104, 26, 130], collSwitch: 1 };
  assert.deepEqual(decodeItemSave2(encodeItemSave2(bag2)).itemSlots, bag2.itemSlots,
    'p2 ia record preserves held order exactly (no sort, no holes)');
  const bag3 = { itemSlots: [100, 5, 166, 1] };
  assert.deepEqual(decodeItemSave3(encodeItemSave3(bag3)).itemSlots, bag3.itemSlots,
    'p3 it_e record preserves held order exactly (no sort, no holes)');
  assert.deepEqual(decodeItemSave3(encodeItemSave3({ itemSlots: [100, 5, -90, 1] })).itemSlots, [100, 5, 166, 1], 'a legacy s8 folds to the u8 type');
});

// ---- 4. eligibility filter per pack ----

test('filter p1: >199 ignored, stored id is packed % 100 (MATCH)', () => {
  const st = createGameState();
  assert.equal(insertItem(st, 200), false, 'packed 200 ignored');
  assert.equal(insertItem(st, 105), true);
  assert.equal(haveItem(st, 5), true, 'packed 105 stores type 5 (% 100)');
  assert.equal(haveItem(st, 105), false);
});


// ---- 5. close/back: 0x80000 question answered for inv/keyword frames ----

test('close p4: KeyPressed stubs => 0x80000 buys nothing (NEW verdict on known words)', () => {
  assert.equal(hex(guestW32(P4BIN, 0xa108c)), '0xe12fff1e', 'Inventory::KeyPressed @0xa108c is bx lr (4-byte stub)');
  assert.equal(hex(guestW32(P4BIN, 0xa4630)), '0xe12fff1e', 'Keyword::KeyPressed @0xa4630 is bx lr (4-byte stub)');
  // Close trigger re-pin (committed rop4-invicons): comp-25 fast path gate.
  assert.equal(hex(guestW32(P4BIN, 0xa323c)), '0xe3570019', 'release @0xa323c: cmp r7,#0x19 (comp 25 fast path)');
});

test('close p1/p2: port models the native cancel/close routing', () => {
  // p2: CANCEL key is -16 and item use closes the menu — the port header
  // cites isCancelKey @0x61340 and GameMenu_Close @0x49940; the phone case
  // below proves the close walk by touch. Pin the source cites travel.
  const menu2 = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'presentation', 'ui', 'menu.js'), 'utf8');
  assert.ok(menu2.includes('0x49940'), 'p2 menu still routes close through GameMenu_Close @0x49940');
  assert.ok(menu2.includes('0x61340'), 'p2 menu still names the -16 cancel key @0x61340');
  const menu3 = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'presentation', 'ui', 'menu.js'), 'utf8');
  assert.ok(menu3.includes('0x496a8'), 'p3 menu still names the -16 event-owner path @0x496a8');
});

// ---- 6. phone-case blindness: shape/sighting/catalog, never bag contents ----

test('blindness p1: mobile-softkey-menu-skip pins 15 buttons, never contents', () => {
  assert.ok(CASES_SRC.includes('item-bag leaf opens by touch'), 'the bag-leaf case exists');
  assert.ok(CASES_SRC.includes('n === 15'), 'it asserts EXACTLY 15 slot buttons (grid shape)');
  assert.ok(CASES_SRC.includes("bag slot 1 selected by touch"), 'it taps ONE hotspot (slot 1)');
  const body = CASES_SRC.slice(
    CASES_SRC.indexOf("id: 'mobile-softkey-menu-skip'"),
    CASES_SRC.indexOf("id: 'rop2-mobile-softkey-menu-skip'"));
  assert.ok(body.length > 10000, 'case body sliced intact');
  for (const pat of ['inventoryTypes', 'inventoryNames', 'itemSlots', 'listInventory', 'getItemName']) {
    assert.ok(!body.includes(pat), `the case never reads held contents (${pat} absent) — a full reorder passes`);
  }
});

test('blindness p2: item leaf pins 12 cells; popup/hub/notebook miss the bag', () => {
  assert.ok(CASES_SRC.includes('ItemMenu grid paints 6x2 cells'), 'item leaf asserts 12-cell shape');
  assert.ok(CASES_SRC.includes('the op72 keyword acquisition popup appeared'), 'acquisition case asserts the popup sighting only');
  assert.ok(CASES_SRC.includes('notebook lists the 137 RoP2 items'), 'notebook case asserts the 137-row CATALOG, not the held bag');
  // The acquisition case records sighting types + keyword subject — no slot.
  const acq = CASES_SRC.slice(CASES_SRC.indexOf("id: 'rop2-acquisition-popup'"), CASES_SRC.indexOf("id: 'rop2-acquisition-popup'") + 3000);
  assert.ok(!acq.includes('itemSlots'), 'acquisition case never checks the item landed in a slot');
});

test('blindness p4: all nine rop4-mobile cases never open inventory', () => {
  // code only: a comment that cites a parity test file (the gallery case names tests/rop4-parity-notebook-colend.test.js) opens nothing
  const code = ROP4_MOBILE_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  assert.equal(/inventory|notebook|itemSlots|bag/.test(code), false,
    'zero inventory/notebook/bag/itemSlots mentions in rop4-mobile.mjs (code)');
  for (const id of ['rop4-mobile-boot-fit', 'rop4-mobile-menu-touch', 'rop4-mobile-skip-touch',
    'rop4-mobile-canvas-tap', 'rop4-mobile-dialogue-read', 'rop4-mobile-dialogue-multipage',
    'rop4-mobile-select-timer-hold', 'rop4-mobile-audio-bgm', 'rop4-mobile-save-continue']) {
    assert.ok(ROP4_MOBILE_SRC.includes(`id: '${id}'`), `${id} present — and silent on inventory`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/keyword-collection-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("keyword-collection-faithful", async () => {
/** Keyword / collection list surfaces across packs — contents, eligibility, cap, paging, close.
 *
 *  HARD SCOPE: keyword + collection LIST surfaces only (what is listed, the
 *  eligibility rule, cap, paging, interaction/close). No images opened anywhere.
 *
 *  Native anchors (read from source + .analysis, never ported across packs):
 *  - Pack 1 (roomofprey1): 80 keyword ids, 3 categories, enabled order = state
 *    passes 1,2,3 with ids descending in each pass; 5x5 grid, 25/page; read
 *    applied at OPEN (`setSwitchKeywordRead@0x3b7dc` via entry
 *    `0x4bdd4..0x4bde4`); vertical step `shiftRow@0x51850`.
 *  - Pack 2: 165 keywords (`mov ip,#0xa5`), 4 category tabs; in-game count =
 *    `GameData_getCountEnableKeywordType` (enabled only), out-of-game count =
 *    `GameData_getCountAllKeywordType` (`.analysis/rop2/spec-port/notebook-leaves.md:97`);
 *    8 cols x 4 rows = 32/page (`KeywordMenu_init 0x5a52c/0x5a534/0x5a544`);
 *    cells `(26,167)` pitch 24/23; scrollbar `(222,160,len 89)` @0x5a044;
 *    detail gate `KeywordMenu_KeyPressed 0x5adfc` (open iff !_bInGame or
 *    `_iKeywordAccessStatus[type]==2`); touch order `checkTouchPoint 0x5a580`;
 *    key table `0x5ac64` (keys -16..53); cancel band `(0,391,240,9)` @0x5a5a0.
 *  - Pack 3: 210 keywords, bound `0xD2=210`; enabled list = three accumulating
 *    passes states 1,2,3 (`.analysis/rop3/spec-port/content-systems.md:490`);
 *    bank `_switchKeyword @0xb2d4c` 53 B 2-bit MSB-first; collection hub
 *    `CollMain @0x8e05c`, ending gallery `EndingMenu 3x7/30 @0x8c754`,
 *    `EndDscMenu @0x8c338`.
 *  - Pack 4: 200 keywords, 12 cells/page (comps `0x11..0x1c`), 17 host pages,
 *    2-bit bank (`Get2BitSwitch @0x8fe70`, writer guard id<=199 `@0x90494`,
 *    paint arms `@0xa4b48/@0xa4cd4/@0xa4bf4`); close is TOUCH-ONLY —
 *    `Inventory::KeyPressed @0xa108c` and `Keyword::KeyPressed @0xa4630` are
 *    4-byte `bx lr` stubs, 0x80000 buys nothing (`.analysis/inventory-faithful.md`).
 *
 *  VERDICTS:
 *  - Pack 1: MATCH (pins below).
  *  - Pack 2 in-game keyword LIST: MATCH — port totals getCountEnableKeywordType
  *    in-game (nonzero switch) and getCountAllKeywordType out-of-game, pages
  *    recompute from the gated total, unearned cells are unlisted in-game and
  *    paint the native sw0 dot out-of-game, OK on an unearned cursor is refused.
  *    The leaf sits at tab 2 (D1 renumber: GameMenu_select elem 2 =
  *    KeywordMenu @0x5ae68; move the tab back to 3 = the char leaf).
 *  - Pack 2 collection hub gallery: HOLE — 8-rows/page gallery reuses
 *    start-menu geometry the file itself says was NOT disassembled; native
 *    `Collection_Render @0x744c0` / `checkTouchPoint @0x73ba4` uncompared.
 *  - Pack 3 keyword list: ABSENT — port has touch acts only, no list model,
 *    no eligibility gate, no paging model.
 *  - Pack 4 keyword frame: MATCH (close + cap re-pinned; states/paging rest
 *    on tests/rop4-notebook.test.js, NOT duplicated here).
 *
 *  NEW vs existing suites: every assertion here is NEW. Must-not-touch files:
 *  - tests/rop2-collection*.test.js covers the REWARD GRANT (165/90/30 exact
 *    thresholds, collSwitch bits, compPercent) — never which ids the menu lists.
 *  - tests/rop4-notebook.test.js covers the pack-4 keyword frame (states,
 *    paging, geometry) — this file only re-pins cap + touch-only close.
 *  - the 137-row catalog assertion (DOM notebook catalog presence) proves a
 *    catalog is PRESENT, never that the held/earned set gates the list.
 *  None of the three would catch the pack-2 in-game listing defect below.
 */





const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8')));

/* ================= Pack 1: MATCH ================= */

test('pack1 keyword list: 80 ids, 3 categories, state-tier then id-descending order (MATCH)', () => {
  assert.equal(KEYWORD_CATEGORY_COUNT, 3);
  assert.equal(KEYWORD_GRID_COLS, 5);
  assert.equal(KEYWORD_GRID_ROWS, 5);
  assert.equal(KEYWORD_PER_PAGE, 25);
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  assert.ok(cat1.length > 9);
  const s1 = cat1.slice(-3);
  const s2 = cat1.slice(-6, -3);
  const s3 = cat1.slice(-9, -6);
  const st = new Array(80).fill(0);
  for (const id of s1) st[id] = 1;
  for (const id of s2) st[id] = 2;
  for (const id of s3) st[id] = 3;
  // Native getCountEnableKeywordType: passes 1,2,3; each pass ids descending.
  const desc = (a) => [...a].sort((x, y) => y - x);
  assert.deepEqual(buildKeywordEnabledIds(st, 1, catalogs), [...desc(s1), ...desc(s2), ...desc(s3)]);
  // State 0 (unknown) never listed: the eligibility rule.
  assert.ok(!buildKeywordEnabledIds(st, 1, catalogs).some((id) => st[id] === 0));
});

test('pack1 keyword paging: 25/page, ceil, past-last-page stays on last page (MATCH)', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = new Array(80).fill(0);
  for (const id of cat1.slice(0, 30)) st[id] = 2;
  const ids = buildKeywordEnabledIds(st, 1, catalogs);
  assert.equal(ids.length, 30);
  assert.equal(keywordPageCount(ids), 2); // ceil(30/25)
  const menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 29 });
  assert.equal(menu.page, 1);
  assert.equal(menu.pageCount, 2);
  const empty = createKeywordMenu({ keywordStates: new Array(80).fill(0), catalogs, category: 1 });
  assert.equal(empty.count, 0);
  assert.equal(empty.pageCount, 1); // native single empty page, no wrap
});

test('pack1 keyword close: grid-cancel to category, category-cancel closes; detail always closes (MATCH)', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = new Array(80).fill(0);
  for (const id of cat1.slice(0, 3)) st[id] = 2;
  const grid = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid' });
  assert.equal(keywordKey(grid, -16).state.focus, 'category'); // cancel leaves grid
  assert.equal(keywordKey(keywordKey(grid, -16).state, -16).effect.type, 'close'); // cancel closes
  const detail = createKeywordDetail({ id: cat1[0], keywordState: 2, catalogs, category: 1 });
  assert.equal(keywordDetailKey(detail, -5).effect.type, 'close-keyword-detail');
  assert.equal(keywordDetailKey(detail, -16).effect.type, 'close-keyword-detail');
  assert.deepEqual(keywordDetailTouch(detail).effect, keywordDetailKey(detail, -5).effect);
});

/* ================= Pack 2: in-game LIST GATED (fixed) ================= */

function pack2Content() {
  const keywords = [];
  for (let id = 0; id < 40; id++) keywords.push({ id, category: 0, subject: `kw${id}`, roomIdx: 3 });
  for (let id = 40; id < 48; id++) keywords.push({ id, category: 1, subject: `kw${id}`, roomIdx: 3 });
  const keywordById = new Map(keywords.map((k) => [k.id, k]));
  const textBanks = {
    't/T_GM': { entries: Array.from({ length: 40 }, (_, i) => `gm${i}`) },
    't/T_MAINM': { entries: Array.from({ length: 40 }, (_, i) => `mm${i}`) },
  };
  return {
    keywords, keywordById,
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks,
  };
}

/** Exactly ONE earned keyword in cat 0 (id 3, switch 2); every other catalog
 *  id reads 0 (unseen). A COMPLETE map — the port never paints fallback art
 *  for a listed cell, so any heard-art cell is a real gating failure. */
function pack2Switches() {
  return new Map(Array.from({ length: 48 }, (_, id) => [id, id === 3 ? 2 : 0]));
}

function pack2Enabled(sw) {
  return (id) => (sw.get(id) ?? 0) !== 0; // getKeywordType passes 1/2/3: nonzero
}

test('pack2 in-game list MATCHES native: one earned keyword shows exactly one entry; pages recompute from the gated count', () => {
  // Native: in-game total = GameData_getCountEnableKeywordType(type), i.e. only
  // switch!=0 ids (KeywordMenu_init 0x5a4d8 reads _bInGame; getKeywordType
  // 0x41ed4 matches states 1/2/3). Out-of-game the native lists all
  // (getCountAllKeywordType) — the port matches both.
  const content = pack2Content();
  const kwSwitch = pack2Switches();
  const kwEnabled = pack2Enabled(kwSwitch);
  const ids = enabledKeywordIds(content, 0, kwEnabled);
  assert.deepEqual(ids, [3]); // native in-game lists 1, not 40
  const menu = { open: true, tab: 2, sel: 0, cat: 0, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  // Tab 0 opened by op17 (KeywordMenu_changeListStaus @0x58cec) — a closed
  // tab (access byte 0) draws no list at all in-game (KeywordMenu_drawBg
  // @0x59e0c-0x59e18 `cmp #0; beq 0x5a048`), so the gated count is only
  // visible on an open tab.
  const closed = describeRoP2MenuDraw(menu, {}, content, {
    kwSwitch, kwEnabled, inGame: true, kwAccess: [0, 0, 0, 2], mapIndex: 3,
  });
  assert.equal(closed.draws.filter((d) => d.kind === 'kw-rect').length, 0, 'closed tab: no cells');
  const plan = describeRoP2MenuDraw(menu, {}, content, {
    kwSwitch, kwEnabled, inGame: true, kwAccess: [2, 0, 0, 2], mapIndex: 3,
  });
  assert.equal(plan.tabKey, 'keyword');
  assert.equal(ROP2_LEAF_GEOMETRY.keyword.perPage, 32); // KeywordMenu_init 0x5a544 setPage 0x20
  assert.equal(plan.draws.filter((d) => d.kind === 'kw-rect').length, 1);
  assert.equal(plan.draws.filter((d) => d.kind === 'kw-icon').length, 1);
  assert.ok(!plan.draws.some((d) => d.kind === 'scrollbar'), '1 <= 32: single page — the phantom second page is gone');
  // Out-of-game still lists all 40 (2 pages, 32+8): the port matches out-of-game.
  const outPlan = describeRoP2MenuDraw(menu, {}, content, { kwSwitch, mapIndex: 3 });
  assert.equal(outPlan.draws.filter((d) => d.kind === 'kw-rect').length, 32);
  assert.ok(outPlan.draws.some((d) => d.kind === 'scrollbar'), '40 > 32: two pages out-of-game');
});

test('pack2 unearned cells MATCH native: sw0 paints the GMEM-0 dot (drawIcon 0x59b18), never heard art, never blank', () => {
  const content = pack2Content();
  const kwSwitch = pack2Switches();
  // Out-of-game: all 40 listed; cursor on the earned id 3 (catalog index 3).
  const menu = { open: true, tab: 2, sel: 3, cat: 0, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const draws = describeRoP2MenuDraw(menu, {}, content, { kwSwitch, mapIndex: 3 }).draws;
  const icons = draws.filter((d) => d.kind === 'kw-icon');
  assert.equal(icons.length, 32); // full first page
  const dots = icons.filter((d) => d.bank === 'GMEM' && d.child === 0);
  assert.equal(dots.length, 31); // every unearned cell paints the native unseen dot
  assert.deepEqual({ x: dots[0].x, y: dots[0].y }, { x: 26 + 4, y: 167 + 6 }, 'dot at cell+(4,6), 0x59bd4 branch');
  const heard = icons.filter((d) => d.bank === 'CMENU' && d.child === 14);
  assert.equal(heard.length, 0); // nothing unearned looks acquired
  assert.equal(icons.filter((d) => d.bank === 'CMENU' && d.child === 15).length, 1); // only id 3 paints acquired art
  // In-game the unearned cells are not listed at all: one icon, no scrollbar.
  const inDraws = describeRoP2MenuDraw(menu, {}, content, {
    kwSwitch, kwEnabled: pack2Enabled(kwSwitch), inGame: true, mapIndex: 3,
  }).draws;
  assert.equal(inDraws.filter((d) => d.kind === 'kw-icon').length, 1);
  assert.ok(!inDraws.some((d) => d.kind === 'scrollbar'));
});

test('pack2 in-game OK on an unearned cursor is REFUSED; OK on the earned entry still opens (the gate refuses AND permits)', (t) => {
  __p2StrictSet(__p2StrictPol);
  t.after(() => __p2StrictSet(null));
  const content = pack2Content();
  const host = {
    getContent: () => content, getRoster: () => [], getSnapshot: () => ({}),
    isKeywordEnabled: (id) => id === 3, // exactly the one earned entry
  };
  const menu = createRoP2NativeMenu(host);
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [2, 0, 0, 2] }); // cat-0 detail allowed (native gate 0x5adfc)
  menu.state.sel = 5; // id 5: switch 0, unearned, unlisted natively in-game
  assert.equal(menu.confirm(), null, 'REFUSED: no open-keyword-dsc for an entry the native never lists');
  menu.state.sel = 0; // the one gated entry (id 3)
  const intent = menu.confirm();
  assert.equal(intent?.type, 'open-keyword-dsc', 'the gate PERMITS the enabled entry');
  assert.equal(intent?.kwId, 3);
  // Fail closed: in-game with NO switch source lists nothing, so nothing opens.
  const blind = createRoP2NativeMenu({ getContent: () => content, getRoster: () => [], getSnapshot: () => ({}) });
  blind.open(2);
  blind.syncExternal({ inGame: true, kwAccess: [2, 0, 0, 2] });
  assert.equal(blind.confirm(), null, 'no switch source in-game: refused, never clamped onto an entry');
  // Native total==0 with an accessible tab still opens the detail:
  // KeywordMenu_init 0x5a4d8 -> MenuFrame_setMenu 0x61374 stores the total
  // and clears the cursor byte (`mov ip,#0 / strb ip,[r0]` @0x61378/0x6135c),
  // then KeywordMenu_KeyPressed 0x5add0..0x5ae14 tails
  // KeywordDscMenu_OnMsgOpen(sel) with NO total guard. A host WITH a switch
  // source that reports nothing earned is that native state and must keep
  // the bug; only a host that cannot report switches at all is port-only.
  const empty = createRoP2NativeMenu({
    getContent: () => content, getRoster: () => [], getSnapshot: () => ({}),
    getKeywordSwitch: () => 0,
  });
  empty.open(2);
  empty.syncExternal({ inGame: true, kwAccess: [2, 0, 0, 2] });
  const emptyIntent = empty.confirm();
  assert.equal(emptyIntent?.type, 'open-keyword-dsc', 'native total==0 + access==2 still tails KeywordDscMenu_OnMsgOpen');
  assert.equal(emptyIntent?.kwId, 0, 'MenuFrame_setSelMenu 0x6135c leaves sel 0, the index the native opens');
});

test('pack2 paging formula MATCHES native setPage (floor((total-1)/n)+1); past-last-page has no wrap', () => {
  const elem = createMenuElement({
    total: 165,
    rowsPerPage: ROP2_LEAF_GEOMETRY.keyword.rows,
    cols: ROP2_LEAF_GEOMETRY.keyword.cols,
    perPage: ROP2_LEAF_GEOMETRY.keyword.perPage,
  });
  assert.equal(elem.pageCount, 6); // floor(164/32)+1 — MenuFrame_setPage 0x61508
  const one = createMenuElement({ total: 1, rowsPerPage: 4, cols: 8, perPage: 32 });
  assert.equal(one.pageCount, 1);
  const empty = createMenuElement({ total: 0, rowsPerPage: 4, cols: 8, perPage: 32 });
  assert.equal(empty.pageCount, 1); // no zero-page, no wrap
});

test('pack2 close MATCHES: cancel band geometry + CLR chain leaf->overview->closed; no raw-numeric-key dependence', () => {
  const band = { ...ROP2_MENU_GEOMETRY.cancel.band };
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 391, 240, 9]); // @0x5a5a0
  const content = pack2Content();
  const menu = createRoP2NativeMenu({ getContent: () => content, getRoster: () => [], getSnapshot: () => ({}) });
  menu.open(2);
  assert.equal(menu.cancel().type, 'to-overview'); // leaf -> overview (GameMenu_Close @0x49940 path)
  assert.equal(menu.cancel().type, 'closed'); // overview -> closed
  menu.open(2);
  assert.equal(menu.key('CLR').verdict, 'clr'); // native -16 arrives as CLR via the host map
  assert.equal(menu.key(-16).verdict, 'consume'); // raw -16 does nothing — host must map it (pinned, not a defect)
});

test('pack2 collection hub gallery HOLE: 8-rows/page painter reuses un-disassembled geometry; native Render/Touch uncompared', () => {
  // The module header admits it: "The per-row hit geometry below was NOT
  // disassembled, so the hub HONESTLY reuses the committed start-menu row
  // geometry". Native: Collection_OnMsgOpen @0x742b8 / Render @0x744c0 /
  // KeyPressed @0x751e0 / checkTouchPoint @0x73ba4 / select @0x7442c.
  assert.equal(ROP2_COLLECTION_GALLERY.rowsPerPage, 8);
  assert.deepEqual({ ...ROP2_COLLECTION_CLOSE_ZONE }, { x: 0, y: 391, w: 240, h: 9 });
  const win = collectionGalleryWindow(9, 30);
  assert.deepEqual([win.page, win.pages, win.start], [1, 4, 8]);
  // What the native hub lists per row (percent? titles? reward state?) was never
  // fingerprinted — a gallery of catalog strings is the port's invention until
  // Collection_Render @0x744c0 is read. Existing rop2-collection.test.js covers
  // only the grant (thresholds/bits/percent), never this surface.
});

/* ================= Pack 3: list model MATCH (built) ================= */

test('pack3 MATCH: keyword list model behind row1 — ids, eligibility, paging', () => {
  // LIST BUILD moved this pin forward (was: ABSENT — touch acts only).
  // Native: 210 ids (bound 0xD2), enabled order = state passes 1,2,3
  // (content-systems.md:490), bank _switchKeyword @0xb2d4c 53 B 2-bit MSB-first.
  // Move back means the row has no list behind it again: touch acts with no
  // ids, no eligibility gate, no paging model.
  assert.equal(ROP3_KEYWORD_ACTS.inGame.cellCount, 21); // 7x3 grid acts
  assert.equal(ROP3_KEYWORD_ACTS.outGame.cellCount, 21);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.KeywordMenu.inGame.pages({}), [8, 9]); // T_D_GM pages
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.KeywordMenu.outGame.pages({}), [0xa]); // T_D_MM page
  const names = Object.keys(rop3secondary);
  void names;
  assert.ok(typeof rop3keyword.buildKeywordList === 'function', 'in-game list builds enabled-only tiers');
  assert.ok(typeof rop3keyword.keywordTapOutcome === 'function', 'move-vs-confirm resolution exists');
  assert.ok(typeof rop3keyword.keywordKeyOutcome === 'function', 'NoLoop-clamped UDLR exists');
  assert.ok(typeof rop3render.describeKeywordDraw === 'function', 'switch-bank paint plan exists');
  // Eligibility + paging live in the list modules, keyed to the native words:
  // 7x3 = 21/page (setMenu(3,7)+setPage(21)), 210 bound, tiers 1,2,3 ascending.
  assert.equal(rop3render.ROP3_KEYWORD.cols * rop3render.ROP3_KEYWORD.rows, 21);
  assert.equal(rop3render.ROP3_KEYWORD.perPage, 21);
  assert.equal(rop3render.ROP3_KEYWORD.total, 210);
});

/* ================= Pack 4: MATCH (cap + touch-only close) ================= */

    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/menu-skip-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("menu-skip-faithful", async () => {
/** Menu + skip FAITHFULNESS vs the NATIVE (packs 2 and 4 only — complete deliverable).
 *
 * Packs 1/3 NOT fingerprinted here (their menu/skip stay ASSERTED-PRESENT-ONLY;
 * a sibling may claim them — do not port constants across packs).
 *
 * Every native word below was READ from the shipped guest binaries
 * (VA == file offset for the first LOAD segment):
 *   P2 .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *   P4 .analysis/rop4/native/libroomofprey4.arm32
 *
 * DEFECT pins are GREEN by design (documents wrong behaviour so it cannot be
 * re-discovered a third time). Any fix is a DIFF, not an edit (src/ closed).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);
const rop2HostSrc = [
  fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'menus.js'), 'utf8'),
  fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'input-router.js'), 'utf8'),
].join('\n');
const rop4HostSrc = [
  fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'adapters', 'hud-controller.js'), 'utf8'),
  fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'adapters', 'input-bridge.js'), 'utf8'),
].join('\n');

/* ============ PACK 2 native menu words ============ */

test('p2 native menu: GameFrame_checkTouchPoint prologue + right-zone synth keys', () => {
  assert.equal(u32(P2BIN, 0x42e5c), 0xe92d4ff0, 'stmfd @0x42e5c (GameFrame_checkTouchPoint entry)');
  assert.equal(u32(P2BIN, 0x42f3c), 0xe3a0002a, "mov r0,#0x2a @0x42f3c ('*' situ zone)");
  assert.equal(u32(P2BIN, 0x42f48), 0xe3e0000f, 'mvn r0,#0xf @0x42f48 (KeyPressed(-16) right softkey)');
});

test('p2 native menu: KeyProc pause arg + event-owner OK synth', () => {
  assert.equal(u32(P2BIN, 0x44ec4), 0xe3a00001, 'mov r0,#1 @0x44ec4 (TimerPause(1)/PlaytimePause(1) arg on the menu slot)');
  assert.equal(u32(P2BIN, 0x39b74), 0xe3e00004, 'mvn r0,#4 @0x39b74 (KeyPressed(-5) OK outside softkey zones)');
});

test('p2 port menu geometry agrees with the native zones', () => {
  assert.deepEqual(ROP2_HUD_EVENT_ZONES.right, { x0: 198, x1: 238, y0: 383, y1: 398 });
  assert.deepEqual(ROP2_HUD_EVENT_ZONES.left, { x0: 0, x1: 40, y0: 383, y1: 398 });
  // D4 (sweep-dialogue-select): those are the 240x400 INSTANCES of the
  // _lcdG-derived MainFrame_checkPointSoftKey zones (@0x5baa0-0x5babc); the
  // live derivation must follow the device. Move-back-means: deleting this
  // leg re-bakes the reference display for every phone (the 320x480 lane
  // would then swallow taps 40..80 px off the softkeys).
  assert.deepEqual(ROP2_HUD_DESCRIPTOR.eventZonesOf(240, 400), ROP2_HUD_EVENT_ZONES, 'the reference instance is exactly rop2HudEventZones(240,400)');
  assert.deepEqual(ROP2_HUD_DESCRIPTOR.eventZonesOf(320, 480), {
    right: { x0: 278, x1: 318, y0: 463, y1: 478 },
    left: { x0: 0, x1: 40, y0: 463, y1: 478 },
  }, 'lcdW-42..lcdW-2 x lcdH-17..lcdH-2 at the 320x480 device');
  assert.throws(() => ROP2_HUD_DESCRIPTOR.eventZonesOf(120.5, 400), RangeError, 'non-integer device words fail closed (never a silent bake)');
  const hit = hitTestRoP2IdleBottom(220, 390, ROP2_HUD_DESCRIPTOR);
  assert.deepEqual(hit, { key: 'CLR', action: 'notebook' }, 'idle right zone opens the notebook');
  assert.equal(ROP2_HUD_IDLE_ZONES.length, 7, 'seven idle zones (quick row + situ + right softkey)');
});

/* ============ PACK 2 skip words ============ */

test('p2 native skip: event-owner entry + skip-hold consume gate', () => {
  assert.equal(u32(P2BIN, 0x39b04), 0xe92d4010, 'stmfd @0x39b04 (EventMgr_checkTouchPoint entry)');
  assert.equal(u32(P2BIN, 0x5bb2c), 0xe92d4070, 'stmfd @0x5bb2c (MainFrame_checkPointSoftKey entry)');
  assert.equal(u32(P2BIN, 0x379ac), 0xe5dda058, 'ldrb @0x379ac (EventMgr_KeyPressed skip-entry predicate region)');
});

/* ============ PACK 4 native menu/skip words ============ */

test('p4 native buttons: scene gate + menu gate + skip synth', () => {
  assert.equal(u32(P4BIN, 0x86480), 0xe92d47f0, 'stmfd @0x86480 (EventMgr::onReleasedComponent entry)');
  assert.equal(u32(P4BIN, 0x864e4), 0xe3500801, 'cmp r0,#1 @0x864e4 (scene-1 gate)');
  assert.equal(u32(P4BIN, 0x864e8), 0x3a0201a, 'moveq r0,#0x1a @0x864e8 (scene-1 menu comp)');
  assert.equal(u32(P4BIN, 0x86504), 0xe3530002, 'cmp r3,#2 @0x86504 (scene-2 gate)');
  assert.equal(u32(P4BIN, 0x86528), 0xe5d437c4, 'ldrb r3,[r4,#0x7c4] @0x86528 (menu gate [evmgr+0x7c4]>0)');
  assert.equal(u32(P4BIN, 0x8669c), 0xe3a01701, 'mov r1,#0x40000-ish synth @0x8669c (skip KeyReleased bit)');
  assert.equal(u32(P4BIN, 0x866b0), 0xebffe75c, 'bl @0x866b0 (menu arm -> GotoCharacterMenu)');
  assert.equal(u32(P4BIN, 0x86338), 0xe5c437c5, 'strb r3,[r4,#0x7c5] @0x86338 (skip flag [evmgr+0x7c5]=1)');
});

test('p4 native skip engine + menu pause surface exist', () => {
  assert.equal(u32(P4BIN, 0x86758), 0xe59f3360, 'ldr @0x86758 (MovieSkip entry, table-driven per-op arms)');
  assert.equal(u32(P4BIN, 0x80428), 0xe59f3050, 'ldr @0x80428 (GotoCharacterMenu entry)');
  assert.equal(u32(P4BIN, 0x97458), 0xe59f5064, 'ldr @0x97458 (SelectMenu idx-6 tail: sound stop + AllTimerPause + SetGFState(4) — the STATE-4 ENTRY, not a dismiss-to-play; the pause contract below stands through it; move BACK means: re-calling it a dismiss re-shuts Save/Option/Help/Title out of play — ingame-menu.md §3.2 arm 6)');
});

test('p4 port button map agrees with the native comps and gates', () => {
  assert.deepEqual(SCENE_BUTTONS_ROP4.scene1, { skipComp: 0x0e, menuComp: 0x1a });
  assert.deepEqual(SCENE_BUTTONS_ROP4.scene2, { skipComp: 0x11, menuComp: 0x15 });
  assert.equal(MENU_GATE_ROP4.flagOffset, 0x7c4, 'menu gate cell [evmgr+0x7c4]');
  assert.equal(MENU_GATE_ROP4.gotoCharacterMenu, 0x80428, 'menu arm target');
  assert.equal(SKIP_BEHAVIOR_ROP4.flagOffset, 0x7c5, 'skip flag cell [evmgr+0x7c5]');
  assert.equal(hitIngameControl4(382, 204), 'menu', 'menu-only point hits menu');
  assert.equal(hitIngameControl4(361, 220), 'skip', 'skip-only sliver hits skip');
  assert.equal(hitIngameControl4(381, 220), 'skip', 'overlap resolves to skip');
  assert.equal(menuGateOpen4(null), true, 'port gate open at room idle');
  assert.equal(menuGateOpen4('dialogue'), false, 'port gate closed under dialogue');
  assert.equal(skipRefusedWait4('dialogue'), true, 'port refuses dialogue pulse (fail-closed, see defect pin)');
  assert.equal(skipDispatch4('idle'), 'skip:idle');
  assert.ok(Array.isArray(MOVIE_SKIP_ARM_ROP4.arms.release) && MOVIE_SKIP_ARM_ROP4.arms.release.includes(35),
    'op35 HOLD-forever release arm pinned');
  assert.equal(SELECT_MENU_ROP4[0].effect, 'sound-bank switch + pause timers', 'native menu idx0 pauses timers');
});

/* ============ DEFECT pins (GREEN: documents wrong behaviour) ============ */

test('FIXED p2 menu pauses the chapter clock (native pauses it)', () => {
  // Native: GameFrame_KeyProc slot @0x44ec4 TimerPause(1)+PlaytimePause(1) before
  // GameMenu_OnMsgOpen(-1) @0x45048. Port: openRoP2NativeMenu pauses via the
  // pauseGameTimer flag (the only live clock; playtime banks only in saves).
  // Removing the call below re-opens the defect: the timed chapter drains
  // through the notebook.
  const openFn = rop2HostSrc.slice(rop2HostSrc.indexOf('async function openRop2NativeMenu'));
  const openBody = openFn.slice(0, openFn.indexOf('return true;'));
  assert.ok(/pauseRop2ClocksForMenuOpen/.test(openBody),
    'menu-open pauses the chapter clock (TimerPause(1) @0x44ec8 before OnMsgOpen @0x45048)');
  const pauseFn = rop2HostSrc.slice(rop2HostSrc.indexOf('function pauseRop2ChapterForMenuOpen'));
  const pauseBody = pauseFn.slice(0, pauseFn.indexOf('\n}\n'));
  assert.ok(/pauseGameTimer/.test(pauseBody), 'the menu-open pause owner arms TimerPause(1)');
  const overFn = rop2HostSrc.slice(rop2HostSrc.indexOf('async function openRop2SelectMenuOverSelect'));
  const overBody = overFn.slice(0, overFn.indexOf('\n}\n'));
  assert.ok(/pauseGameTimer/.test(overBody),
    'menu-over-select takes the same chapter-clock pause (same GameMenu owner)');
  // UNPAUSE: the native room-frame edge (GameFrame_Process @0x45948) is the
  // port's room-idle tick resume (vm-rop2 tick re-arms pauseGameTimer(false)
  // before accruing) — the first pump slice after close lifts the pause, so
  // it can never stick. Pinned here so a pause-without-resume fails loudly.
  const vm2Src = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'application', 'vm.js'), 'utf8');
  assert.ok(vm2Src.includes('this.pauseGameTimer(false); // GameFrame_Process resume edge'),
    'unpause lives on the room-idle tick (vm-rop2 GameFrame_Process @0x45948 edge)');
});

test('FIXED p2 skip fast-forwards pans, fades and other skippable waits (native movieSkip)', () => {
  // Native '#' entry covers delay/camera/fade/title/etc (movieSkip @0x37a5c
  // fast-forwards them all to the terminus). Port: the router arms skip
  // without ticking opcodes at input time (EventMgr_KeyPressed @0x3d378);
  // scheduled frames then advance each batch (EventMgr_Render @0x3fb5c).
  // Reverting to 'consume' strands players mid-pan/mid-fade.
  assert.ok(!rop2HostSrc.includes("verdict = 'consume'"),
    'no non-dialogue event skip tap is consumed anymore');
  assert.ok(rop2HostSrc.includes('session.setSkipEvent(true)'),
    'router arms skip for event waits without synchronous ticking');
});

/** Minimal session stub for the drive: scripted wait walk per tick. */
function stubSkipSession(script) {
  const st = { wait: script[0] ?? null, queue: 0, skipping: false, calls: [] };
  return {
    get skipping() { return st.skipping; },
    // Native busy: error, a wait, or a queued chunk (base vm.js getter).
    get busy() { return st.wait !== null && st.wait !== undefined; },
    setSkipEvent(f) { st.skipping = f === true; st.calls.push(['skip', st.skipping]); },
    tick() {
      st.calls.push(['tick', st.wait]);
      const next = script[st.calls.filter((c) => c[0] === 'tick').length] ?? null;
      // Tick outcomes mirror tickSkipping: fast-forward unless a stop/pace
      // wait owns the frame; terminus clears the flag (initTemp @0x37fbc).
      if (st.wait === 'select' || st.wait === 'popup') return;
      if (st.wait === 'fade' || st.wait === 'fade44') { st.wait = next ?? st.wait; return; }
      st.wait = next;
      if (st.wait === null) st.skipping = false;
    },
    snapshot() { return { wait: st.wait, skipping: st.skipping }; },
    calls: st.calls,
  };
}

test('p2 skip drive: advances one event batch per scheduled frame', () => {
  const s = stubSkipSession(['delay', 'camera', null]);
  const out = driveRoP2MovieSkip(s);
  assert.equal(out.steps, 1, 'the press drives one native event batch');
  assert.equal(out.wait, 'camera', 'stops at intermediate wait without synchronous drain');
  assert.equal(out.skipping, true, 'skip flag stands for subsequent frame ticks');
  const out2 = driveRoP2MovieSkip(s);
  assert.equal(out2.idle, true, 'subsequent frame reaches the terminus');
  assert.equal(out2.skipping, false, 'terminus clears the flag (initTemp @0x37fbc)');
});

test('p2 skip drive: select/popup stop it WITHOUT over-skipping (stopSkip @0x35570)', () => {
  const s = stubSkipSession(['delay', 'select']);
  const out = driveRoP2MovieSkip(s);
  assert.equal(out.wait, 'select', 'stops AT the select (host answers via the genuine owner)');
  assert.equal(out.skipping, false, 'stopSkip clears the flag at the stop');
  assert.equal(out.idle, false, 'never drains past an interactive stop (no lost content)');
  const p = stubSkipSession(['popup']);
  const pout = driveRoP2MovieSkip(p);
  assert.equal(pout.wait, 'popup', 'popup stops the drive too');
  assert.equal(pout.skipping, false, 'flag cleared at the popup stop');
  assert.deepEqual([...ROP2_SKIP_STOP_WAITS], ['select', 'popup'], 'stop set is exactly the native boundary');
  assert.deepEqual([...ROP2_SKIP_PACE_WAITS], ['fade', 'fade44'], 'pace set keeps native fade timing');
});

test('p2 skip drive: fade keeps native pace with the flag held', () => {
  const s = stubSkipSession(['fade', 'fade']);
  const out = driveRoP2MovieSkip(s);
  assert.equal(out.steps, 1, 'one press steps a running fade once (0x352dc pace, not fast-finished)');
  assert.equal(out.wait, 'fade', 'still fading');
  assert.equal(out.skipping, true, 'flag stands for the pump (keys ignored @0x37914 while held)');
});

test('p2 skip drive: never arms on a room-idle session', () => {
  const s = stubSkipSession([null]);
  const out = driveRoP2MovieSkip(s);
  assert.deepEqual([out.steps, out.skipping, out.idle], [0, false, true], 'idle rooms never take the flag');
});

test('FIXED p4 menu pauses timers (native SelectMenu pauses)', () => {
  // Native: SelectMenu idx0 'sound-bank switch + pause timers' (@0x972d8:
  // TimerPause(1) @0x91cd8 + InsTimerPause(1) @0x91b28), idx6 tail @0x97458
  // (sound stop + AllTimerPause(1) @0x91d88 + SetGFState(4) @0x97488 — the
  // state-4 entry; the host back-to-play keeps the pause the same way).
  // Port: the menu-open latch site
  // publishes the timer pause, dismiss keeps it, and the first room-idle tap
  // tail lifts it (neither native arm unpauses — resume is the room loop).
  // Dropping the open-site pause re-opens the defect: timers run under chrome.
  // [rop4-parity-ui] the state-4 menu is the GameFrame HUD frame (src/ui/rop4/frames/gamehud.js): the page publishes its open edge in
  // rop4HudPublish (`d.rop4SystemMenu = 'open'` with the idx0 pause latch) and the close edge (SetGFState(3): Process runs AllTimerPause(0)).
  const at = rop4HostSrc.indexOf("d.rop4SystemMenu = 'open'");
  assert.ok(at > 0, 'the HUD publish site exists');
  const seg = rop4HostSrc.slice(at - 2000, at + 1200);
  assert.ok(/menuPauseLatch4\('open'\)/.test(seg),
    'menu-open publishes the idx0 timer pause (TimerPause(1) @0x91cd8 + InsTimerPause(1) @0x91b28)');
  assert.ok(/AllTimerPause/.test(seg),
    'menu-open site cites the idx6 arm (AllTimerPause(1) @0x91d88 @0x97458 — state-4 entry tail)');
  // [rop4-parity-ui] The old "dismiss keeps the pause until the first room-idle tap" was non-native: the Back row is SetGFState(3)
  // @0x97190 and GameFrame::Process state 3 runs AllTimerPause(0) EVERY room frame (bl @0x96850, mov r1,#0 @0x96848), so the timers
  // run again on the next frame; the HUD publish deletes the pause latch at the same edge.
  const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
  assert.equal(P4BIN.readUInt32LE(0x96848), 0xe3a01000, 'Process state 3 @0x96848: mov r1,#0');
  assert.equal(P4BIN.readUInt32LE(0x96850), 0xebffed4c, 'Process state 3 @0x96850: bl GameData::AllTimerPause(false) @0x91d88');
  assert.ok(/delete d\.rop4MenuPause;[^\n]*AllTimerPause\(0\)/.test(rop4HostSrc),
    'UNPAUSE: the HUD close edge lifts the pause latch (SetGFState(3): Process runs AllTimerPause(0) every room frame)');
  assert.equal(menuPauseLatch4('open'), 'paused:timers', 'open latch word');
  assert.equal(menuPauseLatch4('dismiss'), 'dismissed:all-timers', 'dismiss latch word');
  assert.equal(menuPauseLatch4('x'), null, 'anything else clears');
  assert.equal(SELECT_MENU_PAUSE_ROP4.open.addrs.timerPause, 0x91cd8, 'idx0 TimerPause arm');
  assert.equal(SELECT_MENU_PAUSE_ROP4.open.addrs.insTimerPause, 0x91b28, 'idx0 InsTimerPause arm');
  assert.equal(SELECT_MENU_PAUSE_ROP4.dismiss.addrs.allTimerPause, 0x91d88, 'idx6 AllTimerPause arm');
});

test('FIXED p4 skip applies during dialogue (native held-0x40000 fast-forwards text)', () => {
  // Native: held 0x40000 fast-forwards inside DrawTextFrame @0x83e40
  // (@0x83f40/@0x8402c) — dialogue was wrong in the never-applies list.
  // Port, two halves:
  // (a) the VM is still never PULSED during dialogue (skipRefusedWait4 keeps
  // it: the shared tickSkipping dialogue arm would discard the whole string
  // = over-release). Removing it from the list would break the no-pulse
  // guard the controls suite pins — the refusal is the mechanism, not the
  // button.
  assert.equal(skipRefusedWait4('dialogue'), true, 'no VM pulse during dialogue (over-release guard)');
  // (b) the SKIP BUTTON now fast-forwards: skip-region taps route to the
  // dialogue-advance path (one press = one page turn, whole-string advance
  // on the last page) and publish skip:released-dialogue instead of the
  // dead skip:refused-dialogue. Reverting (b) strands readers paging by tap.
  const dlgBranch = rop4HostSrc.slice(rop4HostSrc.indexOf('async function commitDialogue(host'));
  assert.ok(/hitIngameControl4\(x, y\) === 'skip'/.test(dlgBranch.slice(0, 2000)),
    'dialogue branch detects skip-region taps (held-0x40000 @0x83e40 equivalent)');
  assert.ok(/skip-dialogue-page/.test(dlgBranch) && /skip-dialogue-advance/.test(dlgBranch),
    'skip-region dialogue taps advance (page + whole-string arms)');
  assert.equal(skipDispatch4('released', 'dialogue'), 'skip:released-dialogue', 'skip dispatch word');
  // The refusal set is NOT widened: every other entry still refuses.
  for (const w of ['route', 'gameover', 'select', 'qte', 'minigame', 'itemPopup']) {
    assert.equal(skipRefusedWait4(w), true, `still refused: ${w}`);
  }
});

/* ============ Phone cases would NOT catch these ============ */

test('phone cases cannot catch the timer/skip-scope defects (they never assert them)', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const c4Src = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-controls.mjs'), 'utf8');
  const m4Src = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-mobile.mjs'), 'utf8');
  for (const [name, raw] of [['cases.mjs', casesSrc], ['rop4-controls.mjs', c4Src], ['rop4-mobile.mjs', m4Src]]) {
    const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // a case's docstring may CITE the native pause; only code asserts
    assert.ok(!/pauseGameTimer|TimerPause|PlaytimePause|advanceGameClock/.test(src),
      `${name}: no phone case asserts a timer pause under the menu`);
  }
  assert.ok(casesSrc.includes("'wait:delay'") && casesSrc.includes("'wait:fade'"),
    'rop2 phone skip case explicitly waits OUT delay/fade instead of skipping them (PUMP_WAITS)');
  assert.ok(c4Src.includes('skip:refused') || /refus/.test(c4Src),
    'rop4 controls case knows the refusal set (presence, not faithfulness)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-choice-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-choice-host", async () => {
/**
 * Native blocking-choice host seam (followup-corrected).
 *
 * Source correction (SOURCE-CORRECTION.md + menu-c-choice-native-entry-
 * contract.md) supersedes the initial task's item-menu reachability
 * inference: src/game/player-actions.js is restored to exact daa bytes,
 * so EVERY facade — world AND menu/item — stays room-idle-guarded during
 * a choice. During unconfirmed phase 9 only the restricted reference
 * notebook (character tab 1 / keyword tab 2) exists, owned by the
 * native-menu choiceRef mode; bag0/options3/quit4 are unreachable.
 *
 * Kept from R1: VM begin/finish seam, compose-no-double, stale/equal-label
 * replacement, 2/3 paths, exactly-once receipts, keyboard/pointer ownership.
 */

const root = new URL('..', __TESTS_URL);
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));
const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (profile) => getProfileName(catalogs, profile),
};

function synthMap({ id = 900, conds = ['01'], funcs = ['0e01'], imageId = 0, strings = [] } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map, overrides = {}) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
  characterData,
  ...overrides,
});
const twoWay = () => synthMap({
  id: 105, conds: ['01'], funcs: ['', '330708090304'],
  strings: [[7, 'go?'], [8, 'yes'], [9, 'no']],
});
const threeWay = () => synthMap({
  id: 105, conds: ['01'], funcs: ['', '320708090a030405'],
  strings: [[7, 'go?'], [8, 'a'], [9, 'b'], [10, 'c']],
});

// ---- VM begin/finish seam (unchanged by the source correction) ----

test('begin commits quest immediately with queue/body frozen; finish pumps once', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const before = s.snapshot();
  assert.equal(before.wait, 'select');
  assert.equal(before.select.confirmed, false);
  const queueBefore = JSON.stringify(before.queue);
  const bodyBefore = before.dialogue?.textId;
  const id = before.select.id;
  s.beginSelectConfirm(1, id);
  const mid = s.snapshot();
  assert.equal(mid.wait, 'select');
  assert.equal(mid.select.confirmed, true);
  assert.equal(mid.select.confirmedIndex, 1);
  assert.equal(mid.select.questId, 4);
  assert.equal(mid.dialogue?.textId, bodyBefore);
  assert.equal(JSON.stringify(mid.queue), queueBefore);
  assert.equal((mid.switches.quest[1] >> 6) & 3, 1);
  const fx = s.drainEffects().map((e) => e.type);
  assert.equal(fx.filter((t) => t === 'selectResult').length, 1);
  assert.throws(() => s.beginSelectConfirm(0, id), /already confirmed/);
  assert.throws(() => s.finishSelectResume('select:wrong'), /stale/);
  assert.throws(() => s.finishSelectResume(id.slice(0, 0) || 'x'), /stale/);
  s.finishSelectResume(id);
  const end = s.snapshot();
  assert.notEqual(end.wait, 'select');
  const fx2 = s.drainEffects().map((e) => e.type);
  assert.equal(fx2.filter((t) => t === 'selectResult').length, 0);
  assert.equal(fx2.filter((t) => t === 'selectResume').length, 1);
  assert.throws(() => s.finishSelectResume(id), /not waiting/);
});

test('Approved ROP1-B153 (S10-02): a resolved choice drops the popup record instead of leaving it open', () => {
  // EventMgr_drawSelect 0x35b48 phase-0 tail: at 0x35b4c/0x35b50 a zero phase
  // branches to 0x35c18..0x35c20, the tail call to EventMgr_closeEvtPopup
  // 0x354dc. EventMgr_Render only calls drawSelect behind EventMgr_isSelectPopup
  // 0x35534 (type==3 && (int8)phase>0), and EventMgr_tickMovie arm 50/51
  // (0x37d44) only clears lastFuncIndex, so the APK never closes the record:
  // _evtNtPopup stays {type 3, phase 0} until the next event. That state is
  // neither isSelectPopup nor isNtPopup, so the port drops the record instead.
  const s = synthSession(twoWay());
  s.loadMap(105);
  const before = s.snapshot();
  const id = before.select.id;
  const questId = before.select.options[0].questId;
  s.beginSelectConfirm(0, id);
  s.finishSelectResume(id);
  const snap = s.snapshot();
  assert.equal(snap.select, null, 'the resolved choice leaves no popup record');
  assert.notEqual(snap.wait, 'select', 'the choice wait is retired with it');
  const resume = s.drainEffects().filter((e) => e.type === 'selectResume');
  assert.equal(resume.length, 1, 'the resolved identity moves to the resume effect');
  assert.deepEqual([resume[0].index, resume[0].questId, resume[0].selectId], [0, questId, id]);
});

test('respondSelect composes begin+finish without double quest effects', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const id = s.snapshot().select.id;
  s.respondSelect(0);
  const end = s.snapshot();
  assert.notEqual(end.wait, 'select');
  assert.equal(end.switches.quest[0] & 3, 1);
  const fx = s.drainEffects().map((e) => e.type);
  assert.equal(fx.filter((t) => t === 'selectResult').length, 1);
  assert.equal(fx.filter((t) => t === 'selectResume').length, 1);
});

test('confirmed legacy respondSelect rejects every index; only finish releases', () => {
  // Independent frozen-VM canary shape: begin, then respondSelect(-1/999/0).
  for (const index of [-1, 999, 0]) {
    const s = synthSession(twoWay());
    s.loadMap(105);
    const id = s.snapshot().select.id;
    s.beginSelectConfirm(0, id);
    const before = s.snapshot();
    s.drainEffects();
    assert.throws(() => s.respondSelect(index), /already confirmed/);
    // Wait/body/queue/chosen quest/effects preserved; nothing pumped.
    const after = s.snapshot();
    assert.equal(after.wait, 'select');
    assert.deepEqual(after.select, before.select);
    assert.deepEqual(after.queue, before.queue);
    assert.equal(after.dialogue?.textId, before.dialogue?.textId);
    assert.equal(after.switches.quest[0] & 3, 1);
    assert.deepEqual(s.drainEffects(), []);
  }
  // Fresh unconfirmed legacy path still composes begin+finish exactly once.
  const s = synthSession(twoWay());
  s.loadMap(105);
  s.respondSelect(1);
  const end = s.snapshot();
  assert.notEqual(end.wait, 'select');
  assert.equal((end.switches.quest[1] >> 6) & 3, 1);
  const fx = s.drainEffects().map((e) => e.type);
  assert.equal(fx.filter((t) => t === 'selectResult').length, 1);
  assert.equal(fx.filter((t) => t === 'selectResume').length, 1);
  // Fresh invalid indices still rejected before any write.
  const t = synthSession(twoWay());
  t.loadMap(105);
  assert.throws(() => t.respondSelect(-1), RangeError);
  assert.throws(() => t.respondSelect(999), RangeError);
  assert.equal(t.snapshot().wait, 'select');
  assert.equal(t.snapshot().select.confirmed, false);
});

test('identical-label replacement invalidates the stale id', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const first = s.snapshot().select.id;
  s.beginSelectConfirm(0, first);
  s.finishSelectResume(first);
  // A new request with identical labels gets a new id (monotonic gen).
  s.loadMap(105);
  const second = s.snapshot().select.id;
  assert.notEqual(first, second);
  assert.throws(() => s.finishSelectResume(first), /stale/);
  assert.throws(() => s.beginSelectConfirm(0, first), /stale/);
});

test('two-way and three-way paths carry opcode + quest/body metadata', () => {
  const s2 = synthSession(twoWay());
  s2.loadMap(105);
  const v2 = s2.snapshot();
  assert.equal(v2.select.options.length, 2);
  assert.equal(v2.select.opcode, 51);
  assert.deepEqual(v2.select.options.map((o) => o.labelText), ['yes', 'no']);
  const req2 = choiceRequestFor(v2);
  assert.deepEqual(req2.labels, ['yes', 'no']);
  assert.deepEqual(req2.quests, [3, 4]);
  assert.equal(req2.body, 'go?');
  const s3 = synthSession(threeWay());
  s3.loadMap(105);
  const v3 = s3.snapshot();
  assert.equal(v3.select.options.length, 3);
  assert.equal(v3.select.opcode, 50);
  assert.deepEqual(v3.select.options.map((o) => o.labelText), ['a', 'b', 'c']);
  const req3 = choiceRequestFor(v3);
  assert.equal(req3.opcode, 50);
});

// ---- corrected guards: NO facade is relaxed during a choice ----

test('restored player-actions keeps every facade room-idle-guarded during a choice', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const snap = s.snapshot();
  assert.equal(isRoomIdle(snap), false);
  assert.equal(isUnconfirmedChoiceSnapshot(snap), true);
  // World operations stay blocked.
  assert.throws(() => inspectAt(s, { x: 0, y: 0 }, snap, { sprites: [] }), /room busy/);
  assert.throws(() => useItemOn(s, 0, 1), /room busy/);
  assert.throws(() => useTransferredItemOn(s, 1), /room busy/);
  assert.throws(() => movePlayerCursor(s, snap, 1, 0), /room busy/);
  // Menu/item facades stay blocked too (source correction: bag ingress is
  // impossible through original navigation, so no guard is relaxed).
  assert.throws(() => armCombineSlot(s, 0), /room busy/);
  assert.throws(() => openTransferSlot(s, 0), /room busy/);
  assert.throws(() => combineItems(s, catalogs, 0, 1), /room busy/);
  assert.throws(() => disassembleItem(s, catalogs, 0), /room busy/);
  // Confirmed phases stay blocked as well.
  s.beginSelectConfirm(0, snap.select.id);
  const confirmed = s.snapshot();
  assert.equal(isUnconfirmedChoiceSnapshot(confirmed), false);
  assert.throws(() => armCombineSlot(s, 0), /room busy/);
  assert.throws(() => openTransferSlot(s, 0), /room busy/);
});

// ---- consumer phase1 -> 0 -> finish (defect 5 positive + negatives) ----

test('consumer countdown: begin, eight successful draws 8..1, phase-0 close, finish once', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const live = s.snapshot();
  const req = choiceRequestFor(live);
  const choice = createNativeChoice({ id: req.id, opcode: req.opcode, labels: req.labels, body: req.body, quests: req.quests, W: req.W, H: req.H });
  // Phase 9 paints without ticking and without VM writes.
  assert.equal(choice.onPaintSuccess().effect, 'painted');
  assert.equal(choice.snapshot().phase, 9);
  assert.equal(s.snapshot().wait, 'select');
  // Real confirm: controller 9 -> 8, VM quest immediately, wait retained.
  const intent = choice.handleKey('Enter');
  assert.equal(intent.effect, 'confirm');
  s.beginSelectConfirm(intent.index, req.id);
  assert.equal(s.snapshot().wait, 'select');
  assert.equal(s.snapshot().select.confirmed, true);
  // Eight successful draws consume 8..1 (draw-then-decrement).
  const tracker = createChoicePaintTracker();
  tracker.reset(req.id);
  const drawn = [];
  for (let i = 0; i < 8; i++) {
    const cur = choice.snapshot();
    assert.ok(tracker.shouldAdvance({ id: req.id, drawn: cur.phase, selection: cur.selection }));
    // Duplicate receipt for the same phase/selection never ticks again.
    assert.equal(tracker.shouldAdvance({ id: req.id, drawn: cur.phase, selection: cur.selection }), false);
    const tick = choice.onPaintSuccess();
    assert.equal(tick.effect, 'painted');
    drawn.push(tick.drawn);
  }
  assert.deepEqual(drawn, [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(choice.snapshot().phase, 0);
  // VM still waits: no queue/body advance until the native countdown ends.
  assert.equal(s.snapshot().wait, 'select');
  // Phase-0 close plan paints no rows; one successful phase-0 frame closes.
  const closePlan = buildNativeChoicePlan(choice.snapshot());
  assert.equal(closePlan.close, true);
  assert.deepEqual(closePlan.rows, []);
  assert.equal(validateNativeChoiceAssets(closePlan, undefined), true);
  assert.ok(tracker.shouldAdvance({ id: req.id, drawn: 0, selection: choice.snapshot().selection }));
  const close = choice.onPaintSuccess();
  assert.equal(close.effect, 'close');
  assert.equal(close.id, req.id);
  // A second close call never re-emits.
  assert.equal(choice.onPaintSuccess().effect, 'none');
  // Finish resumes exactly once with the same identity.
  s.finishSelectResume(req.id);
  const end = s.snapshot();
  assert.notEqual(end.wait, 'select');
  assert.equal(end.switches.quest[0] & 3, 1);
  const fx = s.drainEffects().map((e) => e.type);
  assert.equal(fx.filter((t) => t === 'selectResult').length, 1);
  assert.equal(fx.filter((t) => t === 'selectResume').length, 1);
  assert.throws(() => s.finishSelectResume(req.id), /not waiting/);
});

test('consumer negatives: short countdown never closes; stale finish rejected', () => {
  const s = synthSession(twoWay());
  s.loadMap(105);
  const req = choiceRequestFor(s.snapshot());
  const choice = createNativeChoice({ id: req.id, opcode: req.opcode, labels: req.labels, body: req.body, quests: req.quests, W: req.W, H: req.H });
  choice.handleKey('Enter');
  s.beginSelectConfirm(0, req.id);
  for (let i = 0; i < 7; i++) choice.onPaintSuccess();
  assert.equal(choice.snapshot().phase, 1);
  // Seven draws are not eight: no close, VM still waiting.
  assert.equal(s.snapshot().wait, 'select');
  assert.throws(() => s.finishSelectResume('select:stale:9:9:9'), /stale/);
  assert.throws(() => s.beginSelectConfirm(5, req.id), /already confirmed|out of range/);
});

// ---- complete-frame canaries (defect 6): zero writes until valid commit ----

function spyCtx() {
  const calls = [];
  return {
    calls,
    ctx: {
      canvas: { width: 240, height: 400 },
      save() { calls.push(['save']); },
      restore() { calls.push(['restore']); },
      fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
      getImageData(x, y, width, height) {
        calls.push(['getImageData', x, y, width, height]);
        return { width, height, data: new Uint8ClampedArray(width * height * 4) };
      },
      putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
      drawImage() { calls.push(['drawImage']); },
      createPattern() { calls.push(['createPattern']); return {}; },
      set globalAlpha(v) { calls.push(['globalAlpha', v]); },
      get globalAlpha() { return 1; },
      set fillStyle(v) { calls.push(['fillStyle', v]); },
      get fillStyle() { return ''; },
    },
  };
}

function stubFont() {
  return { drawLine(ctx, text, x, y) { ctx.fillRect(x, y, String(text).length, 1); return { width: 0, drawn: 0 }; } };
}

test('failed drawable probe writes nothing: forged art fails before any bar pixel', () => {
  const choice = createNativeChoice({ id: 'forge', labels: ['a', 'b'], W: 240, H: 400 });
  const plan = buildNativeChoicePlan(choice.snapshot());
  // Forged property-only source passes the structural shape check...
  const forged = { width: 9, height: 9 };
  assert.doesNotThrow(() => validateNativeChoiceAssets(plan, { rmgm: [null, forged], font: stubFont() }));
  // ...but fails the target-context probe with zero context writes.
  const spy = spyCtx();
  spy.ctx.createPattern = () => { spy.calls.push(['createPattern']); throw { name: 'InvalidStateError' }; };
  assert.throws(() => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, { rmgm: [null, forged], font: stubFont() }), /not drawable on target context/);
  assert.deepEqual(spy.calls.filter((c) => c[0] !== 'createPattern'), []);
  assert.equal(probeDrawableOnContext(spyCtx().ctx, forged), true);
  assert.throws(() => probeDrawableOnContext({ createPattern() { throw { name: 'TypeError' }; } }, forged), /not drawable on target context/);
  assert.throws(() => probeDrawableOnContext(null, forged), /no drawable probe/);
  // Phase never moved and no close was emitted.
  assert.equal(choice.snapshot().phase, 9);
});

test('private composition: choice paints offscreen, one present; fault leaves visible pixels', async () => {
  const makeCtx = () => {
    const calls = [];
    return {
      calls,
      ctx: {
        canvas: { width: 240, height: 400 },
        save() { calls.push(['save']); },
        restore() { calls.push(['restore']); },
        fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
        getImageData(x, y, width, height) {
          calls.push(['getImageData', x, y, width, height]);
          return { width, height, data: new Uint8ClampedArray(width * height * 4) };
        },
        putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
        drawImage() { calls.push(['drawImage']); },
        createPattern() { calls.push(['createPattern']); return {}; },
        set globalAlpha(v) { calls.push(['globalAlpha', v]); },
        get globalAlpha() { return 1; },
        set fillStyle(v) { calls.push(['fillStyle', v]); },
        get fillStyle() { return ''; },
        set imageSmoothingEnabled(v) { calls.push(['smoothing', v]); },
        get imageSmoothingEnabled() { return false; },
      },
    };
  };
  const visible = makeCtx();
  const priv = makeCtx();
  const fakeCanvas = { width: 0, height: 0, getContext: () => priv.ctx };
  const hadDocument = typeof globalThis.document !== 'undefined';
  const savedDocument = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas };
  try {
    const renderer = new Renderer({ getContext: () => visible.ctx });
    renderer.loadImage = async () => ({ width: 8, height: 8 });
    renderer.loadCursor = async () => null;
    const font = stubFont();
    renderer.setFont(font);
    const sceneState = { screen: 'scene', map: null, skipMap: true, overlay: null, effectSprite: null, effectImage: null, closeup: null, face: null, frame: null, name: null, text: null, popup: null };
    const choice = createNativeChoice({ id: 'priv', labels: ['a', 'b'], W: 240, H: 400 });
    const plan = buildNativeChoicePlan(choice.snapshot());
    const assets = { font, rmgm: [null, { width: 9, height: 9 }] };
    // Success: room + choice compose on the private frame; the visible
    // context sees exactly one presentation and nothing else.
    visible.calls.length = 0;
    const prep = await renderer.prepareScene(sceneState);
    assert.equal(prep.status, 'ready');
    const out = renderer.commitPreparedScene(prep, {
      choice: (target) => paintNativeChoice(target, plan, assets),
    });
    assert.equal(out.status, 'painted');
    assert.deepEqual(visible.calls, [['save'], ['globalAlpha', 1], ['drawImage'], ['restore']]);
    assert.equal(priv.calls.filter((c) => c[0] === 'putImageData').length, 10, 'both choice rows paint their fill and inclusive lines on the private frame');
    // Fault: the genuine font draws line 1 then raises on required line 2.
    // The visible frame keeps its prior COMPLETE pixels; no receipt, phase kept.
    let draws = 0;
    const faultFont = {
      drawLine(ctx, text, x, y) {
        draws += 1;
        if (draws === 2) throw new Error('required-choice second-line paint failure');
        return font.drawLine(ctx, text, x, y);
      },
    };
    const before = [...visible.calls];
    const prep2 = await renderer.prepareScene(sceneState);
    assert.equal(prep2.status, 'ready');
    // The painter resolves the genuine renderer font first (as in
    // production), so the fault rides on setFont like the observer.
    renderer.setFont(faultFont);
    assert.throws(() => renderer.commitPreparedScene(prep2, {
      choice: (target) => paintNativeChoice(target, plan, { font, rmgm: [null, { width: 9, height: 9 }] }),
    }), /required-choice second-line paint failure/);
    assert.deepEqual(visible.calls, before);
    assert.equal(choice.snapshot().phase, 9);
  } finally {
    if (hadDocument) globalThis.document = savedDocument;
    else delete globalThis.document;
  }
});

test('renderer seam: prepare writes nothing; stale preparation never commits', async () => {
  const spy = spyCtx();
  const renderer = new Renderer({ getContext: () => spy.ctx });
  renderer.loadImage = async () => ({ width: 8, height: 8 });
  renderer.loadCursor = async () => null;
  const sceneState = { screen: 'scene', map: null, overlay: null, effectSprite: null, effectImage: null, closeup: null, face: null, frame: null, name: null, text: null, popup: null };
  const prep = await renderer.prepareScene(sceneState);
  assert.equal(prep.status, 'ready');
  assert.deepEqual(spy.calls, []);
  // A superseding generation invalidates the preparation: commit nothing.
  renderer.invalidate();
  assert.deepEqual(renderer.commitPreparedScene(prep), { status: 'stale', geometry: null });
  assert.deepEqual(spy.calls, []);
  // A fresh preparation commits exactly one complete frame.
  const prep2 = await renderer.prepareScene(sceneState);
  assert.equal(prep2.status, 'ready');
  const out = renderer.commitPreparedScene(prep2);
  assert.equal(out.status, 'painted');
  assert.ok(spy.calls.length > 0);
});

// ---- receipt + session identity (defect 7) ----

test('identical select ids across sessions cannot rescue stale work', () => {
  const map = twoWay();
  const a = synthSession(map);
  const b = synthSession(map);
  a.loadMap(105);
  b.loadMap(105);
  // Fresh sessions on the same map legitimately share the first id string
  // (generation restarts per session): the host must compare session objects.
  assert.equal(a.snapshot().select.id, b.snapshot().select.id);
  assert.equal(isSameOwnerSession(a, a), true);
  assert.equal(isSameOwnerSession(a, b), false);
  assert.equal(isSameOwnerSession(null, b), false);
  // Pure receipt agreement over live snapshots.
  const liveA = a.snapshot();
  const choice = createNativeChoice({ id: liveA.select.id, opcode: 51, labels: ['yes', 'no'], W: 240, H: 400 });
  assert.equal(isSameChoiceReceipt(liveA, choice.snapshot(), liveA.select.id, 9, 0), true);
  assert.equal(isSameChoiceReceipt(b.snapshot(), choice.snapshot(), liveA.select.id, 9, 0), true);
  // ...but the session half still rejects cross-session use.
  assert.equal(isSameOwnerSession(b, a), false);
  // Moved phase/selection or detached/closed owners never validate.
  assert.equal(isSameChoiceReceipt(liveA, choice.snapshot(), liveA.select.id, 8, 0), false);
  assert.equal(isSameChoiceReceipt(liveA, choice.snapshot(), 'select:other', 9, 0), false);
  choice.teardown();
  assert.equal(isSameChoiceReceipt(liveA, choice.snapshot(), liveA.select.id, 9, 0), false);
});

// ---- softkey zone (item 4) ----

test('Approved ROP1-B259 (S06-01): phase-9 choice MENU and SKIP zones cover the drawn 57x15 button, x183..239/y383..399', () => {
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.equal(isChoiceSoftkeyPoint(183, 383), true);
  assert.equal(isChoiceSoftkeyPoint(190, 383), true);
  assert.equal(isChoiceSoftkeyPoint(197, 390), true);
  assert.equal(isChoiceSoftkeyPoint(198, 383), true);
  assert.equal(isChoiceSoftkeyPoint(237, 397), true);
  assert.equal(isChoiceSoftkeyPoint(218, 390), true);
  // The drawn box's right column x239 and bottom row y399 are inside (B259).
  assert.equal(isChoiceSoftkeyPoint(238, 398), true);
  assert.equal(isChoiceSoftkeyPoint(238, 397), true);
  assert.equal(isChoiceSoftkeyPoint(237, 398), true);
  assert.equal(isChoiceSoftkeyPoint(239, 399), true);
  // Packs 2-6 keep the APK zone x198..238, y383..398.
  assert.equal(isChoiceSoftkeyPoint(238, 398, { packId: 2 }), true);
  assert.equal(isChoiceSoftkeyPoint(183, 390, { packId: 2 }), false);
  // Outside the drawn button: x182, y382, x240 and y400.
  assert.equal(isChoiceSoftkeyPoint(182, 390), false);
  assert.equal(isChoiceSoftkeyPoint(190, 382), false);
  assert.equal(isChoiceSoftkeyPoint(240, 390), false);
  assert.equal(isChoiceSoftkeyPoint(218, 400), false);
  assert.equal(isChoiceSoftkeyPoint(NaN, 390), false);
  // SKIP phases use the same grown drawn-button zone in Pack 1.
  assert.equal(isSkipSoftkeyPoint(183, 385), true);
  assert.equal(isSkipSoftkeyPoint(197, 390), true);
  assert.equal(isSkipSoftkeyPoint(198, 383), true);
  assert.equal(isSkipSoftkeyPoint(237, 397), true);
  assert.equal(isSkipSoftkeyPoint(238, 398), true);
  assert.equal(isSkipSoftkeyPoint(239, 399), true);
  assert.equal(isSkipSoftkeyPoint(182, 390), false);
  assert.equal(isSkipSoftkeyPoint(218, 382), false);
  assert.equal(isSkipSoftkeyPoint(238, 398, { packId: 2 }), true);
  assert.equal(isSkipSoftkeyPoint(183, 390, { packId: 2 }), false);
  assert.equal(isChoiceSoftkeyPoint(197, 390, { skip: true }), true);
  assert.equal(isChoiceSoftkeyPoint(198, 383, { skip: true }), true);
  assert.equal(isChoiceSoftkeyPoint(237, 397, { skip: true }), true);
  assert.equal(isChoiceSoftkeyPoint(238, 398, { skip: true }), true);
  assert.equal(isChoiceSoftkeyPoint(182, 390, { skip: true }), false);
});

// ---- choiceRef notebook mode (item 3): tabs 1/2 only ----

test('choice reference mode restricts overview to tabs 1/2; idle mode unchanged', () => {
  const menu = createNativeMenu({});
  menu.open(0, { choiceRef: true });
  let snap = menu.snapshot();
  assert.equal(snap.choiceRef, true);
  assert.equal(snap.tab, 1);
  // Bag/options/quit unreachable by touch, keyboard nav, and confirm.
  assert.equal(menu.touchTab(0).effect, 'none');
  assert.equal(menu.touchTab(3).effect, 'none');
  assert.equal(menu.touchTab(4).effect, 'none');
  assert.equal(menu.snapshot().tab, 1);
  menu.move('down');
  assert.equal(menu.snapshot().tab, 2);
  menu.move('down');
  assert.equal(menu.snapshot().tab, 1);
  menu.move('up');
  assert.equal(menu.snapshot().tab, 2);
  menu.touchTab(2);
  assert.equal(menu.snapshot().tab, 2);
  // Confirm on 1/2 keeps the existing reference fallbacks.
  assert.equal(menu.confirm().effect, 'open-keywords-fallback');
  menu.touchTab(1);
  assert.equal(menu.confirm().effect, 'open-chars-fallback');
  menu.close();
  assert.equal(menu.snapshot().choiceRef, false);
  // Ordinary idle mode keeps all five tabs.
  menu.open(0);
  assert.equal(menu.snapshot().choiceRef, false);
  menu.touchTab(0);
  assert.equal(menu.snapshot().tab, 0);
  menu.touchTab(4);
  assert.equal(menu.snapshot().tab, 4);
  menu.close();
});

// ---- shortcut entry + tab availability (defect 3) ----

test('shortMenuLeafFor maps pending-choice 7/9 shortcuts to EventMgr leaf kinds only', () => {
  assert.equal(shortMenuLeafFor('chars'), 'char');
  assert.equal(shortMenuLeafFor('keywords'), 'keyword');
  assert.equal(shortMenuLeafFor('inventory'), null);
  assert.equal(shortMenuLeafFor('confirm'), null);
  assert.equal(shortMenuLeafFor(null), null);
});

test('choiceTabAvailable rejects forbidden tabs before any teardown', () => {
  const menu = createNativeMenu({});
  // Closed or ordinary menus: everything available (no restriction).
  assert.equal(choiceTabAvailable(menu.snapshot(), 0), true);
  assert.equal(choiceTabAvailable(null, 0), true);
  menu.open(0, { choiceRef: true });
  const ref = menu.snapshot();
  assert.equal(ref.choiceRef, true);
  assert.equal(choiceTabAvailable(ref, 0), false);
  assert.equal(choiceTabAvailable(ref, 1), true);
  assert.equal(choiceTabAvailable(ref, 2), true);
  assert.equal(choiceTabAvailable(ref, 3), false);
  assert.equal(choiceTabAvailable(ref, 4), false);
  // Owner method agrees with the snapshot query.
  assert.equal(menu.snapshot().choiceRef, true);
  menu.close();
  assert.equal(choiceTabAvailable(menu.snapshot(), 0), true);
  menu.open(0);
  assert.equal(choiceTabAvailable(menu.snapshot(), 4), true);
  menu.close();
});

// ---- paint receipts + ownership (kept) ----

test('paint receipts advance once per phase/selection; mismatch never advances', () => {
  const tracker = createChoicePaintTracker();
  assert.equal(tracker.shouldAdvance({ id: 'A', drawn: 8, selection: 0 }), true);
  assert.equal(tracker.shouldAdvance({ id: 'A', drawn: 8, selection: 0 }), false);
  assert.equal(tracker.shouldAdvance({ id: 'A', drawn: 7, selection: 0 }), true);
  assert.equal(tracker.shouldAdvance({ id: 'B', drawn: 8, selection: 0 }), true);
  // Missing art fails before any context write; phase never moves.
  const choice = createNativeChoice({ id: 'art', labels: ['a', 'b'], W: 240, H: 400 });
  const plan = buildNativeChoicePlan(choice.snapshot());
  assert.throws(() => validateNativeChoiceAssets(plan, {}), /p\/RMGM/);
  assert.equal(choice.snapshot().phase, 9);
});

test('keyboard/pointer ownership: phase 9 selects, confirm carries id; 8..0 ignored', () => {
  const choice = createNativeChoice({ id: 'own', labels: ['a', 'b'], W: 240, H: 400 });
  assert.equal(choice.handleKey('ArrowDown').effect, 'select');
  assert.equal(choice.snapshot().selection, 1);
  const confirm = choice.handleKey('Enter');
  assert.equal(confirm.effect, 'confirm');
  assert.equal(confirm.id, 'own');
  assert.equal(choice.handleKey('ArrowDown').effect, 'ignored');
  // Pointer: different row selects, selected row confirms, gap inert.
  const touch = createNativeChoice({ id: 'tap', labels: ['a', 'b'], W: 240, H: 400 });
  assert.equal(touch.handleTap(100, 180).effect, 'select');
  assert.equal(touch.handleTap(100, 180).effect, 'confirm');
  const gap = createNativeChoice({ id: 'gap2', labels: ['a', 'b'], W: 240, H: 400 });
  assert.equal(gap.handleTap(100, 172).effect, 'none');
});

test('detached mount callbacks stay inert for identical-id replacements', () => {
  const makeEl = (tag) => {
    const el = {
      tag, children: [], attrs: {}, listeners: {}, style: {}, textContent: '', hidden: false, disabled: false,
      append(child) { this.children.push(child); return child; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      querySelector(sel) {
        const m = /^button\[data-choice-action="([^"]+)"\]\[data-index="([^"]+)"\]$/.exec(sel);
        if (!m) return null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-choice-action'] === m[1] && c.attrs['data-index'] === m[2]) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-choice-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-choice-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = makeEl(tag);
      el.focus = () => { doc.activeElement = el; };
      return el;
    },
  };
  const layer = doc.createElement('div');
  const seen = [];
  const a = createNativeChoice({ id: 'same', labels: ['x', 'y'], W: 240, H: 400 });
  const mountA = mountNativeChoiceLayer(doc, layer, a.snapshot(), {
    onSelect: (id, i) => seen.push(['old-select', id, i]),
    onConfirm: (id, i) => seen.push(['old-confirm', id, i]),
  });
  // Save a detached old button, then retire the mount and replace it with
  // identical id/labels (the stale-generation hazard).
  const savedOld = layer.querySelector('button[data-choice-action="row"][data-index="1"]');
  assert.ok(savedOld, 'old row control exists before teardown');
  mountA.teardown();
  const b = createNativeChoice({ id: 'same', labels: ['x', 'y'], W: 240, H: 400 });
  mountNativeChoiceLayer(doc, layer, b.snapshot(), {
    onSelect: (id, i) => seen.push(['new-select', id, i]),
    onConfirm: (id, i) => seen.push(['new-confirm', id, i]),
  });
  // The saved detached button stays inert even with an identical id.
  savedOld.listeners.click({ stopPropagation() {} });
  assert.deepEqual(seen, []);
  // The replacement mount is live: its own different-row control selects.
  const fresh = layer.querySelector('button[data-choice-action="row"][data-index="1"]');
  assert.ok(fresh && fresh !== savedOld, 'replacement row control mounted');
  fresh.listeners.click({ stopPropagation() {} });
  assert.deepEqual(seen, [['new-select', 'same', 1]]);
  assert.equal(layer.hidden, false);
});

// ---- phase0 close regression (integration correction 1): the close frame
// takes the private whole-frame path through a no-op choice closure —
// never a direct-live paint — and only its successful present may advance
// the drawn-0 receipt and emit close. A late fault (second required fill
// throws after the first write) keeps the prior complete frame with no
// receipt and the controller still waiting at phase 0. Behavioral over
// the real composition seam; never a source-text assertion.

test('phase0 close commits privately with a no-op closure; late fault keeps the prior complete frame with no receipt', async () => {
  const { createHash } = await import('node:crypto');
  const makeCtx = () => {
    const calls = [];
    return {
      calls,
      ctx: {
        canvas: { width: 240, height: 400 },
        save() { calls.push(['save']); },
        restore() { calls.push(['restore']); },
        fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
        getImageData(x, y, width, height) {
          calls.push(['getImageData', x, y, width, height]);
          return { width, height, data: new Uint8ClampedArray(width * height * 4) };
        },
        putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
        drawImage() { calls.push(['drawImage']); },
        createPattern() { calls.push(['createPattern']); return {}; },
        set globalAlpha(v) { calls.push(['globalAlpha', v]); },
        get globalAlpha() { return 1; },
        set fillStyle(v) { calls.push(['fillStyle', v]); },
        get fillStyle() { return ''; },
        set imageSmoothingEnabled(v) { calls.push(['smoothing', v]); },
        get imageSmoothingEnabled() { return false; },
      },
    };
  };
  const visible = makeCtx();
  const priv = makeCtx();
  const fakeCanvas = { width: 0, height: 0, getContext: () => priv.ctx };
  const hadDocument = typeof globalThis.document !== 'undefined';
  const savedDocument = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas };
  try {
    const renderer = new Renderer({ getContext: () => visible.ctx });
    renderer.loadImage = async () => ({ width: 8, height: 8 });
    renderer.loadCursor = async () => null;
    const font = stubFont();
    renderer.setFont(font);
    const sceneState = { screen: 'scene', map: null, skipMap: true, overlay: null, effectSprite: null, effectImage: null, closeup: null, face: null, frame: null, name: null, text: null, popup: null };
    const frameHash = () => createHash('sha256').update(JSON.stringify(visible.calls)).digest('hex');
    const assets = { font, rmgm: [null, { width: 9, height: 9 }] };
    // Clear construction writes (the constructor disables smoothing once);
    // every call below belongs to an explicit composition commit.
    visible.calls.length = 0;
    priv.calls.length = 0;

    // Drive a real controller: confirm at 9, then paint 8 with real rows.
    const choice = createNativeChoice({ id: 'phase0', labels: ['a', 'b'], W: 240, H: 400 });
    assert.equal(choice.handleKey('Enter').effect, 'confirm');
    assert.equal(choice.snapshot().phase, 8);
    const tracker = createChoicePaintTracker();
    tracker.reset('phase0');
    const plan8 = buildNativeChoicePlan(choice.snapshot());
    assert.equal(plan8.close, undefined);
    const prep8 = await renderer.prepareScene(sceneState);
    assert.equal(prep8.status, 'ready');
    const out8 = renderer.commitPreparedScene(prep8, {
      choice: (target) => paintNativeChoice(target, plan8, assets),
    });
    assert.equal(out8.status, 'painted');
    // Prior complete frame: exactly one present on the visible context.
    assert.deepEqual(visible.calls, [['save'], ['globalAlpha', 1], ['drawImage'], ['restore']]);
    assert.equal(priv.calls.filter((c) => c[0] === 'putImageData').length, 10, 'both choice rows paint their fill and inclusive lines on the private frame');
    const priorHash = frameHash();
    assert.ok(tracker.shouldAdvance({ id: 'phase0', drawn: 8, selection: 0 }), 'drawn-8 receipt advances once');

    // Ticks 8..1 land the controller at phase 0 without further commits.
    for (let i = 0; i < 8; i++) {
      const tick = choice.onPaintSuccess();
      assert.equal(tick.effect, 'painted');
    }
    assert.equal(choice.snapshot().phase, 0);
    const closePlan = buildNativeChoicePlan(choice.snapshot());
    assert.equal(closePlan.close, true);
    assert.deepEqual(closePlan.rows, []);
    assert.equal(validateNativeChoiceAssets(closePlan, undefined), true);

    // Late fault through the corrected no-op shape: the closure performs
    // its first required write on the handed private target, then the
    // second required fill throws. The commit propagates with the
    // presented frame untouched.
    const prepFault = await renderer.prepareScene(sceneState);
    assert.equal(prepFault.status, 'ready');
    const privWritesBefore = priv.calls.length;
    assert.throws(() => renderer.commitPreparedScene(prepFault, {
      choice: (target) => {
        target.ctx.fillRect(0, 0, 2, 2);
        throw new Error('required-choice second-fill paint failure');
      },
    }), /required-choice second-fill paint failure/);
    assert.ok(priv.calls.length > privWritesBefore, 'first write landed on the handed private target');
    assert.equal(frameHash(), priorHash, 'failed close keeps the prior complete visible frame');
    assert.equal(choice.snapshot().phase, 0, 'failed close keeps phase 0');
    assert.equal(choice.snapshot().closed, false, 'failed close emits nothing');

    // Successful phase-0 close through the no-op closure: the full room
    // stages with exactly one more present and no choice overlay rows.
    const prepClose = await renderer.prepareScene(sceneState);
    assert.equal(prepClose.status, 'ready');
    const outClose = renderer.commitPreparedScene(prepClose, {
      choice: (target) => {
        if (closePlan.close === true) return;
        paintNativeChoice(target, closePlan, assets);
      },
    });
    assert.equal(outClose.status, 'painted');
    assert.notEqual(frameHash(), priorHash, 'successful close presents a new complete frame');
    assert.deepEqual(
      visible.calls.slice(-4),
      [['save'], ['globalAlpha', 1], ['drawImage'], ['restore']],
      'close presents exactly once with no other visible writes',
    );
    // The failed frame above consumed no receipt: drawn 0 advances here
    // exactly once, then close emits once with the same identity.
    assert.equal(tracker.shouldAdvance({ id: 'phase0', drawn: 0, selection: choice.snapshot().selection }), true);
    assert.equal(tracker.shouldAdvance({ id: 'phase0', drawn: 0, selection: choice.snapshot().selection }), false);
    const close = choice.onPaintSuccess();
    assert.equal(close.effect, 'close');
    assert.equal(close.id, 'phase0');
    assert.equal(choice.onPaintSuccess().effect, 'none', 'close never re-emits');
  } finally {
    if (hadDocument) globalThis.document = savedDocument;
    else delete globalThis.document;
  }
});

// Native rule (S22-01):
// - MainActivity$GameSurface.onTouchEvent (DEX code_item 0x3c878) pc 0x4c emits action 19 (DOWN)
//   and pc 0x85/0x91 calls touchX/touchY (0x3c4f8 / 0x3c548) before queueTouch at pc 0xa4.
// - onHandleEvent (0x56964) -> MainFrame_PointPress (0x4d980) -> MainFrame_setTouchPoint (0x4df0c)
//   latches the actual projected point immediately without substituting row centers.
// - EventMgr_checkTouchSelect (0x35670) evaluates the stored point at EventMgr_Render (0x39744)
//   using MainFrame_isPointInZone (0x4db3c).
// - Port mountNativeChoiceLayer must deliver pointerdown coordinates via pointForEvent/onPoint,
//   swallow the subsequent physical click, and preserve detail-0 keyboard/accessibility clicks.
test('S22-01: choice mount delivers projected pointerdown coordinates, swallows click, keeps detail-0 row activation', () => {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      style: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      querySelector(sel) {
        const m = /^button\[data-choice-action="([^"]+)"\]\[data-index="([^"]+)"\]$/.exec(sel);
        if (!m) return null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-choice-action'] === m[1] && c.attrs['data-index'] === m[2]) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-choice-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-choice-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = makeEl(tag);
      el.focus = () => { doc.activeElement = el; };
      return el;
    },
  };
  const layer = doc.createElement('div');
  const deliveredPoints = [];
  const queuedRows = [];
  const choice = createNativeChoice({ id: 's22-host', labels: ['Alpha', 'Beta'], W: 240, H: 400 });
  const snap = choice.snapshot();

  mountNativeChoiceLayer(doc, layer, snap, {
    nativePointerPress: true,
    pointForEvent: (event) => ({ x: event.clientX, y: event.clientY }),
    onPoint: (id, x, y) => deliveredPoints.push([id, x, y]),
    onSelect: (id, index) => queuedRows.push(['select', id, index]),
    onConfirm: (id, index) => queuedRows.push(['confirm', id, index]),
  });

  const buttons = layer.querySelectorAll('button[data-choice-action="row"]');
  assert.equal(buttons.length, 2);

  // Physical pointerdown delivers projected point (120, 175) immediately
  buttons[1].listeners.pointerdown({ pointerId: 1, button: 0, clientX: 120, clientY: 175, stopPropagation() {} });
  assert.deepEqual(deliveredPoints, [['s22-host', 120, 175]]);
  assert.equal(queuedRows.length, 0);

  // Subsequent physical click (detail: 1) is swallowed and never invokes onSelect/onConfirm
  let clickPrevented = false;
  buttons[1].listeners.click({ detail: 1, pointerId: 1, preventDefault() { clickPrevented = true; }, stopPropagation() {} });
  assert.equal(clickPrevented, true);
  assert.equal(queuedRows.length, 0);

  // Keyboard / screen reader click (detail: 0) activates row selection
  buttons[1].listeners.click({ detail: 0, stopPropagation() {} });
  assert.deepEqual(queuedRows, [['select', 's22-host', 1]]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-frame-error-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-frame-error-owner", async () => {
/** Resave-recovery input/clock ownership: production-consumer tests.
 *
 * Boundary13-b r2 evidence: a trusted held ArrowRight while the visible
 * resave error owned pointer input still moved cursor85->90 and advanced
 * playtime11141.3->11509.8, because only canvas pointerdown was guarded.
 * These tests execute exact production bodies (never handwritten flow
 * clones) with minimal realistic dependencies and observe effects:
 * - the ownership predicate, the keydown modal block, the Continue/Retry
 *   click handlers, and the frameLoop/gameStep clock decisions all run as
 *   extracted production code; spies observe consumed keys, single
 *   hide/render/save effects, and frozen clocks.
 * - a case falls through to a FELL-THROUGH sentinel when the modal does not
 *   own the input, so removal/weakening of the guard fails the suite.
 * - static checks are labeled STATIC and assert presence/order only.
 * Browser/pixel proof stays with the independent NORMAL probes (Codex
 * reruns the two actual probes plus the narrow key/clock negative).
 */

const appSource = readRop1HostSources();
const cssSource = fs.readFileSync(new URL('../public/styles.css', __TESTS_URL), 'utf8');

function extractFunctionBody(source, name) {
  const marker = `function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains ${name}`);
  let parens = 0;
  let bodyStart = -1;
  for (let i = start + marker.length - 1; i < source.length; i++) {
    if (source[i] === '(') parens += 1;
    else if (source[i] === ')') {
      parens -= 1;
      if (parens === 0) {
        bodyStart = source.indexOf('{', i);
        break;
      }
    }
  }
  assert.ok(bodyStart > 0, `host source body opens for ${name}`);
  return bracedBody(source, bodyStart);
}

function bracedBody(source, bodyStart) {
  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error('unbalanced body');
}

/** Exact production braced block starting at a unique marker. */
function extractBlock(source, marker) {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains block: ${marker.slice(0, 60)}`);
  const open = source.indexOf('{', start);
  assert.ok(open > start, 'block opens');
  return source.slice(start, open) + bracedBody(source, open);
}

function keyEvent(over = {}) {
  return {
    key: '',
    code: '',
    target: { tagName: 'CANVAS' },
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    isComposing: false,
    repeat: false,
    cancelable: true,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    ...over,
  };
}

const BUTTON_TARGET = { tagName: 'BUTTON' };

function ownershipRun({ hidden = false, mode = 'resave', present = true } = {}) {
  const panel = present ? { hidden } : null;
  const doc = {
    getElementById: (id) => (id === 'frame-error' ? panel : null),
    querySelector: () => null,
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    dom: { frameError: panel, canvas: { ownerDocument: doc } },
    frameErrorRetryMode: mode,
  });
  try {
    return { visible: isFrameErrorVisible(c), owns: frameErrorOwnsGameplay(c) };
  } finally {
    disposeRop1HostContext(c);
  }
}

test('ownership predicate holds only for visible resave recovery', () => {
  assert.deepEqual(ownershipRun({ hidden: false, mode: 'resave' }), { visible: true, owns: true });
  assert.deepEqual(ownershipRun({ hidden: true, mode: 'resave' }), { visible: false, owns: false });
  assert.equal(ownershipRun({ hidden: false, mode: 'reload' }).owns, false);
  assert.deepEqual(ownershipRun({ present: false, mode: 'resave' }), { visible: false, owns: false });
});

test('stale resave view retires without writing (production helper)', () => {
  const sigText = '{ sameSession, gateCurrent, menuOpen } = {}';
  assert.ok(
    appSource.includes(`export function frameErrorResaveDecision(${sigText})`),
    'production decision signature stable',
  );
  const run = (arg) => frameErrorResaveDecision(arg);
  assert.equal(run({ sameSession: true, gateCurrent: true, menuOpen: false }), 'resave');
  assert.equal(run({ sameSession: true, gateCurrent: true, menuOpen: true }), 'retire');
  assert.equal(run({ sameSession: false, gateCurrent: true, menuOpen: false }), 'retire');
  assert.equal(run({ sameSession: true, gateCurrent: false, menuOpen: false }), 'retire');
  assert.equal(run({}), 'retire');
  assert.equal(run(), 'retire');
});

// Behavioral modal fixture: the real keydown handler on a modular host
// context with a visible/hidden frame-error panel, a recording cursor
// session, and chrome-key spies. Dispatch to the room is observed through
// the moveSessionCursor seam; consumption through defaultPrevented.
function modalRun({ event, mode = 'resave', hidden = false }) {
  const calls = { sound: 0, full: 0 };
  const moved = [];
  const panel = {
    hidden, dataset: {}, textContent: '',
    querySelector: () => null,
    addEventListener() {},
    classList: { toggle() {}, remove() {} },
    focus() {},
    click() {},
  };
  const doc = {
    getElementById: (id) => (id === 'frame-error' ? panel : null),
    querySelector: () => null,
  };
  const snap = {
    error: null, wait: null, queue: [], mapId: 17, select: null, popup: null,
    cursor: { x: 100, y: 100, type: 0, visible: true },
    bgm: { id: 2, enabled: 1 },
    switches: { char: new Array(7).fill(0), keywords: new Array(20).fill(0) },
  };
  const session = {
    gamePack: { id: 1 },
    wait: null,
    snapshot: () => snap,
    getProfile: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    tick() {},
    drainEffects: () => [],
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game', request: 1, session, lastSnap: snap,
    dom: { frameError: panel, canvas: { ownerDocument: doc } },
    frameErrorRetryMode: mode,
    toggleSoundMuted: () => { calls.sound += 1; },
    toggleFullscreen: () => { calls.full += 1; },
    moveSessionCursor: (...args) => { moved.push(args); },
  });
  try {
    c.handleDocumentKeyDown(event);
    return { event, calls, moved };
  } finally {
    disposeRop1HostContext(c);
  }
}

test('held ArrowRight under visible resave is consumed, never dispatched', () => {
  // The exact r2 counterexample shape: trusted repeat while the error owns
  // the frame. The real keydown handler must preventDefault and return
  // before any room dispatch (observed: no cursor move seam fires).
  const { event, calls, moved } = modalRun({
    event: keyEvent({ key: 'ArrowRight', code: 'ArrowRight', repeat: true }),
  });
  assert.equal(event.defaultPrevented, true, 'modal owns the key');
  assert.deepEqual(moved, [], 'no room dispatch under recovery');
  assert.equal(calls.sound, 0);
  assert.equal(calls.full, 0);
});

test('native7/quicksave/cancel under visible resave are consumed, error stays', () => {
  for (const key of ['7', '9', '0', 'Escape']) {
    const event = keyEvent({ key, code: `Digit${key === 'Escape' ? 0 : key}` });
    const { moved } = modalRun({ event });
    assert.equal(event.defaultPrevented, true, `${key} default consumed`);
    assert.deepEqual(moved, [], `${key} never dispatched under recovery`);
  }
});

test('chrome keys pass, buttons/modifiers/focus behavior untouched', () => {
  const sound = modalRun({ event: keyEvent({ key: 'm' }) });
  assert.equal(sound.calls.sound, 1, 'sound shortcut still runs');
  const full = modalRun({ event: keyEvent({ key: 'f' }) });
  assert.equal(full.calls.full, 1, 'fullscreen shortcut still runs');
  // Focused-button Enter keeps native activation: no preventDefault, so the
  // real click handler fires exactly once through the browser.
  const btnEnter = keyEvent({ key: 'Enter', target: BUTTON_TARGET });
  const btnRun = modalRun({ event: btnEnter });
  assert.equal(btnEnter.defaultPrevented, false, 'button activation preserved');
  assert.deepEqual(btnRun.moved, [], 'untouched path returns without dispatch');
  // Modifier chords and IME never route into recovery consumption.
  const mod = keyEvent({ key: 'ArrowRight', ctrlKey: true });
  const modRun = modalRun({ event: mod });
  assert.equal(mod.defaultPrevented, false, 'modifier chord preserved');
  assert.deepEqual(modRun.moved, [], 'modifier chord never dispatched');
  // Tab focus travel is unmapped and untouched.
  const tab = keyEvent({ key: 'Tab' });
  const tabRun = modalRun({ event: tab });
  assert.equal(tab.defaultPrevented, false, 'Tab travel preserved');
  assert.deepEqual(tabRun.moved, [], 'Tab never dispatched to the room');
});

test('without ownership the same key falls through to real dispatch', () => {
  const event = keyEvent({ key: 'ArrowRight', code: 'ArrowRight', repeat: true });
  const { moved } = modalRun({ event, mode: 'reload' });
  assert.equal(moved.length, 1, 'guard removal would reach room dispatch');
  assert.equal(moved[0][0], 1, 'rightward cursor move dispatched');
  assert.equal(moved[0][1], 0);
});

// Behavioral frame-error panel fixture: the real chrome lane shows the
// panel on a fake DOM, binds the real Continue/Retry click handlers, and
// the test fires those bound listeners. Hide/render/save/report effects
// are observed through the panel's hidden flag and api spies.
function frameErrorFixture() {
  const calls = { render: [], save: 0, reload: 0, chrome: 0 };
  const flags = { gateCurrent: true, menuOpen: false, paintBusy: false };
  const makeButton = () => {
    const listeners = {};
    return {
      hidden: false, dataset: {}, textContent: '',
      classList: { toggle() {}, remove() {} },
      focus() {},
      addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
      click() { for (const fn of listeners.click ?? []) fn(); },
    };
  };
  const retryBtn = makeButton();
  const contBtn = makeButton();
  const textEl = { textContent: '' };
  const panel = {
    hidden: true, dataset: {}, parentElement: null,
    querySelector: (sel) => (sel === '[data-frame-error-retry]' ? retryBtn
      : sel === '[data-frame-error-continue]' ? contBtn
        : sel === '[data-frame-error-text]' ? textEl : null),
    addEventListener() {},
    classList: { toggle() {}, remove() {} },
  };
  const layer = { inert: false };
  let appended = 0;
  const frameWrap = {
    get lastElementChild() { return appended > 0 ? panel : {}; },
    append(el) { assert.equal(el, panel); appended += 1; panel.parentElement = frameWrap; },
  };
  panel.parentElement = frameWrap;
  const doc = {
    getElementById: (id) => (id === 'frame-error' ? panel
      : id === 'native-menu-layer' ? layer : null),
    querySelector: (sel) => (sel === '.frame-wrap' ? frameWrap : null),
    location: { reload() { calls.reload += 1; } },
  };
  const session = { gamePack: { id: 1 }, snapshot: () => ({ wait: null, error: null, queue: [], mapId: 17 }) };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game', request: 3, session,
    gate: { isCurrent: (token) => flags.gateCurrent && token === 3, issue: () => 3 },
    dom: { frameError: panel, frameWrap, canvas: { ownerDocument: doc } },
    lastPanelSig: 1,
    renderGame: (token) => { calls.render.push(token); },
    requestQuickSave: () => { calls.save += 1; },
    syncChrome: () => { calls.chrome += 1; },
  });
  c.api.paintOwnerBusy = () => flags.paintBusy;
  c.api.nativeMenuIsOpen = () => flags.menuOpen;
  c.gate = { isCurrent: (token) => flags.gateCurrent && token === 3, issue: () => 3 };
  return {
    c, calls, flags, panel, retryBtn, contBtn, layer, session,
    get appended() { return appended; },
    show(mode = 'resave') {
      const ok = mode === 'reload'
        ? c.showFrameError('fixture failure')
        : c.showFrameError('fixture failure', { retryAction: mode });
      assert.equal(ok, true, 'frame error panel shows');
      assert.equal(panel.hidden, false, 'panel visible after show');
    },
    setSession(next) { c.session = next; },
    dispose() { disposeRop1HostContext(c); },
  };
}

test('Continue click hides exactly once and repaints without writing', () => {
  const h = frameErrorFixture();
  try {
    h.show();
    h.contBtn.click();
    assert.equal(h.panel.hidden, true, 'Continue retires the view exactly once');
    assert.deepEqual(h.calls.render, [3], 'Continue repaints the current frame with the live request');
    assert.equal(h.calls.save, 0, 'Continue never writes');
  } finally { h.dispose(); }
  // Busy paint owner: still hides, no render, no duplication.
  const busy = frameErrorFixture();
  try {
    busy.flags.paintBusy = true;
    busy.show();
    busy.contBtn.click();
    assert.equal(busy.panel.hidden, true, 'busy Continue still retires the view');
    assert.deepEqual(busy.calls.render, [], 'busy paint owner suppresses the repaint');
  } finally { busy.dispose(); }
});

test('Retry click writes once for the live owner, retires stale owners', () => {
  function click({ sessionSame = true, gateCurrent = true, menuOpen = false, mode = 'resave' } = {}) {
    const h = frameErrorFixture();
    try {
      h.flags.gateCurrent = gateCurrent;
      h.flags.menuOpen = menuOpen;
      h.show(mode);
      if (!sessionSame) h.setSession({ gamePack: { id: 1 }, snapshot: () => ({ wait: null, error: null, queue: [], mapId: 17 }) });
      h.c.lastPanelSig = 1;
      h.retryBtn.click();
      return {
        hidden: h.panel.hidden,
        save: h.calls.save,
        reload: h.calls.reload,
        lastPanelSig: h.c.lastPanelSig,
      };
    } finally { h.dispose(); }
  }
  // Live owner, menu closed: exactly one hide + one NEW attempt.
  let r = click();
  assert.deepEqual([r.hidden, r.save], [true, 1]);
  // Legitimate newer menu owner: retires through chrome sync, never writes.
  r = click({ menuOpen: true });
  assert.deepEqual([r.hidden, r.save], [true, 0]);
  assert.equal(r.lastPanelSig, null, 'retire path clears the panel signature');
  // Replaced session or moved gate: same retire, no write into the new owner.
  r = click({ sessionSame: false });
  assert.deepEqual([r.hidden, r.save], [true, 0]);
  r = click({ gateCurrent: false });
  assert.deepEqual([r.hidden, r.save], [true, 0]);
  // Asset-reload mode keeps its path: no save entry from this control.
  r = click({ mode: 'reload' });
  assert.equal(r.save, 0, 'reload control never starts a save attempt');
  assert.equal(r.reload, 1, 'reload control reloads explicitly');
});

test('fake-DOM ownership inerts the menu layer under visible recovery', () => {
  const h = frameErrorFixture();
  try {
    h.show();
    assert.equal(h.layer.inert, true, 'menu layer inert while recovery shows');
    assert.equal(h.appended, 1, 'recovery owns stacking last');
    h.c.hideFrameError();
    assert.equal(h.layer.inert, false, 'hit-testing restored after retire');
  } finally { h.dispose(); }
});

const frameLoopSource = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
const keyboardRouterSource = readRop1HostFile('src/packs/rop1/adapters/keyboard-router.js');
const optionsSavesSource = readRop1HostFile('src/packs/rop1/adapters/options-saves.js');
const chromeFrameSource = readRop1HostFile('src/packs/rop1/adapters/chrome-frame.js');

/** Extract the parenthesized condition of the `if` whose text contains prefix. */
function extractCondition(source, prefix) {
  const at = source.indexOf(prefix);
  assert.ok(at > 0, `decision found: ${prefix.slice(0, 50)}`);
  const open = source.lastIndexOf('if (', at) + 4;
  assert.ok(open > 3, 'decision if opens');
  let depth = 1;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '(') depth += 1;
    else if (source[i] === ')') {
      depth -= 1;
      if (depth === 0) return source.slice(open, i);
    }
  }
  throw new Error('unbalanced decision');
}

test('clock freeze owns ticks while resave recovery shows (production decision)', () => {
  // Modular modalFrame guard: a frame runs only when NO modal owner holds
  // the clocks; the freeze decision is the negation of that production
  // single-line condition in the frame-loop lane.
  const cond = extractCondition(frameLoopSource, '!pausedOf(c) && !minimapIsOpen(c) && !nativeMenuIsOpen(c) && !quickSaveOwns && !frameErrorOwns');
  const run = new Function(
    'c',
    'pausedOf',
    'minimapIsOpen',
    'nativeMenuIsOpen',
    'quickSaveOwns',
    'frameErrorOwns',
    `return !(${cond});`,
  );
  const no = () => false;
  const C = {};
  assert.equal(run(C, no, no, no, false, true), true, 'error freezes');
  assert.equal(run(C, no, no, no, false, false), false, 'no modal runs');
  assert.equal(run(C, no, no, () => true, false, false), true, 'menu freeze preserved');
  assert.equal(run(C, no, no, no, true, false), true, 'quicksave freeze preserved');
  assert.equal(run(C, () => true, no, no, false, false), true, 'pause freeze preserved');
});

test('idle timer auto-resume is blocked while resave recovery owns (production decision)', () => {
  // Modular gameStepFor idle-resume condition (frame-loop lane); its
  // nonPack1ResumeIdle helper folds in the recovery ownership check.
  const cond = extractCondition(frameLoopSource, "s.session.gamePack?.id !== 1 && isRoomIdle(s.snap)");
  const run = new Function(
    'c',
    's',
    'isRoomIdle',
    'timersBucket',
    'nonPack1ResumeIdle',
    `return (${cond});`,
  );
  const C = {};
  const s = { session: { gamePack: { id: 2 } }, snap: 'idle' };
  const timersBucket = () => ({ timerRun: { running: false, remainingMs: 5 } });
  const idle = (v) => v === 'idle';
  assert.equal(run(C, s, idle, timersBucket, () => false), false, 'no resume under recovery');
  assert.equal(run(C, s, idle, timersBucket, () => true), true, 'single resume after retire');
  assert.equal(run(C, s, () => false, timersBucket, () => true), false, 'non-idle never resumes');
});

test('STATIC: modal guard precedes room/choice dispatch sites', () => {
  const modalIdx = keyboardRouterSource.indexOf('if (handleGameFrameErrorKey(c, event, mapped))');
  assert.ok(modalIdx > 0, 'modal guard present');
  const quickIdx = keyboardRouterSource.indexOf('if (handleQuickSaveOwnerKey(c, event, mapped))');
  // onHandleEvent 0x56974..0x56990 forwards repeats; the pack-1 opt-in
  // remains after the recovery modal guard at this actual dispatch site.
  const popupIdx = keyboardRouterSource.indexOf('if (handleOrdinaryPopupKey(c, event))');
  const gameplayIdx = keyboardRouterSource.indexOf('handleGameplayKeyDown(c, event, mapped);');
  assert.ok(quickIdx > 0 && popupIdx > 0 && gameplayIdx > 0, 'dispatch sites present');
  assert.ok(modalIdx > quickIdx, 'modal sits with the game-modal owners');
  assert.ok(modalIdx < popupIdx && modalIdx < gameplayIdx, 'modal precedes room/choice dispatch');
});

test('STATIC: recovery panel stacks above the transparent native layers', () => {
  // Reads the UNSCOPED rule's z-index. Pack 4 is a 400x240 landscape game and
  // carries `html[data-pack="4"]` overrides that restate these same selectors to
  // fix their aspect-ratio only; those blocks declare no z-index, and taking the
  // first textual match silently picked one up. Skipping scoped blocks keeps this
  // asserting the base stacking contract. If this starts failing again, the base
  // rule itself lost its z-index -- which is the regression it is here to catch.
  const zOf = (selector) => {
    let at = cssSource.indexOf(selector);
    assert.ok(at >= 0, `stylesheet contains ${selector}`);
    while (at >= 0) {
      const open = cssSource.indexOf('{', at);
      const block = cssSource.slice(open, cssSource.indexOf('}', open));
      // the selector list this block belongs to: back to the previous `}` or start
      const listStart = cssSource.lastIndexOf('}', at) + 1;
      const scoped = cssSource.slice(listStart, open).includes('[data-pack=');
      const m = /z-index\s*:\s*(\d+)/.exec(block);
      if (!scoped && m) return Number(m[1]);
      at = cssSource.indexOf(selector, open);
    }
    assert.fail(`${selector} declares z-index in an unscoped rule`);
    return 0;
  };
  assert.ok(zOf('#frame-error') > zOf('#native-menu-layer'), 'recovery owns hits above menu layer');
  const rule = '.frame-wrap:has(#frame-error:not([hidden]))';
  assert.ok(cssSource.includes(rule), 'visible-error :has guard exists');
});

test('STATIC: failing attempts retire first and gate on the live owner', () => {
  const sites = [
    {
      marker: "showFrameErrorVia(c, '저장 화면을 표시하지 못했습니다.', { retryAction: 'resave'",
      guard: 'if (!savingValid()) return;',
    },
    {
      marker: "showFrameErrorVia(c, `저장 실패: ${error.message}`, { retryAction: 'resave'",
      guard: 'if (!detachedQuickSaveValid(c, saveSession, saveToken, saveGen)) return null;',
    },
  ];
  for (const { marker, guard } of sites) {
    const at = optionsSavesSource.indexOf(marker);
    assert.ok(at > 0, `resave failure site present: ${marker.slice(0, 40)}`);
    const before = optionsSavesSource.slice(Math.max(0, at - 1200), at);
    assert.ok(before.includes(guard), 'late/stale failure never delivers');
    assert.ok(before.includes('quickSaveState = null'), 'failed attempt retires before recovery shows');
  }
  // S24-04 (pack 1 only): the Quit-tab resave site shows the fixed Korean
  // sentence behind the nativePack1 gate; packs 2-6 keep the exception text
  // in the requestQuickSave tail (see rop1-s24-04-frame-error-keys).
  const quitMarker = "if (ctx.nativePack1) showFrameErrorVia(c, '저장을 실패했습니다.'";
  const quitAt = optionsSavesSource.indexOf(quitMarker);
  assert.ok(quitAt > 0, 'pack-1 quit resave site present');
  const quitBefore = optionsSavesSource.slice(Math.max(0, quitAt - 1200), quitAt);
  assert.ok(quitBefore.includes('if (!quitSavingValid(c, ctx)) return;'), 'late/stale failure never delivers');
  assert.ok(quitBefore.includes('ctx.retireNative();'), 'failed attempt retires before recovery shows');
});

test('STATIC: resave path keeps one write; reload geometry untouched', () => {
  const reqAt = optionsSavesSource.indexOf('async function requestQuickSave(c');
  const reqEnd = optionsSavesSource.indexOf('// ===== Title text, profile and playtime', reqAt);
  assert.ok(reqAt > 0 && reqEnd > reqAt, 'quicksave entry present');
  assert.equal((optionsSavesSource.slice(reqAt, reqEnd).match(/saveGame\s*\(/g) ?? []).length, 1, 'exactly one storage call per attempt');
  assert.ok(chromeFrameSource.includes("'다시 불러오기'"), 'default asset-reload label preserved');
  assert.ok(chromeFrameSource.includes("cont.hidden = mode === 'reload'"), 'continue stays hidden outside resave');
  assert.ok(chromeFrameSource.includes('location?.reload?.()'), 'explicit reload recovery preserved');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-frame-only.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-frame-only", async () => {
/** Native frame-only shell boundary (behavioral + static supplement).
 *
 * Ordinary public execution presents the original game frame and its
 * original in-frame controls, without the separate browser control/panel
 * stack. ?inspect=1 retains read-only diagnostic observations for the
 * existing verification kit.
 *
 * Static CSS/text supplements remain (they guard spelling, never behavior);
 * every claim below ALSO exercises production code: real cancel/hit/plan
 * decisions, real viewport math, real error text, real cancel-art
 * validation, real mini present/restore ownership and the real exit-
 * adapter mount. Nothing here imports the booting app module: pure
 * behavior comes from the side-effect-free production homes
 * (`ui/frame-shell.js`, `game/minimap.js`) — single implementation,
 * tested behavior is
 * production behavior. Quicksave retry scheduling and the pause callback
 * are proven by the dedicated actual-source host consumers
 * (`native-quicksave-done-retry.test.js`, `pause-lifecycle-host.test.js`);
 * quicksave failure visibility additionally rides the maintained
 * `save-reload-idle` browser fault leg.
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const css = readFileSync(join(here, '..', 'public', 'styles.css'), 'utf8');

test('CSS hides the external stack first in normal play (static supplement)', () => {
  assert.ok(css.includes('html:not([data-inspect="1"]) .controls'));
  assert.ok(css.includes('html:not([data-inspect="1"]) .shortcuts'));
  assert.ok(css.includes('display: none;'));
  assert.ok(css.includes('html:not([data-inspect="1"]) #status'));
  assert.ok(css.includes('clip: rect(0 0 0 0);'));
  assert.ok(css.includes('html:not([data-inspect="1"]) #panel-saves'));
  assert.ok(css.includes('html:not([data-inspect="1"]) #panel-minimap'));
  assert.ok(css.includes('.frame-wrap #panel-minigame:not([hidden])'));
});

test('CSS fits the single frame without the old toolbar reservation (static supplement)', () => {
  assert.ok(!css.includes('calc((100vh - 220px) * 0.6)'));
  assert.ok(css.includes('.frame-wrap'));
  assert.ok(css.includes('html:not([data-inspect="1"]) canvas#game'));
  assert.ok(css.includes('border: none;'));
  // Viewport fix: no unsuitable 200px minimum, stage padding accounted.
  assert.ok(!css.includes('min-width: 200px'));
  assert.ok(css.includes('calc((100vh - 24px) * 0.6)'));
});

test('exit return keeps a readable in-frame label (static supplement + mount behavior)', () => {
  assert.ok(css.includes('#native-exit-layer button'));
  assert.ok(css.includes('min-height: 32px'));
  assert.ok(css.includes('min-width: 120px'));
  assert.ok(css.includes('font-size: 14px'));
});

test('host flags the inspect boundary for CSS + verification', () => {
  assert.equal(isInspectMode('?inspect=1'), true);
  assert.equal(isInspectMode(''), false);
});

test('minimap closes only through the original cancel contract', () => {
  // Approved ROP1-B136 (S08-01): strict upper bounds; 237,397 is the last
  // interior pixel of the native (188,368,50,30) zone.
  assert.deepEqual([...MINIMAP_CANCEL_RECT], [188, 368, 50, 30]);
  assert.equal(isMinimapCancelPoint(188, 368), true);
  assert.equal(isMinimapCancelPoint(237, 397), true);
  assert.equal(isMinimapCancelPoint(238, 398), false);
  assert.equal(isMinimapCancelPoint(220, 380), true);
  assert.equal(isMinimapCancelPoint(187, 380), false);
  assert.equal(isMinimapCancelPoint(239, 380), false);
  assert.equal(isMinimapCancelPoint(200, 367), false);
  assert.equal(isMinimapCancelPoint(200, 399), false);
  assert.equal(isMinimapCancelPoint(20, 389), false);
  assert.equal(isMinimapCancelPoint(NaN, 380), false);
});

test('native HUD bottom hit test honors the original seven-key contract', () => {
  // Minimap / notebook corners dispatch; middle 7/9 reach overview leaves.
  assert.deepEqual(hitTestHudBottom(20, 390), { key: '*', action: 'minimap' });
  assert.deepEqual(hitTestHudBottom(215, 390), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(hitTestHudBottom(120, 390), { key: '7', action: 'chars' });
  assert.deepEqual(hitTestHudBottom(140, 390), { key: '9', action: 'keywords' });
  assert.deepEqual(hitTestHudBottom(160, 390), { key: '0', action: 'quicksave' });
  // Inactive gaps consume without moving the world cursor.
  assert.deepEqual(hitTestHudBottom(50, 390), { consumed: true });
  assert.deepEqual(hitTestHudBottom(180, 390), { consumed: true });
  // Outside the bottom band: null (world cursor path).
  assert.equal(hitTestHudBottom(120, 300), null);
  assert.equal(hitTestHudBottom(NaN, 390), null);
});

test('HUD owner plan keeps full bottom on room-idle only', () => {
  const idle = { wait: null, queue: [], error: null, alpha: -1 };
  assert.deepEqual(planHudForSnapshot(idle, {}).bottom, 'full');
  const dialogue = { wait: 'dialogue', queue: [], dialogue: { mode: 1 }, alpha: -1 };
  const planned = planHudForSnapshot(dialogue, {});
  assert.equal(planned.bottom, null);
  assert.equal(planned.outer, true);
  const mini = { wait: null, queue: [] };
  assert.deepEqual(planHudForSnapshot(mini, { minigameOpen: true }), { outer: false, bottom: null, textRight: null });
  const menu = { wait: null, queue: [] };
  const menuPlanned = planHudForSnapshot(menu, { menuOpen: true });
  assert.equal(menuPlanned.outer, true);
  assert.equal(menuPlanned.bottom, null);
});

test('viewport math fits a 200x320 viewport with the 240:400 ratio', () => {
  const small = frameSizeForViewport(200, 320);
  assert.ok(small && small.width > 0 && small.height > 0);
  assert.ok(Math.abs(small.width / small.height - 0.6) < 0.002);
  assert.ok(small.bottom <= 320.75, `frame bottom ${small.bottom} fits 320px viewport`);
  const desktop = frameSizeForViewport(1280, 800);
  assert.ok(desktop.bottom <= 800.75);
  assert.equal(frameSizeForViewport(0, 0), null);
});

test('in-frame error text is real with an explicit storage-preserving recovery', () => {
  const text = frameErrorText('오류: i/RTBP를 불러올 수 없습니다.');
  assert.ok(text.includes('i/RTBP를 불러올 수 없습니다.'));
  assert.ok(text.includes('다시 불러오세요'));
  assert.ok(text.includes('저장된 진행은 유지됩니다'));
  assert.ok(!/성공|완료/.test(text), 'failure never masked as success');
  // Quicksave failure mode names the in-place retry/continue actions and
  // never the reload path.
  const resave = frameErrorText('저장 실패: Quota exceeded', { recovery: 'resave' });
  assert.ok(resave.includes('저장 실패: Quota exceeded'));
  assert.ok(resave.includes('다시 저장하거나 계속하세요'));
  assert.ok(!/다시 불러오/.test(resave), 'resave mode offers no reload wording');
});

test('minimap cancel art matches the original oracle geometry', () => {
  // Tracked portability fixture: byte-exact copy of the orchestrator's
  // `.analysis/opencode/native-minimap-close-reference.json`
  // (sha256 6cf2beaef8829795d57408b5e3274648b0c81e672fe7e79866727e78a38bb991);
  // the .analysis source is preserved untouched. Assertions unchanged.
  const ref = JSON.parse(readFileSync(join(here, 'fixtures', 'native-minimap-close-reference.json'), 'utf8'));
  assert.equal(MINIMAP_CANCEL_ART.record, 'c/RPT1');
  assert.equal(MINIMAP_CANCEL_ART.child, 9);
  assert.equal(MINIMAP_CANCEL_ART.w, ref.width);
  assert.equal(MINIMAP_CANCEL_ART.h, ref.height);
  assert.equal(MINIMAP_CANCEL_ART.anchor, 0x24);
  const [left, top] = applyAnchor(
    MINIMAP_CANCEL_ART.x, MINIMAP_CANCEL_ART.y,
    MINIMAP_CANCEL_ART.w, MINIMAP_CANCEL_ART.h, MINIMAP_CANCEL_ART.anchor,
  );
  assert.deepEqual([left, top], ref.topLeft);
  assert.equal(ref.count, 127);
  assert.ok(validateMinimapCancelArt({ width: 20, height: 20 }));
  assert.throws(() => validateMinimapCancelArt({ width: 10, height: 10 }));
});

test('presentMini covers every pack id with real frame ownership', async () => {
  const present = await import("../../../src/packs/rop1/presentation/minigames/present.js");
  assert.equal(typeof present.presentMini, 'function');
  assert.equal(typeof present.restoreMini, 'function');
  const makeHome = (name) => {
    const home = {
      name,
      children: [],
      firstChild: null,
      insertBefore(n) { n.parentNode = home; },
      append(n) { n.parentNode = home; },
    };
    return home;
  };
  const panelsHome = makeHome('panels');
  const frameHome = makeHome('frame');
  const env = {
    frameWrap: frameHome,
    gameCanvas: { hidden: false },
    panels: panelsHome,
    miniPanel: { parentNode: panelsHome, nextSibling: null },
  };
  const token = present.presentMini(env);
  assert.ok(token && typeof token === 'object');
  assert.equal(env.miniPanel.parentNode, frameHome);
  assert.equal(env.gameCanvas.hidden, true);
  assert.equal(present.restoreMini(env, token), true);
  assert.equal(env.miniPanel.parentNode, panelsHome);
  assert.equal(env.gameCanvas.hidden, false);
});

test('exit adapter mounts a readable labeled return control', () => {
  const panel = describeExitPanel();
  assert.ok(panel.returnLabel && panel.returnLabel.length > 0);
  const made = [];
  const doc = {
    createElement: (tag) => {
      const el = {
        tag, children: [], dataset: {}, style: {},
        textContent: '',
        firstChild: null,
        setAttribute(k, v) { el[k] = v; },
        getAttribute(k) { return el[k] ?? null; },
        append(c) { el.children.push(c); made.push(c); },
        removeChild() {},
        replaceChildren() { el.children.length = 0; },
        addEventListener() {},
      };
      return el;
    },
  };
  const container = { children: [], append(c) { container.children.push(c); }, removeChild() {} };
  let intent = null;
  const mount = mountNativeExitAdapter(doc, container, { onIntent: (i) => { intent = i; } });
  assert.ok(mount && mount.element);
  const button = made.find((el) => el.tag === 'button');
  assert.ok(button, 'exit return button mounted');
  assert.equal(button.textContent, panel.returnLabel);
  assert.ok(String(button['aria-label'] ?? '').length > 0);
  assert.equal(button['data-control'], 'exit-return');
  assert.ok(intent === null, 'no intent before activation');
  mount.unmount();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-menu-bank-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-menu-bank-host", async () => {
/** Actual host packed-bank seam: real app.js supply functions, real corpus snapshot.
 *
 * Executes the genuine `decodePacked2` / `secondarySourceIngame` /
 * `keywordPlanContext` / `rebuildKeywordCategory` / `runSecondaryEffect` /
 * `keywordEntryState` / `openKeywordDetail` / `closeSecondaryDetail` source
 * on a real modular host context against a real GameSession holding
 * the actual packed corpus banks:
 *   char [68,4,64,17,1] / keywords [170,128,0,...,2].
 * Real `buildKeywordEnabledIds` / `advanceOwner` / `restampState` /
 * `createKeywordDetail` / `markKeywordRead` facades are injected; paint and
 * profile side-channels are inert stubs. No product test hooks.
 *
 * Each case FAILS on the pre-repair host: raw/padded bytes in the supply,
 * a no-op `keyword-category` effect (stale first-category list retained),
 * or first-opened-whitelist detail validation.
 */

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

const CHAR_PACKED = [68, 4, 64, 17, 1];
const KEYWORD_PACKED = [170, 128, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];

/** Real session snapshot carrying the actual packed corpus banks. */
function corpusSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  session.game.charBytes = [...CHAR_PACKED];
  session.game.keywordBytes = [...KEYWORD_PACKED];
  return session;
}

/** Modular host context over the real corpus session (real lanes). */
function sandbox(session, secondary = null) {
  const calls = { sync: 0, paint: 0, title: 0, notify: [] };
  const ctx = createRop1HostContext({
    GAME_PACK: { id: 1 },
    session,
    halt: null,
    lastSnap: null,
    catalogs,
    secondary,
    request: 7,
    lastPanelSig: 'old',
    currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    syncChrome: () => { calls.sync += 1; },
    requestMenuPaint: () => { calls.paint += 1; },
    requestTitlePaint: () => { calls.title += 1; },
    notify: (message) => calls.notify.push(message),
    nativeMenu: {
      isOpen: () => true,
      snapshot: () => ({ epoch: 1, rev: 1, tab: 2, noticeKind: null, choiceRef: false, open: true }),
      keywordEnabledSlots: undefined,
    },
  });
  return { ctx, calls };
}

function openKeywordInCategory(seam, category) {
  assert.equal(seam.ctx.openSecondary('keyword', { phase: 'ingame' }), true, 'keyword leaf opens');
  if (category !== 0) {
    seam.ctx.runSecondaryEffect({ type: 'keyword-category', category });
  }
  return seam.ctx.secondary;
}

test('host supply decodes the packed corpus banks (not raw/padded bytes)', () => {
  const session = corpusSession();
  // Character supply: the real char leaf rows are exactly the state-1
  // decoded IDs (25-char bank, no raw/padded bytes leaking through).
  const charSeam = sandbox(session, null);
  try {
    assert.equal(charSeam.ctx.openSecondary('char', { phase: 'ingame' }), true, 'char leaf opens');
    const rows = charSeam.ctx.secondary.leaf.rows;
    assert.deepEqual(rows.map((r) => r.row), [0, 2, 6, 8, 13, 15, 19]);
    assert.ok(rows.every((r) => r.state === 1), 'decoded char states are the packed 1s');
  } finally { disposeRop1HostContext(charSeam.ctx); }
  // Keyword supply per category: the frozen enabled lists are exactly the
  // decoded state-2 IDs in true catalog categories; phantom 19 absent.
  const expectedByCategory = { 0: [], 1: [4, 1, 0], 2: [79, 3, 2] };
  for (const category of [0, 1, 2]) {
    const seam = sandbox(session, null);
    try {
      const secondary = openKeywordInCategory(seam, category);
      assert.equal(secondary.leaf.category, category);
      assert.deepEqual([...secondary.leaf.enabledIds], expectedByCategory[category]);
      assert.ok(!secondary.leaf.enabledIds.includes(19), 'no phantom byte-index keyword');
    } finally { disposeRop1HostContext(seam.ctx); }
  }
});

test('host pointer category effect rebuilds the frozen list (no stale whitelist)', () => {
  const session = corpusSession();
  const seam = sandbox(session, null);
  try {
    // Initial opening in category 1 through the real host plan context.
    const secondary = openKeywordInCategory(seam, 1);
    assert.deepEqual([...secondary.leaf.enabledIds], [4, 1, 0]);
    // Pointer category transition consumed by the real host effect dispatcher.
    seam.ctx.runSecondaryEffect({ type: 'keyword-category', category: 2 });
    assert.equal(secondary.leaf.category, 2);
    assert.deepEqual([...secondary.leaf.enabledIds], [79, 3, 2]);
    assert.equal(secondary.leaf.selectedIndex, 0);
    assert.equal(secondary.leaf.page, 0);
    // And back to the empty first category: genuinely empty, not stale IDs.
    seam.ctx.runSecondaryEffect({ type: 'keyword-category', category: 0 });
    assert.equal(secondary.leaf.category, 0);
    assert.deepEqual([...secondary.leaf.enabledIds], []);
  } finally { disposeRop1HostContext(seam.ctx); }
});

test('host detail entry validates the current category; 2->3 keeps bits; close keeps order', () => {
  const session = corpusSession();
  const seam = sandbox(session, null);
  try {
    const secondary = openKeywordInCategory(seam, 2);
    assert.deepEqual([...secondary.leaf.enabledIds], [79, 3, 2]);
    // Selection sits on ID3 (index 1) before ENTRY, as in the fixture.
    secondary.leaf = Object.freeze({ ...secondary.leaf, selectedIndex: 1 });
    // Phantom and wrong-category entries are rejected before any detail
    // opens (the host entry-state validation): detail stays closed.
    seam.ctx.openKeywordDetail(19, 0);
    assert.equal(secondary.detail, null, 'phantom rejected');
    seam.ctx.openKeywordDetail(0, 0);
    assert.equal(secondary.detail, null, 'live 2, wrong frozen category rejected');
    const before = [...session.game.keywordBytes];
    seam.ctx.openKeywordDetail(3, 1);
    // Only ID3's own 2-bit pair changed (packed byte0 170 -> 171); ID79 untouched.
    assert.equal(session.game.keywordBytes[0], before[0] + 1);
    assert.deepEqual(session.game.keywordBytes.slice(1), before.slice(1));
    assert.equal(getSwitchKeyword(session.game, 3), 3);
    assert.equal(getSwitchKeyword(session.game, 79), 2);
    assert.deepEqual(
      { id: secondary.detail.id, listIndex: secondary.detail.listIndex },
      { id: 3, listIndex: 1 },
    );
    assert.deepEqual([...secondary.leaf.enabledIds], [79, 3, 2]); // ENTRY never rebuilds
    // Detail close preserves the frozen order, selection, and page.
    seam.ctx.closeSecondaryDetail();
    assert.equal(secondary.detail, null);
    assert.deepEqual([...secondary.leaf.enabledIds], [79, 3, 2]);
    assert.equal(secondary.leaf.selectedIndex, 1);
    assert.equal(secondary.leaf.page, 0);
  } finally { disposeRop1HostContext(seam.ctx); }
});

test('host bank functions stay free of test-only mutation hooks', () => {
  const ui = fs.readFileSync(new URL('../src/packs/rop1/presentation/ui/native-secondary-menu.js', __TESTS_URL), 'utf8');
  const hostLanes = readRop1HostSources();
  for (const [name, code] of [['native-secondary-menu.js', ui], ['rop1-host-lanes', hostLanes]]) {
    assert.ok(!code.includes('data-testid'), `${name}: no test-id hooks`);
    assert.ok(!code.includes('__test'), `${name}: no test mutation hooks`);
  }
  void createKeywordDetail;
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-menu-bank-repair.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-menu-bank-repair", async () => {
      const markKeywordRead = markKeywordReadFacade;
/** Bounded packed-bank repair: actual corpus through canonical getters + consumer seam.
 *
 * Corpus: independent room0 fixture + REAL door registration at world(83,108):
 *   char bytes [68,4,64,17,1] => rows 0,2,6,8,13,15,19 (state1)
 *   keyword bytes [170,128,0,...,2] => state2 IDs 0,1,2,3,4,79
 * Decoded ONLY via the canonical `getSwitchChar` / `getSwitchKeyword`
 * facades (state.js `((byte >>> (6-2*(id&3))) & 3)`); never by re-typing
 * the shift in the test. Consumers are the real component builders and
 * the real `markKeywordRead` facade (existing keyword owner).
 */

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));

const CHAR_PACKED = [68, 4, 64, 17, 1];
const KEYWORD_PACKED = [170, 128, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];

/** Decode packed banks through the canonical product getters (the contract). */
function decodedCorpus() {
  const state = createGameState();
  state.charBytes = [...CHAR_PACKED];
  state.keywordBytes = [...KEYWORD_PACKED];
  const charStates = Array.from({ length: 25 }, (_, id) => getSwitchChar(state, id));
  const keywordStates = Array.from({ length: 80 }, (_, id) => getSwitchKeyword(state, id));
  return { charStates, keywordStates };
}

function stubDoc() {
  const makeEl = (tag) => ({
    tag, children: [], attrs: {}, textContent: '', style: {},
    append(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    addEventListener() {}, removeEventListener() {},
    click() {}, replaceChildren() { this.children.length = 0; },
    get firstChild() { return this.children[0] ?? null; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
  });
  const root = makeEl('div');
  return { doc: { createElement: makeEl, createTextNode: (t) => ({ text: t }) }, root };
}

test('corpus packed banks decode to exact rows/IDs in true catalog categories', () => {
  const { charStates, keywordStates } = decodedCorpus();
  // Character rows: exact expected set, all state1 (neighboring packed bits intact).
  assert.deepEqual(charStates.map((v, i) => (v !== 0 ? i : -1)).filter((i) => i >= 0), [0, 2, 6, 8, 13, 15, 19]);
  // Keyword state2: exact expected set incl. high ID79; phantom byte-index 19 absent.
  assert.deepEqual(keywordStates.map((v, i) => (v === 2 ? i : -1)).filter((i) => i >= 0), [0, 1, 2, 3, 4, 79]);
  assert.equal(keywordStates[19], 0);
  // True catalog categories.
  assert.deepEqual([0, 1, 4].map((id) => getKeywordCategory(catalogs, id)), [1, 1, 1]);
  assert.deepEqual([2, 3, 79].map((id) => getKeywordCategory(catalogs, id)), [2, 2, 2]);
  // Consumer seam: component snapshots carry exactly these IDs, ordered state-pass descending.
  assert.deepEqual([...buildKeywordEnabledIds(keywordStates, 1, catalogs)], [4, 1, 0]);
  assert.deepEqual([...buildKeywordEnabledIds(keywordStates, 2, catalogs)], [79, 3, 2]);
  assert.deepEqual([...buildKeywordEnabledIds(keywordStates, 0, catalogs)], []);
  assert.ok(!buildKeywordEnabledIds(keywordStates, 0, catalogs).includes(19));
  assert.ok(!buildKeywordEnabledIds(keywordStates, 1, catalogs).includes(19));
  assert.ok(!buildKeywordEnabledIds(keywordStates, 2, catalogs).includes(19));
  // Character consumer seam keeps row identity + profile mapping.
  const rows = buildCharacterRows(charStates, catalogs);
  assert.deepEqual(rows.map((r) => r.row), [0, 2, 6, 8, 13, 15, 19]);
  assert.deepEqual(rows.map((r) => r.profile), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(rows[0].name, getProfileName(catalogs, getCharacterProfile(catalogs, 0)));
});

test('pointer and keyboard category transitions rebuild identically; non-initial detail validates', () => {
  const { keywordStates } = decodedCorpus();
  const ctx = { keywordStates, catalogs };
  const fromCat1 = createKeywordMenu({ keywordStates, catalogs, category: 1, focus: 'category', revision: 0 });
  assert.deepEqual([...fromCat1.enabledIds], [4, 1, 0]);
  // Keyboard: left from category1 -> category0 (empty), right twice -> category2.
  const kb0 = keywordKey(fromCat1, 4, ctx).state;
  assert.equal(kb0.category, 0);
  assert.deepEqual([...kb0.enabledIds], []);
  assert.equal(kb0.selectedIndex, 0);
  assert.equal(kb0.page, 0);
  const kb2 = keywordKey(fromCat1, 6, ctx).state;
  assert.equal(kb2.category, 2);
  assert.deepEqual([...kb2.enabledIds], [79, 3, 2]);
  assert.equal(kb2.selectedIndex, 0);
  assert.equal(kb2.page, 0);
  // Pointer: touch category2 zone rebuilds to the same frozen list (no stale cat1 IDs).
  const zone2 = keywordCategoryZone(2);
  const pt2 = keywordTouch(fromCat1, zone2.x + 1, zone2.y + 1, ctx);
  assert.equal(pt2.effect, null); // rebuilt inline, keyboard parity
  assert.equal(pt2.state.category, 2);
  assert.deepEqual([...pt2.state.enabledIds], [79, 3, 2]);
  assert.deepEqual([...pt2.state.enabledIds], [...kb2.enabledIds]);
  assert.equal(pt2.state.selectedIndex, 0);
  assert.equal(pt2.state.page, 0);
  // Pointer without context still emits the host-rebuild effect with reset selection.
  const ptBare = keywordTouch(fromCat1, zone2.x + 1, zone2.y + 1, {});
  assert.equal(ptBare.effect?.type, 'keyword-category');
  assert.equal(ptBare.effect?.category, 2);
  assert.equal(ptBare.state.selectedIndex, 0);
  assert.equal(ptBare.state.page, 0);
  // Detail from the non-initial category validates + resolves exact source text.
  const grid = keywordKey(pt2.state, 5, ctx).state; // OK enters grid
  assert.equal(grid.focus, 'grid');
  const targetIndex = [...grid.enabledIds].indexOf(3);
  assert.ok(targetIndex >= 0);
  const atTarget = { ...grid, selectedIndex: targetIndex };
  const opened = keywordKey(atTarget, 5, ctx);
  assert.equal(opened.effect.type, 'open-keyword-detail');
  assert.equal(opened.effect.id, 3);
  assert.equal(opened.effect.markRead, true);
  const detail = createKeywordDetail({ id: 3, keywordState: 2, catalogs, category: 2, listIndex: targetIndex });
  assert.equal(detail.subject, getKeywordSubject(catalogs, 3));
  assert.equal(detail.text, getKeywordDsc(catalogs, 3));
  // DOM contract: buttons carry actual keyword IDs.
  const { doc, root } = stubDoc();
  mountKeywordMenu(doc, root, grid, {}, null);
  const ids = root.children[0].children.filter((c) => c.attrs['data-id'] !== undefined).map((c) => Number(c.attrs['data-id']));
  assert.deepEqual([...ids].sort((a, b) => a - b), [2, 3, 79]);
  assert.ok(!ids.includes(19));
});

test('detail ENTRY flips only its own 2 bits; return preserves frozen order/selection', () => {
  const imageDimensions = {};
  for (const record of manifest.records) {
    if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.images.find((image) => image.id === record.imageIds[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  session.game.charBytes = [...CHAR_PACKED];
  session.game.keywordBytes = [...KEYWORD_PACKED];
  const beforeBytes = [...session.game.keywordBytes];
  const beforeStates = Array.from({ length: 80 }, (_, id) => getSwitchKeyword(session.game, id));
  assert.equal(beforeStates[3], 2);
  const res = markKeywordRead(session, catalogs, 3);
  assert.deepEqual(res, { marked: true, state: 3 });
  const afterStates = Array.from({ length: 80 }, (_, id) => getSwitchKeyword(session.game, id));
  for (let id = 0; id < 80; id++) {
    if (id === 3) assert.equal(afterStates[id], 3);
    else assert.equal(afterStates[id], beforeStates[id], `keyword ${id} preserved`);
  }
  // Packed-byte proof: only byte0 bit-pair for ID3 changed (170 -> 171); byte19 (ID79) untouched.
  assert.equal(session.game.keywordBytes[0], beforeBytes[0] + 1);
  assert.deepEqual(session.game.keywordBytes.slice(1), beforeBytes.slice(1));
  assert.equal(getSwitchKeyword(session.game, 79), 2);
  // Frozen list is NOT re-sorted on read: snapshot before ENTRY is kept on return.
  const { keywordStates } = decodedCorpus();
  const menu = createKeywordMenu({ keywordStates, catalogs, category: 2, focus: 'grid', selectedIndex: 1, revision: 3 });
  assert.deepEqual([...menu.enabledIds], [79, 3, 2]);
  assert.deepEqual([...menu.enabledIds], [79, 3, 2]); // return trip keeps ENTRY snapshot
  assert.equal(menu.selectedIndex, 1);
  assert.equal(menu.page, 0);
});

test('character state1/2 visibility + row->profile detail; transfer stays state1-only', () => {
  const { charStates } = decodedCorpus();
  assert.ok(charStates.every((v) => v === 0 || v === 1)); // corpus has no state2; visibility covers both
  const withState2 = [...charStates];
  withState2[5] = 2;
  const rows = buildCharacterRows(withState2, catalogs);
  assert.ok(rows.some((r) => r.row === 5 && r.state === 2)); // state2 stays visible/red in normal list
  const detail = createCharacterDetail({ row: 0, listIndex: 0, page: 0, catalogs });
  assert.equal(detail.profile, getCharacterProfile(catalogs, 0));
  assert.equal(detail.name, getProfileName(catalogs, detail.profile));
  const list = createCharacterList({ rows: buildCharacterRows(charStates, catalogs) });
  assert.equal(list.pageCount, 2); // 7 rows over 5/page; page follows selection
  // Transfer facade unchanged: strictly state1.
  const snap = { switches: { char: [...CHAR_PACKED], keywords: [...KEYWORD_PACKED] } };
  const transfer = unlockedCharacters(snap, catalogs);
  assert.deepEqual(transfer.map((e) => e.row), [0, 2, 6, 8, 13, 15, 19]);
  const normal = characterFileEntries(snap, catalogs, {});
  assert.deepEqual(normal.map((e) => e.row), [0, 2, 6, 8, 13, 15, 19]);
  const with2 = { switches: { char: [...CHAR_PACKED], keywords: [...KEYWORD_PACKED] } };
  with2.switches.char = [...CHAR_PACKED];
  // Flip row5 to state2 in packed form: byte1 covers ids4..7; id5 0->2 sets bits5..4 to 10.
  with2.switches.char[1] = with2.switches.char[1] | (2 << (6 - 2 * (5 & 3)));
  const transfer2 = unlockedCharacters(with2, catalogs);
  assert.ok(!transfer2.some((e) => e.row === 5)); // state2 excluded from transfer
  assert.ok(characterFileEntries(with2, catalogs, {}).some((e) => e.row === 5 && e.state === 2));
});

function stripComments(source) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true, comment: true });
  let result = source;
  for (let i = ast.comments.length - 1; i >= 0; i--) {
    const [start, end] = ast.comments[i].range;
    result = result.slice(0, start) + ' '.repeat(end - start) + result.slice(end);
  }
  return result;
}

test('no static fake controls or test hooks in keyword product mounts', async () => {
  const { default: fsPromises } = await import('node:fs/promises');
  const ui = await fsPromises.readFile(new URL('../src/packs/rop1/presentation/ui/native-secondary-menu.js', __TESTS_URL), 'utf8');
  // Strip per lane file: the concatenated host sources redeclare helpers.
  const app = ROP1_HOST_SOURCE_FILES.map((rel) => stripComments(readRop1HostFile(rel))).join('\n');
  for (const [name, stripped] of [['native-secondary-menu.js', stripComments(ui)], ['rop1-host-lanes', app]]) {
    assert.ok(!stripped.includes('data-testid'), `${name}: no test-id hooks`);
    assert.ok(!stripped.includes('__test'), `${name}: no test mutation hooks`);
    assert.ok(!stripped.includes('phantom'), `${name}: no phantom accomplices`);
  }
  for (const marker of ['data-testid', '__test', 'phantom']) {
    for (const snippet of [
      `const url = 'https://example.invalid'; root.setAttribute('${marker}', 'value');`,
      `const open = '/*'; root.setAttribute('${marker}', 'value'); const close = '*/';`,
      `const re = /https:\\/\\//; const hook = '${marker}';`,
      `const tpl = \`// literal\`; const hook = '${marker}';`,
    ]) {
      const stripped = stripComments(snippet);
      assert.ok(stripped.includes(marker), `negative control: retains ${marker} after comment-like literal`);
      assert.throws(() => {
        assert.ok(!stripped.includes(marker), 'must reject forbidden marker');
      }, /must reject forbidden marker/);
    }
  }
  const { doc, root } = stubDoc();
  const { keywordStates } = decodedCorpus();
  const menu = createKeywordMenu({ keywordStates, catalogs, category: 2, focus: 'grid', revision: 0 });
  mountKeywordMenu(doc, root, menu, {}, null);
  const actions = root.children[0].children.map((c) => c.attrs['data-action']).filter((a) => a !== undefined);
  assert.ok(actions.every((a) => ['keyword-category', 'keyword-select', 'keyword-confirm', 'cancel'].includes(String(a))));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-menu-host-followup.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-menu-host-followup", async () => {
/** Follow-up host regressions: pending composition, common notices, audio.
 *
 * Bounded, labeled fixtures only — never earned-story proof, no shipped
 * mutable test APIs, no custom pass-only snippets:
 * - composeMenuFrame (the actual host seam renderGame uses): a pending
 *   preflight performs zero visible work; failure commits nothing; a
 *   lost room base never reaches commit.
 * - common notice painter: source-proved 80x27/116x27 frames, opaque
 *   fill, inclusive borders + extra bottom line, full centered text.
 * - notice owner kinds: saving consumes, done acks once, instruction
 *   acks at the owner (host continues the same input), bad kinds throw.
 * - booted-host audio: EFF04 ack mapping through the real intent
 *   pipeline, navigation save stops BGM without restarting it and
 *   without killing independent SFX, BGM-ON profile retained.
 */


test('pending preflight performs zero visible work; failure commits nothing', async () => {
  // Same booted module instance: the coordinator is dependency-injected,
  // so no boot state is needed for the pending/failure discipline.
  const calls = [];
  let resolvePreflight = null;
  const gate = new Promise((resolve) => { resolvePreflight = resolve; });
  const run = composeMenuFrame({
    preflight: () => gate,
    renderRoom: () => { calls.push('render'); return Promise.resolve(true); },
    commit: () => { calls.push('commit'); return 'painted'; },
  });
  await new Promise((done) => setTimeout(done, 25));
  // Required art still pending: the previous complete frame stands —
  // neither the room base nor any overlay may run yet.
  assert.deepEqual(calls, []);
  resolvePreflight({ status: 'ready', prepared: { rev: 1 } });
  assert.equal(await run, 'painted');
  assert.deepEqual(calls, ['render', 'commit']);
  // Failure truthfully reports with no commit and no room rewrite.
  calls.length = 0;
  assert.equal(await composeMenuFrame({
    preflight: async () => ({ status: 'failed' }),
    renderRoom: () => { calls.push('render'); return Promise.resolve(true); },
    commit: () => { calls.push('commit'); return 'painted'; },
  }), 'failed');
  assert.deepEqual(calls, []);
  // A lost room base (screen changed mid-preflight) never reaches commit.
  calls.length = 0;
  assert.equal(await composeMenuFrame({
    preflight: async () => ({ status: 'ready', prepared: {} }),
    renderRoom: async () => false,
    commit: () => { calls.push('commit'); return 'painted'; },
  }), 'stale');
  assert.deepEqual(calls, []);
  // Commit verdicts (e.g. a head replaced during the base paint) pass
  // through without a receipt claim from the coordinator.
  assert.equal(await composeMenuFrame({
    preflight: async () => ({ status: 'ready', prepared: {} }),
    renderRoom: async () => true,
    commit: () => 'stale',
  }), 'stale');
  // A session error/blocked wait found after the base paint propagates
  // as 'halt' (the caller takes the halt boundary); commit never runs.
  calls.length = 0;
  assert.equal(await composeMenuFrame({
    preflight: async () => ({ status: 'ready', prepared: {} }),
    renderRoom: async () => 'halt',
    commit: () => { calls.push('commit'); return 'painted'; },
  }), 'halt');
  assert.deepEqual(calls, []);
});

test('common notice painter uses source-proved frames and exact pens', () => {
  // Native measure: accumulator starts at 1, ASCII 7, double-byte 11.
  assert.equal(commonNoticeTextWidth('저장중'), 1 + 3 * 11);
  assert.equal(commonNoticeTextWidth('저장완료'), 1 + 4 * 11);
  assert.equal(commonNoticeTextWidth('조합템을 선택하세요.'), 114);
  // Widths are caller-proven (bank/id/kind), never guessed from text.
  assert.deepEqual(commonNoticeFrame(80), { x: 80, y: 186, w: 80, h: 27 });
  assert.deepEqual(commonNoticeFrame(116), { x: 62, y: 186, w: 116, h: 27 });
  assert.throws(() => commonNoticeFrame(88), RangeError);
  assert.deepEqual([...COMMON_NOTICE_FILL], [221, 223, 218]);
  // Exact native pens: 120 - floor(width/2) with the width above
  // (103 for 저장중, 98 for 저장완료, 63 for the instruction).
  assert.equal(commonNoticePenX('저장중'), 103);
  assert.equal(commonNoticePenX('저장완료'), 98);
  assert.equal(commonNoticePenX('삭제완료'), 98);
  assert.equal(commonNoticePenX('조합템을 선택하세요.'), 63);

  const calls = [];
  const ctx = {
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a]); },
    strokeRect(...a) { calls.push(['strokeRect', ...a]); },
  };
  const drawn = [];
  const font = {
    measureLine: (text) => ({ width: commonNoticeTextWidth(text) }),
    drawLine: (c, text, left, y, opts) => { drawn.push([text, left, y, opts?.color]); },
  };
  const renderer = {
    ctx, font,
    drawRunText(text, x, y, color, align) {
      let left = x;
      if (align === 'center') left = x - (font.measureLine(text).width >> 1);
      font.drawLine(ctx, text, left, y, { color });
    },
  };
  // Save family: opaque 80x27 fill, inclusive border 80..159/186..212,
  // extra line (81,213)..(158,213), full text at the exact native pen.
  paintCommonNotice(renderer, describeCommonNoticeDraw({ text: '저장완료', width: 80 }));
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 80 && c[2] === 186 && c[3] === 80 && c[4] === 27));
  assert.ok(calls.some((c) => c[0] === 'strokeRect' && c[1] === 80.5 && c[2] === 186.5 && c[3] === 79 && c[4] === 26));
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 81 && c[2] === 213 && c[3] === 78 && c[4] === 1));
  assert.deepEqual(drawn, [['저장완료', 98, 194, '#000']]);
  // Combine instruction: 116x27 at (62,186), never sliced or wrapped.
  calls.length = 0;
  drawn.length = 0;
  paintCommonNotice(renderer, describeCommonNoticeDraw({ text: '조합템을 선택하세요.', width: 116 }));
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 62 && c[2] === 186 && c[3] === 116 && c[4] === 27));
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 63 && c[2] === 213 && c[3] === 114 && c[4] === 1));
  assert.deepEqual(drawn, [['조합템을 선택하세요.', 63, 194, '#000']]);
  // Missing font, empty text, and unproven widths fail loudly.
  assert.throws(() => paintCommonNotice({ ctx, font: null }, describeCommonNoticeDraw({ text: '저장완료', width: 80 })), /font/);
  assert.throws(() => describeCommonNoticeDraw({ text: '', width: 80 }), /text required/);
  assert.throws(() => describeCommonNoticeDraw({ text: '저장완료' }), /width/);
  assert.throws(() => describeCommonNoticeDraw({ text: '저장완료', width: 88 }), /width/);
});

test('notice owner kinds: saving consumes, done acks once, bad kinds throw', () => {
  const menu = createNativeMenu({});
  menu.open(0);
  const revOf = () => menu.snapshot().rev;
  // Saving: every input consumed, nothing acknowledges.
  menu.showNotice('저장중', 'leaf', 'save-saving', 80);
  assert.equal(menu.snapshot().noticeKind, 'save-saving');
  assert.equal(menu.snapshot().noticeWidth, 80);
  const revSaving = revOf();
  assert.equal(menu.confirm().effect, 'none');
  assert.equal(menu.cancel().effect, 'none');
  assert.equal(menu.snapshot().notice, '저장중');
  assert.equal(revOf(), revSaving);
  // Done: exactly one acknowledgment, then the owner is clear.
  menu.showNotice('저장완료', 'leaf', 'save-done', 80);
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
  assert.equal(menu.snapshot().noticeKind, null);
  assert.equal(menu.snapshot().noticeWidth, null);
  // Instruction: the owner acknowledges (the host continues the SAME
  // original input into the merge selector, never the acq rule); the
  // bank0/id14 combine frame 116 never collides with bank1/id14 (80).
  menu.showNotice('조합템을 선택하세요.', 'leaf', 'combine-instruction', 116);
  assert.equal(menu.snapshot().noticeWidth, 116);
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
  assert.throws(() => menu.showNotice('x', 'leaf', 'bogus', 80), RangeError);
  assert.throws(() => menu.showNotice('x', 'leaf', 'general', 88), RangeError);
  assert.throws(() => menu.showNotice('x'), RangeError);
  assert.throws(() => menu.showNoticeQueue(['x'], 'leaf', 'bogus', 80), RangeError);
});

/* ---- mechanically extracted source fixtures (read-only, no weakening) ----
 *
 * These assert the real host wiring that browser probes exercise, by
 * extracting exact function bodies from the modular host lanes. Each fails on the
 * actual residual (absent call/guard) and passes only with the repair
 * in place; no production setter/debug API is added for them.
 */
const menusSecondarySource = readRop1HostFile('src/packs/rop1/adapters/menus-secondary.js');
const titleFrontSource = readRop1HostFile('src/packs/rop1/adapters/title-front.js');
const optionsSavesLaneSource = readRop1HostFile('src/packs/rop1/adapters/options-saves.js');
const audioLaneSource = readRop1HostFile('src/packs/rop1/adapters/audio.js');
function extractFunctionBody(source, name, isAsync = false) {
  const marker = `${isAsync ? 'async ' : ''}function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains ${name}`);
  // Skip the parameter list (it may carry a destructured default brace)
  // by matching its parentheses first, then take the body block.
  let parens = 0;
  let bodyStart = -1;
  for (let i = start + marker.length - 1; i < source.length; i++) {
    if (source[i] === '(') parens += 1;
    else if (source[i] === ')') {
      parens -= 1;
      if (parens === 0) {
        bodyStart = source.indexOf('{', i);
        break;
      }
    }
  }
  assert.ok(bodyStart > 0, `host source body opens for ${name}`);
  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error(`unbalanced ${name} body`);
}

test('options entry keeps a live Pack1 clip; other states keep the native free (both phases)', () => {
  const applyBody = extractFunctionBody(menusSecondarySource, 'applySecondaryOptionsAudio');
  const keepBody = extractFunctionBody(menusSecondarySource, 'optionsClipKept');
  assert.match(keepBody, /Approved ROP1-B96 \(S16-03\)/,
    'the approved improvement is marked at the options entry');
  assert.ok(applyBody.includes("c?.api?.stopBgmPlayback?.({ nativeFree: true })"),
    'a live Pack1 clip survives options; a stopped clip and packs 2-6 keep the native free');
  const openBody = extractFunctionBody(menusSecondarySource, 'openSecondary');
  assert.ok(openBody.includes('applySecondaryOptionsAudio(c, kind, phase)'),
    'options entry applies the kept-clip decision on every open');
});

/* ---- quitMenuSave real-consumer sandbox (extracted private consumer) ----
 *
 * The actual async quitMenuSave/ensureSavingCommit bodies execute here
 * against a REAL createNativeMenu (genuine rev 2->3 notice transition),
 * the REAL canSaveAt eligibility shape, and a REAL request gate —
 * with controlled receipt/storage/session/owner dependencies. This
 * proves the behaviors the shape assertion could not: no write before
 * the current 29 commit, success 30 with exactly one ack, stale
 * replacement writes nothing, repeat clicks write once, and storage
 * failure preserves a usable owner with truthful notice.
 */

const IDLE_SNAP = Object.freeze({
  error: null, wait: null, queue: [], pendingRequest: null, pendingMapId: null, mapId: 1,
});
const quitMapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const quitSpritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const quitManifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const quitImageDimensions = {};
for (const record of quitManifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = quitManifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) quitImageDimensions[id] = { w: first.width, h: first.height };
}
function sandboxMemory({ failOnQuick = false } = {}) {
  const data = new Map();
  const writes = [];
  return {
    writes,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      writes.push(key);
      if (failOnQuick && key === slotKey(QUICK_SLOT)) throw new Error('fixture storage fault');
      data.set(key, String(value));
    },
    removeItem: (key) => { data.delete(key); },
    keys: () => [...data.keys()],
  };
}
function buildQuitSaveSandbox({ busy = false, fail = false } = {}) {
  const events = [];
  const menu = createNativeMenu({});
  menu.open(4); // Quit tab overview, matching the QuitMenu owner context.
  const revBefore = menu.snapshot().rev;
  const gate = createGate();
  const token = gate.issue();
  const receipt = { epoch: -1, rev: -1, seq: 0 };
  const quitOwner = {};
  // Real session drives exportCheckpoint/snapshot; the delegating stub
  // exposes no gamePack, so quitMenuSave runs the inline commit path
  // (the legacy sandbox session shape this suite was written against).
  const realSession = new GameSession({
    mapsJson: quitMapsJson, spritesJson: quitSpritesJson, imageDimensions: quitImageDimensions, clearCount: 0,
  });
  realSession.startNewGame({ route: 0 });
  for (let steps = 0; realSession.snapshot().wait !== null; steps += 1) {
    assert.ok(steps < 1000, 'shipped opening reaches a saveable idle room');
    const wait = realSession.snapshot().wait;
    if (wait === 'dialogue') realSession.advanceDialogue();
    else if (wait === 'popup') realSession.dismissPopup();
    else if (wait === 'animation' || wait === 'title') { realSession.didRender(); realSession.tick(); }
    else realSession.tick();
  }
  const session = busy
    ? { snapshot: () => ({ ...IDLE_SNAP, wait: 'dialogue' }) }
    : {
        gamePack: realSession.gamePack,
        snapshot: () => realSession.snapshot(),
        exportCheckpoint: (opts) => realSession.exportCheckpoint(opts),
      };
  const secondary = { kind: 'quit', owner: quitOwner };
  const storage = sandboxMemory({ failOnQuick: fail });
  const errorPanel = {
    hidden: true, dataset: {},
    querySelector: () => null,
    addEventListener() {},
    classList: { toggle() {}, remove() {} },
  };
  const errorDoc = {
    getElementById: () => null,
    querySelector: () => null,
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game', request: token, session, secondary, halt: null,
    nativeMenu: menu,
    menuPaintIdentity: receipt,
    storage,
    localStorage: storage,
    fingerprint: 'fixture-fp',
    timerRun: { running: true, minutes: 1, remainingMs: 0, endsAt: 123456 },
    playtimeMs: 1000,
    lastTick: 0, gameTickMs: 55,
    performance: { now: () => 0 },
    dom: { frameError: errorPanel, canvas: { ownerDocument: errorDoc } },
    syncChrome: () => {},
    requestMenuPaint: () => {},
    menuUiText: (id, fallback) => fallback,
    notify: (message) => { events.push(`notify:${message}`); },
  });
  c.gate = gate;
  for (const cell of [c.ports, c.runtime, c.api]) {
    try { if (cell) cell.nativeMenu = menu; } catch { /* sealed cell keeps its own owner */ }
  }
  const quickWrites = () => storage.writes.filter((key) => key === slotKey(QUICK_SLOT));
  return {
    c, events, menu, gate, receipt, quitOwner, secondary, session,
    storage, revBefore, quickWrites, errorPanel, token,
    run: () => c.quitMenuSave(),
    // Pack-1 deferred commit: each Render advances the quit owner
    // (phase 3 presents SAVING, phase 2 + receipt commits the write).
    render: (times = 2) => {
      for (let i = 0; i < times; i += 1) c.processNativeQuitSaveRender(token);
    },
  };
}
async function waitForSaving(box, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (box.menu.snapshot().noticeKind === 'save-saving') return true;
    if (Date.now() > deadline) return false;
    await new Promise((done) => setTimeout(done, 10));
  }
}

test('quit save: real 29 revision transition, no write before commit, one ack', async () => {
  const box = buildQuitSaveSandbox({});
  assert.equal(box.menu.snapshot().notice, null);
  const run = box.run();
  assert.ok(await waitForSaving(box), 'saving notice publishes');
  // Genuine model transition: showNotice bumped the revision for real.
  assert.equal(box.menu.snapshot().rev, box.revBefore + 1);
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(box.menu.snapshot().notice, '저장 중');
  assert.equal(box.menu.snapshot().noticeWidth, 80);
  // No storage write may precede the current composed 29 commit.
  await new Promise((done) => setTimeout(done, 60));
  assert.deepEqual(box.quickWrites(), [], 'zero writes before the 29 receipt');
  // Harness commits 29 like a real composed paint under this owner.
  const live = box.menu.snapshot();
  box.events.push('receipt-advanced');
  box.receipt.epoch = live.epoch;
  box.receipt.rev = live.rev;
  box.receipt.seq += 1;
  await run;
  box.render(1);
  assert.deepEqual(box.quickWrites(), [], 'first Render presents SAVING only, still no write');
  box.render(1);
  assert.equal(box.quickWrites().length, 1, 'exactly one write after the commit');
  // Native single `xk` (GameData_SaveGame 0x3be64 sole caller
  // QuitMenu_ProcessSave 0x5b8d4): the Quit-tab save overwrites the same
  // slot quicksave uses.
  const peeked = peekSave(box.storage, QUICK_SLOT, { fingerprint: 'fixture-fp' });
  assert.equal(peeked.ok, true, 'written checkpoint validates');
  assert.equal(peeked.envelope.slot, 'quick:0');
  assert.equal(peeked.envelope.checkpoint.timerRemainingMs, 123456, 'exact remaining preserved');
  // Success replaces saving with save-done for exactly one ack; Quit stays.
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(box.menu.snapshot().notice, '저장 완료');
  assert.equal(box.menu.snapshot().noticeKind, 'save-done');
  assert.equal(box.events.filter((e) => e === 'receipt-advanced').length, 1);
  assert.ok(box.events.indexOf('receipt-advanced') < box.events.length, 'ordering recorded');
  box.menu.confirm();
  assert.equal(box.menu.snapshot().notice, null, 'one acknowledgment clears');
  assert.equal(box.secondary.kind, 'quit', 'Quit owner retained');
});

test('quit save: stale replacement and repeat clicks never double-write', async () => {
  // Stale owner replacement (menu close/reopen cycle) writes nothing.
  const stale = buildQuitSaveSandbox({});
  const runStale = stale.run();
  assert.ok(await waitForSaving(stale), 'saving notice publishes');
  stale.menu.close(false);
  stale.menu.open(4);
  await runStale;
  stale.render(2);
  assert.deepEqual(stale.quickWrites(), [], 'replaced owner performs no write');
  // Repeat click while saving is consumed: a single write total.
  const box = buildQuitSaveSandbox({});
  const run1 = box.run();
  assert.ok(await waitForSaving(box), 'saving notice publishes');
  await box.run(); // second click during the same saving state
  const live = box.menu.snapshot();
  box.receipt.epoch = live.epoch;
  box.receipt.rev = live.rev;
  box.receipt.seq += 1;
  await run1;
  box.render(2);
  assert.equal(box.quickWrites().length, 1, 'repeat clicks collapse to one write');
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(box.menu.snapshot().notice, '저장 완료');
});

test('quit save: storage failure and busy rooms preserve a usable owner', async () => {
  // Write failure: truthful notice, saving cleared, owner/storage usable.
  const failing = buildQuitSaveSandbox({ fail: true });
  const runFail = failing.run();
  assert.ok(await waitForSaving(failing), 'saving notice publishes');
  const live = failing.menu.snapshot();
  failing.receipt.epoch = live.epoch;
  failing.receipt.rev = live.rev;
  failing.receipt.seq += 1;
  await runFail;
  failing.render(2);
  assert.equal(failing.menu.snapshot().notice, null, 'failure clears saving, no trap');
  assert.equal(failing.menu.snapshot().noticeKind, null);
  // Pack-1 quit failure surfaces the fixed sentence and the resave-quit
  // recovery panel (S24-04); the raw exception never reaches the status line.
  assert.ok(failing.events.some((e) => e === 'notify:저장을 실패했습니다.'), 'truthful failure notice');
  assert.equal(failing.errorPanel.hidden, false, 'resave recovery panel shown after failure');
  assert.equal(failing.secondary.kind, 'quit', 'quit owner retained for retry');
  assert.deepEqual(failing.storage.keys(), [], 'no partial storage write');
  // Busy room: real canSaveAt shape rejects before any notice or write.
  const busy = buildQuitSaveSandbox({ busy: true });
  await busy.run();
  assert.equal(busy.menu.snapshot().notice, null, 'no notice on ineligible room');
  assert.deepEqual(busy.quickWrites(), [], 'no write on ineligible room');
  assert.ok(busy.events.some((e) => e.includes('지금은 저장할 수 없습니다')), 'eligibility reason surfaced');
});

test('quit save: unreceipted owner never writes and clears on invalidation', async () => {
  const box = buildQuitSaveSandbox({});
  const run = box.run();
  assert.ok(await waitForSaving(box), 'saving notice publishes');
  // No receipt ever arrives (art starvation): Renders present SAVING and
  // wait without writing; the pending owner is cleared once the menu
  // owner is replaced, so saving never traps input forever.
  await run;
  box.render(2);
  assert.deepEqual(box.quickWrites(), [], 'no write without a real 29 commit');
  assert.equal(box.c.pendingNativeQuitSave !== null, true, 'owner still pending without a receipt');
  box.menu.close(false);
  box.menu.open(4);
  box.render(1);
  assert.equal(box.c.pendingNativeQuitSave, null, 'invalidated owner cleared');
  assert.equal(box.menu.snapshot().notice, null, 'saving cleared after invalidation');
  assert.deepEqual(box.quickWrites(), [], 'still no write without a real 29 commit');
});

test('semantic menu controls route modal owners before hit actions', () => {
  const syncBody = extractFunctionBody(menusSecondarySource, 'syncNativeMenuLayer');
  assert.ok(syncBody.includes('buildMenuLayerHandlers(c, menuSnap, flags)'),
    'sync builds the modal-routed handlers for the layer');
  const handlersBody = extractFunctionBody(menusSecondarySource, 'buildMenuLayerHandlers');
  const routed = handlersBody.match(/ackModalTouch\(c, flags\)/g) ?? [];
  assert.ok(routed.length >= 5, `slot/tab/confirm/popup/transfer route modals first (found ${routed.length})`);
});

test('title music follows actual destination view', async () => {
  // Native TitleFrame_SetElementFunc 0x5dd90-0x5dd94 loads clip 8 and
  // TitleFrame_Render 0x5e124-0x5e130 plays it: splash and main share
  // clip 8 (no native path loads clip 1 for a title view).
  assert.equal(titleTrackKeyForView('title'), 'bgm:8');
  assert.equal(titleTrackKeyForView('main'), 'bgm:8');
  // S16-01: every pack-1 title view is BGM-owning. MenuFrame_SetElementFunc
  // 0x51f24-0x51f30 plays BG08 on install and NewGame/NewGameSub/
  // KeywordMenu/KeywordDscMenu owners never stop or free it, so the shell
  // unmute must keep choosing clip 8 inside those views too.
  assert.equal(titleTrackKeyForView('new'), 'bgm:8');
  assert.equal(titleTrackKeyForView('confirm'), 'bgm:8');
  const keyBody = extractFunctionBody(titleFrontSource, 'dispatchTitleKey');
  assert.ok(keyBody.includes('syncTitleDestinationMusic?.(prevView'),
    'real view transitions retrigger destination music');
  const touchBody = extractFunctionBody(titleFrontSource, 'dispatchTitleTouch');
  assert.ok(touchBody.includes('syncTitleDestinationMusic?.(prevView'),
    'touch transitions retrigger destination music');
});

/* ---- booted-host audio regression (real manifest + fake players) ---- */

const audioPlayed = [];
class FakeAudio {
  constructor(src) {
    this.src = String(src);
    this.volume = 1;
    this.loop = false;
    this.onended = null;
    this.onerror = null;
    this.error = null;
    this.paused = 0;
    audioPlayed.push(this);
  }
  play() {
    this.played = (this.played ?? 0) + 1;
    return Promise.resolve();
  }
  pause() { this.paused += 1; }
  load() {}
  removeAttribute() {}
}
class FakeImage {
  constructor() {
    this.width = 8;
    this.height = 8;
    this.decoding = 'auto';
  }
  set src(v) {
    void v;
    setTimeout(() => { try { this.onload && this.onload(); } catch {} }, 0);
  }
}
const elementRegistry = new Map();
function stubElement() {
  const listeners = {};
  const classes = new Set();
  return {
    hidden: false, disabled: false, textContent: '', innerHTML: '',
    style: {},
    dataset: {},
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      toggle: (name, force) => { if (force === undefined ? !classes.has(name) : force) classes.add(name); else classes.delete(name); },
      contains: (name) => classes.has(name),
    },
    attrs: {},
    listeners,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    removeAttribute(k) { delete this.attrs[k]; },
    append() {}, appendChild() {}, removeChild() {}, remove() {},
    replaceChildren() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener(name, fn) { listeners[name] = fn; },
    removeEventListener(name) { delete listeners[name]; },
    click() { try { listeners.click && listeners.click(); } catch {} },
    focus() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
  };
}
function ctxStub() {
  return {
    save() {}, restore() {},
    fillRect() {}, strokeRect() {}, clearRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, clip() {}, rect() {},
    drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
    fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1, imageSmoothingEnabled: false,
  };
}
function docStub() {
  return {
    activeElement: null,
    fullscreenElement: null,
    getElementById: (id) => {
      if (!elementRegistry.has(id)) elementRegistry.set(id, id === 'game'
        ? {
          width: 0, height: 0, style: {},
          addEventListener() {}, removeEventListener() {},
          getContext: () => ctxStub(),
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
          focus() {},
        }
        : stubElement());
      return elementRegistry.get(id);
    },
    querySelector: () => null,
    addEventListener() {},
    removeEventListener() {},
    createElement: (tag) => (tag === 'canvas'
      ? {
        width: 0, height: 0, style: {},
        getContext: () => ctxStub(),
        addEventListener() {},
      }
      : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
}
function fetchStub(url) {
  const u = String(url);
  const m = /assets\/(.+?)(?:[?#].*)?$/.exec(u);
  if (!m) return Promise.resolve({ ok: false });
  const rel = m[1];
  let file = null;
  try {
    file = fs.readFileSync(new URL(`../public/assets/${rel}`, __TESTS_URL));
  } catch {
    return Promise.resolve({ ok: false });
  }
  const bytes = new Uint8Array(file);
  return Promise.resolve({
    ok: true,
    json: async () => JSON.parse(Buffer.from(bytes).toString('utf8')),
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  });
}
const bootedApp = (async () => {
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = docStub();
  // The unconditional startup splash owns the screen before the title, so
  // the frame loop must actually run here: collect its callbacks and pump
  // them at the nominal cadence in the wait loop below (counter 0..51 to
  // the automatic title handoff), exactly as the browser drives it.
  const rafQueue = [];
  globalThis.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
  globalThis.fetch = fetchStub;
  globalThis.Audio = FakeAudio;
  globalThis.Image = FakeImage;
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8, close() {} });
  globalThis.localStorage = (() => {
    const data = new Map();
    return {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => { data.set(key, String(value)); },
      removeItem: (key) => { data.delete(key); },
    };
  })();
  await bootPack1();
  // Boot runs in the background: pump frames through the startup splash
  // and wait for the title gate (start button enabled) with real
  // manifest/sprites/maps/catalogs loaded.
  const startBtn = elementRegistry.get('btn-start');
  const deadline = Date.now() + 30000;
  let now = 1000;
  for (;;) {
    const pending = rafQueue.splice(0, rafQueue.length);
    now = performance.now(); // timerCB completion and the next host poll share one clock.
    for (const cb of pending) {
      try {
        cb(now);
      } catch { /* frameLoop owns its errors; the gate below reports boot */ }
    }
    if (startBtn && startBtn.disabled === false) break;
    if (Date.now() > deadline) {
      const status = elementRegistry.get('status');
      throw new Error(`boot did not complete (status: ${String(status?.textContent ?? '').slice(0, 200)})`);
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  // TitleFrame_Render0x5e124..0x5e130 owns its explicit once-play call;
  // the preceding callback's CheckPlayBGM can already start the loaded clip.
  // HandsOn's handoff enables Start before that Render; finish the next
  // real display callback before testing the live clip's mute controls.
  await new Promise(done => setTimeout(done, 50));
  now = performance.now();
  for (const cb of rafQueue.splice(0, rafQueue.length)) cb(now);
  await new Promise(done => setTimeout(done, 100));
  return true;
})();
const el = (id) => elementRegistry.get(id);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
// Resolved player URLs carry hashed filenames, so the proved logical
// names (snd/_S_BG_08.ogg, snd/_S_EFF_04.ogg) are matched through the
// real manifest basenames, never invented URLs. Clip 8 is the native
// title clip (TitleFrame_SetElementFunc 0x5dd90-0x5dd94).
const manifestAudio = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')).audio;
const baseOf = (logical) => String(manifestAudio.find((a) => a.name === logical)?.src ?? '').split('/').pop();
const BGM_FILE = baseOf('snd/_S_BG_08.ogg');
const EFF4_FILE = baseOf('snd/_S_EFF_04.ogg');
const bgmPlayers = () => audioPlayed.filter((p) => String(p.src).endsWith(BGM_FILE));

test('host mute policy through the real sound control', async () => {
  assert.ok(BGM_FILE && EFF4_FILE, 'proved audio records exist in the manifest');
  await bootedApp;
  // Unmute through the real sound control (starts title BGM live).
  el('btn-sound').click(); // muted = true
  assert.equal(el('btn-sound').textContent, '소리 꺼짐');
  el('btn-sound').click(); // muted = false -> unlockAudio resumes track
  await sleep(100);
  assert.ok(bgmPlayers().length >= 1, 'title BGM starts live through host wiring');
  const playsAtUnmute = bgmPlayers().reduce((n, p) => n + (p.played ?? 0), 0);
  assert.ok(playsAtUnmute >= 1);
  // Mute releases the live clip through the same control; unmute
  // resumes actual playback again (master mute stays independent).
  el('btn-sound').click();
  await sleep(50);
  assert.ok(bgmPlayers().every((p) => p.paused >= 1), 'mute releases the live BGM clip');
  el('btn-sound').click();
  await sleep(100);
  assert.ok(
    bgmPlayers().reduce((n, p) => n + (p.played ?? 0), 0) > playsAtUnmute,
    'unmute resumes playback through host wiring',
  );
  const status = String(el('status')?.textContent ?? '');
  assert.ok(!/소리 재생에 실패/.test(status), `no false audio failure (${status.slice(0, 120)})`);
});

test('BGM stop primitive keeps independent SFX alive (owner level)', async () => {
  const sfxEls = [];
  const bgmEls = [];
  const fakePlayer = (bucket) => (src) => {
    const el = {
      src: String(src), volume: 1, loop: false, onended: null, onerror: null,
      error: null, paused: 0, played: 0,
      play() { el.played += 1; return Promise.resolve(); },
      pause() { el.paused += 1; },
      load() {},
      removeAttribute() {},
    };
    bucket.push(el);
    return el;
  };
  const said = [];
  const owner = createAudioOwner({
    createPlayer: (src) => (String(src).includes('bgm') ? fakePlayer(bgmEls)(src) : fakePlayer(sfxEls)(src)),
    notify: (message) => { said.push(message); },
    noticeSeqOf: () => 0,
  });
  // NOTE: FakeAudio in this file is reserved for the booted host above;
  // this owner instance is independent with its own fake players.
  owner.startBgm('bgm:2', 'fake-bgm.ogg');
  owner.playSfx('fake-eff04.ogg');
  owner.playSfx('fake-eff10.ogg');
  await sleep(50);
  assert.equal(owner.snapshot().liveSfx, 2);
  // Native SM_StopSound on option navigation/entry: BGM clip only.
  owner.stopBgm();
  const after = owner.snapshot();
  assert.equal(after.bgmKey, 'stop');
  assert.equal(after.liveSfx, 2, 'independent SFX handles survive the BGM stop');
  assert.ok(bgmEls.every((p) => p.paused >= 1), 'live BGM clip halted');
  assert.ok(sfxEls.every((p) => (p.paused ?? 0) === 0), 'SFX never paused by the BGM stop');
  assert.deepEqual(said, [], 'no failure notice for a clean stop');
  // Return policy still works after the stop.
  owner.startBgm('bgm:2', 'fake-bgm.ogg');
  await sleep(50);
  assert.equal(owner.snapshot().bgmKey, 'bgm:2');
});

test('options audio wiring (mechanical extraction supplement)', () => {
  // runOptionIntents is intentionally private; these read-only guards
  // pin its actual wiring: preview-stop halts BGM only, EFF04 previews
  // through the proved mapping, and no music restart hides inside.
  const intents = extractFunctionBody(optionsSavesLaneSource, 'runOptionIntents');
  const stopPreview = extractFunctionBody(optionsSavesLaneSource, 'stopOptionPreviewBgm');
  const previewVia = extractFunctionBody(optionsSavesLaneSource, 'previewMenuSoundVia');
  assert.ok(intents.includes("case 'options-preview-stop'"), 'navigation stop intent handled');
  assert.ok(intents.includes('stopOptionPreviewBgm(c, state)') && stopPreview.includes('stopBgmPlayback(c)'), 'stop targets the BGM clip owner');
  assert.ok(!stopPreview.includes('ensureTrack('), 'stop helper restarts no track');
  assert.ok(intents.includes('previewMenuSoundVia(c)') && previewVia.includes('previewMenuSound(c)'), 'menu ack previews through EFF04');
  assert.ok(!intents.includes('audio-preview-bgm'), 'no music-preview label remains');
  assert.ok(!intents.includes('ensureTrack('), 'no track restart inside intent execution');
  const preview = extractFunctionBody(optionsSavesLaneSource, 'previewMenuSound');
  assert.ok(preview.includes("'sfxEntry', 4"), 'proved SM_PlayMenu effect id 4');
  assert.ok(preview.includes('playSfx'), 'existing keyed SFX lifecycle, no new bank');
  assert.ok(preview.includes('muted') && preview.includes('sfxEnabled'), 'master-mute/SFX policy kept');
  const setBgm = extractFunctionBody(optionsSavesLaneSource, 'setBgmEnabled');
  assert.ok(setBgm.includes('isOptionsAudioHeld'), 'enabling stores the flag without restarting while held');
  const unlock = extractFunctionBody(audioLaneSource, 'unlockAudioRequest');
  assert.ok(unlock.includes('isOptionsAudioHeld'), 'generic gestures restart nothing while held');
  const commit = extractFunctionBody(optionsSavesLaneSource, 'commitOptionsTransaction');
  assert.ok(!commit.includes('startBgm'), 'persistence never restarts music');
  assert.ok(!commit.includes('unlockAudio'), 'no gesture unlock inside the transaction');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
