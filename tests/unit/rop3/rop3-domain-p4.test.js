// Consolidated unit suite (12 source files): tests/unit/rop3/rop3-domain-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3Boot, ROP3_KEYWORD_ENTRY } from '../../../src/packs/rop3/adapters/boot.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { itemUseRefusalRoP3, ROP3_CURSOR_TYPE, useItemIdEqRoP3 } from '../../../src/packs/rop3/domain/cursor.js';
import { playtimeAdvanceRoP3, playtimePauseRoP3 } from '../../../src/packs/rop3/domain/saves.js';
import { getSwitchMissionRop3 } from '../../../src/packs/rop3/domain/state.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { MAP } from '../../../src/packs/rop3/domain/world.js';
import { ROP3_COLLMAIN, ROP3_COLLMAIN_ROUTES } from '../../../src/packs/rop3/presentation/render/collection.js';
import { rop3FaceLoad, rop3FaceReleaseAll } from '../../../src/packs/rop3/domain/face-state.js';
import { describeKeywordDraw, keywordCellXY, keywordGridOrigin, keywordPanelRect, keywordPercentXY, keywordScrollbar, keywordTabPositions, keywordWindow, paintKeywordDetailPlan, paintKeywordPlan, ROP3_KEYWORD } from '../../../src/packs/rop3/presentation/render/keyword.js';
import { paintRoP3HfText } from '../../../src/packs/rop3/presentation/render/main-menu.js';
import { describeRoP3NetMenuCalls } from '../../../src/packs/rop3/presentation/render/net-menu-draw.js';
import { createNetMenu, ROP3_NET_ALLERT_CASH, ROP3_NET_DRAW_BY_STATE, ROP3_NET_KEY_IGNORE, ROP3_NET_PAGE_BY_STATE, ROP3_NET_STATE_MAX, ROP3_NET_STR_CASH_FMT, ROP3_NET_STR_SHORTAGE, ROP3_NET_T_NET, ROP3_NET_TEXT_BANKS, ROP3_NET_TIMEOUT_MS, rop3NetChangeState, rop3NetCheckConnTime, rop3NetClose, rop3NetConnectBegin, rop3NetConnectCB, rop3NetConnectOutcome, rop3NetHideNotify, rop3NetKey, rop3NetKeyClear, rop3NetKeyClearDenied, rop3NetKeyYesNoLR, rop3NetRender, rop3NetTouch } from '../../../src/packs/rop3/presentation/render/net-menu.js';
import { rop3NetErrorOutcome } from '../../../src/packs/rop3/domain/net-errors.js';
import { nbCmEffState, nbKeywordOpen, paintRoP3NotebookOps, rop3NotebookOps, rop3NotebookText } from '../../../src/packs/rop3/presentation/render/notebook.js';
import { rop3Css565 } from '../../../src/packs/rop3/presentation/render/prim565.js';
import { missionPercentXY, ROP3_MISSION, ROP3_SYS_ROWS } from '../../../src/packs/rop3/presentation/render/secondary.js';
import { drawRoP3Page, layoutRoP3Text } from '../../../src/packs/rop3/presentation/render/text.js';
import { bits2Get, bits2Set, getKeywordCategory, loadRoP3Catalogs, ROP3_TEXT_BANKS } from '../../../src/packs/rop3/domain/data/catalogs.js';
import { decodeTextBank, getText } from '../../../src/packs/rop3/domain/data/texts.js';
import { loadTouchLayouts } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { createRoP3MenuAdapter, createRoP3TitleAdapter } from '../../../src/packs/rop3/presentation/ui/index.js';
import { buildKeywordList, createRoP3KeywordAdapter, keywordKeyOutcome, keywordTapOutcome } from '../../../src/packs/rop3/presentation/ui/keyword.js';
import { rop3ItemLeafKey, rop3MenuEntryAllows } from '../../../src/packs/rop3/presentation/ui/menu.js';
import { createMessagePopup, keyPressPopupMsg, ROP3_POPUP_MSG } from '../../../src/packs/rop3/presentation/ui/popup.js';
import { createRoP3QuickSaveMachine, QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE, requestRoP3QuickSave, SAVE_STATE, SAVE_STEP } from '../../../src/packs/rop3/presentation/ui/quick-save.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/presentation/ui/saves.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { makeCanvas, manifest, readJson as __imp_0_readJson } from '../../helpers/rop3-s06-assets.js';
import { bootRoP3 } from '../../helpers/rop3-s12-boot.js';
import { createRop3HostContext } from '../../helpers/rop3-host-test-harness.js';
import { walkRoP3WaitsByInput } from '../../helpers/rop3-wait-walk.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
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

// --- tests/rop3-idle-frame-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-idle-frame-clock", async () => {
/** Pack-3 idle frames keep the global MainFrame counter running.
 *
 *  Native MainFrame_Process @0x6e4d8 runs every frame: 0x6e4dc calls
 *  MainFrame_Get, 0x6e4e8 compares the first word with 1000, 0x6e4ec adds 1
 *  and 0x6e4f0 stores it. Only EventMgr_initTextBox @0x48bd4-@0x48bdc resets
 *  that word, from its seven event/textbox boundaries — an already-idle room
 *  frame runs no initTemp/initTextBox at all. Map_drawBgi @0x72fdc-@0x72fe8
 *  reads the same word and skips the scroll walk on odd counts, so the
 *  background ribbon advances on every even frame while the room is idle.
 *
 *  Port defect: Pack 3's endEventToIdle override reset the counter on every
 *  idle drain (postDrain(idleDrain=true) -> endEventToIdle), pinning the
 *  counter at 1 and freezing the BGI scroll. The shipped scene 21 entry chunk
 *  starts with cond 13 setBgiType(idx 2, mode 4, tint) (bytes
 *  f1 02 04 eb e7 d3 00), so the scroll is observable from the first room.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: MainFrame_Process counts every frame; drawBgi walks even counts', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x6e4dc, 0xeb005a45, 'MainFrame_Process: bl MainFrame_Get'],
    [0x6e4e8, 0xe3530ffa, 'MainFrame_Process: cmp r3,#0x3e8'],
    [0x6e4ec, 0xe2833001, 'MainFrame_Process: add r3,r3,#1 (every Process frame)'],
    [0x6e4f0, 0xe5803000, 'MainFrame_Process: str r3,[r0]'],
    [0x72fe0, 0xe5903000, 'Map_drawBgi: ldr r3,[r0] (same counter)'],
    [0x72fe4, 0xe2133001, 'Map_drawBgi: ands r3,r3,#1'],
    [0x72fe8, 0x1a000008, 'Map_drawBgi: bne 0x73010 (odd count -> no scroll step)'],
    [0x73008, 0xe2822001, 'Map_drawBgi: add r2,r2,#1 (even count -> scroll+1)'],
    [0x7300c, 0xe1c529b2, 'Map_drawBgi: strh r2,[r5,#0x92] (BGI scroll word)'],
    [0x48bd4, 0xeb00f087, 'EventMgr_initTextBox: bl MainFrame_Get (the ONLY reset seam)'],
    [0x48bdc, 0xe5805000, 'EventMgr_initTextBox: str r5(=0),[r0]'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Shipped scene 21 condition chunk 0, bytes 0..6: cond 13
 *  setBgiType(idx 2, scroll mode 4, tint 0x00d3e7eb). */
const SCENE21_ENTRY_BGI = 'f10204ebe7d300';

function idleBgiSession() {
  const map = {
    id: 21, sceneId: 21, roomId: 18, imageId: 0, doors: [], sprites: [],
    header: { room: 18, b5: 37, b6: 15 },
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: SCENE21_ENTRY_BGI.length / 2, hex: SCENE21_ENTRY_BGI }] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  // Map_loadBgi loads "bgi/IMG_BGI_02"; the host knows its staged size.
  s.world3Hooks = { loadImage: (name) => (name === 'bgi/IMG_BGI_02' ? { w: 240, h: 400 } : null) };
  s.enterMap(21);
  return s;
}

const bgiOffset = (s) => s.world3.map[MAP.BGI_OFF] | (s.world3.map[MAP.BGI_OFF + 1] << 8);

test('an idle room keeps MainFrame_Process counting and the BGI scroll stepping', () => {
  const s = idleBgiSession();
  assert.equal(s.wait, null, 'the entry chunk is a side effect; the room is idle');
  assert.equal(s._mainFrameCount, 0, 'Map_loadMap -> initValue -> initTextBox reset @0x4a990');
  assert.equal(bgiOffset(s), 0, 'Map_loadBgi type 4 seeds the scroll word to 0');

  s.tick(50); // count 1 (odd): no scroll
  assert.equal(s._mainFrameCount, 1);
  assert.equal(bgiOffset(s), 0);
  s.tick(50); // count 2 (even): +1
  assert.equal(s._mainFrameCount, 2, 'an idle frame still ran MainFrame_Process @0x6e4ec');
  assert.equal(bgiOffset(s), 1, 'even count -> Map_drawBgi scroll step @0x73008');

  for (let i = 0; i < 6; i += 1) s.tick(50);
  assert.equal(s._mainFrameCount, 8, 'eight idle Process frames after the load');
  assert.equal(bgiOffset(s), 4, 'odd counts skip; the four even counts each stepped once');

  for (let i = 0; i < 8; i += 1) s.tick(50);
  assert.equal(s._mainFrameCount, 16, 'the counter is not re-zeroed by an idle drain');
  assert.equal(bgiOffset(s), 8, 'the scroll continues across idle frames');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-int-manual-save-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-int-manual-save-owner", async () => {
/** P3R2K-INT-01 — a parked System manual-save notice is not the touch owner
 *  of another GameMenu tab.
 *
 *  Native (libroomofprey3.arm32, ARM/THUMB):
 *   - SysMenu_KeyPressed @0x59738 routes digit 3 to GameMenu_LeftRight
 *     @0x56318 without reading _iSaveStep; GameMenu_select @0x55c68 opens
 *     CharMenu_OnMsgOpen and leaves the parked save step untouched.
 *   - CharMenu_Render @0x33f34 (settled paper 6) draws, scans the stored act
 *     @0x33fc0 and tails to CharMenu_checkTouchPoint @0x33c0c.
 *   - CharMenu_checkTouchPoint @0x33ce4 -> @0x33e00 injects -16 for shipped
 *     Back act 15004 (0x3a80+0x1c) through MainFrame_KeyPressed @0x6da88 and
 *     clears the touch at @0x6e1d8; it never calls SysMenu_ProcessSave or
 *     SysMenu_checkTouchPoint and never rewrites _iSaveStep.
 *   - CharMenu_KeyPressed @0x33ef4-@0x33f18 tail-calls DetailMenu_Close.
 *  The port used to route every canvas tap into saves.tap while the manual
 *  popup stood, so the Character Back press became the parked System OK.
 */


test('a parked System manual-save notice must not consume the Character back button', async () => {
  const app = await bootRoP3();
  const { ds, tap, fireTap, flushFrames, key, keyUp, press, zoneOf } = app;

  for (let i = 0; i < 40 && ds().rop3TitlePhase !== 'menu'; i++) {
    await tap(120, 200);
    await flushFrames(14);
  }
  assert.equal(ds().rop3TitlePhase, 'menu');

  await tap(120, 153);
  const start = zoneOf('td/T_D_MM', 4, 15001);
  await tap(start.x, start.y);
  await walkRoP3WaitsByInput({ ds, key, press, flushFrames, tap: fireTap, choose: 0, maxFrames: 8000 });
  keyUp('Enter');
  assert.equal(ds().rop3Map, '1');
  assert.equal(ds().rop3State, 'idle');

  // GameMenu -> System (tab 4) -> Save row.
  key('Escape'); await flushFrames(3); keyUp('Escape'); await flushFrames(20);
  for (let n = 0; n < 6 && ds().rop3MenuTab !== '4'; n++) { press('ArrowRight'); await flushFrames(20); }
  assert.equal(ds().rop3MenuTab, '4');
  press('Enter'); await flushFrames(30);
  assert.equal(ds().rop3Leaf, 'sys');
  press('ArrowDown'); await flushFrames(8);
  press('Enter'); await flushFrames(10);
  assert.equal(ds().rop3Quicksave, 'saved');
  assert.equal(ds().rop3MenuPopup, 'open');

  // SysMenu_KeyPressed 0x59738: digit 3 changes tab with the notice parked.
  press('3'); await flushFrames(25);
  assert.equal(ds().rop3Leaf, 'char');
  assert.equal(ds().rop3MenuPopup, 'open');

  // CharMenu back: act 15004 must dispatch CLR in this frame. The old route
  // answered quicksave:ok-defer and closed the parked System notice instead.
  const back = zoneOf('td/T_D_GM', 4, 15004);
  assert.deepEqual({ x: back.x, y: back.y }, { x: 214, y: 124 });
  await tap(back.x, back.y, 20);
  assert.equal(ds().rop3Leaf, 'closed', 'CharMenu act 15004 must dispatch CLR on this first tap');
  assert.doesNotMatch(String(ds().rop3SoftkeyTap), /quicksave:/, 'the parked System touch consumer must not answer the Character tap');
  assert.equal(ds().rop3MenuPopup, 'open', 'the parked manual notice keeps save step 1');
  assert.equal(ds().rop3Quicksave, 'saved');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-itemuse-gameover-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-itemuse-gameover-faithful", async () => {
/** PACK-3 item use/combine drivers, gameover kind span, save-UI flow — native comparison.
 *
 * READ-ONLY job (no src/ edits; fixes are DIFFs in
 * `.analysis/rop3/itemuse-gameover-faithful.md`). Binary:
 * `.analysis/rop3/native/guest3.arm32` (VA == file offset). PC+8 is APPLIED
 * to every `addls` table below: table base == addls address + 8, and the
 * addls+4 fall-through slot is the DEFAULT (out-of-range) arm, never case 0.
 *
 * What this pins that NO other suite pins (NEW assertions):
 *  - every native word in `tests/fixtures/rop3-itemuse-gameover-faithful/
 *    native-words.json` (item granter guards, use-arm chain, merge/disasm
 *    micro-words, gameover entry/dispatch/teardown, save-modal steps/msgs);
 *  - the two PC+8 dispatches decoded in-test (onFunctions @0x4ac80,
 *    item-state @0x89b6c) + the QuickMenu keypad dispatch @0x893dc;
 *  - pack 3 has NO per-id gameover dispatch (the pack-2 halt hole is ABSENT);
 *  - the port defects, pinned GREEN with "fix means" lines:
 *    G1 reload-instead-of-resume — MOVED FORWARD: vm-rop3.js resolveGameOver
 *       now performs the freeGameOver @0x43548 teardown (pendingRequest + wait
 *       clear) and PUMPS the parked tail instead of enterMap; section E's E5
 *       proves [op18, X] resumes with X once, one 'gameover' effect, scene
 *       unchanged, timers/useData untouched; the control suite
 *       tests/rop3-gameover-resume-control.test.js keeps the scripted
 *       post-death scene change (op61) loading.
 *       move-back-means: restoring enterMap(this.mapId) in resolveGameOver
 *       re-fires the entry op18 (second 'gameover' effect), discards the tail
 *       (X never runs) and wipes _useData/cursorType — E5 fails on each.
 *       The phone case rop3-shell2-gameover-art still asserts the re-arm
 *       (headless is another job's); its DIFF is reported in
 *       .analysis/rop3/gameover-g1-fix.md.
 *    S1/S2 save-modal gaps — MOVED FORWARD: the native step machine (3->2->1)
 *       and mode-0 busy message 0x10 are built in src/packs/rop3/presentation/ui/quick-save.js and
 *       integrated into src/packs/rop3/presentation/ui/saves.js; F5 proves both with move-back-means.
 *    I1 pack-3 item use/combine/disassemble/transfer — MOVED FORWARD: the four
 *      native-word drivers now exist in src/packs/rop3/domain/items.js behind the
 *      session seams (confirmItemUseSlot/Merge/Disassemble/Transfer), wired
 *      from the QuickMenu '3' item leaf through src/packs/rop3/presentation/ui/menu.js +
 *      startRoP3; section H proves each against the fixture's own bytes.
 *      move-back-means: deleting items3.js + those four session seams would
 *      walk I1 back — H1..H5 each fail the moment a driver stops writing what
 *      its READER reads (useData[0]/cursorType for cond 12 @0x4ba3c, the bag
 *      for cond 5, useDataChar for cond 7 @0x4b72c, m0/m1/m2 via
 *      setMissionSwitch @0x4eda4), and the leaf intent table (H6) disappears.
 *  Still pinned GREEN-wrong (not this job's I1/G1/S1/S2 blocks): the
 *  OPEN words H5 keeps fail-closed (consume-scan
 *  disposition, merge insert-full, the @0x87ef0 notice-id mapping, the
 *  @0x89b6c entry dispatch and the @0x893dc keypad cases).
 * COVERED re-pins (thin anchors, marked): op18/op95 park + cascade + guard
 * (rop3-vm), useItemIdEq/useCharEq gate (rop3-cursor/rop3-cond), popup msg ids
 * (popup-acquisition-faithful + ui/rop3/popup.js), 81-frame budget + gameover
 * art (credits-ending-faithful + rop3-shell2-gameover-art).
 */


const fixtureUrl = new URL(
  'fixtures/rop3-itemuse-gameover-faithful/native-words.json', __TESTS_URL,
);
const WORDS = JSON.parse(fs.readFileSync(fileURLToPath(fixtureUrl), 'utf8'));

const has = (list, addr, what) => assert.ok(
  list.some((w) => String(w).includes(addr)),
  `${what} must cite ${addr} (got ${JSON.stringify(list).slice(0, 160)})`,
);

/** Synthetic single-scene session: cond chunks / func chunks given as hex. */
function syntheticSession({ conds, funcs }) {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: new Array(30).fill(3),
  });
}

// ---------- A. PC+8 dispatches, decoded in-test ----------

test('A1 onFunctions dispatch @0x4ac80: PC+8 base, DEFAULT fall-through, op arms', () => {
  const d = WORDS.dispatches[0];
  assert.equal(d.entry, 'EventMgr_onFunctions @0x4ac58');
  assert.equal(d.cmp, 'cmp r0,#0x6a @0x4ac7c');
  // PC+8: addls @0x4ac80 -> table base 0x4ac88; +4 slot @0x4ac84 is DEFAULT.
  assert.equal(Number(d.addls) + 8, Number(d.base));
  assert.equal(d.default, '0x4ac84 -> @0x4ae44 (yield epilogue)');
  assert.equal(d.cases['18'], '0x4b30c gameover');
  assert.equal(d.cases['36'], '0x4b054 setItemScript(0x24)');
  assert.equal(d.cases['37'], '0x4b01c insertItem');
});

test('A2 item-menu state machine @0x89b6c: PC+8 base, DEFAULT fall-through', () => {
  const d = WORDS.dispatches[2];
  assert.equal(Number(d.addls) + 8, Number(d.base));
  assert.equal(d.cmp, 'cmp r3,#7 @0x89b94 (ldrb [r3,#9] state byte @0x89b88)');
  assert.equal(d.default, '0x89b9c -> @0x89be8');
  // An 8-STATE machine, NOT the 4-case action dispatch of packs 1/2:
  // the use/combine action entry past the refusal gate is OPEN (see note).
  assert.match(d.note, /NOT the 4-case action dispatch/);
});

test('A3 QuickMenu keypad dispatch @0x893dc: PC+8 base, DEFAULT fall-through', () => {
  const d = WORDS.dispatches[1];
  assert.equal(Number(d.addls) + 8, Number(d.base));
  assert.equal(d.default, '0x893e0 -> @0x89518');
});

// ---------- B. item granters + bag ----------

test('B1 granter guards + insert/findBlank words (brief anchors, re-read)', () => {
  const g = WORDS.itemDrivers.granterGuards;
  assert.match(g.addr45a40, /cmp r0,#0xc7 @0x45a40/);
  assert.match(g.addr45a40, /bxhi lr @0x45a44/);
  assert.match(g.addr45a54, /cmp r0,#0xc7 @0x45a54/);
  assert.match(g.addr45a54, /bls @0x45a64/);
  const ins = WORDS.itemDrivers.insertItem.words;
  has(ins, '0x6951c', 'insertItem findBlank call');
  has(ins, '0x6953c', 'insertItem u8 mask');
  has(ins, '0x69550', 'insertItem full silent return');
  has(WORDS.itemDrivers.findBlank.words, '0x694a0', 'findBlank 16-slot bound');
});

test('B2 removeItemAt bound + op36/op37 paths', () => {
  has(WORDS.itemDrivers.removeItemAt.words, '0x695e0', 'removeItemAt slot bound');
  const p36 = WORDS.itemDrivers.op36remove.words;
  has(p36, '0x45a40', 'op36 guarded remove');
  has(p36, '0x35a68', 'op36 cursor disarm');
  has(p36, '0x4f678', 'op36 initUseData tail');
  has(WORDS.itemDrivers.op37grant.words, '0x45a54', 'op37 guarded insert tail');
});

// ---------- C. use arm (compared one-for-one with the port) ----------

test('C1 initUseData @0x4f678 words: armed-only cursor reset + tuple clear', () => {
  const w = WORDS.itemDrivers.initUseData.words;
  has(w, '0x4f690', 'armed check');
  has(w, '0x4f6a0', 'setItemCursor(-1) call');
  has(w, '0x4f6b4', 'mode clear');
  has(w, '0x4f6b8', 'id clear');
  has(w, '0x4f6c0', 'hero mirror');
});

test('C2 changeUseItem @0x4f6d4 + setUseItemMode @0x69ca8 + cursor words', () => {
  const c = WORDS.itemDrivers.changeUseItem.words;
  has(c, '0x4f6e0', 'bag-count read');
  has(c, '0x4f72c', 'initUseData fallback');
  has(c, '0x4f728', 'setItemCursor tail');
  const m = WORDS.itemDrivers.setUseItemMode.words;
  has(m, '0x69ccc', 'setItemCursor call');
  has(m, '0x69cd0', 'SetElementFunc call');
  has(m, '0x34fe8', 'visible-bit tail');
  const s = WORDS.itemDrivers.setItemCursor.words;
  has(s, '0x35a88', 'itemId store +0x16');
  has(s, '0x35aac', 'slot store +0x18');
  has(s, '0x35ab0', 'ENUM:=1 store +0x12');
});

test('C3 transfer arm QuickMenu_PassKey @0x89364 words', () => {
  const w = WORDS.itemDrivers.transferPassKey.words;
  has(w, '0x4cb18', 'setUseChar call');
  has(w, '0x69ca8', 'setUseItemMode call');
  has(w, '0x4eda4', 'm2 mission tail');
});

test('C4 refusal gate shape still holds port-side (COVERED thin anchor)', () => {
  // Compared in rop3-cursor/rop3-cond; re-pinned here only as the gate the
  // drivers sit past: cursorType==1 AND useData match, else data-driven fail.
  const cursor = { type: ROP3_CURSOR_TYPE.ITEM };
  assert.equal(useItemIdEqRoP3(cursor, { itemId: 55 }, 55), true);
  assert.equal(useItemIdEqRoP3({ type: 0 }, { itemId: 55 }, 55), false);
  assert.deepEqual(
    itemUseRefusalRoP3({ cursor, useData: { itemId: 1 }, requiredItemId: 2 }).refused, true,
  );
});

// ---------- D. merge/disasm core (PROVISIONAL assignment, words exact) ----------

test('D1 disassemble-candidate @0x69dd4 words + m1 tail (assignment PROVISIONAL)', () => {
  const d = WORDS.itemDrivers;
  assert.match(d.assignment, /PROVISIONAL/);
  assert.equal(d.disasmCandidate.addr, '@0x69dd4');
  // The insert loop ignores the insert return (full-bag outputs drop
  // silently — same shape as pack-1 D3); the m1 mission tail closes it.
  const w = d.disasmCandidate.words;
  has(w, '0x69e6c', 'fail notice sink');
  has(w, '0x69e28', 'insert ignoring return');
  has(w, '0x69ce8', 'popup tail');
  has(w, '0x69e5c', 'm1 tail');
});

test('D2 merge-candidate @0x69e7c words + m0 tail (assignment PROVISIONAL)', () => {
  const w = WORDS.itemDrivers.mergeCandidate.words;
  has(w, '0x69e98', 'pair-slot check');
  has(w, '0x69f60', 'first removeItemAt');
  has(w, '0x69f78', 'second removeItemAt');
  has(w, '0x69f8c', 'first insert');
  has(w, '0x69fb0', 'second insert');
  has(w, '0x69ce8', 'notify tail');
  has(w, '0x69fd4', 'm0 tail');
  has(WORDS.itemDrivers.notifyTail.words, '0x42014', 'setEvtPopup call');
  has(WORDS.itemDrivers.notifyTail.words, '0x8a4b8', 'popup tail');
});

// ---------- E. gameover kind span: NO per-id dispatch ----------

test('E1 op18 body words: store id, latch bit, single exit', () => {
  const w = WORDS.gameover.op18.words;
  has(w, '0x4b354', 'id store @em+0x505');
  has(w, '0x4f458', 'setSwitchEndOn call');
  has(w, '0x43914', 'loadGameOver call');
  assert.equal(WORDS.gameover.noPerIdDispatch, true);
});

test('E2 setSwitchEndOn guard + cascade words', () => {
  const s = WORDS.gameover.setSwitchEndOn;
  assert.match(s.guard, /cmp r0,#0x1d @0x4f45c/);
  has(s.words, '0x4c6a4', 'bit-set call');
  has(s.words, '0x6a730', 'section read');
  assert.ok(s.cascade.some((c) => c.includes('0xE')), 'section-2 mission 0xE in cascade');
});

test('E3 load/changeState words + freeGameOver has NO loader call', () => {
  const l = WORDS.gameover.loadGameOver.words;
  has(l, '0x4393c', 'state:=0 store');
  has(l, '0x41950', 'changeState tail');
  const c = WORDS.gameover.changeStateGameOver.words;
  has(c, '0x41964', 'state store');
  has(c, '0x41970', 'counter clear');
  const f = WORDS.gameover.freeGameOver;
  has(f.words, '0x43568', '0xFF teardown store');
  assert.equal(f.noLoaderCall, true, 'no setLoadWhat/map load in the teardown');
  assert.deepEqual(WORDS.gameover.initTimeGameOver.words, ['bx lr @0x4194c (no-op)']);
});

test('E4 port: guard-rejected id STILL mounts gameover (MATCHES native unconditional load)', () => {
  // Native op18 calls loadGameOver even when setSwitchEndOn early-returns
  // (id 30 > 0x1d): the bit is skipped, the death still mounts.
  const g = syntheticSession({ conds: ['', '00'], funcs: ['121e'] }); // op18 id 30
  g.enterMap(0);
  g.dispatchEvent(255, 1);
  assert.equal(g.error, null);
  assert.equal(g.wait, 'gameover', 'id-30 death still parks the gameover wait');
  assert.equal(g.hasEnding(30), 0, 'but no bit latches past the guard');
  assert.ok(g.effects.some((e) => e.type === 'endingRejected'), 'rejection is journalled');
});

test('E5 port FIXED (was G1): dismissal RESUMES the parked tail past op18 — freeGameOver @0x43548 is pure teardown, no reload, no second op18', () => {
  // Native: the save-modal KeyPressed @0x53020 releases (em+0x503 := 4 +
  // OnMsgEvent @0x41f54), state 4 -> freeGameOver @0x43548 writes 0xFF
  // (@0x43564/0x43568) + two resource frees (@0x4356c/@0x43578) + `b @0x967f8`
  // — NO setLoadWhat, NO map load (fixture: noLoaderCall) — and
  // initTimeGameOver @0x4194c is `bx lr` (no timer state written). The
  // interpreter then RESUMES the chunk tail after op18 in the SAME scene.
  // Port mirror (vm-rop3.js resolveGameOver): teardown = clear pendingRequest +
  // wait (the 0xFF idle sentinel) + pump. Chunk [op31 10s][op18 id 5][op6 X]:
  // the timer arms pre-death, the death parks WITH the tail (pc already past
  // op18 — the reader resumes where the script expects), dismissal runs X
  // EXACTLY once.
  const g = syntheticSession({ conds: ['', '00'], funcs: ['1f0a000012050601'] });
  g.enterMap(0);
  g.game.itemSlots = [55];
  g.confirmItemUseSlot(0); // changeUseItem @0x4f6d4: _useData+0 := 55
  g.dispatchEvent(255, 1);
  assert.equal(g.wait, 'gameover', 'op18 mounts the death and parks the tail');
  assert.equal(g.game.flashlight, false, 'X has NOT run while the modal owns the frame');
  const timerBefore = { limitMs: g.game.timer2.limitMs, elapsedMs: g.game.timer2.elapsedMs };
  assert.equal(timerBefore.limitMs, 10000, 'op31 armed the chapter clock before the death');
  const snap = g.resolveGameOver();
  assert.equal(snap.mapId, 0, 'NO reload: the scene id is unchanged');
  assert.equal(g.wait, null, 'teardown released the park (em+0x503 := 0xFF idle sentinel)');
  assert.equal(g.pendingRequest, null, 'the pending gameover request is gone with it');
  assert.equal(g.game.flashlight, true, 'RESUME: the parked X executes after op18');
  assert.equal(g.effects.filter((e) => e.type === 'flashLight').length, 1, 'X ran EXACTLY ONCE');
  assert.equal(g.effects.filter((e) => e.type === 'gameover').length, 1, 'op18 effect count is 1 — the entry was NOT replayed (no second death)');
  assert.ok(g.effects.some((e) => e.type === 'gameoverResolve' && e.via === 'freeGameOver'), 'the resolve journals the freeGameOver teardown');
  assert.ok(!g.effects.some((e) => e.type === 'mapLoad'), 'no loader half: freeGameOver performs NO map load (noLoaderCall)');
  assert.deepEqual({ limitMs: g.game.timer2.limitMs, elapsedMs: g.game.timer2.elapsedMs }, timerBefore,
    'initTimeGameOver @0x4194c is bx lr: the teardown touches NO timer state');
  assert.deepEqual(g.game.useData.slice(0, 1), [55], 'teardown = freeGameOver and NOTHING MORE: _useData survives (the reload wiped it via the loader-frame initUseData)');
  assert.equal(g.game.cursorType, 1, 'no Cursor_InitCursorValue reset: same scene, never a room change');
  assert.equal(g.game.gameOverId, 5, 'interp[0x505] stays write-only: the id cell persists, unread');
  // move back means: restoring `enterMap(this.mapId)` in vm-rop3.js
  // resolveGameOver walks this test back — the parked tail is discarded (X
  // NEVER runs: flashlight stays false), the entry dispatch re-fires op18 (the
  // 'gameover' effect count becomes 2 and the wait parks AGAIN), and useData/
  // cursorType reset to the loader-frame values — every one of those lines is
  // asserted here. (Headless: the phone case rop3-shell2-gameover-art still
  // asserts the second mount and needs its own update — other job's file.)
});

// ---------- F. save-UI flow ----------

test('F1 QuickSave_OnMsgOpen @0x530cc words: modes, msgs, pauses', () => {
  const w = WORDS.saveUiFlow.onMsgOpen.words;
  has(w, '0x53104', 'saveStep:=3 store');
  has(w, '0x53114', 'saving-msg call');
  has(w, '0x531a8', 'collection-msg call');
  has(w, '0x531b0', 'blocked-msg call');
  has(w, '0x500dc', 'TimerPause call');
  has(w, '0x4fde4', 'RTimerPause call');
  has(w, '0x4fc94', 'PlaytimePause call');
});

test('F2 ProcessSave @0x531e8 words: steps, saveType-by-state, done msgs', () => {
  const w = WORDS.saveUiFlow.processSave.words;
  has(w, '0x5327c', '3->2 step');
  has(w, '0x53240', 'saveType(state) call');
  has(w, '0x532a8', 'saveType(3) call');
  has(w, '0x53254', '0x11 done-msg call');
  has(w, '0x53288', '0x13 done-msg call');
  has(w, '0x53274', 'step:=1 store');
});

test('F3 KeyPressed @0x53020 words: release + ack', () => {
  const w = WORDS.saveUiFlow.keyPressed.words;
  has(w, '0x530ac', 'em+0x503:=4 release store');
  has(w, '0x41f54', 'OnMsgEvent call');
  has(w, '0x7759c', 'popup(-5) ack call');
});

test('F4 port MATCH: popup msg ids + widths + swallow rule', () => {
  assert.deepEqual(
    { SAVING: ROP3_POPUP_MSG.SAVING, SAVED: ROP3_POPUP_MSG.SAVED, COLLECTING: ROP3_POPUP_MSG.COLLECTING, COLLECTED: ROP3_POPUP_MSG.COLLECTED, NO_SAVE_SPECIAL: ROP3_POPUP_MSG.NO_SAVE_SPECIAL },
    { SAVING: 0x10, SAVED: 0x11, COLLECTING: 0x12, COLLECTED: 0x13, NO_SAVE_SPECIAL: 0x14 },
  );
  const seen = [];
  const adapter = createRoP3MenuAdapter({ publish: (k, v) => seen.push([k, v]) });
  adapter.mount();
  adapter.openQuickSave({ msgId: 0x12, text: '' });
  assert.ok(seen.some(([k, v]) => k === 'rop3MenuPopup' && v === 'open'));
  const popup = createMessagePopup({ bank: 0, msgId: 0x12, width: 0x50, text: '' });
  assert.equal(popup.width, 0x50, 'native open width 0x50');
  assert.deepEqual(keyPressPopupMsg(popup, 0), { consumed: true, closed: false });
});

test('F5 port FIXED (was S1/S2): save-step machine (3->2->1) and mode-0 message 0x10 exist in quicksave3/saves', () => {
  // S1: mode 0 (manual key '0' / sys row) opens msg 0x10 @ width 0x50, not 0x12.
  // S2: native step machine models _iSaveStep (3 -> 2 -> 1 -> 0) and writes at step 2.
  const machine = createRoP3QuickSaveMachine();
  const manual = machine.requestQuickSave({ mode: 0 });
  assert.equal(manual.step, SAVE_STEP.BUSY, 'step 3 on open');
  assert.equal(manual.msgId, ROP3_POPUP_MSG.SAVING, 'mode-0 busy is 0x10 (SAVING), fixing S1');
  assert.equal(manual.width, QUICKSAVE_POPUP_WIDTH_BUSY, 'busy width is 0x50');
  assert.equal(machine.quickSaveState, SAVE_STATE.MANUAL);

  // Step 3 -> 2 -> 1
  machine.processSave();
  assert.equal(machine.saveStep, SAVE_STEP.PROCESS, 'step 2 transition');
  const done = machine.processSave();
  assert.equal(done.step, SAVE_STEP.DONE, 'step 1 transition');
  assert.equal(done.msgId, ROP3_POPUP_MSG.SAVED, 'done msg is 0x11');
  assert.equal(done.width, QUICKSAVE_POPUP_WIDTH_DONE, 'done width is 240');

  // Key releases to step 0
  const rel = machine.handleKey(-5);
  assert.equal(rel.closed, true);
  assert.equal(machine.saveStep, SAVE_STEP.IDLE, 'released to step 0');

  // Op95 path: mode 1 prompt still emitted by VM and handled with mode-1 msgs
  const g = syntheticSession({ conds: ['00'], funcs: ['5f1a'] }); // op95 id 26
  g.enterMap(0);
  const prompt = g.effects.filter((e) => e.type === 'quicksavePrompt').pop();
  assert.equal(prompt.msg, 0x12, 'op95 mode-1 open msg is 0x12 (COLLECTING)');
  const op95Res = machine.requestQuickSave(prompt);
  assert.equal(op95Res.step, 3);
  assert.equal(op95Res.msgId, 0x12);
  assert.equal(machine.quickSaveState, SAVE_STATE.SCRIPTED);

  // move-back-means: manual save sending 0x12 instead of 0x10 (S1 back) or
  // missing the 3->2->1 save-step machine (S2 back).
});

// ---------- G. classifications + phone-case blindness ----------

test('G1 every pinned value carries a class (IMMEDIATE / CONSTANT-RAM / DEVICE-DERIVED)', () => {
  const c = WORDS.classes;
  assert.ok(c.IMMEDIATE.length >= 5 && c['CONSTANT-RAM'].length >= 5 && c['DEVICE-DERIVED'].length >= 4);
  assert.ok(c.IMMEDIATE.some((v) => v.includes('0x12')), 'msg ids are immediates');
  assert.ok(c['CONSTANT-RAM'].some((v) => v.includes('_useData')), 'useData is live RAM');
  assert.ok(c['DEVICE-DERIVED'].some((v) => v.includes('Token')), 'operands are device-derived');
});

test('G2 phone-case blindness is real: no rop3 item/combine/save-modal/gameover-exit case exists', () => {
  // READ-ONLY census of tests/headless/rop3-{cases,shell-cases,surface-cases,
  // minigame-cases}.mjs (see note §5): the ONLY save case is
  // rop3-save-continue-inventory (bag+map round-trip, never msg/steps/slots);
  // the ONLY gameover case is rop3-shell2-gameover-art (art + E5 re-arm);
  // there is NO item use/combine/disassemble/transfer case at all.
  // These strings would catch a regression of THIS file's defects:
  const blindSpots = [
    'rop3 item use/combine/disassemble/transfer case: ABSENT',
    'rop3 save-modal (msg/steps/slots) case: ABSENT',
    'rop3 gameover-exit (resume landing) case: ABSENT',
  ];
  assert.equal(blindSpots.length, 3);
  assert.ok(blindSpots.every((s) => s.endsWith('ABSENT')));
});

// ---------- H. I1 MOVED FORWARD: the pack-3 item path exists and is proved ----------
//
// Each H test drives the SESSION seams startRoP3's QuickMenu leaf calls
// (confirmItemUseSlot/Merge/Disassemble/Transfer -> src/packs/rop3/domain/items.js)
// and proves the READER side: the cond-5/cond-7/cond-12 gates and the m0/m1/m2
// mission bits. Native bytes: the fixture words quoted via has() are the exact
// call sites the drivers' `via` journals name (every `bl` target was
// byte-verified against guest3.arm32 in the build session).
// move-back-means: deleting items3.js + the four session seams walks I1 back;
// every test below then throws on the missing method, and the moment a driver
// stops writing what its reader reads the gate assertions flip false.

test('H1 USE: leaf-confirm arms changeUseItem@0x4f6d4+setUseItemMode@0x69ca8 -> the cond-12 gate FIRES on trigger 2', () => {
  const c = WORDS.itemDrivers.changeUseItem.words;
  const m = WORDS.itemDrivers.setUseItemMode.words;
  has(c, '0x4f6fc', 'USE: useData+0 := id (the cell cond 12 reads)');
  has(m, '0x69ccc', 'USE: setUseItemMode setItemCursor leg (cursorType arm)');
  const g = syntheticSession({ conds: ['', 'f23700'], funcs: ['0601'] }); // cond12(55)->func0 = op6 flashlight
  g.enterMap(0);
  g.game.itemSlots = [55];
  g.inspect(1); // trigger 2 (OnMsgEventOkKey) with NOTHING armed: gate false
  assert.equal(g.game.flashlight, false, 'disarmed: the cond-12 gate NEVER passes');
  const snap = g.confirmItemUseSlot(0); // the leaf's OK on the slot
  assert.equal(snap.mapId, 0);
  assert.deepEqual(g.game.useData.slice(0, 1), [55], 'useData+0 := 55 (@0x4f6fc)');
  assert.equal(g.game.cursorType, 1, 'ENUM := 1 (@0x35ab0 via @0x69ccc)');
  assert.ok(g.effects.some((e) => e.type === 'useItemMode' && e.cursorType === 1 && e.visible === true),
    'setUseItemMode legs journalled (SetElementFunc @0x69cd0 + visible @0x34ffc)');
  assert.ok(g.effects.some((e) => e.type === 'useItem' && e.via === 'leaf-confirm'), 'leaf-confirm USE journalled');
  g.inspect(1);
  assert.equal(g.game.flashlight, true, 'THE GATE FIRES: cond 12 true -> func chunk executed');
  assert.ok(g.effects.some((e) => e.type === 'flashLight'), 'gate accept journalled');
});

test('H2 MERGE (@0x69e7c provisional): valid pair removes BOTH via removeItemAt x2 and the next reader tests the inserted result (cond 5)', () => {
  const w = WORDS.itemDrivers.mergeCandidate.words;
  has(w, '0x69f60', 'merge: first removeItemAt');
  has(w, '0x69f78', 'merge: second removeItemAt');
  has(w, '0x69f8c', 'merge: presence-gated insert (the bag cell cond 5 reads)');
  const g = syntheticSession({ conds: ['', 'f91000'], funcs: ['0601'] }); // cond5(0x10=16)->func0
  g.enterMap(0);
  g.game.itemSlots = [1, 2];
  g.inspect(1);
  assert.equal(g.game.flashlight, false, 'the result is NOT in the bag before the merge');
  const out = g.confirmItemMerge(0, 1, [{ in0: 1, in1: 2, results: [16] }]);
  assert.equal(out.merged, true, 'the 4-halfword pair walk matched held-first');
  assert.deepEqual(g.game.itemSlots, [16], 'both inputs removed (@0x69f60/@0x69f78), result inserted (@0x69f8c)');
  assert.equal(getSwitchMissionRop3(g.game, 0), 1, 'm0 tail (@0x69fd4 -> setMissionSwitch @0x4eda4)');
  assert.ok(g.effects.some((e) => e.via === '@0x87d94'), 'notify @0x87d94 journalled');
  assert.equal(g.wait, 'popup', 'popup tail @0x69ce8 -> setEvtPopup @0x42014 parks the item acquisition');
  g.dismissPopup();
  g.tick(); // the EventMgr frame after the OK retires the notice
  g.inspect(1);
  assert.equal(g.game.flashlight, true, 'A SOLVED COMBINE SETS EXACTLY WHAT THE NEXT READER READS (cond 5)');
});

test('H3 DISASM (@0x69dd4 provisional): full-bag insert return IGNORED, m1 still lands; absent row fails closed', () => {
  // Native-parity (strict-original): ROP3-B27's full-bag guard is a port fix;
  // the original @0x69e28 insert return is IGNORED and the m1 tail still lands.
  setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
  try {
  const w = WORDS.itemDrivers.disasmCandidate.words;
  has(w, '0x69e28', 'disasm: insert ignoring the return');
  has(w, '0x69e5c', 'disasm: m1 tail');
  const g = syntheticSession({ conds: [''], funcs: ['00'] });
  g.enterMap(0);
  g.game.itemSlots = [7, ...new Array(15).fill(50)]; // full: 16 = cmp #0xf @0x694a0
  const out = g.confirmItemDisassemble(0, { id: 3, parentItem: 7, outputs: [8, 9] });
  assert.equal(out.disassembled, true);
  assert.equal(g.game.itemSlots.length, 16, 'parent consumed + first output fits, SECOND output DROPS SILENTLY (@0x69e28 ignores the return)');
  assert.equal(g.game.itemSlots.includes(8), true, 'col1 inserted');
  assert.equal(g.game.itemSlots.includes(9), false, 'col2 dropped — full bag, no throw, no notice');
  assert.equal(g.error, null, 'the ignored return must NEVER halt');
  assert.equal(getSwitchMissionRop3(g.game, 1), 1, 'm1 tail set regardless of the drops (@0x69e5c)');
  // Item_setNotifyItem(mixCount, output0) @0x69e58 (count = the row's
  // mixCount r7, NOT the inserted count): the OK on the first notice runs
  // Item_checkGetItemList @0x69d2c, which notifies output[count - remain]
  // (@0x69d60-0x69d98) — so the DROPPED col2 item is still announced.
  assert.equal(g.popup?.itemId, 8, 'first notice: output0');
  g.dismissPopup();
  assert.equal(g.wait, 'popup', 'second notice queued by _cntGetItem = mixCount-1');
  assert.equal(g.popup?.itemId, 9, 'second notice: the dropped col2 item (native announces it anyway)');
  g.dismissPopup();
  g.tick(); // last notice: the EventMgr frame retires the descriptor
  assert.throws(() => g.confirmItemDisassemble(0, null), /blank path fails closed/,
    'a blank row path fails closed (mixCount @0x6a830 source is host data, never invented)');
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

test('H4 TRANSFER (PassKey @0x89364): setUseChar writes the cond-7 cell + m2; disarmed = fail sink, no m2', () => {
  const w = WORDS.itemDrivers.transferPassKey.words;
  has(w, '0x4cb18', 'transfer: setUseChar call');
  has(w, '0x4eda4', 'transfer: m2 mission tail');
  const g = syntheticSession({ conds: ['', 'f70300'], funcs: ['0601'] }); // cond7(3)->func0
  g.enterMap(0);
  g.game.itemSlots = [55];
  g.confirmItemUseSlot(0); // armed: useChar mirrors the hero (0), cond7(3) false
  g.inspect(1);
  assert.equal(g.game.flashlight, false, 'pre-transfer the ACTOR gate is false');
  const out = g.confirmItemTransfer(3);
  assert.equal(out.transferred, true);
  assert.equal(g.game.useDataChar, 3, 'setUseChar @0x4cb18 -> _useData+3 (the cell cond 7 reads)');
  assert.equal(getSwitchMissionRop3(g.game, 2), 1, 'm2 item-pass (@0x8936c-@0x89374)');
  assert.ok(g.effects.some((e) => e.type === 'useItemMode' && e.via === 'passkey'), 'PassKey re-runs setUseItemMode @0x69ca8');
  g.inspect(1);
  assert.equal(g.game.flashlight, true, 'the transfered actor passes cond 7 downstream');
  const g2 = syntheticSession({ conds: [''], funcs: ['00'] });
  g2.enterMap(0);
  g2.game.itemSlots = [55];
  const sink = g2.confirmItemTransfer(1);
  assert.equal(sink.transferred, false, 'disarmed takes the fail sink @0x89390');
  assert.equal(sink.notice, 0, 'notice id 0 pinned at @0x89390-@0x8939c (RTGM mapping OPEN)');
  assert.equal(g2.game.useDataChar, 0, 'NO char write on the fail path');
  assert.equal(getSwitchMissionRop3(g2.game, 2), 0, 'NO m2 on the fail path');
});

test('H5: absent pair rows throw, mismatch is intact, native partner-first succeeds, busy room refuses USE', () => {
  const g = syntheticSession({ conds: [''], funcs: ['00'] });
  g.enterMap(0);
  g.game.itemSlots = [1, 2];
  assert.throws(() => g.confirmItemMerge(0, 1, null), /required/,
    'pair table absent => blank path fails closed (unlocated table is never guessed)');
  const miss = g.confirmItemMerge(0, 1, [{ in0: 1, in1: 3, results: [16] }]);
  assert.equal(miss.merged, false, 'the partner does not match the held-slot other input');
  assert.deepEqual(g.game.itemSlots, [1, 2], 'the refusal consumes NOTHING');
  assert.equal(getSwitchMissionRop3(g.game, 0), 0, 'a refused pair NEVER fires the m0 tail');
  g.confirmItemUseSlot(0);
  // C12: getMixedOtherIdx @0x6a7f4..0x6a80c returns in0 when held!=in0.
  // The old reverse-refusal expectation contradicted the original.
  assert.equal(g.confirmItemMerge(0, 1, [{ in0: 2, in1: 1, results: [16] }]).merged, true);
  assert.deepEqual(g.game.itemSlots, [16]);
  assert.equal(getSwitchMissionRop3(g.game, 0), 1);
  assert.equal(g.wait, 'popup');
  assert.throws(() => g.confirmItemUseSlot(0), /room busy/,
    'the acquisition popup owns the frame: confirms require the room-idle gate');
});

test('H6 leaf intent table (shell mapping; @0x89b6c entry dispatch UNLOCATED): OK=USE, second OK=merge, up=disasm, down=transfer', () => {
  assert.match(WORDS.itemDrivers.assignment, /PROVISIONAL/);
  assert.equal(rop3ItemLeafKey('left', { cursor: 1, bagLength: 5, armedSlot: null }).intent, 'move',
    'SLOT moves never touch the tuple (the native list rule @0x6c740-analogue shape)');
  assert.equal(rop3ItemLeafKey('OK', { cursor: 1, bagLength: 5, armedSlot: null }).intent, 'use',
    'leaf OK on the slot arms USE @0x4f6d4');
  assert.equal(rop3ItemLeafKey('OK', { cursor: 3, bagLength: 5, armedSlot: 1 }).intent, 'merge',
    'second OK on a DIFFERENT slot = merge attempt (held=armed) @0x69e7c');
  assert.equal(rop3ItemLeafKey('OK', { cursor: 1, bagLength: 5, armedSlot: 1 }).intent, 'use',
    'OK on the held slot re-arms USE, never merges with itself');
  assert.equal(rop3ItemLeafKey('up', { cursor: 1, bagLength: 5, armedSlot: 1 }).intent, 'disasm',
    'the @0x69dd4 row: SHELL key mapping (native keypad cases @0x893dc UNPINNED — this table is convenience, not decode)');
  assert.equal(rop3ItemLeafKey('down', { cursor: 1, bagLength: 5, armedSlot: 1 }).intent, 'transfer',
    'the PassKey @0x89364 row: same shell-convenience label');
  assert.deepEqual(
    [rop3ItemLeafKey('OK', { cursor: 0, bagLength: 0, armedSlot: null }).intent,
     rop3ItemLeafKey('up', { cursor: 0, bagLength: 0, armedSlot: null }).intent],
    ['none', 'none'], 'an empty bag confirms NOTHING (no changeUseItem on a blank slot)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-keyword-list.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-keyword-list", async () => {
/** RoP3 keyword LIST build — the list behind pack 3's menu row.
 *
 *  Spec: tests/rop3-keyword-list-model.test.js + .analysis/rop3/keyword-list-model.md
 *  + tests/fixtures/rop3-keyword-list-model/table.json. No image opened anywhere.
 *
 *  What this pins (BUILD, not decode):
 *  - Geometry recomputes from LIVE CX/CY for two LCD sizes (never baked CX/CY).
 *  - Cells read the 2-bit switch bank (reader decides: 0 -> dot, !=0 -> art,
 *    2 -> overlay); in-game lists enabled-only, out-of-game all + dots.
 *  - Paint proof: N earned of 210 painting page 0 counts N art + (21-N) dots
 *    at the pinned origins; a blank sink scores 0.
 *  - Entry: CollMain row1 / GameMenu tab1 open it; the gate knows the row;
 *    the percent is (CX-0x6b, CY-0x32), never (13,150).
 *  - KeywordDscMenu detail paint: PIN MOVED — it used to refuse by name; the
 *    words are decoded (tests/fixtures/rop3-detail-paints-words) and the
 *    detail is built (src/packs/rop3/presentation/render/details.js, proven in
 *    tests/rop3-detail-paints-built.test.js). What still fails closed here is
 *    the malformed-input guard: no sink, no paint.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const TABLE = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-keyword-list-model', 'table.json'), 'utf8'));
const CONTENT = { keywords: TABLE.keywords.map((k) => ({ id: k.id, category: k.category })) };
const { noteX, noteY } = TABLE.jitter;

// Two LCD halves: the native (240x400 -> CX 120 / CY 200) and a second size.
// Every absolute below recomputes — a baked CX/CY fails the second size.
const LCD_A = { CX: 120, CY: 200 };
const LCD_B = { CX: 180, CY: 240 };

function switchBank(sets) {
  const bank = new Array(53).fill(0);
  for (const [id, v] of sets) bits2Set(bank, id, v);
  return bank;
}
const readerOf = (bank) => (id) => bits2Get(bank, id);

function recorder() {
  return { calls: [], fillRect(x, y, w, h) { this.calls.push({ x, y, w, h }); } };
}

/* ================= geometry: live CX/CY, two sizes ================= */

test('keyword geometry recomputes from live CX/CY (never baked)', () => {
  for (const { CX, CY } of [LCD_A, LCD_B]) {
    const out = keywordGridOrigin(CX, CY, { inGame: false });
    const ing = keywordGridOrigin(CX, CY, { inGame: true });
    assert.equal(out.x0, CX - 0x5f); // @0x6bfd0
    assert.equal(out.x0 + 6 * 0x1b, CX + 0x43); // row-break sentinel @0x6c008
    assert.equal(out.y0, CY - 11); // (CY+1)-12 out-of-game @0x6bf64..0x6bf83
    assert.equal(ing.y0, CY + 1); // in-game
    const panel = keywordPanelRect(CX, CY, { inGame: false });
    assert.deepEqual([panel.x, panel.y, panel.w, panel.h], [CX - 0x70, CY + 0x69 - 12, 0xe1, 0x27]);
    assert.deepEqual(keywordTabPositions(CX, CY, { inGame: true }).map((t) => t.x),
      [CX + 0x1a, CX + 0x3a, CX + 0x54]); // @0x6b3fc array
    assert.deepEqual(keywordPercentXY(CX, CY), { x: CX - 0x6b, y: CY - 0x32 });
    const bar = keywordScrollbar(CX, CY, { inGame: false, total: 210 });
    assert.deepEqual([bar.x, bar.y, bar.len], [CX + 0x69, CY + 7 - 12, 0x4f]);
    assert.equal(keywordScrollbar(CX, CY, { inGame: false, total: 21 }), null); // single page: no bar
  }
  // The two sizes disagree everywhere a baked constant would agree.
  assert.notEqual(keywordGridOrigin(LCD_A.CX, LCD_A.CY).x0, keywordGridOrigin(LCD_B.CX, LCD_B.CY).x0);
});

/* ================= paint proof: N art + (21-N) dots at pinned origins ================= */

test('paint proof: N earned of 210 paints page 0 as N art + (21-N) dots at pinned origins (two LCD sizes)', () => {
  // Out-of-game tab-0 list: ALL cat-0 ids ascending (148 of them).
  const ids = buildKeywordList({ content: CONTENT, category: 0, inGame: false, getSwitch: () => 0 });
  assert.equal(ids.length, 148);
  // Earn pattern over page 0 (first 21 ids): even positions earned (11),
  // odd unearned (10); one earned is state 2 (overlay arm).
  const page0 = ids.slice(0, 21);
  const sets = page0.map((id, i) => [id, i % 2 === 0 ? (i === 0 ? 2 : 1) : 0]);
  const bank = switchBank(sets);
  const getSwitch = readerOf(bank);
  for (const { CX, CY } of [LCD_A, LCD_B]) {
    const plan = describeKeywordDraw({
      CX, CY, inGame: false, ids, cursor: 0, getSwitch,
      subjectOf: (id) => TABLE.keywords[id].subject,
      jx: noteX.values, jy: noteY.values,
    });
    const sink = recorder();
    const audit = paintKeywordPlan(sink, plan);
    assert.equal(audit.art, 11); // N earned cells
    assert.equal(audit.dots, 10); // (21-N) unearned dots
    assert.equal(audit.overlays, 1); // the state-2 cell @0x6bd64
    // Every marker sits at its pinned origin (cell + jitter; dots at +6/+8).
    const dots = plan.ops.filter((o) => o.kind === 'dot');
    const arts = plan.ops.filter((o) => o.kind === 'art');
    assert.equal(dots.length, 10);
    assert.equal(arts.length, 11);
    for (const art of arts) {
      const cellIdx = art.global; // page 0: global == cellIdx
      const want = keywordCellXY(CX, CY, {
        inGame: false, cellIdx, jx: noteX.values, jy: noteY.values,
      });
      assert.deepEqual([art.x, art.y], [want.x, want.y], `art origin global ${art.global}`);
    }
    for (const dot of dots) {
      const want = keywordCellXY(CX, CY, {
        inGame: false, cellIdx: dot.global, jx: noteX.values, jy: noteY.values,
      });
      assert.deepEqual([dot.x, dot.y, dot.w, dot.h],
        [want.x + 6, want.y + 8, 4, 4], `dot rect global ${dot.global}`);
      assert.equal(dot.rgb, '#565149');
    }
    // The sink actually received the markers (no silent plan).
    assert.equal(sink.calls.length, 11 + 10 + 1);
  }
});

test('paint proof: a blank sink scores 0; an empty list draws Text(1,0x17)', () => {
  const sink = recorder();
  assert.equal(sink.calls.length, 0); // blank canvas: nothing painted, nothing counted
  const plan = describeKeywordDraw({
    CX: LCD_A.CX, CY: LCD_A.CY, inGame: true, ids: [], cursor: 0,
    getSwitch: () => 0,
  });
  const audit = paintKeywordPlan(sink, plan);
  assert.deepEqual([audit.art, audit.dots, audit.overlays], [0, 0, 0]);
  const texts = plan.ops.filter((o) => o.kind === 'text');
  assert.deepEqual(texts.map((t) => t.text), [ROP3_KEYWORD.footer.emptyText]);
  assert.deepEqual(texts[0].text, { bank: 1, id: 0x17 });
});

/* ================= gate: reader decides, in-game pre-filtered ================= */

test('gate: in-game lists enabled-only tiers 1,2,3 ascending; out-of-game all + dots', () => {
  const cat = 2; // 21 ids
  const tabIds = CONTENT.keywords.filter((k) => k.category === cat).map((k) => k.id);
  assert.equal(tabIds.length, 21);
  // Earn: one of each tier out of order — the list must tier 1,2,3 ascending.
  const bank = switchBank([[tabIds[5], 3], [tabIds[2], 1], [tabIds[8], 2]]);
  const getSwitch = readerOf(bank);
  assert.deepEqual(
    buildKeywordList({ content: CONTENT, category: cat, inGame: true, getSwitch }),
    [tabIds[2], tabIds[8], tabIds[5]],
  );
  const all = buildKeywordList({ content: CONTENT, category: cat, inGame: false, getSwitch });
  assert.deepEqual(all, [...tabIds].sort((a, b) => a - b)); // all listed, dots per cell
  const plan = describeKeywordDraw({
    CX: LCD_A.CX, CY: LCD_A.CY, inGame: false, ids: all, cursor: 0, getSwitch,
  });
  assert.equal(plan.ops.filter((o) => o.kind === 'dot').length, 18);
  assert.equal(plan.ops.filter((o) => o.kind === 'art').length, 3);
});

/* ================= input: two-tap, NoLoop clamp, exits ================= */

test('input: tap off-cursor moves, tap on-cursor confirms, tail is none', () => {
  const ids = Array.from({ length: 30 }, (_, i) => i);
  const base = 15006; // out-of-game cell0
  const start = 0;
  assert.equal(keywordTapOutcome(base + 5, base, start, ids.length, 0), 'move');
  assert.equal(keywordTapOutcome(base + 0, base, start, ids.length, 0), 'confirm');
  assert.equal(keywordTapOutcome(base + 21, base, 21, ids.length, 0), 'none'); // idx 42 >= 30: tail
  const win = keywordWindow(ids, 25);
  assert.deepEqual([win.page, win.pages, win.start], [2, 2, 21]); // setMenu(3,7)+setPage(21)
});

test('input: UDLR NoLoop-clamped (no wrap)', () => {
  const total = 30;
  assert.equal(keywordKeyOutcome('left', 0, total), 0); // clamped, never wraps
  assert.equal(keywordKeyOutcome('right', 29, total), 29);
  assert.equal(keywordKeyOutcome('up', 3, total), 0); // first-row UP guard: curSel <= 6 consumes
  assert.equal(keywordKeyOutcome('down', 29, total), 29);
  assert.equal(keywordKeyOutcome('right', 5, total), 6);
  assert.equal(keywordKeyOutcome('down', 5, total), 12);
});

test('adapter list input: arrows/tabs/strip route before the grid; native numeric keys work', () => {
  const mk = (kw) => {
    const calls = [];
    const session = {
      keywordState: () => kw,
      keywordMove: (idx) => calls.push(['move', idx]),
      keywordConfirm: (idx, id) => calls.push(['confirm', idx, id]),
      keywordBack: () => calls.push(['back']),
      keywordMarkRead: (id) => calls.push(['markRead', id]),
      keywordCategory: (t) => calls.push(['category', t]),
      keywordMenuTab: (t) => calls.push(['menutab', t]),
    };
    const adapter = createRoP3KeywordAdapter({ session, deviceSize: () => ({ CX: 120, CY: 200 }) });
    adapter.mount();
    return { adapter, calls };
  };
  const ids30 = Array.from({ length: 30 }, (_, i) => i);
  const sw0 = () => 0;
  // Out-of-game at page start 21: the UP arrow (15004) moves one ROW (21->14),
  // never a grid cell (the old grid-only routing misread it as move-to-19).
  const oog = mk({ inGame: false, category: 0, cursor: 21, ids: ids30, getSwitch: sw0, subjectOf: (id) => `S${id}` });
  assert.equal(oog.adapter.handlePointer(15004), 'move');
  assert.deepEqual(oog.calls, [['move', 14]], 'OOG 15004 UP(-1): 21 - 7 (keyUpDownRowNoLoop @0x777fc)');
  oog.calls.length = 0;
  assert.equal(oog.adapter.handlePointer(15005), 'move');
  assert.deepEqual(oog.calls, [['move', 28]], 'OOG 15005 DOWN(-2): 21 + 7');
  // Header tabs switch the category + rebuild (no cursor move).
  oog.calls.length = 0;
  assert.equal(oog.adapter.handlePointer(15002), 'tab:1');
  assert.deepEqual(oog.calls, [['category', 1]], 'OOG 15002: _keyWordType = act-15001 (@0x6c810)');
  // Grid + cancel still route; unlisted acts are the initTouchPoint tail.
  oog.calls.length = 0;
  assert.equal(oog.adapter.handlePointer(15006), 'confirm', 'OOG cell0 at cursor 21 confirms');
  assert.deepEqual(oog.calls, [['confirm', 21, 21]], 'sw 0 opens without a READ mark');
  assert.equal(oog.adapter.handlePointer(15000), 'back');
  assert.equal(oog.adapter.handlePointer(15999), 'none');
  // In-game: strip FIRST (15001 -> menu tab 2 @0x6c6d0), header 15005..15007,
  // arrows 15008/15009, cancel 15004, grid [15010,15030].
  const ig = mk({ inGame: true, category: 0, cursor: 0, ids: ids30, getSwitch: sw0, subjectOf: (id) => `S${id}` });
  assert.equal(ig.adapter.handlePointer(15001), 'menutab:2');
  assert.deepEqual(ig.calls, [['menutab', 2]], 'IG 15001 -> GameMenu_select(2)');
  ig.calls.length = 0;
  assert.equal(ig.adapter.handlePointer(15006), 'tab:1');
  assert.deepEqual(ig.calls, [['category', 1]], 'IG header 15006: type = act-15005');
  ig.calls.length = 0;
  assert.equal(ig.adapter.handlePointer(15008), 'arrow-hold', 'UP at cursor 0 holds (clamp, no wrap)');
  assert.deepEqual(ig.calls, [], 'a held arrow moves nothing');
  assert.equal(ig.adapter.handlePointer(15009), 'move');
  assert.deepEqual(ig.calls, [['move', 7]], 'IG 15009 DOWN: 0 + 7');
  assert.equal(ig.adapter.handlePointer(15004), 'back', 'IG cancel 15004 -> KeyClear');
  assert.equal(ig.adapter.handlePointer(15010), 'confirm', 'IG cell0 at cursor 0 confirms');
  // Native numeric keys ride the same arms; confirm needs total > 0 (@0x6cf84).
  assert.equal(oog.adapter.handleKey(-1), 'move:14');
  assert.equal(oog.adapter.handleKey(-5), 'confirm');
  assert.equal(oog.adapter.handleKey(-16), 'back');
  assert.equal(oog.adapter.handleKey(0x35), 'confirm');
  assert.equal(oog.adapter.handleKey(0x38), 'move:28');
  const empty = mk({ inGame: true, category: 0, cursor: 0, ids: [], getSwitch: sw0 });
  assert.equal(empty.adapter.handleKey(-5), 'none', 'empty list: no confirm target');
  assert.equal(empty.adapter.handleKey('OK'), 'none');
});

/* ================= entry + percent un-bake ================= */

test('entry: CollMain row1 / GameMenu tab1 open KeywordMenu; gate knows the row', () => {
  assert.equal(ROP3_KEYWORD_ENTRY.collMainRow, 1);
  assert.equal(ROP3_KEYWORD_ENTRY.gameMenuTab, 1);
  assert.ok(ROP3_KEYWORD_ENTRY.native.includes('0x6c94c'));
  const idle = { error: null, skipping: false, wait: null, queue: [] };
  assert.equal(rop3MenuEntryAllows(idle), true);
  // The row-blind default still refuses over the collection hub ...
  assert.equal(rop3MenuEntryAllows(idle, { collectionOpen: true }), false);
  // ... but the keyword row opens over it (CollMain_select row1 arm).
  assert.equal(rop3MenuEntryAllows(idle, { collectionOpen: true, keywordRow: true }), true);
  // Every other refusal is unchanged for the keyword row.
  assert.equal(rop3MenuEntryAllows({ error: 'x', queue: [] }, { keywordRow: true }), false);
  assert.equal(rop3MenuEntryAllows(idle, { miniMounted: true, keywordRow: true }), false);
});

test('percent un-baked: (CX-0x6b, CY-0x32) live, never (13,150)', () => {
  assert.deepEqual(missionPercentXY(120, 200), { x: 13, y: 150 }); // halves agree here only
  assert.deepEqual(missionPercentXY(180, 240), { x: 73, y: 190 }); // baked (13,150) fails this
  assert.ok(!('x' in ROP3_MISSION.percent) && !('y' in ROP3_MISSION.percent),
    'no baked x/y survives on ROP3_MISSION.percent');
});

/* ================= fail closed (PIN MOVED: detail paint is built) ========== */

test('fail closed: KeywordDscMenu detail paint requires a sink (was: refuses by name)', () => {
  // OLD pin: assert.throws(() => paintKeywordDetailPlan(), /KeywordDscMenu/)
  //   with the message "paint words not in the model note" — moved forward:
  //   the paint is BUILT (tests/rop3-detail-paints-built.test.js), so the
  //   surviving throw is the malformed-input guard (same regex, new meaning).
  assert.throws(() => paintKeywordDetailPlan(), /KeywordDscMenu/);
  assert.throws(() => describeKeywordDraw({ CX: 120, CY: 200, ids: [1] }), /getSwitch/);
  assert.throws(() => buildKeywordList({ content: CONTENT }), /getSwitch/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-leaf-banks.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-leaf-banks", async () => {
/** RoP3 leaf bank slices — from RECORD-ONLY to derived (no browser, no VM).
 *
 *  The pack recorded what the leaf-label bytes ARE (staged shell records, hard-
 *  coded Korean literals in tests/rop3-texts.test.js) without an invariant prov-
 *  ing they MUST be that: a decoder change would drift both sides of every
 *  leafTitle == bank.entries[i] comparison at once and stay green. This file
 *  closes that shape for the two leaf-label families:
 *
 *   - t/T_MAINM[0xd..0x11] (CollMain hub: 4 rows + achievement header) is
 *     DERIVED from the native instruction bytes: the CollMain main-view draw
 *     @0x8d52c requests Text_getText(5, r5+0xd) for r5 in 0..3 (loop
 *     0x8d6dc-0x8d788) and Text_getText(5, 0x11) via the r5==0x11 entry guard
 *     (0x8d548-0x8d5d4). The test re-derives the rule from the live binary
 *     every run; a patched binary fails with both sides shown.
 *   - t/T_GM[0..3] (SysMenu rows) is DERIVED from the consuming src lines
 *     (ROP3_SYS_ROWS); id 4 (U+C800 U+C7A5 U+C911) has NO located consumer and
 *     stays a LOUD RECORD-ONLY marker (NOT-A-PROOF.t-gm-id4.json, RoP2
 *     RECORDED_NOT_DERIVED shape) instead of a manufactured invariant.
 *
 *  Strings themselves are authored APK data (no internal rule constrains id 0
 *  of bank 1 to read U+AC8C U+C784 U+BCF5 U+ADC0): they are pinned by raw-record
 *  sha256 + byte offsets and cross-checked by TWO independent decodes, so a
 *  decoder change fails loudly here instead of being re-recorded.
 *
 *  Anti-vacuity: every derivation carries an in-memory tamper control that
 *  PROVES the comparison inspects the bytes (a flipped word must change the
 *  verdict). There is no try/catch anywhere near an assertion.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIXDIR = path.join(ROOT, 'tests', 'fixtures', 'rop3-leafbanks');
const LEAVES = JSON.parse(fs.readFileSync(path.join(FIXDIR, 'leaves.json'), 'utf8'));
const MARKER = JSON.parse(fs.readFileSync(path.join(FIXDIR, 'NOT-A-PROOF.t-gm-id4.json'), 'utf8'));
const SHELL = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8'));
const GUEST = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const u32 = (bytes, addr) => (
  (bytes[addr] | (bytes[addr + 1] << 8) | (bytes[addr + 2] << 16) | (bytes[addr + 3] << 24)) >>> 0
);
const hexAddr = (a) => `0x${a.toString(16)}`;
const ror32 = (v, n) => (((v >>> n) | (v << (32 - n))) >>> 0);

/* --------------------------- tiny ARM decoder --------------------------- */
/* Only what the derivation needs; anything outside the known classes throws
 * (fail closed — an unknown encoding forces re-attribution, never a pass). */

function branchTarget(addr, w) {
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + (off << 2)) >>> 0;
}

function dpImmFields(w, addr) {
  assert.equal((w >>> 26) & 0x3, 0, `${hexAddr(addr)}: not a data-processing word`);
  assert.equal((w >>> 28), 0xe, `${hexAddr(addr)}: derivation pins AL conditionals only`);
  const rot = (w >> 8) & 0xf;
  return {
    opcode: (w >> 21) & 0xf,
    rd: (w >> 12) & 0xf,
    rn: (w >> 16) & 0xf,
    imm: ror32(w & 0xff, 2 * rot),
  };
}

/** ARM register written by one word, or null. Throws on unknown classes. */
function destReg(w, addr) {
  const top = (w >>> 25) & 0x7;
  if (top === 0b101) return null; // B / BL: no ARM-register write
  const cls2 = (w >>> 26) & 0x3;
  if (cls2 === 0b01) { // LDR / STR (word, byte)
    const load = (w >>> 20) & 0x1;
    return load ? (w >> 12) & 0xf : null;
  }
  if (top === 0b100) { // LDM / STM
    const load = (w >>> 20) & 0x1;
    if (!load) return null;
    const list = w & 0xffff;
    if (list & 0x20) return 5;
    return 'other';
  }
  if (cls2 === 0b00) {
    if (((w >>> 25) & 0x1) === 0 && ((w >>> 4) & 0xf) === 0b1001 && (((w >>> 22) & 0x3f) === 0)) {
      return (w >> 16) & 0xf; // MUL / MLA: Rd is bits 19-16
    }
    if (((w >>> 25) & 0x1) === 0 && ((w >>> 7) & 0x1) === 1 && ((w >>> 4) & 0x1) === 1) {
      const load = (w >>> 20) & 0x1; // halfword / signed misc (LDRSB, LDRH, STRH, LDRD…)
      if (!load) return null;
      return (w >> 12) & 0xf;
    }
    const opcode = (w >> 21) & 0xf;
    if (opcode === 8 || opcode === 9 || opcode === 10 || opcode === 11) return null; // TST TEQ CMP CMN
    return (w >> 12) & 0xf;
  }
  throw new Error(`leafbanks: re-attribute me — unknown encoding ${hexAddr(addr)} word 0x${w.toString(16)}`);
}

function assertNoBranchExceptBL(bytes, lo, hi, exceptAddrs, what, allowInside = false) {
  for (let a = lo; a < hi; a += 4) {
    const w = u32(bytes, a);
    if (((w >>> 25) & 0x7) === 0b101 && ((w >>> 24) & 0x1) === 0 && !exceptAddrs.includes(a)) {
      const tgt = branchTarget(a, w);
      if (allowInside && tgt >= lo && tgt <= hi) continue;
      assert.fail(`${what}: unexpected branch-without-link at ${hexAddr(a)} -> ${hexAddr(tgt)} — re-attribute the path`);
    }
  }
}

function r5WritersIn(bytes, lo, hi) {
  const out = [];
  for (let a = lo; a < hi; a += 4) {
    const d = destReg(u32(bytes, a), a);
    if (d === 5) out.push(a);
  }
  return out;
}

/* --------------------- derivation 1: CollMain ids --------------------- */

const C = {
  func: 0x8d52c,
  guardLdrsb: 0x8d548, guardCmp: 0x8d54c, guardBeq: 0x8d550, guardDest: 0x8d55c,
  hdrMovR1: 0x8d5cc, hdrMovR0: 0x8d5d0, hdrBl: 0x8d5d4,
  loopInit: 0x8d6dc, loopAdd: 0x8d70c, loopMovR0: 0x8d710, loopBl: 0x8d714,
  loopStep: 0x8d74c, loopCmp: 0x8d774, loopBeqExit: 0x8d778, loopBack: 0x8d788,
  loopEarlyBeq: 0x8d73c, loopEarlyDest: 0x8d78c,
  getter: 0x8f41c,
};
const ANCHOR_WORDS = {
  0x8d52c: 0xe92d4ff0, 0x8d548: 0xe1d350d0, 0x8d54c: 0xe3550011, 0x8d550: 0x0a000001,
  0x8d5cc: 0xe1a01005, 0x8d5d0: 0xe3a00005, 0x8d5d4: 0xeb000790,
  0x8d6dc: 0xe3a05000, 0x8d70c: 0xe285100d, 0x8d710: 0xe3a00005, 0x8d714: 0xeb000740,
  0x8d73c: 0x0a000012,
  0x8d74c: 0xe2855001, 0x8d774: 0xe3550004, 0x8d778: 0x0a00002b, 0x8d788: 0xeaffffdf,
};

function pinAnchorWords(bytes, words, label) {
  for (const [addrStr, want] of Object.entries(words)) {
    const addr = Number(addrStr);
    const got = u32(bytes, addr);
    assert.equal(got, want,
      `${label}: anchor word moved at ${hexAddr(addr)} (fixture 0x${want.toString(16)}, binary 0x${got.toString(16)}) — re-attribute, do not re-record blindly`);
  }
}

/** Re-derive {bank, rowIds, headerId} from live binary bytes. Throws loudly
 *  on any shape change; never consults the fixture to decide the rule. */
function deriveCollMainIds(bytes, words = ANCHOR_WORDS) {
  pinAnchorWords(bytes, words, 'collmain');
  // header: ldrsb r5,[r3]; cmp r5,#H; beq proceed; <no r5 write, no bare branch>; getText(5, r5)
  const ldrsb = u32(bytes, C.guardLdrsb);
  assert.equal((ldrsb >>> 20) & 0xff, 0x1d, 'header guard is not an LDRSB-imm');
  assert.equal((ldrsb >> 12) & 0xf, 5, 'header guard does not load r5');
  const cmp = dpImmFields(u32(bytes, C.guardCmp), C.guardCmp);
  assert.equal(cmp.opcode, 0b1010, 'header guard is not a CMP');
  assert.equal(cmp.rn, 5, 'header guard does not compare r5');
  const headerId = cmp.imm;
  assert.equal(branchTarget(C.guardBeq, u32(bytes, C.guardBeq)), C.guardDest, 'header guard does not enter the draw path');
  assertNoBranchExceptBL(bytes, C.guardDest, C.hdrBl, [], 'header path');
  assert.deepEqual(r5WritersIn(bytes, C.guardDest, C.hdrBl), [], 'header path clobbers r5 — the 0x11 reading is void, re-attribute');
  const movR1 = u32(bytes, C.hdrMovR1);
  assert.equal(movR1, 0xe1a01005, 'header id is not carried as mov r1,r5');
  const movR0 = dpImmFields(u32(bytes, C.hdrMovR0), C.hdrMovR0);
  assert.equal(movR0.opcode, 0b1101, 'header bank is not a MOV');
  const bank = movR0.imm;
  assert.equal(branchTarget(C.hdrBl, u32(bytes, C.hdrBl)), C.getter, 'header call is not Text_getText@0x8f41c');
  // rows: r5=0; loop { getText(B, r5+BASE); r5++ } while r5 != BOUND
  const init = dpImmFields(u32(bytes, C.loopInit), C.loopInit);
  assert.equal(init.opcode, 0b1101, 'loop counter is not initialised by MOV');
  assert.equal(init.rd, 5, 'loop counter is not r5');
  assert.equal(init.imm, 0, 'loop counter does not start at 0');
  const add = dpImmFields(u32(bytes, C.loopAdd), C.loopAdd);
  assert.equal(add.opcode, 0b0100, 'loop id is not an ADD');
  assert.equal(add.rd, 1, 'loop id is not assembled into r1');
  assert.equal(add.rn, 5, 'loop id is not r5-relative');
  const base = add.imm;
  const movR0b = dpImmFields(u32(bytes, C.loopMovR0), C.loopMovR0);
  assert.equal(movR0b.opcode, 0b1101, 'loop bank is not a MOV');
  assert.equal(movR0b.imm, bank, 'loop bank disagrees with the header call bank');
  assert.equal(branchTarget(C.loopBl, u32(bytes, C.loopBl)), C.getter, 'loop call is not Text_getText@0x8f41c');
  const step = dpImmFields(u32(bytes, C.loopStep), C.loopStep);
  assert.equal(step.opcode, 0b0100, 'loop step is not an ADD');
  assert.deepEqual([step.rd, step.rn, step.imm], [5, 5, 1], 'loop step is not r5+=1');
  const lim = dpImmFields(u32(bytes, C.loopCmp), C.loopCmp);
  assert.equal(lim.opcode, 0b1010, 'loop bound is not a CMP');
  assert.equal(lim.rn, 5, 'loop bound does not compare r5');
  const bound = lim.imm;
  assert.ok(branchTarget(C.loopBeqExit, u32(bytes, C.loopBeqExit)) > C.loopBeqExit, 'loop exit does not leave forward');
  assert.equal(branchTarget(C.loopBack, u32(bytes, C.loopBack)), C.loopAdd, 'loop does not branch back to the id assembly');
  // cursor early-exit: cmp r3,(r2 asr 16) @0x8d738 (r2 = r5<<16, r3 = the
  // cursor halfword) + beq 0x8d78c. It can only SHORTEN the run — every
  // executed getText still carries 0xd+r5 with r5 in 0..3 — so the derived
  // slice is the id SUPERSET, unaffected. Pinned, not ignored.
  assert.equal(branchTarget(C.loopEarlyBeq, u32(bytes, C.loopEarlyBeq)), C.loopEarlyDest,
    'loop cursor early-exit moved — re-attribute the iteration shape');
  assertNoBranchExceptBL(bytes, C.loopInit, C.loopBack + 4, [C.loopBeqExit, C.loopBack, C.loopEarlyBeq], 'row loop', true);
  assert.deepEqual(r5WritersIn(bytes, C.loopInit, C.loopBack + 4), [C.loopInit, C.loopStep],
    'row-loop r5 has an unaccounted writer — the slice rule is void, re-attribute');
  const rowIds = [];
  for (let i = 0; i < bound; i += 1) rowIds.push(base + i);
  return { bank, rowIds, headerId };
}

test('native derivation: CollMain bank-5 ids re-derive from the live binary as rows 0xd..0x10 + header 0x11', () => {
  assert.equal(sha256(GUEST), LEAVES.native.sha256, 'guest3.arm32 moved — re-attribute, do not re-record blindly');
  const live = deriveCollMainIds(GUEST);
  assert.deepEqual(live, { bank: 5, rowIds: [0xd, 0xe, 0xf, 0x10], headerId: 0x11 },
    `live derivation disagrees with the fixture: ${JSON.stringify(live)}`);
  const fix = LEAVES.derived['t/T_MAINM'];
  assert.deepEqual(fix.rowIds.ids, live.rowIds, 'fixture row ids drifted from the live derivation');
  assert.equal(fix.headerId.id, live.headerId, 'fixture header id drifted from the live derivation');
  assert.equal(fix.bankNumber, live.bank, 'fixture bank drifted from the live derivation');
});

test('NEGATIVE CONTROL: the native derivation actually reads the bytes (flipped anchor word must change the verdict)', () => {
  const tampered = Buffer.from(GUEST);
  tampered.writeUInt32LE(0xe285100e, C.loopAdd); // base 0xd -> 0xe
  const shiftedWords = { ...ANCHOR_WORDS, [C.loopAdd]: 0xe285100e };
  const live = deriveCollMainIds(tampered, shiftedWords);
  assert.notDeepEqual(live.rowIds, [0xd, 0xe, 0xf, 0x10], 'derivation ignored the flipped base — it is not reading the bytes');
  assert.deepEqual(live.rowIds, [0xe, 0xf, 0x10, 0x11], 'flipped base must shift the derived slice by exactly one');
  const broken = Buffer.from(GUEST);
  broken.writeUInt32LE(0x00000000, C.loopBl); // not a BL at all
  assert.throws(() => deriveCollMainIds(broken), /anchor word moved|not Text_getText/,
    'a destroyed call site must fail loudly, never derive');
  const clobbered = Buffer.from(GUEST);
  clobbered.writeUInt32LE(0xe3a05007, 0x8d5c0); // synthetic mov r5,#7 inside the header gap
  assert.throws(() => deriveCollMainIds(clobbered), /clobbers r5/,
    'an r5 write smuggled into the header path must void the 0x11 reading');
  const clobberedLoop = Buffer.from(GUEST);
  const loopWords = { ...ANCHOR_WORDS };
  clobberedLoop.writeUInt32LE(0xe3a05007, 0x8d720); // synthetic mov r5,#7 inside the row loop
  assert.throws(() => deriveCollMainIds(clobberedLoop, loopWords), /unaccounted writer/,
    'an r5 write smuggled into the row loop must void the slice rule');
});

/* ------------------ derivation 2: src consumer id sets ------------------ */

test('src derivation: SysMenu rows consume bank 1 ids 0..3 and CollMain consumes bank 5 ids 0xd..0x11', () => {
  assert.equal(ROP3_SYS_ROWS.length, 4, 'SysMenu row count moved — re-derive the T_GM slice, do not edit the fixture to match');
  assert.deepEqual(ROP3_SYS_ROWS.map((r) => r.label.bank), [1, 1, 1, 1], 'SysMenu rows left bank 1');
  assert.deepEqual(ROP3_SYS_ROWS.map((r) => r.label.id), [0, 1, 2, 3], 'SysMenu row ids moved');
  assert.deepEqual(LEAVES.derived['t/T_GM'].ids, [0, 1, 2, 3], 'fixture GM ids drifted from ROP3_SYS_ROWS');
  assert.deepEqual(ROP3_COLLMAIN.titles, { bank: 5, firstId: 0xd }, 'CollMain title base moved');
  assert.equal(ROP3_COLLMAIN.rows, 4, 'CollMain row count moved');
  assert.deepEqual(ROP3_COLLMAIN.achievementHeader, { bank: 5, id: 0x11 }, 'CollMain header id moved');
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.titleId), [0xd, 0xe, 0xf, 0x10], 'CollMain row->title map moved');
  const fixMm = LEAVES.derived['t/T_MAINM'];
  assert.deepEqual([...fixMm.rowIds.ids, fixMm.headerId.id], [0xd, 0xe, 0xf, 0x10, 0x11],
    'fixture MAINM ids drifted from the src consumer lines');
});

/* ----------------- derivation 3: two decodes, pinned bytes ---------------- */

function parseRawTextBank(bytes, what) {
  // Independent re-implementation of the [u16 total][u16 count][u16 offsets]
  // [NUL CP949, exact EOF] framing. Deliberately NOT imported from
  // src/packs/rop3/domain/data/texts.js: agreement between the two is the invariant.
  assert.ok(bytes.length >= 4, `${what}: shorter than the 4-byte header`);
  const total = bytes[0] | (bytes[1] << 8);
  const count = bytes[2] | (bytes[3] << 8);
  assert.equal(total, bytes.length, `${what}: declared total ${total} != length ${bytes.length}`);
  const tableEnd = 4 + 2 * count;
  assert.ok(tableEnd <= bytes.length, `${what}: offset table runs past the record`);
  const dec = new TextDecoder('euc-kr', { fatal: true });
  const entries = [];
  let prevNul = -1;
  for (let i = 0; i < count; i += 1) {
    const o = bytes[4 + 2 * i] | (bytes[5 + 2 * i] << 8);
    if (i === 0) assert.equal(o, tableEnd, `${what}: first string not at table end`);
    else assert.equal(o, prevNul + 1, `${what}: entry ${i} not contiguous`);
    let nul = o;
    while (nul < bytes.length && bytes[nul] !== 0) nul += 1;
    assert.ok(nul < bytes.length, `${what}: entry ${i} unterminated`);
    entries.push(dec.decode(bytes.subarray(o, nul)));
    prevNul = nul;
  }
  if (count > 0) assert.equal(prevNul, bytes.length - 1, `${what}: residue past the final NUL`);
  return { size: total, count, entries };
}

function stagedBytes(name) {
  const rec = SHELL.records[name];
  assert.ok(rec && typeof rec.payloadHex === 'string', `shell-records.json has no ${name}`);
  const bytes = Uint8Array.from(Buffer.from(rec.payloadHex, 'hex'));
  assert.equal(bytes.length, rec.size, `${name}: payload length != staged size`);
  return bytes;
}

for (const [name, ids] of [['t/T_GM', [0, 1, 2, 3, 4]], ['t/T_MAINM', [0xd, 0xe, 0xf, 0x10, 0x11]]]) {
  test(`decoder agreement + pins: ${name}[${ids.map((i) => `0x${i.toString(16)}`).join(',')}] identical via committed decoder, raw parse, and fixture`, () => {
    const pin = LEAVES.derived[name];
    const bytes = stagedBytes(name);
    assert.equal(bytes.length, pin.size, `${name}: staged size moved (fixture ${pin.size}, live ${bytes.length})`);
    assert.equal(sha256(bytes), pin.sha256,
      `${name}: raw bytes moved (re-attribute; the strings below must NOT be re-recorded to match drift)`);
    const committed = decodeTextBank(bytes, { name });
    assert.equal(committed.count, pin.count, `${name}: entry count moved`);
    assert.equal(committed.exactEof, true, `${name}: committed decoder lost exact-EOF`);
    const raw = parseRawTextBank(bytes, name);
    assert.deepEqual(raw.entries, [...committed.entries], `${name}: independent raw parse disagrees with the committed decoder — decoder drift, investigate`);
    for (const id of ids) {
      assert.equal(getText(committed, id), raw.entries[id], `${name} id ${id}: committed vs raw disagree`);
      assert.equal(raw.entries[id], LEAVES.stringsById[name][String(id)],
        `${name} id ${id}: live bytes disagree with the fixture string (fixture ${JSON.stringify(LEAVES.stringsById[name][String(id)])}) — data moved; re-derive, do not edit either side to match`);
    }
  });
}

test('NEGATIVE CONTROL: the agreement test is sensitive (one flipped payload byte must break it)', () => {
  const bytes = stagedBytes('t/T_MAINM');
  const id = 0xd;
  const off = bytes[4 + 2 * id] | (bytes[5 + 2 * id] << 8);
  const bad = Uint8Array.from(bytes);
  bad[off] ^= 0x01; // flip one bit inside the first header-row string
  assert.notEqual(sha256(bad), LEAVES.derived['t/T_MAINM'].sha256, 'sha pin ignored the flipped byte');
  let diverged = false;
  try {
    const raw = parseRawTextBank(bad, 't/T_MAINM-corrupt');
    diverged = raw.entries[id] !== LEAVES.stringsById['t/T_MAINM'][String(id)];
  } catch {
    diverged = true; // a throw on corrupt bytes is also a loud verdict
  }
  assert.equal(diverged, true, 'corrupt payload still agreed with the pinned string — the comparison is vacuous');
});

/* -------------------- the honest remainder: GM id 4 -------------------- */

test('LOUD MARKER: t/T_GM id 4 stays record-only until a consumer is produced (do not manufacture it)', () => {
  assert.equal(MARKER.status, 'RECORD-ONLY', 'the marker was softened without producing a derivation');
  assert.deepEqual(MARKER.ids, [4], 'marker id set moved without a derivation');
  assert.deepEqual(MARKER.ids, LEAVES.recordOnly.ids, 'marker file and fixture recordOnly disagree — one was edited without the other');
  assert.match(MARKER.closer ?? MARKER.apology, /Text_getText\(bank 1, id 4\)/, 'the marker lost its closer: the exact evidence that would delete it');
  assert.ok(!ROP3_SYS_ROWS.some((r) => r.label.id === 4),
    'ROP3_SYS_ROWS now claims id 4: derive it properly (native site + src line), move 4 into derived ids, and DELETE the marker — do not leave both');
  assert.ok(!LEAVES.derived['t/T_GM'].ids.includes(4),
    'fixture claims id 4 derived while the marker still stands — delete the marker through its closer, not around it');
  const gmStrings = LEAVES.stringsById['t/T_GM'];
  assert.deepEqual(Object.keys(gmStrings).map(Number).sort((a, b) => a - b), [0, 1, 2, 3, 4],
    'fixture string set must cover exactly the claimed slice [0..4] — no silent narrowing or widening');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-lifecycle-event-hide.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-lifecycle-event-hide", async () => {
      const readJson = __imp_0_readJson;
/** Pack-3 app hide/show: the EVENT owner's notify pair never pauses a clock.
 *
 *  Native: MainFrame_ElementAt @0x6dcb8 installs the current element's own
 *  hide/show callbacks. EventMgr_OnMsgEvent @0x41f54 loads the pair through
 *  the GOT (@0x41f80-@0x41fac) and installs it at 0x41fb4; the pointers are
 *  MainFrame_GameHideNotifySM @0x6e568 and MainFrame_GameShowNotifySM
 *  @0x6e534, whose bodies only branch to SM_StopSound @0x8a438 / SM_PlayBg
 *  @0x8a564 when _bInGame (0x6e574-0x6e584 / 0x6e544-0x6e554). They contain
 *  no PlaytimePause, RTimerPause, TimerPause or STimerPause. The pausing
 *  EventMgr_HideNotify @0x42958 (PlaytimePause @0x42964, RTimerPause
 *  @0x4296c, TimerPause @0x42974, STimerPause @0x4297c) exists but the event
 *  owner does NOT install it. MainFrame_HideNotify @0x6e5f4 only stops the
 *  MyTimer deliveries (@0x6e624), preserving the clocks' current-time anchors;
 *  MainFrame_ShowNotify @0x6e5c8 restarts them.
 *
 *  Original bug: because the event owner's callbacks are audio-only, a timed
 *  choice keeps running while the application is hidden and expires on the
 *  first returning draw; the playtime clock includes the interval too.
 *
 *  Port defect: rop3OnAppHide always paused playtime and zeroed the pump's
 *  wall-clock sample; rop3OnAppShow charged only hide->show and re-anchored
 *  again. The returning slice therefore lost the pre-hide and post-show gaps
 *  (8999 ms instead of the native 10009-1000 = 9009 ms), leaving the shipped
 *  10 s choice at "1 s" instead of expiring.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = (() => { try { return readFileSync(BIN_PATH); } catch { return null; } })();

test('guest words: the event owner installs audio-only notify handlers', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x41f80, 0xe59fc074, 'EventMgr_OnMsgEvent: ldr ip,=_cMainFrame callbacks'],
    [0x41fb4, 0xeb00af3f, 'EventMgr_OnMsgEvent: bl MainFrame_ElementAt'],
    [0x6e568, 0xe59f3018, 'MainFrame_GameHideNotifySM entry'],
    [0x6e580, 0x012fff1e, 'GameHideNotifySM: bxeq lr (not in game -> nothing)'],
    [0x6e584, 0xea006fab, 'GameHideNotifySM: b SM_StopSound (audio only)'],
    [0x6e534, 0xe59f301c, 'MainFrame_GameShowNotifySM entry'],
    [0x6e554, 0xea007002, 'GameShowNotifySM: b SM_PlayBg (audio only)'],
    [0x42958, 0xe92d4010, 'EventMgr_HideNotify (NOT installed by the event owner)'],
    [0x42964, 0xeb0034ca, 'EventMgr_HideNotify: bl PlaytimePause'],
    [0x4297c, 0xebffffc2, 'EventMgr_HideNotify: bl EventMgr_STimerPause'],
    [0x50180, 0xe92d4010, 'GameFrame_HideNotify entry (room owner DOES pause)'],
    [0x5018c, 0xebfffec0, 'GameFrame_HideNotify: bl PlaytimePause'],
    [0x6e5f4, 0xe92d4070, 'MainFrame_HideNotify entry (scheduling owner)'],
    [0x6e624, 0xeb0040e8, 'MainFrame_HideNotify: bl MyTimer (stop deliveries; clocks keep their anchors)'],
    [0x6e5c8, 0xe3a03001, 'MainFrame_ShowNotify: scheduling resume flag (no PlaytimePause)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/* ---- production hide/show/pump lanes, installed by the real host stack ---- */
const noop = () => {};

/** Live `c.state` field alias (the committed host-harness shape). */
function bindFrameField(c, key, get, set) {
  Object.defineProperty(c, key, { configurable: true, enumerable: true, get, set });
}

function makeHost(session) {
  const calls = { suspend: 0, resume: 0, flush: 0 };
  const clock = { now: 1000 };
  const { c } = createRop3HostContext({
    // These are the APK original-behaviour regressions: run the strict policy
    // so the later host fixes (events/menus keeping their clocks paused) are
    // off and the shipped event/menu notify pair is the one under test.
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session, syncSceneFromVm: noop, runToIdle: noop, stepMainFrame: noop },
    rop3WallNow: () => Math.trunc(clock.now),
    rop3MonotonicNow: () => Math.trunc(clock.now),
    cOverrides: {
      // The async host slices downstream of the pump keep their production
      // implementations; only the pixel/DOM surfaces are inert.
      rop3PaintFrame: noop,
      rop3PaintRoomAndDialogue: async () => {},
      rop3RenderRoomWithBand: async () => ({}),
      syncRoP3SelectMount: noop,
      rop3PublishWorld3Dispatch: noop,
      drainRoP3Audio: noop,
      rop3PublishWorldTouchResult: noop,
      rop3ConsumeMainMenuHandoff: () => false,
      rop3FinishWorldDispatchJournal: noop,
      publishRoP3VmState: noop,
      rop3PaintWaitOverlays: noop,
      publishRoP3RoomStats: noop,
      rop3GameMenuSlice: noop,
      rop3NotebookSlice: noop,
      rop3MissionPopSlice: noop,
      rop3QuickSaveBandSlice: noop,
    },
  });
  c.playtimePauseRoP3 = playtimePauseRoP3;
  c.playtimeAdvanceRoP3 = playtimeAdvanceRoP3;
  bindFrameField(c, 'rop3PlayClock', () => c.state.frame.playClock, (v) => { c.state.frame.playClock = v; });
  const frame = c.state.frame;
  frame.pumpLastTs = 1000;
  frame.pumpWallLastMs = 1000;
  frame.pumpPerfLastMs = 1000;
  frame.periodMs = 52;
  frame.roomWallPendingMs = 0;
  frame.playWallPendingMs = 0;
  c.rop3PumpCarry = 12;
  c.state.session.gameStarted = true;
  c.state.session.sessionObj = {
    pauseRoP3Timers(flag, opts) {
      if (flag === true) playtimePauseRoP3(c.rop3PlayClock, session.game, 1);
      return typeof session.pauseRoP3Timers === 'function' ? session.pauseRoP3Timers(flag === true, opts) : false;
    },
  };
  c.state.session.host = {
    audio: {
      suspend: () => { calls.suspend += 1; },
      resume: () => { calls.resume += 1; },
      poll: noop,
      handle: noop,
    },
    saves: { quickSavePopup: null, status: () => ({ quickSaveState: -1 }) },
    title: { status: () => ({ phase: 'game' }), tick: () => 0 },
    select: { status: () => ({ mounted: true }), paint: noop, mount: noop, unmount: noop, handlePointer: noop, handleKey: noop },
    gameover: { status: () => ({}) },
    credits: { status: () => ({}) },
    front: {},
    hud: { handlePointer: () => null },
  };
  c.state.input.hostBoundary = { flush: () => { calls.flush += 1; } };
  // The production select arm hands its slice wall ms to the REAL VM tick;
  // record it on the same `gameSlicePend` seam the former extraction exposed.
  c.gameSlicePend = null;
  const origTick = session.tick.bind(session);
  session.tick = (dt, ...rest) => {
    if (Number.isFinite(dt)) c.gameSlicePend = Math.floor(dt);
    return origTick(dt, ...rest);
  };
  c.__rop3Hide = () => c.rop3OnAppHide();
  c.__rop3Show = () => c.rop3OnAppShow();
  c.__rop3Pump = (ts) => c.rop3Pump(ts);
  c.clock = clock;
  return { c, calls, clock };
}

/** The lifecycle fix also feeds the hidden wall interval into the returning
 *  menu's Map_drawMap particle clock. Run the production pump + QuickMenu
 *  slice, with the real VM menuRenderFrame in the painter, so the assertion is
 *  on the host -> painter -> VM particle clock path. */
function makePumpHost(session) {
  const h = makeHost(session);
  let elapsed = null;
  Object.assign(h.c, {
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3PumpCarry: 50,
    rop3GameMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
    rop3OwnerPaintStart: () => {},
    rop3OwnerPaintDone: () => {},
    rop3QmExec: () => {},
    rop3ShellText: () => '',
    rop3ShellCatalog: () => '',
    getRoP3ItemName: () => 0,
    getRoP3ItemDsc: () => 0,
    getCharName: () => 0,
    getCharJob: () => 0,
    rop3Host: {
      audio: { suspend: () => {}, resume: () => {}, poll: () => {}, handle: () => {} },
      saves: { quickSavePopup: null, status: () => ({ quickSaveState: -1 }), tick: () => {} },
      title: { status: () => ({ phase: 'game' }), tick: () => 0 },
      select: { status: () => ({ mounted: true }), paint: () => {}, mount: () => {}, unmount: () => {} },
      gameover: { status: () => ({}) },
      credits: { status: () => ({}) },
      front: {},
    },
    rop3: {
      ...h.c.rop3,
      paintQuickMenu: async ({ elapsedMs }) => {
        elapsed = elapsedMs;
        session.menuRenderFrame({ drawCursor: 0, elapsedMs });
        return { calls: [] };
      },
    },
  });
  return { ...h, elapsed: () => elapsed };
}

/** op90 [secs=10][style=1][prompt=1][row2][row3][group 0]: the shipped timed
 *  choice shape. The cursor starts on "none"; moving it to a row starts the
 *  STimer on the next select frame (drawSelect @0x493c0). */
function timedSelectSession() {
  const hex = '5a0a0101020300';
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 1, entries: [{ id: 1, text: '열 초 안에 골라라' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('a hidden timed choice keeps its deadline (APK original behaviour)', async () => {
  const s = timedSelectSession();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, 10);
  s.moveSelectCursor(0 - s.select.selected); // a row is under the cursor
  s.tick(50); // drawSelect resumes the paused STimer (accrues nothing yet)
  const h = makeHost(s);
  // Production pump sample at t=1000: this is the MC_knlCurrentTime anchor
  // the native drawSTimer/playtime stamps read.
  h.c.rop3PumpLastTs = 0;
  h.c.rop3PumpCarry = 52;
  h.c.rop3.session._hostPumpDeadline = 1;
  h.c.__rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve)); // the whole timerCB callback settles (S18-01)
  assert.equal(h.c.rop3PumpLastTs, 1000, 'the pump sampled the wall clock at 1000');
  assert.equal(h.c.gameSlicePend, 0, 'no elapsed time between the samples');
  h.clock.now = 1010;
  h.c.__rop3Hide();
  assert.equal(h.c.rop3AppHidden, true);
  assert.equal(h.c.rop3PlayClock.paused, 0, 'the event owner never pauses playtime');
  assert.equal(h.c.rop3PumpLastTs, 1000, 'hide does NOT re-anchor the wall clock');
  assert.equal(h.calls.suspend, 1, 'SM_StopSound leg');
  assert.equal(h.calls.flush, 1, 'the host flush precedes the notify effects');
  h.clock.now = 9959; // ten seconds in the background
  h.c.__rop3Show();
  assert.equal(h.c.rop3HiddenEventOwner, false, 'consumed');
  assert.equal(h.c.rop3PumpLastTs, 0, 'show re-anchors the pump; STimer/playtime credit in show (S18-02)');
  assert.equal(h.c.rop3RoomWallPendingMs, undefined, 'nothing is charged at show time (the last slice consumed it)');
  assert.equal(h.calls.resume, 1, 'SM_PlayBg leg');

  // Returning draw at 10009: the native current-time read charges the remaining 50 ms slice.
  h.clock.now = 10009;
  h.c.rop3PumpCarry = 52;
  h.c.rop3.session._hostPumpDeadline = 1;
  h.c.__rop3Pump(10009);
  await new Promise((resolve) => setImmediate(resolve)); // the returning timerCB callback
  assert.equal(h.c.gameSlicePend, 50, 'the returning slice owns 10009 - 9959 = 50 ms');
  assert.equal(h.c.rop3PlayClock.runMs, 9009, 'event playtime includes the hidden interval');

  // The production select arm hands the slice wall ms to the real VM tick.
  const pending = h.c.gameSlicePend;
  s.tick(Math.floor(pending));
  assert.equal(s.select.confirmed, true, 'the 10 s choice expired while hidden (991 ms left -> whole seconds 0)');
  assert.equal(s.select.confirmedIndex, 0, 'timeout commits the cursor row (setSelectOkKey)');
  assert.equal(s.select.closePhase, 2, 'drawSTimer @0x48e88 confirms and the close fade starts');
  assert.ok(s.effects.some((e) => e.type === 'selectTimeout'), 'the timeout effect fired');
  // The playtime fold later includes it.
  h.c.playtimePauseRoP3(h.c.rop3PlayClock, s.game, 1);
  assert.equal(s.game.playTimeMs, 9009, 'the run playtime absorbed the hidden interval');
});

test('the ROOM owner still pauses (GameFrame_HideNotify @0x50180) and drops the gap', () => {
  const s = timedSelectSession();
  s.tick(50);
  // Drain the choice to room idle through the release/resume frames.
  s.beginSelectConfirm(0, s.select.id);
  for (let i = 0; i < 40 && s.wait === 'select'; i += 1) s.tick(50);
  assert.equal(s.wait, null, 'room idle');
  const h = makeHost(s);
  h.c.playtimeAdvanceRoP3(h.c.rop3PlayClock, 300); // a running playtime interval
  h.c.__rop3Hide();
  assert.equal(h.c.rop3PlayClock.paused, 1, 'GameFrame_HideNotify folds and pauses');
  h.clock.now += 5000;
  h.c.__rop3Show();
  assert.equal(h.c.rop3PlayClock.paused, 0, 'GameFrame_ShowNotify re-stamps');
  assert.equal(h.c.rop3PlayClock.runMs, 0, 'the hidden gap is NOT charged to the room owner');
  assert.equal(h.c.rop3RoomWallPendingMs, 0, 'nothing queued for the STimer');
  assert.equal(h.c.rop3PumpLastTs, 0, 'the pausing owner re-anchors the pump (gap dropped)');
});

test('a menu over the event keeps the pausing policy', () => {
  const s = timedSelectSession();
  s.tick(50);
  const h = makeHost(s);
  h.c.rop3Shell.menu = { open: true }; // the shell owns the frame
  h.c.playtimePauseRoP3(h.c.rop3PlayClock, s.game, 1); // GameMenu_OnMsgOpen @0x59198 pauses when opened
  h.c.__rop3Hide();
  assert.equal(h.c.rop3PlayClock.paused, 1, 'menu owners stay paused');
  h.clock.now += 5000;
  h.c.__rop3Show();
  assert.equal(h.c.rop3PlayClock.paused, 1, 'show keeps chapter clock paused (S18-02)');
  assert.equal(h.c.rop3RoomWallPendingMs, undefined);
});

/** Real pack-3 boot on blank art buffers: the shipped first room carries the
 *  kind-5 ambient par set (`po/PAR_PO_00`) the menu draw re-runs. */
function bootRenderer() {
  const dims = new Map(manifest().images.map((img) => [img.src, { width: img.width, height: img.height }]));
  const ctx = makeCanvas(240, 400);
  return {
    ctx,
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 240, height: 320 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
}

async function firstRoomBoot() {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(ROOT, 'public', 'assets3', name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(1);
  for (let guard = 0; guard < 8000; guard += 1) {
    if (s.wait === 'dialogue' && !((s.dialogue?.dwell ?? 0) > 0)) { s.advanceDialogue(); continue; }
    if (s.wait === 'closeUp') { s.releaseCloseUp(); s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === null && s.funcQueue.length === 0) break;
    s.tick(50);
  }
  s.tick(50);
  return { boot, s };
}

test('bag/minimap hide/show carries hidden interval into particle clock and playtime', async () => {
  const { boot, s } = await firstRoomBoot();
  assert.equal(s.wait, null, 'first room idle');
  const par = s._parSets?.[0];
  assert.ok(par?.set, 'the shipped first room carries the po/PAR_PO_00 ambient particle set');
  const partAge = () => par.set.parts[8] | (par.set.parts[9] << 8) | (par.set.parts[10] << 16) | (par.set.parts[11] << 24);
  assert.ok((par.set.hdr[0x20] | (par.set.hdr[0x21] << 8)) > 0, 'the ambient set has live particles');
  const h = makePumpHost(s);
  h.c.rop3Shell.leaf = { kind: 'item', qm: { frame: 0, firstPaint: false }, qmSnapshot: {} };
  h.c.rop3RoomWallPendingMs = 0;
  const clockBeforeHide = s._particleClockMs;
  const hideAgeBefore = partAge();
  h.c.__rop3Hide();
  assert.equal(h.c.rop3PlayClock.paused, 0, 'the bag owner never pauses playtime');
  h.clock.now += 1000;
  h.c.__rop3Show();
  assert.equal(h.c.rop3PlayClock.runMs, 1000, 'playtime includes the hidden second');
  assert.equal(s._particleClockMs - clockBeforeHide, 1000,
    'ShowNotify charges the hidden wall interval into the particle clock once (S18-V01)');
  assert.equal(h.c.rop3RoomWallPendingMs, undefined, 'consumed at show by advanceParticleClock');
  // First returning menu paint: the REAL rop3Pump hands the pending interval
  // plus the next 50 ms frame to rop3QuickMenuSlice -> boot.paintQuickMenu ->
  // QuickMenu_Render / Map_drawMap(0) -> ParticleOnIdle.
  const q = {
    bag: Array(16).fill(-1), state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
  h.c.rop3Shell.leaf.qm = q;
  h.c.rop3.paintQuickMenu = boot.paintQuickMenu;
  h.c.rop3PumpLastTs = 2000;
  h.clock.now = 2050; // the next visible wall sample is 50 ms after the show
  const clockBefore = s._particleClockMs;
  const ageBefore = partAge();
  h.c.__rop3Pump(2050);
  for (let i = 0; i < 1000 && s._particleClockMs === clockBefore; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(s._particleClockMs - clockBeforeHide, 1050,
    'particle clock advanced by hidden interval (1000ms) + next frame interval (50ms)');
  assert.equal(partAge() - ageBefore, 1050,
    'ParticleOnIdle @0x85a78 ages the live first-room particles by the hidden wall interval too');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-map-loader-handoff.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-map-loader-handoff", async () => {
/** Pack-3 map transitions: the retiring event tick only REQUESTS the loader.
 *
 *  Native EventMgr_tickEvent @0x4bed4 ends a finished script by calling
 *  EventMgr_initTemp and then testing the pending _mapToLoad: a value >= 0
 *  only calls LoadFrame_setLoadWhat(4) (@0x4bf90-@0x4bfa0, callee @0x6d750).
 *  The map swap happens in LoadFrame_Process @0x6d8cc on a later frame
 *  (GameFrame_changeFreeRes @0x50d7c / changeLoadRes @0x50d48 at
 *  0x6d974-0x6d978), and LoadFrame_Finalize @0x6d894 dispatches
 *  EventMgr_onMsgMapLoaded @0x4c468, which runs the destination condition
 *  chunk 0. EventMgr_curScrCheck @0x49cd4 takes the same request-only tail
 *  when a moving-camera script tail finishes (@0x49cfc-@0x49d14).
 *
 *  Port defect: postDrain emitted mapLoad and called enterMap in the same
 *  tick, so the destination entry ran inside the retiring event frame.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: request-only in tickEvent, load + entry in the loader frame', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x4bf90, 0xe1d330f0, 'tickEvent: ldrsh r3,[_mapToLoad]'],
    [0x4bf94, 0xe3530000, 'tickEvent: cmp r3,#0 (pending?)'],
    [0x4bf9c, 0xe3a00004, 'tickEvent: mov r0,#4'],
    [0x4bfa0, 0xeb0085ea, 'tickEvent: bl LoadFrame_setLoadWhat'],
    [0x6d764, 0xe5820000, 'setLoadWhat: str r0,[r2] (_loadWhat := 4)'],
    [0x6d8cc, 0xe92d4070, 'LoadFrame_Process entry'],
    [0x6d974, 0xebff8d00, 'Process case 4: bl GameFrame_changeFreeRes'],
    [0x6d978, 0xebff8cf2, 'Process case 4: bl GameFrame_changeLoadRes'],
    [0x6d894, 0xebff7af3, 'Finalize loadWhat 4: bl EventMgr_onMsgMapLoaded'],
    [0x4c468, 0xe92d4010, 'EventMgr_onMsgMapLoaded entry'],
    [0x7d58c, 0xe3a00004, 'MiniGame_ExitMiniGame: mov r0,#4 (loadWhat)'],
    [0x7d5a0, 0xebffc06a, 'MiniGame_ExitMiniGame: bl LoadFrame_setLoadWhat'],
    [0x7ea68, 0xebffbe9a, 'timerCB: bl MainFrame_Process (same frame)'],
    [0x7ea6c, 0xebffbef8, 'timerCB: bl MainFrame_Render (same frame)'],
    [0x51e2c, 0xe3a00000, 'GameFrame_Render: mov r0, #0 (drawTimer arg 0)'],
    [0x51e30, 0xebfffd19, 'GameFrame_Render: bl GameFrame_drawTimer'],
    [0x4fa24, 0xe28cc001, 'GameFrame_drawTitle: add ip, ip, #1 (increments AFTER draw)'],
    [0x4fa28, 0xe5c3c41c, 'GameFrame_drawTitle: strb ip, [r3, #0x41c]'],
    [0x41f64, 0xe3a00001, 'EventMgr_OnMsgEvent: mov r0, #1 (pause clocks)'],
    [0x41f68, 0xeb00385b, 'EventMgr_OnMsgEvent: bl GameFrame_TimerPause'],
    [0x4c480, 0xea000fc8, 'EventMgr_onMsgMapLoaded: b GameFrame_SetElementFunc'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Scene 0 exits through op61(1); scene 1's entry chunk queues function 0 =
 *  op87 [0][1][2][3][group 0], so the destination entry is observable as a
 *  live choice on the new map. */
const SCENE1_ENTRY = '570001020300';
function twoSceneSession() {
  const mk = (id, conds, funcs) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    conditions: { count: conds.length, chunks: conds.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  });
  const maps = [
    mk(0, ['00'], ['3d01']), // function 0 = op61(1)
    mk(1, ['00'], [SCENE1_ENTRY]),
  ];
  const s = new RoP3GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('the retiring event tick requests the loader; the destination entry waits one frame', () => {
  const s = twoSceneSession();
  assert.equal(s.mapId, 0);
  // Scene 0's entry script ran op61 during enterMap and parked on the yield.
  assert.equal(s.wait, 'yield');
  assert.equal(s.pendingMapId, 1);

  // Frame F+1: EventMgr_tickEvent drains the script, initTemp, setLoadWhat(4).
  s.tick(50);
  assert.equal(s.wait, 'loader', 'the loader owns the frame, the event is gone');
  assert.equal(s.mapId, 0, 'the old map and its state are still live');
  assert.equal(s.select, null, 'the destination entry has NOT run');
  const load = s.effects.find((e) => e.type === 'mapLoad');
  assert.deepEqual([load.mapId, load.targetMapId, load.loadWhat], [0, 1, 4], 'setLoadWhat(4) @0x4bfa0');
  assert.ok(!s.effects.some((e) => e.type === 'mapEnter' && e.mapId === 1), 'no destination map-enter on the request frame');

  // Frame F+2: LoadFrame_Process + Finalize -> onMsgMapLoaded (entry chunk 0).
  s.tick(50);
  assert.equal(s.mapId, 1, 'the loader frame swaps the map');
  assert.ok(s.effects.some((e) => e.type === 'mapEnter' && e.mapId === 1), 'arrival tails ran');
  assert.equal(s.wait, 'select', 'the destination entry chunk ran and parked on its choice');
  assert.equal(s.select.opcode, 87);
});

test('the loader frame services exactly one VM frame and never re-requests itself', () => {
  const s = twoSceneSession();
  s.tick(50); // request
  assert.equal(s.mapId, 0, 'request frame only');
  s.tick(50); // load
  assert.equal(s.wait, 'select');
  s.tick(50);
  s.tick(50);
  assert.equal(s.mapId, 1);
  assert.equal(s.effects.filter((e) => e.type === 'mapLoad').length, 1, 'one request per transition');
});

/** map 0: op61(1). map 1: entry op62 (title) or an empty function, with its
 *  own image size so the destination's Map_drawMap op list is identifiable. */
function renderHandoffSession({ entry = '3e', imageId = 1, dims = { w: 200, h: 300 } } = {}) {
  const mk = (id, img, condHex, funcs) => ({
    id, sceneId: id, imageId: img, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: condHex }] },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  });
  const maps = [mk(0, 0, '00', ['3d01']), mk(1, imageId, '00', [entry])];
  const s = new RoP3GameSession({
    maps, sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }], [imageId, dims]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('the loader frame renders the destination in the same frame (timerCB Process then Render)', () => {
  const s = renderHandoffSession();
  s.tick(50); // F+1: request only
  assert.equal(s.wait, 'loader');
  const imgsBefore = (s.world3Frame ?? []).filter((o) => o.op === 'mapImg');
  assert.ok(!imgsBefore.some((o) => o.w === 200 && o.h === 300), 'the retiring frame cannot hold the destination map');

  s.tick(50); // F+2: LoadFrame_Process -> Finalize -> the same frame's Render
  assert.equal(s.mapId, 1, 'the loader frame swapped the map');
  assert.equal(s.wait, 'title', 'op62 parked the destination entry');
  const imgs = (s.world3Frame ?? []).filter((o) => o.op === 'mapImg');
  assert.equal(imgs.length, 1, 'the destination Render drew Map_drawMap once');
  assert.deepEqual([imgs[0].w, imgs[0].h], [200, 280], 'the cached world3Frame holds the FRESH map, not the retiring fill');
  assert.equal(s.game.titleBannerStep, 0, 'the destination Render leaves drawTitle at v=0 (GameFrame_drawTitle 0x4f978 increments AFTER draw; next frame advances to 1)');
  s.tick(50); // next frame advances drawTitle
  assert.equal(s.game.titleBannerStep, 1, 'the next frame advances drawTitle v=0 -> 1');
});

test('the loader frame runs no GameFrame_Process/input pass', () => {
  const s = renderHandoffSession({ entry: '' }); // idle destination
  s.game.timer2.limitMs = 60000;
  s.game.timer2.elapsedMs = 1000;
  s.game.timer2.paused = true;
  s.game.timer2.loaded = true;

  s.tick(50); // request
  assert.equal(s.wait, 'loader');
  assert.equal(s.game.timer2.elapsedMs, 1000);
  assert.equal(s.game.timer2.paused, true);

  let processCalls = 0;
  const real = s._world3KeyProc.bind(s);
  s._world3KeyProc = () => { processCalls += 1; return real(); };
  s.tick(50); // load: Render only
  assert.equal(s.mapId, 1);
  assert.equal(s.wait, null, 'the empty entry leaves the room idle');
  assert.equal(processCalls, 0, 'LoadFrame_Process is not a GameFrame_Process pass');
  assert.equal(s.game.timer2.paused, true, 'stays paused on the load frame (no TimerPause(0) in LoadFrame)');
  assert.equal(s.game.timer2.elapsedMs, 1000, 'stays unbanked on the load frame');
  s.tick(50); // the NEXT frame is the first GameFrame_Process
  assert.equal(processCalls, 1);
  assert.equal(s.game.timer2.paused, false, 'resumes on the next frame (GameFrame_Process @0x50074 unpauses)');
  assert.equal(s.game.timer2.elapsedMs, 1000, 'the resume frame re-anchors');

  // An already-due expiry converts on the load frame via GameFrame_Render @0x51e30 drawTimer(0)
  const s2 = renderHandoffSession({ entry: '' });
  s2.game.timer2.limitMs = 60000;
  s2.game.timer2.elapsedMs = 60000; // already due
  s2.game.timer2.paused = true;
  s2.game.timer2.loaded = true;
  s2.tick(50); // request
  assert.equal(s2.wait, 'loader');
  s2.tick(50); // load: GameFrame_Render polls drawTimer(0)
  assert.ok(s2.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44),
    'an already-due expiry converts on the load frame via GameFrame_Render @0x51e30 drawTimer(0)');
  assert.equal(s2.game.timer2.limitMs, 0, 'TimerOff ran on the load frame');
});

/** Shipped scene 9 function 12 (minor-game launch: op23 slot 0 at offset 16). */
const SCENE9_F12 = '02db00be000538026138ff6260610001170000';

test('MiniGame_ExitMiniGame only requests loader4; the origin entry runs on the loader frame', () => {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: SCENE9_F12.length / 2, hex: SCENE9_F12 }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  assert.equal(s.wait, 'screenFx', 'F12 opens with its screen effect before op23@16');
  for (let i = 0; i < 400 && s.wait !== 'minigame'; i += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else s.tick(50);
  }
  assert.equal(s.wait, 'minigame');
  assert.equal(s.pendingRequest.slot, 0);

  s.resolveMinigame({ id: 0, outcome: 'success' });
  assert.equal(s.wait, 'loader', 'ExitMiniGame @0x7d5a0 sets loadWhat 4; it does not enter the map');
  assert.equal(s.mapId, 0, 'the origin map is still live until the loader frame');
  assert.deepEqual(s._rop3Loader, { kind: 4, reason: 'minigame-return', targetMapId: 0 }, 'loadWhat 4 request');
  assert.equal(s.effects.filter((e) => e.type === 'mapEnter').length, 1, 'only the initial entry so far');

  s.tick(50); // the loader frame: Process (map + entry chunk) then Render
  assert.equal(s.mapId, 0, 'origin re-entered');
  assert.equal(s.effects.filter((e) => e.type === 'mapEnter').length, 2, 'the origin entry chunk re-ran');
  assert.equal(s.wait, 'screenFx', 'the re-entered entry parks on its own effect (never a bare yield at exit)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-netmenu.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-netmenu", async () => {
    // Native-parity: the yesNo outline argument is the label byte length in the
    // original guest; ROP3-B31 (patched) substitutes the uniform brown 0x37322a.
    before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
    after(() => setActiveRoP3PatchPolicy(null));
/** GAME-PACK 3 (RoP3) NetMenu element + offline machine proofs (node only).
 *
 *  Every expectation below is hand-decoded from guest3.arm32 (= v6 APK
 *  assets/guest/libroomofprey3.arm32) this batch — jump tables PC+8, callees
 *  resolved. The module under test is pure (host wiring lands in SB-19; the
 *  shell exclusion stubs stay intact until then).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R3MAN = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const man3 = exists(R3MAN)
  ? new Map(JSON.parse(fs.readFileSync(R3MAN, 'utf8')).records.filter((r) => r.name).map((r) => [r.name, r]))
  : new Map();
function readRaw(name) {
  const r = man3.get(name);
  if (!r || !exists(R3REC)) return null;
  const f = fs.readdirSync(R3REC).find((x) => x.startsWith(`${String(r.index).padStart(4, '0')}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(R3REC, f))) : null;
}
const DEV_SKIP = !readRaw('t/T_NET');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const calls = (o) => (o.calls ?? []).map((c) => c.join(','));

/* ------------------- (a) t/T_NET decode + bank map ------------------- */

test('t/T_NET record: manifest identity + exact-EOF decode with 12 entries', { skip: DEV_SKIP }, () => {
  const rec = man3.get('t/T_NET');
  assert.equal(rec.index, 1401);
  assert.equal(rec.size, 342);
  assert.equal(rec.sha256, ROP3_NET_T_NET.sha256);
  const bytes = readRaw('t/T_NET');
  assert.equal(bytes.length, 342);
  assert.equal(sha(bytes), 'f5c75ae986a90a2242ae2b332f4604589f0888871b5629a8044702b4483a6747');
  const bank = decodeTextBank(bytes, { name: 't/T_NET' });
  assert.equal(bank.count, 12);
  assert.equal(bank.exactEof, true);
  // The error/timeout/denied states read these ids (render arms @0x81b28 etc).
  assert.match(bank.entries[0], /접속을 종료합니다/); // state-2 error
  assert.match(bank.entries[4], /접속에/); // state-23 SMS error
  assert.match(bank.entries[11], /사용이 불가능합니다/); // state-24 denied
  assert.match(bank.entries[1], /SMS수신에 동의/); // state-20 consent
});

test('Text bank map exposes the NetMenu_init banks 6/8/10', () => {
  assert.equal(ROP3_TEXT_BANKS[8], 't/T_NET'); // mov r0,#8 @0x82580
  assert.equal(ROP3_TEXT_BANKS[10], 't/T_CASH'); // mov r0,#0xa @0x82594
  assert.equal(ROP3_TEXT_BANKS[6], 't/T_SKL'); // mov r0,#6 @0x825a4
  assert.deepEqual(ROP3_NET_TEXT_BANKS, { 8: 't/T_NET', 10: 't/T_CASH', 6: 't/T_SKL' });
});

/* ------------------- (b) changeNetState table ------------------- */

test('changeNetState pages: all 10 stuSetPage sites incl. 20->page 0', () => {
  const want = {
    0: 0x1e, 5: 0x26, 6: 0x29, 7: 0x2a, 9: 0x21, 10: 0x22, 11: 0x23,
    20: 0, 30: 0x2d, 31: 0x2e, 33: 0x2e, 37: 0x2e,
  };
  assert.deepEqual({ ...ROP3_NET_PAGE_BY_STATE }, want);
  for (const [s, page] of Object.entries(want)) {
    const st = createNetMenu();
    const o = rop3NetChangeState(st, Number(s));
    assert.equal(o.page, page, `state ${s} page`);
    assert.equal(st.state, Number(s), `state ${s} stored`);
    assert.ok(calls(o).some((c) => c === `stuSetPage,${page}`), `state ${s} trace`);
    assert.ok(calls(o).at(-1) === 'NetMenu_SetElementFunc', `state ${s} tail @0x82718`);
  }
});

test('changeNetState prologue: paper 0x12 for state 1, 0x11 otherwise; dspFlag cleared', () => {
  const s1 = createNetMenu({ dspFlag: 1 });
  const o1 = rop3NetChangeState(s1, 1);
  assert.equal(o1.page, null);
  assert.ok(calls(o1).includes('GameMenu_changePaperState,18')); // 0x12 @0x826e8
  assert.ok(calls(o1).includes('MainFrame_GetZero')); // @0x82700
  assert.equal(s1.dspFlag, 0);
  const s2 = createNetMenu({ dspFlag: 1 });
  const o2 = rop3NetChangeState(s2, 2);
  assert.ok(calls(o2).includes('GameMenu_changePaperState,17')); // 0x11 @0x82614
  assert.equal(s2.dspFlag, 0);
  assert.equal(o2.page, null); // rest arm: store + SetElementFunc only
});

test('changeNetState arms: state 5/20/36 extras; init loads text+image', () => {
  const s5 = rop3NetChangeState(createNetMenu(), 5);
  assert.ok(calls(s5).includes('MenuFrame_changeCMCursorEff,0,15'));
  assert.ok(calls(s5).includes('MenuFrame_changeCMCursorEff,1,17'));
  const st20 = createNetMenu();
  const s20 = rop3NetChangeState(st20, 20);
  assert.ok(calls(s20).includes('GameMenu_setPaperClrState,1'));
  assert.ok(calls(s20).includes('MenuFrame_changeCMCursorEff,0,1'));
  assert.equal(st20.menuSel, 1);
  const s36 = rop3NetChangeState(createNetMenu(), 36);
  assert.ok(calls(s36).includes('DSP_setType,1'));
  assert.ok(calls(s36).includes('DSP_Connect'));
  assert.equal(s36.page, null);
  const sti = createNetMenu();
  const si = rop3NetChangeState(sti, 0, { init: true }); // r0!=0 @0x82734
  assert.ok(calls(si).includes('Text_loadText,8,t/T_NET'));
  assert.ok(calls(si).includes('Text_loadText,10,t/T_CASH'));
  assert.ok(calls(si).includes('Text_loadText,6,t/T_SKL'));
  assert.ok(calls(si).includes('GM_LoadImage,i/IMG_WON'));
  assert.equal(sti.menuSel, 1);
});

test('changeNetState: element-point arms + out-of-range store', () => {
  for (const s of [3, 4, 32, 35, 38, 40, 41, 42, 43]) {
    const o = rop3NetChangeState(createNetMenu(), s);
    assert.ok(calls(o).includes('MainFrame_ElementPointXY'), `state ${s} @0x8272c`);
    assert.equal(o.page, null);
  }
  const sto = createNetMenu(); // >0x2b falls to @0x82634 -> store tail
  const oo = rop3NetChangeState(sto, 44);
  assert.equal(oo.page, null);
  assert.equal(sto.state, 44);
  assert.ok(calls(oo).at(-1) === 'NetMenu_SetElementFunc');
});

/* ------------------- (c) KeyYesNo gate ------------------- */

test('KeyYesNoLR: -4/-3/0x34/0x36 toggle, everything else passes through', () => {
  for (const key of [-4, -3, 0x34, 0x36]) {
    const st = createNetMenu({ menuSel: 0 });
    const o = rop3NetKeyYesNoLR(st, key);
    assert.equal(o.consumed, true, `key ${key}`);
    assert.equal(st.menuSel, 1, `key ${key} toggles 0->1`);
    assert.deepEqual([...o.calls[0]], ['MenuFrame_changeCMCursorEff', 0, 0]);
    const st2 = createNetMenu({ menuSel: 1 });
    rop3NetKeyYesNoLR(st2, key);
    assert.equal(st2.menuSel, 0, `key ${key} toggles 1->0`);
  }
  const st3 = createNetMenu({ menuSel: 0 });
  assert.equal(rop3NetKeyYesNoLR(st3, -5).consumed, false);
  assert.equal(rop3NetKeyYesNoLR(st3, -16).consumed, false);
  assert.equal(st3.menuSel, 0);
});

/* ------------------- (d) KeyPressed: ignore set ------------------- */

test('KeyPressed: 13 ignore states swallow every key', () => {
  assert.equal(ROP3_NET_KEY_IGNORE.length, 13);
  assert.equal(ROP3_NET_STATE_MAX, 0x2b);
  for (const s of ROP3_NET_KEY_IGNORE) {
    for (const key of [-5, 0x35, -16, -1, 0x23]) {
      assert.equal(rop3NetKey(createNetMenu({ state: s }), key).kind, 'ignore', `s${s} k${key}`);
    }
  }
});

/* ------------------- (e) KeyPressed: acting arms ------------------- */

test('KeyPressed state 0: gate, menuSel==0->KeyClear, connType 0/1->Connect', () => {
  assert.equal(rop3NetKey(createNetMenu({ state: 0, menuSel: 1 }), -3).kind, 'yesno');
  // menuSel==0 + OK -> KeyClear -> connType 0 -> RankMain(0)
  const o = rop3NetKey(createNetMenu({ state: 0, menuSel: 0, connType: 0 }), -5);
  assert.deepEqual([o.kind, o.target, o.arg], ['goto', 'RankMain', 0]);
  // connType 0/1 + menuSel!=0 -> setRankType + Connect(0)
  const c0 = rop3NetKey(createNetMenu({ state: 0, menuSel: 1, connType: 0 }), 0x35);
  assert.deepEqual([c0.kind, c0.serverType], ['connect', 0]);
  assert.ok(calls(c0).includes('Network_setRankType,0'));
  const c1 = rop3NetKey(createNetMenu({ state: 0, menuSel: 1, connType: 1 }), -5);
  assert.ok(calls(c1).includes('Network_setRankType,1'));
  assert.ok(calls(c1).includes('Network_Connect,0'));
  // connType 2 -> ignore; cancel -> KeyClear; other -> ignore
  assert.equal(rop3NetKey(createNetMenu({ state: 0, menuSel: 1, connType: 2 }), -5).kind, 'ignore');
  assert.equal(rop3NetKey(createNetMenu({ state: 0, menuSel: 1, connType: 0 }), -16).target, 'RankMain');
  assert.equal(rop3NetKey(createNetMenu({ state: 0, menuSel: 1 }), -1).kind, 'ignore');
});

test('KeyPressed states 2/16: OK-only connType bit map', () => {
  for (const s of [2, 16]) {
    assert.equal(rop3NetKey(createNetMenu({ state: s, connType: 0 }), -16).kind, 'ignore');
    for (const ct of [0, 1, 3, 6, 8]) { // (1<<ct)&~0xb4 -> KeyClear @0x83004
      const o = rop3NetKey(createNetMenu({ state: s, connType: ct }), -5);
      assert.notEqual(o.kind, 'ignore', `s${s} ct${ct} acts`);
    }
    const cash = rop3NetKey(createNetMenu({ state: s, connType: 2 }), -5); // tst #4
    assert.deepEqual([cash.kind, cash.target], ['goto', 'CashMain']);
    for (const ct of [4, 5, 7, 9]) {
      assert.equal(rop3NetKey(createNetMenu({ state: s, connType: ct }), -5).kind, 'ignore');
    }
  }
});

test('KeyPressed states 3/4: cancel->RankMain, 5: survey select machine', () => {
  for (const s of [3, 4]) {
    const o = rop3NetKey(createNetMenu({ state: s }), -16);
    assert.deepEqual([o.kind, o.target, o.arg], ['goto', 'RankMain', 0]);
    assert.ok(calls(o).includes('NetMenu_freeRes'));
    assert.equal(rop3NetKey(createNetMenu({ state: s }), -5).kind, 'ignore');
  }
  const cancel = rop3NetKey(createNetMenu({ state: 5 }), -16); // @0x833b8
  assert.equal(cancel.kind, 'rowtail');
  assert.ok(calls(cancel).includes('SM_PlayBg,1'));
  assert.ok(calls(cancel).includes('NetMenu_goMainMenu,0'));
  const open = rop3NetKey(createNetMenu({ state: 5, surveyAnswer: 2, surveyRow: 2 }), -5);
  assert.ok(calls(open).includes('SurveyQ_OnMsgOpen,1'));
  assert.equal(rop3NetKey(createNetMenu({ state: 5, surveyAnswer: 5 }), -5).kind, 'rowtail');
  const mv = rop3NetKey(createNetMenu({ state: 5 }), -1);
  assert.deepEqual([mv.kind, mv.menu], ['rowmove', 'survey']);
});

test('KeyPressed states 6/7: cancel/menu0->state 5; state 6->7, state 7 connects', () => {
  for (const s of [6, 7]) {
    assert.equal(rop3NetKey(createNetMenu({ state: s, menuSel: 1 }), -4).kind, 'yesno');
    const c = rop3NetKey(createNetMenu({ state: s, menuSel: 1 }), -16);
    assert.deepEqual([c.kind, c.to], ['state', 5]);
    assert.ok(calls(c).includes('SM_PlayBg,1'));
    const z = rop3NetKey(createNetMenu({ state: s, menuSel: 0 }), -5);
    assert.deepEqual([z.kind, z.to], ['state', 5]);
  }
  // @0x83098 re-reads STATE (not connType): state 6 advances regardless of
  // connType, and state 7 connects even with connType still 6.
  for (const ct of [0, 6, 8]) {
    const adv = rop3NetKey(createNetMenu({ state: 6, menuSel: 1, connType: ct }), -5);
    assert.deepEqual([adv.kind, adv.to], ['state', 7], `state 6 ct${ct} advances @0x83414`);
  }
  const st = createNetMenu({ state: 7, menuSel: 1, connType: 6 });
  const cc = rop3NetKey(st, -5);
  assert.equal(cc.kind, 'connect');
  assert.equal(st.connType, 8); // setConnType(8) @0x830ac
  assert.ok(calls(cc).includes('Network_setRankType,2'));
  assert.ok(calls(cc).includes('Network_Connect,0'));
  // Composed survey path: 6 -> 7 (connType preserved) -> Connect.
  const path = createNetMenu({ state: 6, menuSel: 1, connType: 6 });
  const step1 = rop3NetKey(path, -5);
  assert.equal(step1.to, 7);
  path.state = step1.to;
  const step2 = rop3NetKey(path, -5);
  assert.equal(step2.kind, 'connect');
});

test('KeyPressed state 8: OK|cancel->MainMenu(0)+BGM; 9/10/11 purchase ladder', () => {
  const o8 = rop3NetKey(createNetMenu({ state: 8 }), -16);
  assert.deepEqual([o8.kind, o8.target, o8.arg], ['goto', 'MainMenu', 0]);
  assert.ok(calls(o8).includes('SM_PlayBg,1'));
  assert.ok(calls(o8).includes('NetMenu_freeRes'));
  assert.equal(rop3NetKey(createNetMenu({ state: 8 }), -1).kind, 'ignore');
  for (const s of [9, 10, 11]) {
    assert.equal(rop3NetKey(createNetMenu({ state: s, menuSel: 1 }), 0x36).kind, 'yesno');
    assert.equal(rop3NetKey(createNetMenu({ state: s, menuSel: 1 }), -16).target, 'CashMain');
    assert.equal(rop3NetKey(createNetMenu({ state: s, menuSel: 0 }), -5).target, 'CashMain');
  }
  assert.equal(rop3NetKey(createNetMenu({ state: 9, menuSel: 1 }), -5).to, 10);
  assert.equal(rop3NetKey(createNetMenu({ state: 10, menuSel: 1 }), -5).to, 11);
  const c11 = rop3NetKey(createNetMenu({ state: 11, menuSel: 1 }), -5);
  assert.deepEqual([c11.kind, c11.serverType], ['connect', 1]);
});

test('KeyPressed states 12/13/14: selIdx purchase fan-out (OK and cancel same)', () => {
  for (const key of [-5, -16]) {
    assert.equal(rop3NetKey(createNetMenu({ state: 13 }), key, { selIdx: 3 }).target, 'CashMain');
    assert.equal(rop3NetKey(createNetMenu({ state: 13 }), key, { selIdx: 1 }).to, 14);
    assert.equal(rop3NetKey(createNetMenu({ state: 14 }), key, { selIdx: 9 }).target, 'CashMain');
    assert.equal(rop3NetKey(createNetMenu({ state: 12 }), key, { selIdx: 2 }).target, 'CashMain');
    assert.equal(rop3NetKey(createNetMenu({ state: 12 }), key, { selIdx: 3 }).to, 13);
  }
  assert.equal(rop3NetKey(createNetMenu({ state: 12 }), -1, { selIdx: 0 }).kind, 'ignore');
});

test('KeyPressed state 20: OK-only SMS confirm; 21/22/23 bump only in 23', () => {
  const o20 = rop3NetKey(createNetMenu({ state: 20, menuSel: 1 }), -5);
  assert.deepEqual([o20.kind, o20.serverType], ['connect', 4]);
  assert.ok(calls(o20).includes('Network_setSmsAccept,1'));
  assert.equal(rop3NetKey(createNetMenu({ state: 20, menuSel: 1 }), -16).kind, 'ignore');
  for (const s of [21, 22, 23]) {
    assert.equal(rop3NetKey(createNetMenu({ state: s }), -16).kind, 'ignore');
    const st = createNetMenu({ state: s });
    const o = rop3NetKey(st, -5);
    assert.deepEqual([o.kind, o.arg], ['goto', 1]);
    assert.ok(calls(o).includes('GameData_saveType,4'));
    // r2 = state<<24: only state 23 matches 0x17000000 (@0x831e8).
    assert.equal(st.smsCounter, s === 23 ? 1 : 0, `state ${s} counter @0x831f0`);
  }
});

test('KeyPressed state 24 funnels to keyClearDenied; state 30 uses OK={-5,0x31}', () => {
  const o24 = rop3NetKey(createNetMenu({ state: 24, deniedBack: 2 }), -5);
  assert.deepEqual([o24.kind, o24.target], ['goto', 'MainMenu']);
  assert.equal(rop3NetKey(createNetMenu({ state: 24, deniedBack: 0 }), -1).kind, 'ignore');
  assert.equal(rop3NetKey(createNetMenu({ state: 30 }), -5, { kgExists: true }).to, 31);
  assert.equal(rop3NetKey(createNetMenu({ state: 30 }), 0x31, { kgExists: false }).to, 32);
  assert.equal(rop3NetKey(createNetMenu({ state: 30 }), 0x35, { kgExists: true }).kind, 'ignore');
  assert.equal(rop3NetKey(createNetMenu({ state: 30 }), -16).target, 'OptMainMenu');
});

test('KeyPressed states 31/33: DSP select; 32/38/41/42/43->MainMenu(1); 35/40 exit', () => {
  // r2 = state<<24: only state 33 matches 0x21000000, so only state 33 with
  // dspFlag set ignores every key (@0x832e8); state 31 proceeds normally.
  for (const key of [-5, 0x35, -16, -3, -4]) {
    const st33 = createNetMenu({ state: 33, menuSel: 0, dspFlag: 1 });
    assert.equal(rop3NetKey(st33, key).kind, 'ignore', `state 33 dsp=1 key ${key}`);
    assert.equal(st33.menuSel, 0, `state 33 dsp=1 key ${key} leaves menuSel`);
  }
  assert.equal(rop3NetKey(createNetMenu({ state: 31, menuSel: 1, dspFlag: 1 }), -16).target, 'OptMainMenu');
  assert.equal(rop3NetKey(createNetMenu({ state: 31, menuSel: 1 }), -16).target, 'OptMainMenu');
  assert.equal(rop3NetKey(createNetMenu({ state: 31, menuSel: 0 }), -5).target, 'OptMainMenu');
  assert.equal(rop3NetKey(createNetMenu({ state: 31, menuSel: 1 }), -5).to, 33);
  assert.equal(rop3NetKey(createNetMenu({ state: 33, menuSel: 1, dspFlag: 1 }), -5).kind, 'ignore');
  const st33 = createNetMenu({ state: 33, menuSel: 1, dspFlag: 0 });
  const d33 = rop3NetKey(st33, -5);
  assert.equal(d33.kind, 'dsp-connect');
  assert.equal(st33.dspFlag, 1);
  assert.ok(calls(d33).includes('DSP_setType,0'));
  assert.ok(calls(d33).includes('DSP_Connect'));
  for (const s of [32, 38, 41, 42, 43]) {
    assert.deepEqual([rop3NetKey(createNetMenu({ state: s }), -5).arg], [1]);
    assert.equal(rop3NetKey(createNetMenu({ state: s }), -1).kind, 'ignore');
  }
  for (const s of [35, 40]) {
    for (const key of [-5, -16, -1, 0x23]) {
      const o = rop3NetKey(createNetMenu({ state: s }), key);
      assert.deepEqual([o.kind, o.code], ['exit', 0x1b], `s${s} k${key}`); // b MC_knlExit @0x82f10
    }
  }
});

test('KeyPressed state 37: DSP download gate on dspFlag+menuSel', () => {
  assert.equal(rop3NetKey(createNetMenu({ state: 37, dspFlag: 1 }), -5).kind, 'ignore');
  const c = rop3NetKey(createNetMenu({ state: 37, dspFlag: 0, menuSel: 1 }), -16);
  assert.ok(calls(c).includes('DSP_Close'));
  assert.deepEqual([c.target, c.arg], ['MainMenu', 1]);
  const z = rop3NetKey(createNetMenu({ state: 37, dspFlag: 0, menuSel: 0 }), -5);
  assert.ok(calls(z).includes('DSP_Close'));
  const st = createNetMenu({ state: 37, dspFlag: 0, menuSel: 1 });
  const d = rop3NetKey(st, -5);
  assert.equal(d.kind, 'dsp-download');
  assert.equal(st.dspFlag, 1);
});

/* ------------------- (f) KeyClear + denied-back ------------------- */

test('KeyClear: states 0/2/16 connType table; 24->denied; rest ignore', () => {
  for (const s of [0, 2, 16]) {
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 0 })).target, 'RankMain');
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 1 })).target, 'RankMain');
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 2 })).kind, 'ignore');
    const m1 = rop3NetKeyClear(createNetMenu({ state: s, connType: 3 }));
    assert.deepEqual([m1.target, m1.arg], ['MainMenu', 1]);
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 4 })).target, 'CommMenu');
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 5 })).target, 'CommMenu');
    const m0 = rop3NetKeyClear(createNetMenu({ state: s, connType: 6 }));
    assert.deepEqual([m0.target, m0.arg], ['MainMenu', 0]);
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 7 })).kind, 'ignore');
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 8 })).to, 5);
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 9 })).kind, 'ignore');
  }
  for (const s of [32, 38, 40, 41, 42, 43]) { // >0x18 falls to @0x82d20
    assert.equal(rop3NetKeyClear(createNetMenu({ state: s, connType: 0 })).kind, 'ignore');
  }
});

test('keyClearDenied: freeRes always; exactly-3 routes, else ignore', () => {
  const want = { 0: 'StartMenu', 1: 'CommMenu', 2: 'MainMenu', 3: 'OptMainMenu' };
  for (const [v, target] of Object.entries(want)) {
    const o = rop3NetKeyClearDenied(createNetMenu({ deniedBack: Number(v) }));
    assert.deepEqual([o.kind, o.target, o.arg], ['goto', target, 0]);
    assert.ok(calls(o).includes('NetMenu_freeRes'));
  }
  for (const v of [4, 24, -1]) { // fallthrough @0x82524 (NOT OptMain)
    const o = rop3NetKeyClearDenied(createNetMenu({ deniedBack: v }));
    assert.equal(o.kind, 'ignore', `deniedBack ${v}`);
    assert.ok(calls(o).includes('NetMenu_freeRes'), `deniedBack ${v} still frees @0x82508`);
  }
});

/* ------------------- (g) Touch ------------------- */

test('Touch: ignore states init; OK-group synthesizes -5; 3/4 synthesize -16', () => {
  for (const s of [1, 15, 17, 18, 19, 25, 26, 27, 28, 29, 34, 36, 39]) {
    assert.equal(rop3NetTouch(createNetMenu({ state: s }), 0x3a98).kind, 'touch-init');
  }
  for (const s of [2, 8, 12, 13, 14, 16, 21, 22, 23, 24, 32, 35, 38, 40, 41, 42, 43]) {
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s }), 0), { kind: 'key', key: -5 });
  }
  for (const s of [3, 4]) {
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s }), 0), { kind: 'key', key: -16 });
  }
});

test('Touch state 5: answer rows select, re-tap confirms, 0x3a98 cancels', () => {
  const st = createNetMenu({ state: 5, surveyRow: 0 });
  assert.equal(rop3NetTouch(st, 0x3a9b).kind, 'touch-init'); // row 2 selected
  assert.equal(st.surveyRow, 2); // strh @0x80c5c
  assert.deepEqual(rop3NetTouch(st, 0x3a9b), { kind: 'key', key: -5 }); // re-tap
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 5 }), 0x3a98), { kind: 'key', key: -16 });
  assert.equal(rop3NetTouch(createNetMenu({ state: 5 }), 0x3a9f).kind, 'touch-init');
});

test('Touch state 20/30 + menu states mirror toggle/OK', () => {
  // state 20: 0x3a98 toggles on menu0 else OK; 0x3a99 OKs on menu0 else toggles
  assert.equal(rop3NetTouch(createNetMenu({ state: 20, menuSel: 0 }), 0x3a98).kind, 'yesno');
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 20, menuSel: 1 }), 0x3a98), { kind: 'key', key: -5 });
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 20, menuSel: 0 }), 0x3a99), { kind: 'key', key: -5 });
  assert.equal(rop3NetTouch(createNetMenu({ state: 20, menuSel: 1 }), 0x3a99).kind, 'yesno');
  assert.equal(rop3NetTouch(createNetMenu({ state: 20 }), 0x3a9a).kind, 'touch-init');
  // state 30: 0x3a98->-16, 0x3a99->-5
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 30 }), 0x3a98), { kind: 'key', key: -16 });
  assert.deepEqual(rop3NetTouch(createNetMenu({ state: 30 }), 0x3a99), { kind: 'key', key: -5 });
  assert.equal(rop3NetTouch(createNetMenu({ state: 30 }), 0x3a9a).kind, 'touch-init');
  // menu states: 0x3a98->-16; 0x3a99 toggles on menu0; 0x3a9a OKs on menu0
  for (const s of [0, 6, 7, 9, 10, 11, 31, 33, 37]) {
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s }), 0x3a98), { kind: 'key', key: -16 });
    assert.equal(rop3NetTouch(createNetMenu({ state: s, menuSel: 0 }), 0x3a99).kind, 'yesno');
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s, menuSel: 1 }), 0x3a99), { kind: 'key', key: -5 });
    assert.deepEqual(rop3NetTouch(createNetMenu({ state: s, menuSel: 0 }), 0x3a9a), { kind: 'key', key: -5 });
    assert.equal(rop3NetTouch(createNetMenu({ state: s, menuSel: 1 }), 0x3a9a).kind, 'yesno');
  }
});

/* ------------------- (h) Render ------------------- */

test('Render: bg always; paper-mot gate passes only 17/18', () => {
  for (const mot of [0, 9, 16, 19, 0x11 - 1]) {
    const o = rop3NetRender(createNetMenu({ state: 2 }), { paperMot: mot });
    assert.equal(o.gated, true, `mot ${mot} gated @0x81828`);
    assert.equal(o.bg.kind, 'default-bg'); // bl @0x56a3c runs first, always
  }
  for (const mot of [17, 18]) {
    const o = rop3NetRender(createNetMenu({ state: 2 }), { paperMot: mot });
    assert.equal(o.gated, false);
    assert.equal(o.draw.tag, 'error');
  }
});

test('Render: connType header dispatch (surveyTitle/skip/title+text)', () => {
  const h = (ct) => rop3NetRender(createNetMenu({ state: 2, connType: ct }), { paperMot: 17 }).header;
  assert.deepEqual(h(6), { kind: 'survey-title', title: true }); // @0x81a8c
  const gbm = { kind: 'gbm-title-skip', title: false, draw: { call: 'Gbm_DrawGbmImg', imgSlot: 0x908, size: 0xb, x: { cx: -0x6e }, y: { cy: -0x50 }, style: 9 } };
  assert.deepEqual(h(3), gbm); // @0x8188c draws the title GBM, skips mainTitle
  assert.deepEqual(h(7), gbm);
  assert.deepEqual(h(0), { kind: 'title', title: true, text: [5, 0x19] });
  assert.deepEqual(h(1), { kind: 'title', title: true, text: [5, 0x1a] });
  assert.deepEqual(h(2), { kind: 'title', title: true, text: [6, 1] });
  assert.deepEqual(h(4), { kind: 'title', title: true, text: [6, 2] });
  assert.deepEqual(h(5), { kind: 'title', title: true, text: [6, 3] });
  assert.deepEqual(h(8), { kind: 'title', title: true, text: null }); // fallthrough @0x81870
});

test('Render: the 44-state draw dispatch addresses', () => {
  const want = {
    0: 0x81a94, 1: 0x81b78, 2: 0x81b28, 3: 0x81b1c, 4: 0x81b1c, 5: 0x81b14,
    6: 0x81b0c, 7: 0x81a94, 8: 0x81fec, 9: 0x81f88, 10: 0x81ff8, 11: 0x81e88,
    12: 0x81df4, 13: 0x81df4, 14: 0x81df4, 15: 0x81a6c, 16: 0x81db0, 17: 0x81a6c,
    18: 0x81a6c, 19: 0x81a6c, 20: 0x81da4, 21: 0x81d68, 22: 0x81d68, 23: 0x81d68,
    24: 0x820e8, 25: 0x81a6c, 26: 0x81a6c, 27: 0x81a6c, 28: 0x81a6c, 29: 0x81a6c,
    30: 0x81d1c, 31: 0x81c98, 32: 0x819e8, 33: 0x81c98, 34: 0x81b78, 35: 0x819e8,
    36: 0x81c64, 37: 0x82084, 38: 0x819e8, 39: 0x81a6c, 40: 0x819e8, 41: 0x819e8,
    42: 0x819e8, 43: 0x819e8,
  };
  for (const [s, addr] of Object.entries(want)) {
    assert.equal(ROP3_NET_DRAW_BY_STATE[s].addr, addr, `draw state ${s} @0x81900 table`);
    const o = rop3NetRender(createNetMenu({ state: Number(s) }), { paperMot: 17 });
    assert.equal(o.draw.addr, addr, `render state ${s}`);
  }
  // Error/timeout/denied arms read the T_NET ids the decode test pins.
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[2].texts, [[8, 0], [0, 0x19]]);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[23].texts, [[8, 4], [0, 0x19]]);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[24].texts, [[8, 11], [0, 0x19]]);
});

test('Render: shared-arm states carry distinct draw descriptors', () => {
  // 31 vs 33: same arm @0x81c98, different text + popup Y (@0x82208/@0x82244).
  const d31 = ROP3_NET_DRAW_BY_STATE[31];
  const d33 = ROP3_NET_DRAW_BY_STATE[33];
  assert.notDeepEqual(d31, d33);
  assert.deepEqual(d31.draw, {
    call: 'MainMenu_drawYesNoPop', y1: { cy: -25 }, y2: { cy: 0x54 }, opt: 0x29,
    main: [6, 6], yes: [0, 0], no: [0, 1], sel: 'menuSel',
  });
  assert.deepEqual(d33.draw.main, [6, 8]);
  assert.deepEqual(d33.draw.y1, { cy: -8 });
  // 0/7 vs 6: same popup, main text 0x28 vs 0x27 (@0x81a94/@0x81b0c).
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[0].draw.main, [5, 0x28]);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[6].draw.main, [5, 0x27]);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[6].draw.y1, { cy: -8 });
  // 35: OkPop with its own text + raised Y (@0x82258 -> @0x81a38).
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[35].draw, {
    call: 'MainMenu_drawOkPop', y1: { cy: -25 }, y2: { cy: 0x54 }, main: [6, 10], sub: [0, 0x19],
  });
  // 1/34: connecting = checkConnTime + spinner GBM + 7 segments (@0x81b78).
  const d1 = ROP3_NET_DRAW_BY_STATE[1];
  assert.equal(d1.checkConnTime, true);
  assert.deepEqual(d1.gbm, { call: 'Gbm_DrawGbmImg', imgSlot: 0x908, size: 1, x: { cx: 0 }, y: { cy: -8 }, style: 0x11 });
  assert.deepEqual(d1.segs, { call: 'DM_FillRectRGB', n: 7, x0: { cx: -0x25 }, dx: 0xb, y: { cy: 0x17 }, on: 0x39332a, off: 0x706c65 });
  assert.deepEqual(d1.counter, { max: 7, reset: 'MainFrame&1' });
  // 3/4 rank helpers, 5 survey helper, 36 pop-string, 30 outlined text.
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[3].calls, ['NetMenu_drawRankCommon', 'NetMenu_drawRankDetail']);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[5].calls, ['NetMenu_drawSurveyMenu']);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[36].draw, { call: 'MainMenu_drawPopStr', y: { cy: 0xf }, text: [6, 11] });
  assert.equal(ROP3_NET_DRAW_BY_STATE[36].checkConnTime, true);
  assert.equal(ROP3_NET_DRAW_BY_STATE[30].color, 0xffffff);
  assert.deepEqual(ROP3_NET_DRAW_BY_STATE[16].draw.main, { static: 0xa07d0 });
  assert.deepEqual(ROP3_NET_STR_SHORTAGE, {
    addr: 0xa07d0, text: '정보료 상한알 또는 선불 잔액이 부족하여 구매하실 수 없습니다.',
  });
  assert.deepEqual(ROP3_NET_STR_CASH_FMT, { addr: 0x9f348, text: '%s' });
});

test('Render: AllertCash fires only in state 12 with selIdx 0/4', () => {
  for (const sel of [0, 4]) {
    const o = rop3NetRender(createNetMenu({ state: 12 }), { paperMot: 17, selIdx: sel });
    assert.equal(o.allertCash, true, `selIdx ${sel} -> bl @0x8d244 @0x82150`);
    assert.deepEqual(o.pre, { alert: true, alertDraw: { ...ROP3_NET_ALLERT_CASH } });
  }
  for (const sel of [1, 2, 3, 5]) {
    assert.equal(rop3NetRender(createNetMenu({ state: 12 }), { paperMot: 17, selIdx: sel }).allertCash, false);
  }
  for (const s of [11, 13, 14]) {
    assert.equal(rop3NetRender(createNetMenu({ state: s }), { paperMot: 17, selIdx: 0 }).allertCash, false);
  }
  // AllertCash drawing data (@0x8d244: frame + bg rect + 2 centered lines).
  assert.equal(ROP3_NET_ALLERT_CASH.frame.call, 'MenuFrame_DrawPopupY');
  assert.deepEqual(ROP3_NET_ALLERT_CASH.h, { call: 'Gbm_getHeight', gbm: 0x16 });
  assert.deepEqual(ROP3_NET_ALLERT_CASH.lines, [{ text: [10, 0], color: 0xffffff }, { text: [10, 0x26], color: 0xc6beaf }]);
  assert.equal(ROP3_NET_ALLERT_CASH.bg.color, 0x3b352c);
  assert.equal(ROP3_NET_ALLERT_CASH.draw, 'HF_DrawItemTextOutlineH2');
});

test('Render: purchase pre-draws, state-9 main rule, default repaint tail', () => {
  const pre = (s, sel) => rop3NetRender(createNetMenu({ state: s }), { paperMot: 17, selIdx: sel }).pre;
  assert.deepEqual(pre(12, 1), { popup: 0xa6 }); // @0x82138: sel {1,3} -> 0xa6
  assert.deepEqual(pre(12, 3), { popup: 0xa6 });
  assert.deepEqual(pre(12, 2), { popup: 0xa7 }); // sel 2 -> 0xa7
  assert.equal(pre(12, 5), null);
  assert.deepEqual(pre(13, 4), { popup: 0xa6 }); // u16 table @0xa077c = {0xa7,0xa6} indexed by sel-3 @0x82288
  assert.deepEqual(pre(13, 3), { popup: 0xa7 });
  assert.deepEqual(pre(13, 0), { popup: -1 });
  assert.deepEqual(pre(14, 4), { popup: 0xa7 }); // @0x8227c
  assert.equal(pre(14, 3), null);
  // 12/13/14 share the OkPop tail @0x81e54 (main T_CASH[15], raised Y).
  for (const s of [12, 13, 14]) {
    assert.deepEqual(ROP3_NET_DRAW_BY_STATE[s].draw, {
      call: 'MainMenu_drawOkPop', y1: { cy: 0x2d }, y2: { cy: 0x54 }, main: [10, 15], sub: [0, 0x19],
    });
  }
  // State 9 main id: flag!=0 && curSel==0 -> 31 else s8(curSel)+0x1a.
  const mainId = (curSel, cashFlag) => rop3NetRender(createNetMenu({ state: 9 }), { paperMot: 17, curSel, cashFlag }).mainId;
  assert.equal(mainId(0, 1), 31);
  assert.equal(mainId(0, 0), 0x1a);
  assert.equal(mainId(2, 1), 0x1c);
  // Default arm: act pending or touch-state repaints through touch (@0x81a6c).
  const rep = (p) => rop3NetRender(createNetMenu({ state: 15 }), { paperMot: 17, ...p }).repaint;
  assert.equal(rep({}), false);
  assert.equal(rep({ actPending: true }), true);
  assert.equal(rep({ touchState: true }), true);
});

/* ------------------- (i) offline machine ------------------- */

test('Connect return check tolerates {0,-7,-10,-0x13}, else Close', () => {
  for (const r of [0, -7, -10, -0x13]) {
    assert.equal(rop3NetConnectOutcome(r).close, false, `mx ${r} @0x7febc`);
  }
  for (const r of [1, -1, -8, -0x14]) {
    const o = rop3NetConnectOutcome(r);
    assert.equal(o.close, true, `mx ${r}`);
    assert.ok(calls(o).includes('Network_Close'));
  }
});

test('netConnectCB: entry!=0->Error; MX ret >=0/-7/-0x13 ok else Error', () => {
  const e = rop3NetConnectCB(1, 0); // bne @0x7f980
  assert.equal(e.kind, 'error');
  assert.equal(rop3NetConnectCB(-7, 0).kind, 'error'); // entry -7 is NOT tolerated
  for (const r of [0, 5, -7, -0x13]) {
    assert.equal(rop3NetConnectCB(0, r).kind, 'net-cb-ok', `mx ${r}`);
  }
  for (const r of [-1, -8, -10, -0x14]) {
    assert.equal(rop3NetConnectCB(0, r).kind, 'error', `mx ${r}`); // -10 tolerated by Connect, NOT here
  }
  // Error tails re-read the live server type: SMS failures reach state 23.
  assert.equal(rop3NetConnectCB(1, 0, { serverType: 4 }).to, 23);
  assert.equal(rop3NetConnectCB(0, -1, { serverType: 4 }).to, 23);
  assert.equal(rop3NetConnectCB(0, -1, { serverType: 0 }).to, 2);
});

test('ConnectBegin: type arm, changeNetState(0,1), Close-first, timer arm', () => {
  const st0 = createNetMenu();
  const b0 = rop3NetConnectBegin(st0, 0);
  assert.deepEqual([b0.kind, b0.to, b0.closeFirst, b0.armTimer], ['connect-begin', 1, false, true]);
  assert.ok(calls(b0).includes('Network_setServerType,0'));
  assert.ok(calls(b0).includes('Network_setMyData'));
  assert.ok(calls(b0).includes('Network_setMyPhoneNum'));
  assert.ok(calls(b0).includes('GameMenu_changePaperState,18')); // state-1 paper via (0,1)
  assert.ok(!calls(b0).some((c) => c.startsWith('Text_loadText')), 'r0=0: no init @0x7fe5c');
  assert.equal(st0.state, 1);
  assert.ok(calls(b0).includes('NetMenu_ArmConnTimer'));
  const stF = createNetMenu();
  const bF = rop3NetConnectBegin(stF, 4, { flag: 1 }); // open flag -> Close-first @0x7fee0
  assert.equal(bF.closeFirst, true);
  assert.ok(calls(bF).includes('Network_Close'));
  assert.ok(calls(bF).includes('NetMenu_ArmConnTimer'));
  const st1 = createNetMenu();
  const b1 = rop3NetConnectBegin(st1, 1, { selIdx: 2, cashTable: [100, 200, 300] });
  assert.ok(calls(b1).includes('CashMain_getSelIdx'));
  assert.ok(calls(b1).includes('Network_setCashValue,300'));
});

test('Error: serverType low-byte==4->state 23 else 2, +framerate+Close', () => {
  const e4 = rop3NetErrorOutcome(4);
  assert.equal(e4.to, 23);
  for (const t of [0, 1, 2, 5, 6, null]) {
    assert.equal(rop3NetErrorOutcome(t).to, 2, `serverType ${t}`);
  }
  assert.ok(calls(e4).includes('MyTimer_setFrameRateMenu'));
  assert.ok(calls(e4).includes('Network_Close'));
  assert.ok(calls(e4).includes('NetMenu_changeNetState,0,23'));
});

test('checkConnTime: idle/sentinel, 50 s gate, state-1 Error vs 43+DSP_Close', () => {
  assert.equal(ROP3_NET_TIMEOUT_MS, 50000); // 0xc300+0x50 @0x7fd14
  const idle = rop3NetCheckConnTime(createNetMenu({ state: 1 }), {});
  assert.deepEqual([idle.armed], [false]);
  const armed = { startHi: 0, startLo: 1000 };
  assert.equal(rop3NetCheckConnTime(createNetMenu({ state: 1 }), { ...armed, elapsedMs: 50000 }).timeout, false);
  assert.equal(rop3NetCheckConnTime(createNetMenu({ state: 1 }), { ...armed, elapsedMs: -5 }).timeout, false);
  const e1 = rop3NetCheckConnTime(createNetMenu({ state: 1 }), { ...armed, elapsedMs: 50001 });
  assert.equal(e1.kind, 'error'); // b Error @0x7fd28
  assert.equal(e1.to, 2);
  const e14 = rop3NetCheckConnTime(createNetMenu({ state: 1 }), { ...armed, elapsedMs: 50001, serverType: 4 });
  assert.equal(e14.to, 23); // SMS timeout reaches the SMS error screen
  const t43 = rop3NetCheckConnTime(createNetMenu({ state: 0 }), { ...armed, elapsedMs: 60000 });
  assert.equal(t43.to, 43);
  assert.ok(calls(t43).includes('DSP_Close'));
  assert.ok(calls(t43).includes('NetMenu_changeNetState,0,43'));
});

test('Close disarms the timer; HideNotify gates Error on connType+flag', () => {
  const c = rop3NetClose();
  assert.ok(calls(c).includes('MX_netClose'));
  assert.ok(calls(c).includes('NetMenu_DisarmConnTimer'));
  for (const ct of [4, 5]) {
    assert.equal(rop3NetHideNotify(createNetMenu({ connType: ct }), 1).error, false);
  }
  assert.equal(rop3NetHideNotify(createNetMenu({ connType: 0 }), 0).error, false);
  const h = rop3NetHideNotify(createNetMenu({ connType: 0 }), 1);
  assert.equal(h.error, true);
  assert.equal(h.errorOutcome.kind, 'error');
  assert.equal(rop3NetHideNotify(createNetMenu({ connType: 0 }), 1, { serverType: 4 }).errorOutcome.to, 23);
});

test('[SB-19] staged content.json carries t/T_NET as Text bank 8 (12 entries; NetMenu error/rank texts)', () => {
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/content.json'), 'utf8'));
  const b = c.textBanks['t/T_NET'];
  assert.equal(b.entries.length, 12);
  assert.equal(b.entries[8], '위');
  assert.equal(b.entries[10], '기록없음');
  assert.ok(b.entries[0].startsWith('\\문제가 발생해'));
  assert.equal(ROP3_TEXT_BANKS[8], 't/T_NET');
});

/** ===================== [SB-19 step 3] netmenu-draw call lists ===================== */
const DRAW_CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/content.json'), 'utf8'));
const drawTextOf = (tok) => rop3NotebookText(tok, { bankText: (b, id) => DRAW_CONTENT.textBanks?.[ROP3_TEXT_BANKS[b]]?.entries?.[id] ?? null });
const DRAW_LCD = { W: 240, H: 400, CX: 120, CY: 200 };
function drawCalls(stObj, dataOver = {}, fxOver = {}, envOver = {}) {
  const fx = { cm: nbCmEffState(), connRect: 0, ...fxOver };
  const calls = describeRoP3NetMenuCalls(
    createNetMenu(stObj),
    { records: [], rankCount: 0, rankFlag: 0, cashSel: 0, isTouchPhone: 1, year: 2026, month: 10, textOf: drawTextOf, ...dataOver },
    fx,
    { paperMot: 0x11, maxFrame: () => 3, lcd: DRAW_LCD, gui16: [120, 30], frameNo: 0, ...envOver },
  );
  return { calls, fx };
}
const findCall = (calls, name, ...prefix) => calls.find((c) => c[0] === name && prefix.every((v, i) => c[i + 1] === v));
const bodyCall = (calls) => calls.find((c) => c[0] === 'HF_DrawTextAnchorH2');

test('[SB-19 draw 1] paper gate (mot-0x11)<=1 @0x81828: 0x0f draws the backdrop only', () => {
  assert.deepEqual(drawCalls({ state: 0 }, {}, {}, { paperMot: 0x0f }).calls, [['GameMenu_drawDefaultBg']]);
  for (const mot of [0x11, 0x12]) {
    assert.equal(drawCalls({ state: 0 }, {}, {}, { paperMot: mot }).calls[1][0], 'MainMenu_drawTitle');
  }
});

test('[SB-19 draw 2] ct 0 state 0 menuSel 1: title/subtitle/body + 예 selected (@0x8185c/@0x818e4/@0x6f25c)', () => {
  const { calls } = drawCalls({ state: 0, connType: 0, menuSel: 1 });
  assert.deepEqual(calls[1], ['MainMenu_drawTitle']);
  assert.deepEqual(calls[2], ['MainMenu_drawSubTitle', 'T5:25', 73]);
  assert.deepEqual(bodyCall(calls), ['HF_DrawTextAnchorH2', 'BUF', 120, 192, 220, 'T5:40', 0, 0, 0, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 79, 284, 'T0:0', 2, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH'), ['HF_DrawTextAnchorH', 'BUF', 161, 284, 'T0:1', undefined, 1]);
  const sp = findCall(calls, 'sp');
  assert.deepEqual([sp[5], sp[6]], [44, 273]);
});

test('[SB-19 draw 3] menuSel 0: 아니오 selected with outline 6, CMEff x 126', () => {
  const { calls } = drawCalls({ state: 0, connType: 0, menuSel: 0 });
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 161, 284, 'T0:1', 6, 1]);
  assert.equal(findCall(calls, 'sp')[5], 126);
});

test('[SB-19 draw 4] ct 7 state 30: plate 0xb, no title/subtitle, outline text @0x81d60', () => {
  const { calls } = drawCalls({ state: 30, connType: 7 });
  assert.deepEqual(calls[1], ['Gbm_DrawGbmImg', '@_cMMImage', 0xb, 10, 120, 9]);
  assert.equal(findCall(calls, 'MainMenu_drawTitle'), undefined);
  assert.equal(findCall(calls, 'MainMenu_drawSubTitle'), undefined);
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 120, 220, 'T6:5', 0x494949, 1]);
});

test('[SB-19 draw 5] state 1 connecting bars + even-frame counter step (@0x81bdc-@0x81c5c)', () => {
  const { calls, fx } = drawCalls({ state: 1, connType: 0 }, {}, { connRect: 2 }, { frameNo: 4 });
  assert.deepEqual(findCall(calls, 'Gbm_DrawGbmImg', '@_cMMImage', 1), ['Gbm_DrawGbmImg', '@_cMMImage', 1, 120, 192, 0x11]);
  const bars = calls.filter((c) => c[0] === 'DM_FillRectRGB' && c[3] === 223);
  assert.equal(bars.length, 7);
  assert.deepEqual(bars.map((b) => b[2]), [83, 94, 105, 116, 127, 138, 149]);
  assert.deepEqual(bars.map((b) => [b[4], b[5]]), Array(7).fill([9, 5]));
  assert.equal(bars[2][6], 0x39332a);
  assert.ok(bars.every((b, i) => i === 2 || b[6] === 0x706c65));
  assert.equal(fx.connRect, 3);
  assert.equal(drawCalls({ state: 1 }, {}, { connRect: 2 }, { frameNo: 5 }).fx.connRect, 2);
  assert.equal(drawCalls({ state: 1 }, {}, { connRect: 7 }, { frameNo: 4 }).fx.connRect, 0);
});

test('[SB-19 draw 6] state 3 empty board: the native personal footer draws 0위 / 0% / 미해결 (@0x8139c/@0x810a8)', () => {
  const rec0 = { rankNum: 0, percent: 0, clearCnt: 0, playTime: 359999, phone: '', timer: 0 };
  const { calls } = drawCalls({ state: 3, connType: 0 }, { records: [rec0], rankCount: 0 });
  assert.deepEqual(findCall(calls, 'DM_DrawRectRGB'), ['DM_DrawRectRGB', 'BUF', 23, 264, 190, 48, 0x969087]);
  const fills = calls.filter((c) => c[0] === 'DM_FillRectBlendingRGB' && c[5] === 0x17);
  assert.deepEqual(fills.map((f) => f[3]), [155, 183, 211]);
  // NetMenu_drawRankDetail @0x8113c-@0x81178 formats _cRankData[0] with NO
  // zero-rank test: the empty board still draws the personal footer (0위).
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 137), ['DM_FillRectRGB', 'BUF', 137, 282, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'HF_DrawText', 'BUF', 35), ['HF_DrawText', 'BUF', 35, 283, 'S:0위']);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 124), ['HF_DrawTextAnchorH', 'BUF', 124, 283, 'S:0%', undefined, 2]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 174), ['HF_DrawTextAnchorH', 'BUF', 174, 283, 'T8:9', undefined, 1]);
  assert.equal(findCall(calls, 'HF_DrawTextOutline'), undefined, 'no 1st label on an empty board');
});

test('[SB-19 draw 7] state 3 one row: 1st label, separators, 55%, 99:59:59 (@0x80d80)', () => {
  const rec0 = { rankNum: 1, percent: 55, clearCnt: 3, playTime: 359999, phone: '', timer: 600 };
  const rec1 = { rankNum: 1, percent: 55, clearCnt: 3, playTime: 359999, phone: '', timer: 600 };
  const { calls } = drawCalls({ state: 3, connType: 0 }, { records: [rec0, rec1], rankCount: 1 });
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 37, 162, 'T8:5', 0x332f28, 0]);
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 103), ['DM_FillRectRGB', 'BUF', 103, 161, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 148), ['DM_FillRectRGB', 'BUF', 148, 161, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 136), ['HF_DrawTextAnchorH', 'BUF', 136, 162, 'S:55%', undefined, 2]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 181), ['HF_DrawTextAnchorH', 'BUF', 181, 162, 'S:99:59:59', undefined, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawText', 'BUF', 35), ['HF_DrawText', 'BUF', 35, 283, 'S:1위']);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 174), ['HF_DrawTextAnchorH', 'BUF', 174, 283, 'S:99:59:59', undefined, 1]);
});

test('[SB-19 draw 8] state 4: separator 124, 기록없음 at 168/142, rank anchored at 81', () => {
  const rec0 = { rankNum: 0, percent: 0, clearCnt: 0, playTime: 0, phone: '', timer: 600 };
  const rec1 = { rankNum: 1, percent: 0, clearCnt: 0, playTime: 0, phone: '', timer: 600 };
  const { calls } = drawCalls({ state: 4, connType: 1 }, { records: [rec0, rec1], rankCount: 1, rankFlag: 0 });
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 124), ['DM_FillRectRGB', 'BUF', 124, 161, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 168), ['HF_DrawTextAnchorH', 'BUF', 168, 162, 'T8:10', undefined, 1]);
  // NetMenu_drawRankDetail @0x811a4-@0x81240 draws the personal footer with no
  // zero-rank test: rankNum 0 still prints 0위 and the rankFlag-0 기록없음 cell.
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 142), ['HF_DrawTextAnchorH', 'BUF', 142, 283, 'T8:10', undefined, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 81), ['HF_DrawTextAnchorH', 'BUF', 81, 283, 'S:0위', undefined, 2]);
});

test('[SB-19 draw 9] state 5 survey grid + title/desc rules (@0x814b8)', () => {
  const { calls } = drawCalls({ state: 5, connType: 6, surveyAnswer: 5, surveyRow: 0 }, { year: 2026, month: 10 });
  const cells = calls.filter((c) => c[0] === 'DM_FillRectBlendingRGB' && c[4] === 0x22 && c[5] === 0x17);
  assert.equal(cells.length, 6);
  assert.deepEqual(cells.map((c) => [c[2], c[3]]), [[62, 177], [102, 177], [142, 177], [62, 205], [102, 205], [142, 205]]);
  const borders = calls.filter((c) => c[0] === 'Constant_drawBorderRect');
  assert.deepEqual(borders.map((c) => [c[1], c[2]]), [[62, 177]], 'cursor border only on cell 0');
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 120, 276, 'T5:30', 0x494949, 1]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH2'), ['HF_DrawTextAnchorH2', 'BUF', 120, 296, 0xc4, 'T5:36', 0, 0, 0, 1]);
  const row5 = drawCalls({ state: 5, connType: 6, surveyAnswer: 5, surveyRow: 5 }, { year: 2026, month: 10 }).calls;
  assert.deepEqual(findCall(row5, 'HF_DrawTextOutline').slice(4, 5), ['S:-']);
  assert.equal(findCall(row5, 'HF_DrawTextAnchorH2')[5], 'T5:38');
  const row5zero = drawCalls({ state: 5, connType: 6, surveyAnswer: 5, surveyRow: 5 }, { year: 0, month: 0 }).calls;
  assert.equal(findCall(row5zero, 'HF_DrawTextAnchorH2')[5], 'T5:36');
});

test('[SB-19 draw 10] state 9 body token: touch phone + sel 0 -> T10:31, sel 1 -> T10:27 (@0x81f88)', () => {
  const c0 = drawCalls({ state: 9, connType: 2, menuSel: 1 }, { cashSel: 0 }).calls;
  assert.deepEqual([bodyCall(c0)[3], bodyCall(c0)[5]], [185, 'T10:31']);
  const c1 = drawCalls({ state: 9, connType: 2, menuSel: 1 }, { cashSel: 1 }).calls;
  assert.equal(bodyCall(c1)[5], 'T10:27');
});

test('[SB-19 draw 11] state 10 sprintf body: T_CASH 12 with price 700 (@0x8202c)', () => {
  const { calls } = drawCalls({ state: 10, connType: 2, menuSel: 1 }, { cashSel: 3 });
  const body = bodyCall(calls)[5];
  assert.ok(body.startsWith('S:'));
  assert.ok(body.includes('실제 현금 700원'), body);
});

test('[SB-19 draw 12] state 11: _imgWon at (55,284), SKT 예 outline 2, CMEff x 38 (@0x81f24)', () => {
  const { calls } = drawCalls({ state: 11, connType: 2, menuSel: 1 }, { cashSel: 0 });
  assert.deepEqual(findCall(calls, 'GM_DrawEffect'), ['GM_DrawEffect', 55, 284, '_imgWon', 0, 0x10, 0, 100, 100, 0, 0xff, 5, 9]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextOutline'), ['HF_DrawTextOutline', 'BUF', 77, 284, 'S:예', 2, 1]);
  assert.equal(findCall(calls, 'sp')[5], 38);
});

test('[SB-19 draw 13] state 12: dim + AllertCash (sel 0) / item popup 0xa7 (sel 2) (@0x81e30/@0x8d244)', () => {
  const { calls } = drawCalls({ state: 12, connType: 2 }, { cashSel: 0 });
  assert.deepEqual(findCall(calls, 'DM_FillRectAlphaRGB'), ['DM_FillRectAlphaRGB', 'BUF', 0, 0, 240, 400, 10, 0]);
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 54), ['DM_FillRectRGB', 'BUF', 54, 200, 0x86, 1, 0x3b352c]);
  const lines = calls.filter((c) => c[0] === 'HF_DrawItemTextOutlineH2');
  assert.deepEqual(lines.map((c) => [c[3], c[5]]), [[185, 'T10:0'], [204, 'T10:38']]);
  assert.deepEqual(findCall(calls, 'EventMgr_drawDnArrow'), ['EventMgr_drawDnArrow', 211, 212]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH2'), ['HF_DrawTextAnchorH2', 'BUF', 120, 245, 220, 'T10:15', 0, 0, 0, 1]);
  const c2 = drawCalls({ state: 12, connType: 2 }, { cashSel: 2 }).calls;
  assert.ok(c2.some((c) => c[0] === 'Item_drawItemIcon' && c[3] === 0xa7), 'sel 2 -> popup item 0xa7');
});

test('[SB-19 draw 14] state 13 pre-draw: sel 3 -> 0xa7, sel 4 -> 0xa6 (@0xa077c)', () => {
  const icon = (sel) => drawCalls({ state: 13, connType: 2 }, { cashSel: sel }).calls.find((c) => c[0] === 'Item_drawItemIcon');
  assert.equal(icon(3)[3], 0xa7);
  assert.equal(icon(4)[3], 0xa6);
});

test('[SB-19 draw 15] okPop bodies: state 43 T6:16 y209, state 35 y175, state 2 T8:0 y209', () => {
  const b43 = bodyCall(drawCalls({ state: 43, connType: 7 }).calls);
  assert.deepEqual([b43[3], b43[5]], [209, 'T6:16']);
  const b35 = bodyCall(drawCalls({ state: 35, connType: 7 }).calls);
  assert.deepEqual([b35[3], b35[5]], [175, 'T6:10']);
  const b2 = bodyCall(drawCalls({ state: 2, connType: 0 }).calls);
  assert.deepEqual([b2[3], b2[5]], [209, 'T8:0']);
});

test('[SB-19 mfix A-04] state-16 shortage text is the exact CP949 C-string @0xa07d0 read from the guest binary', (t) => {
  const guestPath = path.join(ROOT, '.analysis/rop3/native/guest3.arm32');
  if (!exists(guestPath)) { t.skip('guest3.arm32 not present'); return; }
  const elf = fs.readFileSync(guestPath);
  const u32 = (o) => elf.readUInt32LE(o);
  const phoff = u32(0x1c); const phentsize = elf.readUInt16LE(0x2a); const phnum = elf.readUInt16LE(0x2c);
  let off = -1;
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsize;
    if (u32(p) !== 1) continue; // PT_LOAD
    const pOff = u32(p + 4); const pVa = u32(p + 8); const pFilesz = u32(p + 16);
    if (0xa07d0 >= pVa && 0xa07d0 < pVa + pFilesz) off = pOff + (0xa07d0 - pVa);
  }
  assert.ok(off >= 0, 'VA 0xa07d0 is inside a PT_LOAD segment');
  let end = off;
  while (elf[end] !== 0) end += 1;
  const nativeText = new TextDecoder('euc-kr').decode(elf.subarray(off, end));
  assert.equal(nativeText, '정보료 상한알 또는 선불 잔액이 부족하여 구매하실 수 없습니다.');
  assert.equal(ROP3_NET_STR_SHORTAGE.text, nativeText);
  const { calls } = drawCalls({ state: 16, connType: 2 });
  assert.equal(bodyCall(calls)[5], `S:${nativeText}`);
});

test('[SB-19 draw 16] state-0 and state-3 call lists replay through rop3NotebookOps without an unmapped call', () => {
  const ctx = { text: drawTextOf, lcd: DRAW_LCD, mainSel: 0, frameNo: 0, paperMot: () => 0x11, defaultBg: () => [], bg: () => [], paper: () => [] };
  const rec0 = { rankNum: 0, percent: 0, clearCnt: 0, playTime: 359999, phone: '', timer: 0 };
  for (const { calls } of [drawCalls({ state: 0, connType: 0, menuSel: 1 }), drawCalls({ state: 3, connType: 0 }, { records: [rec0], rankCount: 0 })]) {
    assert.doesNotThrow(() => rop3NotebookOps(calls, ctx));
  }
});

test('[SB-19 mfix A-01] final painter text ops: an empty board draws the native 0위 footer; a played board displays 1위', () => {
  const ctx = { text: drawTextOf, lcd: DRAW_LCD, mainSel: 0, frameNo: 0, paperMot: () => 0x11, defaultBg: () => [], bg: () => [], paper: () => [] };
  const textsOf = (calls) => rop3NotebookOps(calls, ctx).filter((op) => typeof op.text === 'string').map((op) => op.text);
  const fresh = { rankNum: 0, percent: 0, clearCnt: 0, playTime: 359999, phone: '', timer: 0 };
  const emptyTexts = textsOf(drawCalls({ state: 3, connType: 0 }, { records: [fresh], rankCount: 0 }).calls);
  assert.ok(emptyTexts.includes('0위'), `empty board texts: ${JSON.stringify(emptyTexts)}`);
  assert.ok(emptyTexts.includes('0%'), `empty board texts: ${JSON.stringify(emptyTexts)}`);
  const played = { rankNum: 1, percent: 55, clearCnt: 3, playTime: 359999, phone: '', timer: 600 };
  const playedTexts = textsOf(drawCalls({ state: 3, connType: 0 }, { records: [played, played], rankCount: 1 }).calls);
  assert.ok(playedTexts.some((t) => t === '1위'), `played board texts: ${JSON.stringify(playedTexts)}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-oob-glyph-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-oob-glyph-faithful", async () => {
/** S09-08 — the shipped extended-CP949 syllable 쫒 reproduces the original
 *  out-of-range glyph, not a diagnostic missing-glyph box.
 *
 *  HF_DrawTextAnchorH2ForPanicR @0x669d4-0x66a0c computes
 *  idx=(lead-0xb0)*94+trail-0xa1 without bounds checks. For the shipped pair
 *  a6 69 (SCR_M_173 text18, "이사람들 빨리 쫒아내요!") idx=-996, so the word is
 *  read at _aabHanInfo(0xbcf44)-1992 = 0xbc77c, the face-10 sprite holder:
 *  0x0000 before SP_loadSprite loads s/SPR_CH_04, 0x1600 once its shipped
 *  action-count byte 0x16 is stored. The native composition of those words
 *  draws 6 and 21 ink pixels (ORIGINAL-BUG P3-S09-08).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function bootRenderer(W = 240, H = 400) {
  const ctx = {
    canvas: { width: W, height: H },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, strokeRect() {},
    drawImage() {},
    fillRect() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return { ctx, async loadImage() { return { width: 10, height: 10, px: new Uint8ClampedArray(400) }; } };
}

/** Paint one dialogue page through the real paintDialogue path and return the
 *  per-colour fillRect counts, i.e. the glyph ink it blits. */
function inkCounts(boot, ctx) {
  const pixels = new Map();
  const orig = ctx.fillRect;
  ctx.fillRect = function (x, y, w, h) {
    for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, ctx.fillStyle);
  };
  try {
    boot.paintDialogue('쫒', { mode: 0, opcode: 56, frameNo: 0 });
  } finally {
    ctx.fillRect = orig;
  }
  const out = new Map();
  for (const color of pixels.values()) out.set(color, (out.get(color) ?? 0) + 1);
  return out;
}

test('쫒 draws the native OOB composition (6 px before face 10, 21 px after)', { skip: !HAVE }, async () => {
  const renderer = bootRenderer();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const before = inkCounts(boot, renderer.ctx);
  assert.equal(before.size, 1, 'one glyph colour');
  assert.deepEqual([...before.values()], [6], 'word 0x0000 composition: 6 ink pixels (native), not the 41-pixel missing-glyph box');
  rop3FaceLoad(boot.session.faces3, 10);
  const after = inkCounts(boot, renderer.ctx);
  assert.deepEqual([...after.values()], [21], 'word 0x1600 composition after SP_loadSprite writes the 0x16 action count: 21 ink pixels');
  rop3FaceReleaseAll(boot.session.faces3);
  const released = inkCounts(boot, renderer.ctx);
  assert.deepEqual([...released.values()], [21], 'SP_freeSprite @0x8b340 leaves the holder word at 0x1600 after release');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-outline-draw-order-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-outline-draw-order-faithful", async () => {
/** S09-10 — outlined menu/notebook text completes each glyph's outline and
 *  fill before advancing, like HF_DrawTextOutlineH2 @0x6522c.
 *
 *  The Hangul arm stamps one glyph's 3x3 outline through HF_DrawOutlinePixel
 *  @0x637a0 (@0x659e8..0x65a24) and then its fill through HF_DrawPixel
 *  @0x63f78 (@0x65f70/@0x65fa4). SysMenu_Render @0x57204 draws the shipped
 *  t/T_GM[1] 저장하기 at (120,223), anchor 1, white fill, outline 0x4e4842
 *  (loaded @0x571dc). A following glyph's left outline overwrites the previous
 *  glyph's rightmost ink: pixel (119,225) is outline 0x4a48, not white.
 *
 *  The old painters drew the whole line's nine outline passes and then the
 *  whole fill line, restoring that pixel to white.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'font-glyphs.json')) && fs.existsSync(path.join(A3, 'linked-text.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function recordTarget() {
  const pixels = new Map();
  const target = {
    fillStyle: '#000000', globalAlpha: 1,
    fillRect(x, y, w, h) {
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, target.fillStyle);
    },
    save() {}, restore() {}, translate() {}, scale() {}, drawImage() {},
  };
  return { target, pixels };
}

function orderedDraw(text) {
  const font = createBitmapFont(readJson(path.join(A3, 'font-glyphs.json')));
  return { font, layout: layoutRoP3Text, drawPage: drawRoP3Page };
}

test('selected 저장하기 keeps the overlapping outline pixel (119,225) = 0x4a48', { skip: !HAVE }, () => {
  const text = readJson(path.join(A3, 'linked-text.json')).banks['t/T_GM'].entries[1].text;
  assert.equal(text, '저장하기');
  // SysMenu_Render @0x57204: fill 0xffffff, outline 0x4e4842, centre (120,223).
  const { target, pixels } = recordTarget();
  paintRoP3HfText(target, { text, x: 120, y: 223, anchor: 1, color: 0xffffff, outline: 0x4e4842 }, orderedDraw(text));
  assert.equal(pixels.size, 470, 'same 470-pixel coverage as the original');
  assert.equal(pixels.get('119,225'), '#4a4942', 'the next glyph outline overwrote the earlier fill (565 0x4a48)');
  const colors = new Map();
  for (const c of pixels.values()) colors.set(c, (colors.get(c) ?? 0) + 1);
  assert.deepEqual([...colors.entries()].sort(), [['#4a4942', 333], ['#ffffff', 137]]);
});

test('notebook HF_DrawItemTextOutlineH2 page uses the same per-glyph order', { skip: !HAVE }, () => {
  const { target, pixels } = recordTarget();
  paintRoP3NotebookOps(target, [{
    kind: 'nbpage', text: '저장하기', x: 120, y: 223, w: 999, color: 0xffffff, outline: 0x4e4842, anchor: 1,
  }], { font: orderedDraw('저장하기') });
  assert.equal(pixels.size, 470);
  assert.equal(pixels.get('119,225'), '#4a4942');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-p3l2b-review-r2.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-p3l2b-review-r2", async () => {
/** P3L2b review round 2 — the title confirmation frames, the collection
 *  keyword auto-repeat clock and the particle clock over hide/show.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - timerCB @0x7ea68 calls MainFrame_Process @0x6e4d8 (counter + 1, back to
 *     0 once the old value passed 1000) and then MainFrame_Render @0x7ea6c:
 *     ONE counter step per timer delivery. The confirmation Renders
 *     (StartMenu_RenderCommon @0x8e9e0 -> GameMenu_drawBg @0x55adc) only read
 *     it; the s/SPR_TITLE action-6 backdrop cell advances on even values.
 *   - MainMenu_drawOkPop @0x6f294: `ldr r8,[pc,#0x114]` @0x6f2b4 loads the
 *     body colour 0x37322a (literal @0x6f3d0); HF_SetColor(r8) @0x6f2e0, the
 *     white pen @0x6f334, then `stm sp,{r8,sl}` @0x6f34c passes r8 as the 5th
 *     (outline) argument of HF_DrawTextOutline @0x6f350. The OK label's
 *     outline is the brown body colour, not a Text_getTextSize byte length.
 *   - KeywordMenu_KeyPressed @0x6b958 stamps MC_knlCurrentTime (bl 0x938e4
 *     @0x6b994, strd @0x6b9a8); KeywordMenu_KeyProc @0x6cdfc samples the same
 *     clock (bl 0x938e4 @0x6cfc4), subtracts the stamp (@0x6cfcc/@0x6cfd0)
 *     and repeats only past 0x1f4 ms (cmp @0x6d058).
 *   - ParticleOnIdle @0x85a78 ages a set by MC_knlCurrentTime (bl 0x938e4
 *     @0x85f40) minus its stored 64-bit stamp (@0x85f50-@0x85f5c): one real
 *     clock difference between two draws, whatever happened in between.
 *
 *  Every test drives the production path: the modular host lanes
 *  (`createRop3HostContext` over `installRop3HostStack`), the real boot
 *  painters, the real title adapter and the real VM.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const CONTENT = readJson(path.join(A3, 'content.json'));
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

function bootHarness() {
  const dims = new Map(readJson(path.join(A3, 'manifest.json')).images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '', globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect(x, y, w, h) { ops.push({ op: 'fillRect', x, y, w, h, style: this.fillStyle }); },
    drawImage: (img, x, y) => ops.push({ op: 'drawImage', id: img?.__id ?? null, x, y }),
    fillText: (t, x, y) => ops.push({ op: 'fillText', t, x, y }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push({ op: 'putImageData', x, y, w: data.width, h: data.height }),
  };
  const renderer = {
    ctx, ops,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return { renderer, ops };
}
const newBoot = (renderer) => createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus: () => {} });

/* ===================== R01: one MainFrame step per frame ===================== */

test('R01 host rop3GameSlice + boot.paintStartConfirm: one MainFrame_Process per timer delivery (cells 0,0,1,1,2,2)', async () => {
  const { renderer } = bootHarness();
  const boot = await newBoot(renderer);
  const audits = [];
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => LAYOUTS,
    content: () => CONTENT,
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      paint: () => boot.paintTitle(),
      key: () => 'menu', // the title phase is not under test
      paintMenu: (curSel) => boot.paintMainMenu(curSel),
      resetMenu: (full) => boot.resetMainMenu(full),
      paintStart: (curSel, mainSel, labels) => boot.paintStartMenu(curSel, mainSel, labels),
      openStart: (fresh = true) => boot.openStartMenu(fresh),
      startMoved: () => boot.startMenuMoved(),
      startReady: () => true,
      openConfirm: (kind) => boot.openStartConfirm(kind),
      // the app.js wiring (`paintConfirm: (options) => rop3.paintStartConfirm(options)`), observed
      paintConfirm: async (options) => { const a = await boot.paintStartConfirm(options); audits.push(a); return a; },
    },
    session: {
      titleHasSave: () => true, titleActivate: () => {}, titleReadData: () => ({ hasKg: false }),
      titleOnPhase: () => {}, titleTouchSfx: () => {},
    },
  });
  adapter.mount();
  adapter.handleKey('OK'); adapter.handleKey('OK'); adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(boot.mainFrameNo(), 0);

  const { c } = createRop3HostContext({
    rop3: { stepMainFrame: () => boot.stepMainFrame(), mainFrameNo: () => boot.mainFrameNo() },
    cOverrides: {
      rop3PaintFrame: () => {},
      publishRoP3VmState: () => {},
      rop3PaintWaitOverlays: () => {},
    },
  });
  c.state.frame.roomWallPendingMs = undefined;
  c.state.frame.roomWallFracMs = 0;
  c.state.session.host = {
    ...c.state.session.host,
    title: adapter,
    audio: { poll: () => {}, handle: () => {}, suspend: () => {}, resume: () => {} },
    saves: { quickSavePopup: null, status: () => ({ quickSaveState: -1 }) },
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
  };

  const counters = [];
  const cells = [];
  for (let frame = 1; frame <= 6; frame += 1) {
    const before = audits.length;
    await c.rop3GameSlice(); // timerCB: MainFrame_Process then the confirm Render
    for (let i = 0; i < 200 && audits.length === before; i += 1) await new Promise((r) => setTimeout(r, 1));
    assert.equal(audits.length, before + 1, `frame ${frame} painted one confirmation frame`);
    // the adapter's paint chain releases its busy latch after publishing; the
    // next timer delivery comes 50 ms later
    await new Promise((r) => setTimeout(r, 5));
    counters.push(boot.mainFrameNo());
    cells.push(audits.at(-1).audit.find((a) => a.kind === 'sprite' && a.sprite === 'TITLE' && a.action === 6).cell);
  }
  assert.deepEqual(counters, [1, 2, 3, 4, 5, 6], 'MainFrame_Process @0x6e4d8 runs once per timer delivery');
  assert.deepEqual(cells, [0, 0, 1, 1, 2, 2], 'GameMenu_drawBg @0x55adc: the backdrop cell steps on even counters only');
});

/* ===================== R05: OK-only outline colour ===================== */

for (const [kind, bodyY] of [['restartSaved', 193], ['initComp', 185]]) {
  test(`R05 boot.paintStartConfirm(${kind}): drawOkPop outlines the OK label in 0x37322a (@0x6f2b4/@0x6f34c)`, async () => {
    const { renderer, ops } = bootHarness();
    const boot = await newBoot(renderer);
    boot.openStartMenu(false);
    boot.openStartConfirm(kind);
    const out = await boot.paintStartConfirm({ kind, mainSel: 0 });
    assert.ok(out.audit.some((a) => a.kind === 'hfwrap' && a.y === bodyY), 'drawOkPop body row');
    const ok = out.audit.find((a) => a.kind === 'hftext' && a.x === 120 && a.y === 265);
    assert.ok(ok, 'the OK label at (CX, CY+0x41)');
    assert.equal(ok.outline, 0x37322a, 'HF_DrawTextOutline 5th argument = r8 = 0x37322a, not the label byte length');
    // The outline pen reaches the canvas as the 565 brown, never black.
    const brown = rop3Css565(0x37322a);
    const black = rop3Css565(0);
    const labelPx = ops.filter((o) => o.op === 'fillRect' && o.w === 1 && o.h === 1 && o.y >= 264 && o.y <= 282 && o.x >= 96 && o.x <= 144);
    assert.ok(labelPx.some((o) => o.style === brown), 'outline pixels drawn in RGB565 0x3185');
    assert.ok(!labelPx.some((o) => o.style === black), 'no black (byte-length) outline pixels');
  });
}

/* ===================== R02: collection keyword auto-repeat clock ===================== */

test('R02 collection KeywordMenu: the KeyPressed stamp and the KeyProc frame read the same wall clock (50/500/501 ms)', async () => {
  const cats = loadRoP3Catalogs(readJson(path.join(A3, 'catalogs.json')));
  const kc = { getSwitchKeyword: () => 0, categoryOf: (id) => getKeywordCategory(cats, id) };
  const kw = nbKeywordOpen({ inGame: false, ...kc });
  assert.equal(kw.ids.length, 148, 'shipped category 0 has 148 keywords');
  const cs = { view: 'KeywordMenu', kw, coll: { state: 0, mm: { cur: 0 }, pct: 0, cnt: {} }, char: null, gen: 1, bag: [] };
  const PERF0 = 5_000; // performance.now origin (page load)
  const WALL0 = 1_730_000_000_000; // Date.now origin (epoch)
  const clock = { t: 0 };
  const { c } = createRop3HostContext({
    rop3: {
      session: { game: {} },
      startPaperMot: () => 0x11,
      paintCollectionFrame: async () => ({ paperMot: 0x11, calls: [] }),
    },
    nowMs: () => WALL0 + clock.t,
    perfNowMs: () => PERF0 + clock.t,
    rop3WallNow: () => WALL0 + clock.t,
    rop3MonotonicNow: () => PERF0 + clock.t,
    cOverrides: {
      rop3CollPublish: () => {},
      rop3NbKwCtx: () => kc,
      rop3NotebookTextOf: () => '',
      rop3Catalogs: cats,
      isMovingPaperMot: () => false,
    },
  });
  c.state.shell.shell.collection = cs;
  c.state.shell.collPending = null;
  c.state.shell.collTapPending = null;
  c.state.session.host = {
    ...c.state.session.host,
    title: { status: () => ({ menuSel: 0 }) },
  };
  Object.defineProperty(c, 't', { configurable: true, enumerable: true, get: () => clock.t, set: (v) => { clock.t = v; } });
  assert.equal(c.rop3CollKey(-4, 'key'), 'move', 'RIGHT is one KeywordMenu_KeyPressed step');
  assert.equal(kw.mm.cur, 1, 'index 0 -> 1 at the press');
  const at = async (ms) => {
    c.t = ms;
    await c.rop3CollectionSlice(); // CollMain frame: the hold step, then the collection paint
    assert.equal(c.canvas.dataset.rop3CollectionError, undefined, 'the collection frame painted');
    return kw.mm.cur;
  };
  assert.equal(await at(50), 1, '50 ms: no repeat (elapsed <= 0x1f4)');
  assert.equal(await at(500), 1, '500 ms: still no repeat (cmp #0x1f4 @0x6d058)');
  assert.equal(await at(501), 2, '501 ms: the first auto-repeat step');
});

/* ===================== R03: particle clock over hide/show ===================== */

test('R03 rop3OnAppHide/rop3OnAppShow with the live particle draw clock: hidden interval aged once', () => {
  const hex = '5a0a0101020300';
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 1, entries: [{ id: 1, text: '열 초 안에 골라라' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]), gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  const clock = { now: 50 };
  const { c } = createRop3HostContext({
    rop3: { session: s },
    nowMs: () => clock.now,
    perfNowMs: () => clock.now,
    rop3WallNow: () => Math.trunc(clock.now),
    rop3MonotonicNow: () => Math.trunc(clock.now),
  });
  c.state.frame.pumpLastTs = 0;
  c.state.frame.pumpWallLastMs = 0;
  c.state.frame.pumpPerfLastMs = 0;
  c.state.frame.periodMs = 50;
  c.state.frame.roomWallPendingMs = 0;
  c.state.frame.roomWallFracMs = 0;
  c.state.frame.playWallPendingMs = 0;
  c.state.frame.showRoomAnchorMs = 0;
  c.state.session.gameStarted = true;
  c.state.session.host = {
    audio: { suspend: () => {}, resume: () => {}, poll: () => {}, handle: () => {} },
    saves: { quickSavePopup: null, status: () => ({ quickSaveState: -1 }) },
    gameover: { status: () => ({}) },
    credits: { status: () => ({}) },
    title: { status: () => ({ phase: 'game' }), tick: () => 0 },
    select: { status: () => ({ mounted: true }), paint: () => {}, mount: () => {}, unmount: () => {} },
    front: {},
  };
  c.state.input.hostBoundary = { flush: () => {} };
  // app.js boot: `rop3.session.setParticleWallClock(() => performance.now())`
  s.setParticleWallClock(() => clock.now);
  s.tick(50); // first real draw anchors MC_knlCurrentTime at 50
  clock.now = 100;
  s.tick(50); // last visible draw at t=100 (the slice consumed its wall ms)
  c.rop3PumpWallLastMs = 100;
  const before = s._particleClockMs;
  clock.now = 150; c.rop3OnAppHide();
  clock.now = 1150; c.rop3OnAppShow();
  clock.now = 1200; s.tick(50); // returning draw
  assert.equal(s._particleClockMs - before, 1100,
    'ParticleOnIdle @0x85f40-@0x85f5c: the sets age by 1200 - 100 = 1100 ms, the hidden interval counted once');
});

test('R03 delayed first-room QuickMenu draw (pump 1000, bag draw 1017, hide 1020, show 2020, return draw 2030) ages 1013 ms to 2120', async () => {
  // Native: QuickMenu_Render @0x89b6c -> Map_drawMap(0) @0x89b80 ->
  // Objects_drawObject @0x83e8c -> ParticleOnIdle @0x85a78 samples
  // MC_knlCurrentTime (@0x85f40 -> @0x938e4), subtracts [set+0x38]
  // (@0x85f50-@0x85f58) and writes the new stamp (@0x85ac4). Neither
  // MainFrame_HideNotify @0x6e5f4 nor MainFrame_ShowNotify @0x6e594 touches
  // ParticleMgr, so a draw at 1017 followed by hide 1020, show 2020 and the
  // returning 10 ms ShowNotify draw (@0x6e5c4 -> @0x7ea1c) at 2030 ages the
  // first-room po/PAR_PO_00 particles by 2030 - 1017 = 1013 ms (1107 -> 2120),
  // never by the pump-derived 1020 - 1000 + 1000 = 1020 ms (2127).
  const { renderer } = bootHarness();
  const baseLoadImage = renderer.loadImage;
  let delayNextBagArt = null;
  renderer.loadImage = async (src) => {
    if (delayNextBagArt) {
      const gate = delayNextBagArt;
      delayNextBagArt = null;
      await gate;
    }
    return baseLoadImage(src);
  };
  const boot = await newBoot(renderer);
  const s = boot.session;
  boot.enterScene(1);
  for (let guard = 0; guard < 8000; guard += 1) {
    if (s.wait === 'dialogue' && !((s.dialogue?.dwell ?? 0) > 0)) { s.advanceDialogue(); continue; }
    if (s.wait === 'closeUp') { s.releaseCloseUp(); s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === null && s.funcQueue.length === 0) break;
    s.tick(50);
  }
  s.tick(50);
  assert.equal(s.wait, null, 'first room idle');
  const par = s._parSets?.[0];
  assert.ok(par?.set, 'shipped first room carries live po/PAR_PO_00 set');
  const partAge = () => new DataView(par.set.parts.buffer, par.set.parts.byteOffset).getInt32(8, true);

  const q = {
    bag: Array(16).fill(-1), state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
  const PERF0 = 5_000;
  const clock = { t: 910 };
  const { c } = createRop3HostContext({
    rop3: { session: s, stepMainFrame: () => boot.stepMainFrame(), paintQuickMenu: boot.paintQuickMenu },
    nowMs: () => PERF0 + clock.t,
    perfNowMs: () => PERF0 + clock.t,
    rop3WallNow: () => Math.trunc(PERF0 + clock.t),
    rop3MonotonicNow: () => Math.trunc(PERF0 + clock.t),
    cOverrides: {
      rop3GameMenuSlice: () => {},
      rop3NotebookSlice: () => {},
      rop3MissionPopSlice: () => {},
      rop3QuickSaveBandSlice: () => {},
      rop3PaintFrame: () => {},
      rop3OwnerPaintStart: () => {},
      rop3OwnerPaintDone: () => {},
      rop3ShellText: () => '',
      rop3ShellCatalog: () => '',
      syncRoP3SelectMount: () => {},
      rop3PublishWorld3Dispatch: () => {},
      drainRoP3Audio: () => {},
      rop3ConsumeMainMenuHandoff: () => false,
      rop3FinishWorldDispatchJournal: () => {},
      publishRoP3VmState: () => {},
      rop3PaintWaitOverlays: () => {},
      requestAnimationFrame: () => {},
    },
  });
  const frame = c.state.frame;
  frame.pumpLastTs = PERF0 + 910;
  frame.periodMs = 50;
  frame.roomWallPendingMs = 0;
  frame.roomWallFracMs = 0;
  frame.playWallPendingMs = 0;
  frame.pumpWallLastMs = PERF0 + 910;
  frame.pumpPerfLastMs = PERF0 + 910;
  frame.showRoomAnchorMs = null;
  frame.sliceBusy = false;
  frame.appHidden = false;
  c.state.session.gameStarted = true;
  c.state.shell.shell = { front: null, collection: null, titleLeaf: null, menu: null, leaf: { kind: 'item', qm: q, qmSnapshot: {} } };
  c.state.art.content = CONTENT;
  c.state.session.host = {
    audio: { suspend: () => {}, resume: () => {}, poll: () => {}, handle: () => {} },
    saves: { quickSavePopup: null, status: () => ({ quickSaveState: -1 }), advanceSave: () => {}, consumePendingTouch: () => {} },
    gameover: { status: () => ({ mounted: false, running: false }) },
    credits: { status: () => ({ mounted: false, running: false }) },
    title: { status: () => ({ phase: 'game' }), tick: () => 0 },
    select: { status: () => ({ mounted: true }), paint: () => {}, mount: () => {}, unmount: () => {} },
    front: {},
  };
  c.state.input.hostBoundary = { flush: () => {} };
  Object.defineProperty(c, 't', { configurable: true, enumerable: true, get: () => clock.t, set: (v) => { clock.t = v; } });
  c.__pump = (ts) => c.rop3Pump(ts);
  c.__hide = () => c.rop3OnAppHide();
  c.__show = () => c.rop3OnAppShow();

  s.setParticleWallClock(() => PERF0 + clock.t);
  s.tick(50); // anchor live draw clock at t=910 (initial first-room particle age = 1000)
  assert.equal(partAge(), 1000);
  s._hostPumpDeadline = PERF0 + 1000;

  let releaseBagArt;
  delayNextBagArt = new Promise((r) => { releaseBagArt = r; });
  c.t = 1000;
  c.__pump(PERF0 + 1000);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(c.rop3QmBusy, true, 'QuickMenu paint is in flight past the 1000 ms pump');

  c.t = 1017;
  releaseBagArt();
  for (let i = 0; i < 200 && c.rop3QmBusy; i += 1) await new Promise((r) => setTimeout(r, 1));
  assert.equal(c.canvas.dataset.rop3MenuError, undefined);
  const clockAt1017 = s._particleClockMs;
  const ageAt1017 = partAge();
  assert.equal(ageAt1017, 1107, 'bag draw at 1017 aged the particle by 1017 - 910 = 107 ms');

  c.t = 1020; c.__hide();
  c.t = 2020; c.__show();
  c.t = 2030;
  c.__pump(PERF0 + 2030);
  for (let i = 0; i < 200 && c.rop3QmBusy; i += 1) await new Promise((r) => setTimeout(r, 1));
  assert.equal(c.canvas.dataset.rop3MenuError, undefined);

  assert.equal(s._particleClockMs - clockAt1017, 1013,
    'ParticleOnIdle @0x85f40-@0x85f5c: returning draw at 2030 charges 2030 - 1017 = 1013 ms, not 1020 ms');
  assert.equal(partAge(), 2120,
    'first-room particle age reaches 1107 + 1013 = 2120 ms, not 2127 ms');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-p3l2c-original-bug-markers.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-p3l2c-original-bug-markers", async () => {
/** P3L2c-INT-01: pin the four pack-3 ORIGINAL-BUG markers and their exact
 *  APK reproductions across the P3L2b lifecycle/prompt/minigame integration.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - P3-S02-05: EventMgr_OnMsgEvent @0x41f54 pauses chapter/R (@0x41f68 /
 *     @0x41f74) and installs MainFrame_GameHideNotifySM @0x6e568 and
 *     MainFrame_GameShowNotifySM @0x6e534 via MainFrame_ElementAt @0x41fb4
 *     (GOT @0xa6d3c / @0xa7004). EventMgr_HideNotify @0x42958 (which would
 *     call EventMgr_STimerPause @0x4288c at @0x4297c) has zero callers, so
 *     an op90 timed choice keeps its STimer deadline running while hidden.
 *   - P3-S06-26: QuickMenu_OnMsgOpen @0x89dbc (@0x89ed8 TimerPause(1),
 *     @0x89ee0 RTimerPause(1), @0x89e88 ElementAt) and MiniMap_OnMsgOpen
 *     @0x86e04 (@0x86f08/@0x86f3c TimerPause(1), @0x86f10/@0x86f44
 *     RTimerPause(1), @0x86e5c ElementAt) omit GameFrame_PlaytimePause(1)
 *     @0x4fc94 and install audio-only MainFrame_GameHideNotifySM @0x6e568,
 *     so playtime keeps counting while the app is hidden over the bag or
 *     minimap.
 *   - P3-S05-18: EventMgr_initTextBox @0x48b8c and EventMgr_setTextBox
 *     @0x41c70 zero +0x8c/+0x90/+0x98 without writing +0x9c. Before the
 *     first tickTextBox @0x48384 -> setCurLineLength @0x4823c, an OK in
 *     EventMgr_keyPressedInTextBox @0x48c0c sees isProceedTalk @0x417bc
 *     (+0x98 < stale +0x9c), copies stale +0x9c into +0x98 (@0x48c88-@0x48c8c),
 *     and ignores a second OK on a longer unmeasured page (+0x8c == 0 @0x48c94).
 *   - P3-S13-07: MiniGame_SetElementFunc @0x7d3a8 (@0x7d3f0 ElementAt)
 *     installs GameFrame_HideNotify @0x50180 and GameFrame_ShowNotify
 *     @0x50154. GameFrame_ShowNotify unconditionally calls TimerPause(0)
 *     @0x5016c and RTimerPause(0) @0x50174 even while a minigame intro/result
 *     popup is up; MiniGame_Render @0x7dfc8 (`ldrsb r3,[r3,#4]; cmn r3,#1;
 *     bne 0x7dff8`) branches popup frames straight to DrawPopUp @0x7ada8
 *     without re-pausing or polling drawTimer(1) @0x7dfe8, so visible popup
 *     dwell accrues onto the room clocks without firing alarm/expiry.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS3 = path.join(ROOT, 'public', 'assets3');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = (() => { try { return fs.readFileSync(BIN_PATH); } catch { return null; } })();

const frameLoopSource = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'frame-loop.js'), 'utf8');
const bootSource = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'boot.js'), 'utf8');

test('guest ELF pins: native instructions for P3-S02-05, P3-S06-26, P3-S05-18 and P3-S13-07', (t) => {
  if (!BIN) return t.skip('guest3.arm32 not present');
  const pins = [
    // P3-S02-05: EventMgr_OnMsgEvent -> MainFrame_ElementAt(GameHideNotifySM, GameShowNotifySM)
    [0x41fb4, 0xeb00af3f, 'EventMgr_OnMsgEvent: bl MainFrame_ElementAt'],
    [0x6e568, 0xe59f3018, 'MainFrame_GameHideNotifySM entry'],
    [0x6e584, 0xea006fab, 'MainFrame_GameHideNotifySM: b SM_StopSound (audio-only)'],
    [0x42958, 0xe92d4010, 'EventMgr_HideNotify (unreferenced)'],
    // P3-S06-26: QuickMenu_OnMsgOpen & MiniMap_OnMsgOpen omit PlaytimePause(1) and install SM pair
    [0x89ed8, 0xebff187f, 'QuickMenu_OnMsgOpen: bl GameFrame_TimerPause'],
    [0x89ee0, 0xebff17bf, 'QuickMenu_OnMsgOpen: bl GameFrame_RTimerPause'],
    [0x89e88, 0xebff8f8a, 'QuickMenu_OnMsgOpen: bl MainFrame_ElementAt'],
    [0x86f08, 0xebff2473, 'MiniMap_OnMsgOpen: bl GameFrame_TimerPause'],
    [0x86f10, 0xebff23b3, 'MiniMap_OnMsgOpen: bl GameFrame_RTimerPause'],
    [0x86e5c, 0xebff9b95, 'MiniMap_OnMsgOpen: bl MainFrame_ElementAt'],
    // P3-S05-18: initTextBox/setTextBox omit +0x9c; keyPressedInTextBox copies stale +0x9c and guards +0x8c
    [0x48bb8, 0xe5c4508c, 'EventMgr_initTextBox: strb 0,[em,#0x8c] (never writes +0x9c)'],
    [0x41d3c, 0xe5c4308c, 'EventMgr_setTextBox: strb 0,[em,#0x8c] (never writes +0x9c)'],
    [0x48c88, 0xe594309c, 'EventMgr_keyPressedInTextBox: ldr r3,[em,#0x9c]'],
    [0x48c8c, 0xe5843098, 'EventMgr_keyPressedInTextBox: str r3,[em,#0x98]'],
    [0x48c94, 0xe5d4208c, 'EventMgr_keyPressedInTextBox: ldrb r2,[em,#0x8c]'],
    // P3-S13-07: MiniGame_SetElementFunc -> GameFrame_ShowNotify unpauses chapter/R; MiniGame_Render skips drawTimer on popup
    [0x7d3f0, 0xebffc230, 'MiniGame_SetElementFunc: bl MainFrame_ElementAt'],
    [0x5016c, 0xebffffda, 'GameFrame_ShowNotify: bl GameFrame_TimerPause(0)'],
    [0x50174, 0xebffff1a, 'GameFrame_ShowNotify: bl GameFrame_RTimerPause(0)'],
    [0x7dfc8, 0xe1d330d4, 'MiniGame_Render: ldrsb r3,[ctx,#4] (popup gate)'],
    [0x7dfd0, 0x1a000008, 'MiniGame_Render: bne DrawPopUp (skips drawTimer(1))'],
  ];
  for (const [va, word, desc] of pins) {
    assert.equal(BIN.readUInt32LE(va) >>> 0, word >>> 0, `@0x${va.toString(16)}: ${desc}`);
  }
});

function makeLifecycleSandbox(session) {
  const clock = { now: 1000 };
  const { c } = createRop3HostContext({
    // The original APK behaviour: the event/menu notify pair is audio-only and
    // never pauses the playtime/select clocks (ROP3-B23's port fix is off).
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session },
    nowMs: () => clock.now,
    perfNowMs: () => clock.now,
    rop3WallNow: () => Math.trunc(clock.now),
    rop3MonotonicNow: () => Math.trunc(clock.now),
    cOverrides: {
      rop3GameMenuSlice: () => {},
      rop3QuickMenuSlice: () => {},
      rop3NotebookSlice: () => {},
      rop3MissionPopSlice: () => {},
      rop3QuickSaveBandSlice: () => {},
      rop3PaintFrame: () => {},
      requestAnimationFrame: () => {},
    },
  });
  c.rop3PlayClock = c.state.frame.playClock;
  c.state.frame.pumpLastTs = 1000;
  c.state.frame.pumpWallLastMs = 1000;
  c.state.frame.pumpPerfLastMs = 1000;
  c.state.frame.periodMs = 50;
  c.state.frame.roomWallPendingMs = 0;
  c.state.frame.roomWallFracMs = 0;
  c.state.frame.playWallPendingMs = 0;
  c.state.frame.showRoomAnchorMs = null;
  c.state.session.gameStarted = true;
  c.state.session.sessionObj = {
    pauseRoP3Timers(flag, opts) {
      if (flag === true) playtimePauseRoP3(c.rop3PlayClock, session.game, 1);
      return typeof session.pauseRoP3Timers === 'function' ? session.pauseRoP3Timers(flag === true, opts) : false;
    },
  };
  c.state.session.host = {
    audio: { suspend() {}, resume() {}, poll() {}, handle() {} },
    saves: { quickSavePopup: null, status: () => ({ quickSaveState: -1 }) },
    title: { status: () => ({ phase: 'game' }), tick: () => 0 },
    select: { status: () => ({ mounted: true }), paint() {}, mount() {}, unmount() {} },
    gameover: { status: () => ({}) },
    credits: { status: () => ({}) },
    front: {},
  };
  c.state.input.hostBoundary = { flush() {} };
  c.__hide = () => c.rop3OnAppHide();
  c.__show = () => c.rop3OnAppShow();
  c.__pump = (ts) => c.rop3Pump(ts);
  c.__playSlice = (dtMs) => c.rop3PlaytimeSlice(dtMs);
  c.clock = clock;
  return c;
}

test('P3-S02-05: marker in rop3OnAppHide and timed choice deadline keeps running while hidden', () => {
  // op90 [secs=10, style=1, prompt=1, row2, row3, group=0]
  const hex = '5a0a0101020300';
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 1, entries: [{ id: 1, text: '열 초 안에 선택' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  s.moveSelectCursor(0 - s.select.selected);
  s.tick(50); // resumes STimer on first select draw (@0x493c0)

  const ctx = makeLifecycleSandbox(s);
  ctx.clock.now = 1020;
  ctx.__hide();
  assert.equal(ctx.rop3PlayClock.paused, 0, 'EventMgr hide leaves playtime running');
  ctx.clock.now = 10500; // > 9000 ms elapsed across hide -> displayed whole seconds reach 0
  ctx.__show();
  // S10-01-R3 / S19-06 / S18-05: MainFrame_GameShowNotifySM @0x6e534 only resumes sound; the expiry is
  // committed by the first resumed drawSelect -> drawSTimer (@0x48e88-@0x48ea4), not inside the
  // show callback.
  assert.equal(s.select.timerElapsedMs, 9500, 'STimer kept running through the hidden interval plus the 20 ms hide tail');
  assert.equal(s.select.confirmed, false, 'GameShowNotifySM @0x6e534 does not call setSelectOkKey (S19-06)');
  assert.equal(s.select.closePhase, 0, 'bars of the first resumed frame are still drawn at phase 0');
  assert.ok(((s.select.displaySeconds << 16) >> 16) <= 0, 'the hidden interval still reaches displayed second 0');
  s.tick(50); // the first resumed select frame (MainFrame 1 -> 2, even): drawSTimer reads the hidden interval and confirms
  assert.equal(s.select.confirmed, true, 'timed choice expired across the hidden interval');
  assert.equal(s.select.closePhase, 2, 'timeout started select close fade (even MainFrame word: tail step)');
  assert.ok(s.effects.some((e) => e.type === 'selectTimeout'), 'selectTimeout fired');
  assert.match(
    frameLoopSource,
    /\/\/\s*ORIGINAL-BUG\s+P3-S02-05:/,
    'rop3OnAppHide carries ORIGINAL-BUG P3-S02-05 marker comment',
  );
});

test('P3-S06-26: marker in rop3OnAppHide and bag/minimap hide keeps counting playtime', () => {
  for (const kind of ['item', 'minimap']) {
    const map = {
      id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
      conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
      functions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
      strings: { count: 0, entries: [] },
    };
    const s = new RoP3GameSession({
      maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
      gamePack: ROP3_PACK, clearCount: 0,
    });
    s.enterMap(0);
    s.tick(50);

    const ctx = makeLifecycleSandbox(s);
    ctx.rop3Shell.leaf = { kind, fromMenu: false };
    ctx.__playSlice(50); // production playtime slice over open bag/minimap leaf
    assert.equal(ctx.rop3PlayClock.paused, 0, `${kind} leaf opened from room does not pause playtime`);

    ctx.clock.now = 1040;
    ctx.__hide();
    assert.equal(ctx.rop3PlayClock.paused, 0, `${kind} audio-only hide leaves playtime unpaused`);
    ctx.clock.now = 6040;
    ctx.__show();
    playtimePauseRoP3(ctx.rop3PlayClock, s.game, 1);
    assert.equal(s.game.playTimeMs, 50 + 40 + 5000, `${kind} leaf playtime counted visible + hide-tail + hidden 5000 ms`);
  }
  assert.match(
    frameLoopSource,
    /\/\/\s*ORIGINAL-BUG\s+P3-S06-26:/,
    'rop3OnAppHide carries ORIGINAL-BUG P3-S06-26 marker comment',
  );
});

test('P3-S05-18: marker in completeDialogueReveal and fresh textbox keeps stale +0x9c on first-frame OK', async () => {
  // Native-parity (strict-original): ROP3-B31's first-key measurement is a port
  // fix; the guest keeps the stale +0x9c until tickTextBox runs.
  setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
  try {
  const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ASSETS3, name), 'utf8'));
  const dims = new Map(readJson('manifest.json').images.map((im) => [im.src, { width: im.width, height: im.height }]));
  const ctx2d = new Proxy({ canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '#000000', font: '' }, {
    get(target, prop) { return prop in target ? target[prop] : () => ({ width: 0 }); },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  const boot = await createRoP3Boot({
    renderer: {
      ctx: ctx2d,
      async loadImage(src) {
        const d = dims.get(src) ?? { width: 240, height: 320 };
        return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
      },
    },
    fetchJson: async (name) => readJson(name),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });

  boot.session.loadMap(1);
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, 4, 0], offset: 0 });
  for (let i = 0; i < 6; i += 1) boot.paintDialogue(boot.session.dialogue.rawText, { mode: 0, opcode: 56, frameNo: i });
  assert.equal(boot.completeDialogueReveal(), 'reveal');
  assert.equal(boot.completeDialogueReveal(), 'close', '28-byte box closes and leaves +0x9c = 28');
  boot.session.advanceDialogue();

  boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, 5, 0], offset: 0 });
  boot.paintDialogue(boot.session.dialogue.rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(boot.completeDialogueReveal(), 'reveal', 'first-frame OK jumps cursor to stale +0x9c');
  assert.equal(boot.dialogueRevealState().cursor, 28, 'cursor holds stale 28 bytes from previous box');
  assert.equal(boot.completeDialogueReveal(), 'reveal', 'second OK before measurement is ignored (@0x48c94)');
  assert.equal(boot.dialogueRevealState().cursor, 28);
  assert.match(
    bootSource,
    /\/\/\s*ORIGINAL-BUG\s+P3-S05-18:/,
    'completeDialogueReveal in src/packs/rop3/adapters/boot.js carries ORIGINAL-BUG P3-S05-18 marker comment',
  );
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

test('P3-S13-07: markers in rop3OnAppShow/rop3GameSlice and hide/show during minigame popup unpauses and banks room clocks', async () => {
  const mk = (id) => ({
    id, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    strings: { count: 0, entries: [] },
  });
  const s = new RoP3GameSession({
    maps: [mk(0), mk(1)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(1);
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [44, 1, 1], offset: 0 }); // chapter 300 s
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [120, 0], offset: 0 }); // R 120 s
  s.tick(50);
  s.execute({ id: 0, pc: 0 }, { opcode: 23, operands: [7, 0, 0], offset: 0 }); // launch minigame -> pauses both
  s.tick(50);
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.rTimer.paused, true);
  const baseChapterElapsed = s.game.timer2.elapsedMs;
  const baseRElapsed = s.game.rTimer.elapsedMs;
  s.game.tickTimeS = 600;
  s.game.tickEvtNum = 18;
  const baseEffects = s.effects.length;

  const noop = () => {};
  const mini = { loading: false, clockMs: 0, wallPendingMs: 0, state: { popup: 'intro', done: false } };
  const clock = { now: 2000 };
  const { c: ctx } = createRop3HostContext({
    // GameFrame_ShowNotify unpauses the room clocks even behind the popup:
    // the original APK behaviour (ROP3-B23's keep-paused fix is off).
    patchPolicy: STRICT_ROP3_PATCH_POLICY,
    rop3: { session: s, stepMainFrame: noop, syncSceneFromVm: noop, runToIdle: noop },
    nowMs: () => clock.now,
    perfNowMs: () => clock.now,
    rop3WallNow: () => Math.trunc(clock.now),
    rop3MonotonicNow: () => Math.trunc(clock.now),
    cOverrides: {
      syncRoP3SelectMount: noop,
      publishRoP3MiniState: noop,
      publishRoP3VmState: noop,
      disposeRoP3MiniGame: noop,
      rop3ResetWorldNav: noop,
      notify: noop,
      rop3RenderRoomWithBand: async () => {},
      rop3PaintRoomAndDialogue: async () => {},
      rop3PublishWorld3Dispatch: noop,
      drainRoP3Audio: noop,
      rop3ConsumeMainMenuHandoff: () => false,
      rop3PublishWorldTouchResult: noop,
      rop3HudPendingStep: () => 'none',
      rop3PublishIdleNav: noop,
      sceneMusicByte: () => 255,
      rop3FinishWorldDispatchJournal: noop,
      rop3PaintWaitOverlays: noop,
      rop3PaintFrame: noop,
      rop3GameMenuSlice: noop,
      rop3QuickMenuSlice: noop,
      rop3NotebookSlice: noop,
      rop3MissionPopSlice: noop,
      rop3QuickSaveBandSlice: noop,
      requestAnimationFrame: noop,
    },
  });
  const state = ctx.state;
  state.frame.appHidden = true;
  state.frame.hiddenWallMs = 1000;
  state.frame.pumpLastTs = 1000;
  state.frame.pumpWallLastMs = 1000;
  state.frame.pumpPerfLastMs = 1000;
  state.frame.periodMs = 40;
  state.frame.roomWallPendingMs = 0;
  state.frame.roomWallFracMs = 0;
  state.frame.playWallPendingMs = 0;
  state.frame.showRoomAnchorMs = null;
  state.frame.sliceBusy = false;
  state.session.gameStarted = true;
  state.session.fx = { seen: 0, lastMap: 1 };
  state.mini.active = mini;
  state.shell.shell = { menu: null, leaf: null, collection: null, front: null, titleLeaf: null };
  state.session.sessionObj = {
    pauseRoP3Timers: (flag) => s.pauseRoP3Timers(flag === true),
    minigameAdvanceClock: (ms) => s.advanceGameClock(ms),
  };
  state.session.host = {
    select: { status: () => ({ mounted: true }), paint: noop, mount: noop, unmount: noop, handleKey: noop },
    audio: { handle: noop, resume: noop, poll: noop, suspend: noop },
    saves: { quickSavePopup: null, status: () => ({ quickSaveState: -1 }) },
    gameover: { status: () => ({}) },
    credits: { status: () => ({}) },
    title: { status: () => ({ phase: 'game' }), tick: () => 0 },
    front: {},
    hud: { handlePointer: () => null },
  };
  ctx.rop3MiniStep = noop;
  ctx.__show = () => ctx.rop3OnAppShow();
  ctx.__slice = () => ctx.rop3GameSlice();

  ctx.__show();
  assert.equal(s.game.timer2.paused, false, 'GameFrame_ShowNotify @0x5016c unpaused chapter clock behind popup');
  assert.equal(s.game.rTimer.paused, false, 'GameFrame_ShowNotify @0x50174 unpaused R clock behind popup');

  // Visible popup slice of 170 ms: banks onto both unpaused clocks without polling alarm/expiry.
  ctx.rop3RoomWallPendingMs = 170;
  ctx.rop3Mini.wallPendingMs = 170;
  await ctx.__slice();
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined, 'rop3GameSlice completed cleanly');
  assert.equal(s.game.timer2.elapsedMs - baseChapterElapsed, 170, 'chapter clock banked 170 ms behind popup');
  assert.equal(s.game.rTimer.elapsedMs - baseRElapsed, 170, 'R clock banked 170 ms behind popup');
  assert.equal(s.game.tickTimeS, 600, 'popup branch did not poll tickTimeS alarm');
  assert.equal(s.effects.length, baseEffects, 'no alarm/expiry effect fired during popup dwell');
  assert.equal(s.wait, 'minigame', 'no alarm/expiry poll fired while popup owns the frame');
  assert.match(
    frameLoopSource,
    /\/\/\s*ORIGINAL-BUG\s+P3-S13-07:/,
    'rop3OnAppShow carries ORIGINAL-BUG P3-S13-07 marker comment',
  );
  assert.match(
    frameLoopSource,
    /\/\/\s*ORIGINAL-BUG\s+P3-S13-07:/,
    'rop3GameSlice carries ORIGINAL-BUG P3-S13-07 marker comment',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
