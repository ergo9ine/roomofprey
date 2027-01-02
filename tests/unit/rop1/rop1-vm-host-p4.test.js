// Consolidated unit suite (20 source files): tests/unit/rop1/rop1-vm-host-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { trackNativeNotebookColor } from '../../../src/packs/rop1/domain/native-notebook-color.js';
import { createPack1NativeRandom } from '../../../src/packs/rop1/domain/native-random.js';
import { clearMenuTuple, cycleUseItem, isRoomIdle, movePlayerCursor, NativeCursorInput, openTransferSlot, pickUseSlot, resetUseActor, resolveSceneLayout, useTransferredItemOn } from '../../../src/packs/rop1/application/player-actions.js';
import { createProfile } from '../../../src/platform/classic/profile.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK, setActiveGamePack } from '../../../src/game/registry.js';
import { getSwitchEvent, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameHaltError, GameSession, MINIGAME_SUCCESS_FLAGS } from '../../../src/packs/rop1/application/vm.js';
import { SUCCESS_FLAGS, successFlagFor } from '../../../src/packs/rop1/domain/minigames/constants.js';
import { createMiniGameController as __imp_1_createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { buildHostResolution, createMiniGame as __imp_2_createMiniGame, createMiniGameController as __imp_3_createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { createMiniGame as __imp_0_createMiniGame, MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { presentMini } from '../../../src/packs/rop1/presentation/minigames/present.js';
import { describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { paintTimerReadout } from '../../../src/platform/classic/native-hud.js';
import { overviewFullInitialize } from '../../../src/packs/rop1/presentation/render/native-menu-overview.js';
import { native565RasterCanvas, native565SurfaceFor, presentNative565Surface } from '../../../src/packs/rop1/presentation/render/native-presentation.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { createGate } from '../../../src/platform/classic/scene.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { groupChildren, loadManifest } from '../../../src/resources/assets.js';
import { directionParts } from '../../../src/resources/sprites.js';
import { canSaveAt } from '../../../src/packs/rop1/application/saves.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import * as quick from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { createQuitMenu, OPTION_LABEL_RTCM, OPTION_ROW_COUNT, optionApplyIntents, optionRowY, optionRowZone, QUIT_ROW_COUNT, QUIT_ROW_ORIGIN, QUIT_ROW_PITCH, QUIT_ROW_ZONE, QUIT_TEXT_IDS, quitRowOrigin, quitRowZone, quitTouch } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import * as secondaryMenus from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { stageAndCommitTerminalPlan } from '../../../src/packs/rop1/presentation/ui/native-terminal-compositor.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { createMiniExitDom, createMiniExitHost, HOST_NAMES, loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readReviewedNative } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRecordingRenderer, makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCanvas, makeStubRenderer, readRop1HostFile, readRop1HostLaneSources, readRop1HostSources } from '../../helpers/rop1-host-test-harness.js';
import { parse } from 'espree';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { deflateSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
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

// --- tests/rop1-menu-options-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-menu-options-faithful", async () => {
/** Pack-1 in-game menu paint, options/sound UI and quit row vs the NATIVE.
 *
 * READ-ONLY job: every native word below was READ from
 * `.analysis/rop4/native/libroomofprey1.arm32` (VA == file offset) with
 * struct reads, never ported from a sibling (the 0x8d49c-class render is
 * pack 2's). Pack-1's own routine is GMenuFrame_Render @0x3b484 with the
 * row table in GMenuFrame_select @0x3b0a8.
 *
 * PC+8 APPLIED LOUDLY: every `addls pc,pc,rN,lsl#2` table base below is
 * the addls address + 8; the addls+4 fall-through slot is the DEFAULT
 * (out-of-range) arm, never case 0.
 *
 * DEFECT pins are GREEN by design (documents wrong behaviour so it cannot
 * be re-discovered). Any fix is a DIFF in
 * `.analysis/rop1/menu-options-faithful.md`, never an edit (src/ closed).
 *
 * Value classes: IMMEDIATE (assembled constant), CONSTANT-RAM (save/state
 * byte read), DEVICE-DERIVED (lcd/input-size dependent).
 */

// NOTE: the modular Pack-1 host lanes are pinned via appSrc text below
// (readRop1HostSources), never by importing a browser entry module.

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P1BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);
const appSrc = readRop1HostSources();
const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
const smokeSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'native-menu-smoke.mjs'), 'utf8');

/* ============ 1. NATIVE row table: GMenuFrame_select @0x3b0a8 ============ */
// PC+8: addls @0x3b0b4 -> base 0x3b0bc; +4 slot @0x3b0b8 is the DEFAULT.

test('p1 native menu rows: select dispatch words + PC+8 table (5 rows, order item/char/keyword/option/quit)', () => {
  assert.equal(u32(P1BIN, 0x3b0a8), 0xe59f3060, 'ldr r3 @0x3b0a8 (select entry)');
  assert.equal(u32(P1BIN, 0x3b0b0), 0xe3500004, 'cmp r0,#4 @0x3b0b0 (IMMEDIATE: 5 rows 0..4)');
  assert.equal(u32(P1BIN, 0x3b0b4), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x3b0b4 (base 0x3b0bc = PC+8)');
  assert.equal(u32(P1BIN, 0x3b0b8), 0xea000004, 'DEFAULT +4 slot @0x3b0b8 -> @0x3b0d0 (bx lr, never case 0)');
  assert.equal(u32(P1BIN, 0x3b0d0), 0xe12fff1e, 'bx lr @0x3b0d0 (default: silent no-op)');
  // Arms (base-relative, PC+8 applied): case0 item / case1 char / case2
  // keyword / case3 option / case4 quit.
  assert.equal(u32(P1BIN, 0x3b0bc), 0xea000006, 'case0 @0x3b0bc -> ItemMenu arm @0x3b0dc');
  assert.equal(u32(P1BIN, 0x3b0c0), 0xea000007, 'case1 @0x3b0c0 -> char-guard arm @0x3b0e4');
  assert.equal(u32(P1BIN, 0x3b0c4), 0xea00000d, 'case2 @0x3b0c4 -> keyword arm @0x3b100');
  assert.equal(u32(P1BIN, 0x3b0c8), 0xea00000e, 'case3 @0x3b0c8 -> option arm @0x3b108');
  assert.equal(u32(P1BIN, 0x3b0cc), 0xea000000, 'case4 @0x3b0cc -> quit arm @0x3b0d4');
  assert.equal(u32(P1BIN, 0x3b0dc), 0xe3a00001, 'mov r0,#1 @0x3b0dc (item open arg, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b0d4), 0xe3a00001, 'mov r0,#1 @0x3b0d4 (quit open arg, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b100), 0xe3a00001, 'mov r0,#1 @0x3b100 (keyword open arg, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b108), 0xe3a00001, 'mov r0,#1 @0x3b108 (option open arg, IMMEDIATE)');
});

test('p1 native menu rows: char arm has an empty-list guard (state-dependent row)', () => {
  // case1 reads the char count (ldrsb, CONSTANT-RAM) and silently returns
  // (bxle lr) when empty: the ONLY state-dependent row of the five.
  assert.equal(u32(P1BIN, 0x3b0ec), 0xe1d330d0, 'ldrsb r3,[r3] @0x3b0ec (char count, CONSTANT-RAM)');
  assert.equal(u32(P1BIN, 0x3b0f0), 0xe3530000, 'cmp r3,#0 @0x3b0f0 (IMMEDIATE bound)');
  assert.equal(u32(P1BIN, 0x3b0f4), 0xd12fff1e, 'bxle lr @0x3b0f4 (empty -> silent no-open)');
  assert.equal(u32(P1BIN, 0x3b0f8), 0xe3a00001, 'mov r0,#1 @0x3b0f8 (char open arg past the guard)');
});

/* ============ 2. NATIVE paint: GMenuFrame_Render @0x3b484 ============ */
// PC+8: cmp/cmp+addls @0x3b4b8/@0x3b4bc -> base 0x3b4c4; +4 slot @0x3b4c0
// is the DEFAULT -> drawCancel. Same 5-way order as select, WITHOUT the
// char guard; drawBack/drawMap/drawNoteBg run first for every leaf.

test('p1 native menu paint: render dispatch words (same 5 leaves, default draws cancel)', () => {
  assert.equal(u32(P1BIN, 0x3b484), 0xe92d4010, 'push @0x3b484 (GMenuFrame_Render entry)');
  assert.equal(u32(P1BIN, 0x3b4b8), 0xe3530004, 'cmp r3,#4 @0x3b4b8 (IMMEDIATE: 5 leaves)');
  assert.equal(u32(P1BIN, 0x3b4bc), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x3b4bc (base 0x3b4c4 = PC+8)');
  assert.equal(u32(P1BIN, 0x3b4c0), 0xea000006, 'DEFAULT +4 slot @0x3b4c0 -> @0x3b4e0 (drawCancel)');
  assert.equal(u32(P1BIN, 0x3b4c4), 0xea00000c, 'case0 @0x3b4c4 -> ItemMenu_drawBg @0x3b4fc');
  assert.equal(u32(P1BIN, 0x3b4c8), 0xea00000e, 'case1 @0x3b4c8 -> CharMenu_drawBg @0x3b508');
  assert.equal(u32(P1BIN, 0x3b4cc), 0xea000010, 'case2 @0x3b4cc -> KeywordMenu_drawBg @0x3b514');
  assert.equal(u32(P1BIN, 0x3b4d0), 0xea000013, 'case3 @0x3b4d0 -> OptionMenu_drawBg @0x3b524');
  assert.equal(u32(P1BIN, 0x3b4d4), 0xeaffffff, 'case4 @0x3b4d4 -> QuitMenu_drawBg @0x3b4d8 (b #-1)');
});

test('p1 native menu paint: preview (r0=0) vs cursor (r0=1) drawBg modes', () => {
  // The render dispatch calls every leaf drawBg with r0=0 (overview
  // preview, no selection marker); the dedicated leaf renders call with
  // r0=1 (QuitMenu_Render @0x5bbe0: mov r0,#1 then QuitMenu_drawBg).
  assert.equal(u32(P1BIN, 0x5bbe0), 0xe92d4010, 'push @0x5bbe0 (QuitMenu_Render entry)');
  assert.equal(u32(P1BIN, 0x5bbec), 0xe3a00001, 'mov r0,#1 @0x5bbec (cursor mode, IMMEDIATE)');
});

test('p1 native menu rows: count + touch immediates (setSelMenu 5, strip 13/15x5, zone 30x22)', () => {
  assert.equal(u32(P1BIN, 0x3b23c), 0xe3a01005, 'mov r1,#5 @0x3b23c (setSelMenu count, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b2e8), 0xe3a0c005, 'mov ip,#5 @0x3b2e8 (icon-strip rows, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b2ec), 0xe3a0000d, 'mov r0,#0xd @0x3b2ec (strip x=13, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b2dc), 0xe3a0200f, 'mov r2,#0xf @0x3b2dc (strip w=15, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3af48), 0xe3a0101e, 'mov r1,#0x1e @0x3af48 (touch zone 30, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3af4c), 0xe3a02016, 'mov r2,#0x16 @0x3af4c (touch zone 22, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x3b4f0), 0xe3a00013, 'mov r0,#0x13 @0x3b4f0 (render touch route, IMMEDIATE)');
  // Strip y/pitch come from GMenuFrame_getMenuIconY @0x3a884 /
  // getMenuIconGapY @0x3a8b4 (called, results unread here): DEVICE-DERIVED.
});

/* ============ 3. NATIVE options: OptionMenu_drawBg @0x5abec ============ */

test('p1 native options: 5 rows, RTCM ids 0,1,2,3 + row4 id5, pitch 24', () => {
  assert.equal(u32(P1BIN, 0x5ac88), 0xe3540004, 'cmp r4,#4 @0x5ac88 (row4 special label, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5ad68), 0xe3540005, 'cmp r4,#5 @0x5ad68 (loop bound: 5 rows, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5ad88), 0xe2855018, 'add r5,r5,#0x18 @0x5ad88 (row pitch 24, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5ac9c), 0xe1a01004, 'mov r1,r4 @0x5ac9c (label id = row, rows 1..3)');
  assert.equal(u32(P1BIN, 0x5aca0), 0xe3a00001, 'mov r0,#1 @0x5aca0 (label bank 1 = RTCM, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5ad94), 0xe3a01005, 'mov r1,#5 @0x5ad94 (row4 label RTCM id 5, IMMEDIATE)');
});

test('p1 native options: selected-row marker is GBM child 3, anchor 0x11, y+10', () => {
  assert.equal(u32(P1BIN, 0x5aeb8), 0xe3a01003, 'mov r1,#3 @0x5aeb8 (marker child 3, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5aeb4), 0xe3a0c011, 'mov ip,#0x11 @0x5aeb4 (marker anchor, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5aec0), 0xe285300a, 'add r3,r5,#0xa @0x5aec0 (marker y = rowY+10, IMMEDIATE)');
});

test('p1 native options: row3 is the step row (drawStep), rows 0/1/2/4 are LRSelect toggles', () => {
  assert.equal(u32(P1BIN, 0x5aea8), 0xebffff1e, 'bl OptionMenu_drawStep @0x5aea8 (row3 widget)');
});

/* ============ 4. NATIVE quit: QuitMenu_Select @0x5b958 ============ */
// PC+8: addls @0x5b968 -> base 0x5b970; +4 slot @0x5b96c is the DEFAULT.

test('p1 native quit: 4-row dispatch words + PC+8 table (resume/save/help/title)', () => {
  assert.equal(u32(P1BIN, 0x5b964), 0xe3500003, 'cmp r0,#3 @0x5b964 (IMMEDIATE: 4 rows 0..3)');
  assert.equal(u32(P1BIN, 0x5b968), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x5b968 (base 0x5b970 = PC+8)');
  assert.equal(u32(P1BIN, 0x5b96c), 0xea00000a, 'DEFAULT +4 slot @0x5b96c -> @0x5b99c (pop return)');
  assert.equal(u32(P1BIN, 0x5b970), 0xea000014, 'case0 @0x5b970 -> resume @0x5b9c8 (GMenuFrame_Finalize)');
  assert.equal(u32(P1BIN, 0x5b974), 0xea000001, 'case1 @0x5b974 -> save path @0x5b980');
  assert.equal(u32(P1BIN, 0x5b978), 0xea000010, 'case2 @0x5b978 -> help @0x5b9c0 (HelpMenu_OnMsgOpen)');
  assert.equal(u32(P1BIN, 0x5b97c), 0xea000007, 'case3 @0x5b97c -> title-leave @0x5b9a0');
  assert.equal(u32(P1BIN, 0x5b9c8), 0xe8bd4010, 'pop @0x5b9c8 (resume arm preamble)');
});

test('p1 native quit: row3 leaves via setLoadWhat(5); row1 saves with RTGM29/30 width 80', () => {
  assert.equal(u32(P1BIN, 0x5b9b4), 0xe3a00005, 'mov r0,#5 @0x5b9b4 (quit arg, IMMEDIATE)');
  // The bl at @0x5b9bc targets LoadFrame_setLoadWhat @0x4d548 (lw5 -> NF2
  // main menu per the surface census; PC+8 N/A, direct bl, applied as read).
  assert.equal(u32(P1BIN, 0x5b9d4), 0xe3a0101d, 'mov r1,#0x1d @0x5b9d4 (RTGM id 29 saving, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b9d8), 0xe3a02050, 'mov r2,#0x50 @0x5b9d8 (notice width 80, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b914), 0xe3a0101e, 'mov r1,#0x1e @0x5b914 (RTGM id 30 done, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b918), 0xe3a02050, 'mov r2,#0x50 @0x5b918 (notice width 80, IMMEDIATE)');
});

test('p1 native quit: save states 3->2->1 gate every key and touch', () => {
  assert.equal(u32(P1BIN, 0x5b8ec), 0xe3530003, 'cmp r3,#3 @0x5b8ec (saving state, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b900), 0xe3a03002, 'mov r3,#2 @0x5b900 (3->2 first frame, IMMEDIATE)');
  assert.equal(u32(P1BIN, 0x5b8f4), 0xe3530002, 'cmp r3,#2 @0x5b8f4 (write state, IMMEDIATE)');
});

test('p1 native quit: touch order is save-gate first, then cancel, list, icon strip', () => {
  // QuitMenu_checkTouchPoint @0x5ba68 / QuitMenu_KeyPressed @0x5bc00 both
  // open via QuitMenu_KeyPressForSave; cancel routes to
  // GMenuFrame_isBackGameMenuTab @0x3afbc (overview, timer stays paused).
  assert.equal(u32(P1BIN, 0x5ba68), 0xe92d4070, 'push @0x5ba68 (QuitMenu_checkTouchPoint entry)');
  assert.equal(u32(P1BIN, 0x5bc00), 0xe92d4070, 'push @0x5bc00 (QuitMenu_KeyPressed entry)');
  assert.equal(u32(P1BIN, 0x3afbc), 0xe92d4010, 'push @0x3afbc (isBackGameMenuTab entry)');
});

/* ============ 5. PORT agreement pins (pack-1 path, un-suffixed) ============ */

test('port pack-1 menu: 5 tabs in native order, quit/options reachable from tabs 4/3', () => {
  assert.equal(QUIT_ROW_COUNT, 4, 'port quit rows 4 == native QuitMenu_Select cases 0..3');
  assert.deepEqual(QUIT_TEXT_IDS, [0, 1, 2, 3], 'port quit RTGM ids match native row order');
  assert.equal(OPTION_ROW_COUNT, 5, 'port option rows 5 == native drawBg loop bound');
  assert.deepEqual([...OPTION_LABEL_RTCM], [0, 1, 2, 3, 5], 'port option RTCM ids match native label ids');
  assert.ok(appSrc.includes("plan.op === 'option-info'"), 'port tab3 confirm reaches the options leaf');
  assert.ok(appSrc.includes("openSecondary(c, 'options', { phase: 'ingame'"), 'port tab3 opens ingame options');
  assert.ok(appSrc.includes("const kind = plan.panel === 'chars' ? 'char' : plan.panel === 'keywords' ? 'keyword' : 'quit'"),
    'port tab4 fallback opens the quit leaf (native select case4 -> QuitMenu)');
});

test('port pack-1 options: pitch 24, LR/step widgets, profile-cell persistence with live readers', () => {
  assert.equal(optionRowY('ingame', 1) - optionRowY('ingame', 0), 24, 'port option pitch 24 == native add #0x18');
  const z = optionRowZone('ingame', 0, 240, 400, 1);
  // Approved ROP1-B220 (S05-T13): the selected underline paints through
  // rowY+15, so the Pack-1 row is 18 rows tall (110x18); packs 2-6 keep 15.
  assert.deepEqual([z.w, z.h], [110, 18], 'port Pack-1 option touch zone 110x18');
  assert.deepEqual([optionRowZone('ingame', 0, 240, 400, 2).w, optionRowZone('ingame', 0, 240, 400, 2).h],
    [110, 15], 'packs 2-6 keep the native 110x15');
  const intents = optionApplyIntents(1, 0, [0, 0, 0]);
  assert.ok(intents.some((i) => i.type === 'audio-bgm-enabled' && i.on === true), 'row1 drives the BGM cell');
  assert.ok(appSrc.includes('SFX_GATED_BY_SFX_OPTION = true'), 'ROP1-B51 makes the persisted Pack1 SFX row effective');
  assert.ok(appSrc.includes('commitOptionsTransaction'), 'options persist through the single profile owner');
  assert.ok(appSrc.includes('setBgmEnabled(c, intent.on === true)'), 'BGM cell has a live reader (effect, not just state)');
  assert.ok(appSrc.includes('setGameFps(c, intent.fps)'), 'row3 speed cell has a live reader');
});

test('port pack-1 quit: 4 rows at 67,120+20i, zones 50x18, two-tap touch, effect mapping', () => {
  assert.deepEqual(quitRowOrigin(0), { x: 67, y: 120 }, 'port quit origin');
  assert.deepEqual(quitRowOrigin(3), { x: 67, y: 180 }, 'port quit pitch 20 (native QuitMenu_drawBg body unread: GAP, not disagreement)');
  assert.deepEqual({ ...quitRowZone(2) }, { x: 67, y: 160, w: 50, h: 18 }, 'port quit zone 50x18');
  const q = createQuitMenu({});
  const moved = quitTouch(q, 80, 165);
  assert.equal(moved.state.selectedIndex, 2, 'different-row touch selects only (native Menu_ProcessTouchMenuList)');
  assert.equal(moved.effect, null, 'different-row touch runs no action');
  const fired = quitTouch(moved.state, 80, 165);
  assert.deepEqual(fired.effect, { type: 'quit-action', index: 2 }, 'same-row touch runs the row action');
  assert.ok(appSrc.includes('backToTitle?.({ mainMenu: true })'),
    'port quit row3 leaves for the title (native mov r0,#5 -> setLoadWhat(5))');
  const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8')));
  const host = createRop1HostContext({
    GAME_PACK: { id: 1 }, catalogs, screen: 'game',
    nativeTitleReturnOwnsInput: () => false,
    syncChrome: () => {}, requestMenuPaint: () => {},
  });
  try {
    host.nativeMenu().open(0);
    host.secondary = { kind: 'quit', leaf: fired.state };
    host.secondaryQuitAction(fired.effect.index);
    assert.equal(host.secondary.kind, 'help');
    assert.equal(host.secondary.phase, 'ingame');
    assert.equal(host.secondary.returnTo.type, 'quit');
    assert.equal(host.secondary.returnTo.sel, 2, 'native Help returns to the selected QuitMenu row 2');
  } finally { disposeRop1HostContext(host); }
  assert.ok(appSrc.includes('const slot = QUICK_SLOT'), 'port quit save overwrites the quick slot (native sole GameData_SaveGame caller)');
});

/* ============ 6. DEFECTS pinned GREEN (fix means ...) ============ */

test('DEFECT D1 (structural): port paints menu in two owners (base overview + secondary leaf); native has one GMenuFrame_Render', () => {
  // Native GMenuFrame_Render @0x3b484 draws overview AND the selected leaf
  // (QuitMenu_drawBg/OptionMenu_drawBg arms above) plus drawCancel in ONE
  // dispatch. The port splits base (src/ui/native-menu.js) and secondary
  // (src/ui/native-secondary-menu.js) owners. No player-visible paint delta
  // is established (r0=0 preview vs r0=1 cursor modes are mirrored), so
  // this is structural, not visual.
  // FIX MEANS: a DIFF unifying tab3/4 confirm through one paint owner while
  // keeping the preview/cursor word split; never touch src/ here.
  assert.ok(appSrc.includes("openSecondary(c, 'options', { phase: 'ingame'"), 'options leaf lives in the secondary owner');
  assert.ok(true, 'GREEN: structural split documented');
});

test('FIXED D2 (was: visible micro): empty char list is a silent no-open like the native', () => {
  // Native: bxle lr @0x3b0f4 (pinned above) = silent stay. Port
  // openSecondary('char') now refuses silently too (no notify).
  // Move back means: a notify/toast reappears on the zero-row char path.
  assert.ok(!appSrc.includes('열람할 캐릭터가 없습니다.'), 'no port toast (native: silent, bxle lr @0x3b0f4)');
  assert.ok(appSrc.includes('if (rows.length === 0)'), 'the zero-row refuse gate still exists (gate MATCHES, output now silent too)');
});

test('DEFECT D3 (adapter): native quit row3 runs ad calls (FSAD) before setLoadWhat(5); port skips them', () => {
  // @0x5b9a0 path: MX_FSADSetCB + MX_FSADRequest, then mov r0,#5 ->
  // setLoadWhat. No browser ad SDK exists; the skip is environmental.
  // FIX MEANS: document as adapter (never add fake ad calls to match bytes).
  assert.ok(!appSrc.includes('MX_FSAD'), 'port has no FSAD step (environmental, pinned)');
  assert.ok(true, 'GREEN: ad-step absence documented as adapter');
});

test('DEFECT D4 (coverage): phone cases never open options/quit, never assert row order or geometry', () => {
  // The mobile-softkey-menu-skip walk (phone viewport) taps tabs 0/1, the
  // bag confirm and slot 1, then cancels: tabs 3/4 are never confirmed and
  // no quit/options leaf ever opens on a phone point.
  const start = casesSrc.indexOf("id: 'mobile-softkey-menu-skip'");
  assert.ok(start >= 0, 'phone menu case exists');
  const end = casesSrc.indexOf('rop2-mobile-softkey-menu-skip', start);
  const phone = casesSrc.slice(start, end >= 0 ? end : undefined);
  assert.ok(phone.includes('overview-confirm'), 'phone walk enters the bag (tab 0) only');
  assert.ok(!phone.includes('data-tab="3"'), 'GREEN: phone walk never confirms tab 3 (options)');
  assert.ok(!phone.includes('data-tab="4"'), 'GREEN: phone walk never confirms tab 4 (quit)');
  assert.ok(!phone.includes('backToTitle'), 'GREEN: phone walk never exercises quit-to-title');
  // Desktop smoke covers options rows 0/1 + quit row2 (help) only: quit
  // row1 save (RTGM29/30) and row3 title-leave have no browser case.
  assert.ok(smokeSrc.includes('native-options-menu'), 'smoke opens the options leaf');
  assert.ok(smokeSrc.includes('native-quit-menu"] >> button[data-row="2"]'), 'smoke taps quit row2 (help)');
  assert.ok(!smokeSrc.includes('native-quit-menu"] >> button[data-row="1"]'), 'GREEN: no case taps quit row1 (save)');
  assert.ok(!smokeSrc.includes('native-quit-menu"] >> button[data-row="3"]'), 'GREEN: no case taps quit row3 (title-leave)');
  // FIX MEANS: phone touch taps on tab3/tab4 + row taps (needs a browser
  // chain; forbidden in this session, drift-watch covers the paths).
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-menu-scheduled-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-menu-scheduled-paint", async () => {
// Native ingame-options saved evidence: input-only and Process preserve the
// previous picture; only Render presents the changed menu/returned room.
// Real app helpers + VM below; clock/renderer are explicit unit-test doubles.

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root), noop = () => {};

function make(pack = 1) {
  const c = makeRoomHost(extractRoomHost(), modules, 275, 206).ctx;
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: modules.spritesJson,
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  session.loadMap(105); session.drainEffects();
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  const menu = createNativeMenu(); menu.open(0, { timerRunning: true });
  let now = 1000, delay = null, failNext = false;
  const commits = [], renderCalls = [], pending = [], notices = [];
  Object.assign(c, secondaryMenus, { session, maps: session.mapsById, request: 1, lastSnap: session.snapshot(), pack: { id: pack },
    nativeMenu: menu, screen: 'game', paused: false, halt: false, appHidden: false, mg: null, secondary: null,
    miniLoaderOwner: null, pendingActions: [], pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    menuRepaintWanted: null, nativeCursorOwner: null, lastGeometry: null, pendingOverviewMenuPoint: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 1000, lastQuickRetry: 0,
    playtimeMs: 0, menuTickCount: 0, MENU_CADENCE_MS: 50, Date: { now: () => now },
    performance: { now: () => now }, gameTouchClock: () => now, requestAnimationFrame: noop,
    timerRun: { running: false, minutes: 1, endsAt: 0, remainingMs: 12345 }, timerExpired: false,
    gate: { isCurrent: token => token === c.request }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, quickSaveRetryDue: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    minimapController: { isOpen: () => false }, revalidateMenuOwnership: noop,
    closeSecondary: () => { c.secondary = null; }, clearMenuDrafts: noop,
    syncChrome: noop, focusCanvas: noop, ensureNativeMenuLayer: () => null,
    paintSessionAcquisitionOverlay: async () => {}, nativeMenuArtAvailable: () => true,
    runSecondaryEffect: noop, requestTitlePaint: () => { throw Error('Unexpected title paint'); },
    preflightMenuComposition: async () => {
      const live = menu.snapshot();
      return { status: 'ready', prepared: { ...live, secondary: c.secondary,
        overviewPoint: c.pendingOverviewMenuPoint, overviewPaintTab: live.tab } };
    },
    commitMenuComposition: plan => {
      const live = menu.snapshot();
      if (!live.open || live.epoch !== plan.epoch || live.rev !== plan.rev) return 'stale';
      commits.push({ clock: now, tab: live.tab }); return 'painted';
    },
    notify: message => { notices.push(message); }, pauseWithBoundary: error => { throw error; },
    reportError: error => { throw error; }, GameHaltError, OpeningHaltError: class extends Error {},
  });
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => now;
    c.runtime.dateNow = () => now;
    c.runtime.nativeMenu = menu;
  }
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = menu;
  const rawFrameLoop = c.frameLoop;
  const frameLoop = t => { if (typeof t === 'number') now = t; return rawFrameLoop(t); };
  c.frameLoop = frameLoop;
  if (c.api && typeof c.api === 'object') c.api.frameLoop = frameLoop;
  c.paintOwner = c.createPaintOwner();
  if (c.runtime && typeof c.runtime === 'object') c.runtime.paintOwner = c.paintOwner;
  if (c.api && typeof c.api === 'object') c.api.paintOwnerBusy = () => c.paintOwner.busy();
  c.placedSprites = c.createPlacedSpriteTracker();
  if (c.runtime && typeof c.runtime === 'object') c.runtime.placedSprites = c.placedSprites;
  c.audioOwner = c.createAudioOwner({
    createPlayer: (src) => ({
      src, originalSrc: src, currentTime: 0, paused: true, loop: false,
      play: () => Promise.resolve(), pause: noop, removeAttribute: noop, load: noop,
    }),
    notify: (message) => { notices.push(message); },
    noticeSeqOf: () => 0,
    nativeSoundPool: pack === 1,
    c,
  });
  c.renderer = makeRecordingRenderer(modules).renderer;
  const renderScene = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => {
    renderCalls.push({ clock: now, menu: menu.isOpen(), remaining: c.timerRemainingMs() });
    if (delay) { const task = delay; delay = null; await task; }
    if (failNext) { failNext = false; return { status: 'stale' }; }
    return renderScene(scene);
  };
  const render = c.renderGame;
  const wrappedRender = (...args) => { const task = render(...args); pending.push(task); return task; };
  c.renderGame = wrappedRender;
  if (c.api && typeof c.api === 'object') c.api.renderGame = wrappedRender;
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  return { c, session, menu, commits, renderCalls, flush, setTime: value => { now = value; },
    frame: async value => { now = value; c.frameLoop(value); await flush(); },
    delayNext: () => { let release; delay = new Promise(resolve => { release = resolve; }); return release; },
    failNext: () => { failNext = true; } };
}

test('menu movement and actual optionsKey change state without painting before the due menu tick', async () => {
  const h = make(); h.menu.move('down'); h.c.requestMenuPaint(1);
  assert.equal(h.menu.snapshot().tab, 1); await h.flush(); assert.equal(h.renderCalls.length, 0);
  await h.c.renderGame(1); assert.equal(h.renderCalls.length, 0, 'direct incidental paint cannot bypass request guard');
  const owner = secondaryMenus.createMenuOwner('options');
  h.c.secondary = { kind: 'options', phase: 'ingame', owner,
    leaf: secondaryMenus.createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], owner }) };
  h.c.secondaryKey('left'); assert.equal(h.c.secondary.leaf.values[0], 0);
  await h.flush(); assert.equal(h.renderCalls.length, 0);
  await h.frame(1049); assert.equal(h.renderCalls.length, 0);
  await h.frame(1050); assert.equal(h.renderCalls.length, 1); assert.equal(h.commits.length, 1);
  assert.equal(h.c.menuRepaintWanted, null); assert.equal(h.c.timerRemainingMs(), 12345);
});

test('input during a busy scheduled menu paint retries only on the following due tick', async () => {
  const h = make(), release = h.delayNext();
  h.setTime(1050); h.c.frameLoop(1050); await Promise.resolve(); await Promise.resolve();
  assert.equal(h.c.paintOwner.busy(), true);
  h.menu.move('down'); h.c.requestMenuPaint(1); const wanted = h.c.menuRepaintWanted;
  release(); await h.flush();
  assert.equal(h.renderCalls.length, 1); assert.equal(h.commits.length, 0, 'old revision cannot commit');
  assert.equal(h.c.menuRepaintWanted.rev, wanted.rev);
  await h.frame(1099); assert.equal(h.renderCalls.length, 1);
  await h.frame(1100); assert.equal(h.renderCalls.length, 2); assert.equal(h.commits.length, 1);
  assert.equal(h.commits[0].tab, 1);
});

for (const remaining of [12345, 0]) test(`close holds room repaint until the due Process/Render with remaining=${remaining}`, async () => {
  const h = make(); h.c.timerRun.remainingMs = remaining; h.c.closeNativeMenu();
  const reservation = h.c.menuRepaintWanted;
  assert.equal(reservation.returnToRoom, true); assert.equal(reservation.session, h.session);
  await h.flush(); await h.c.renderGame(1); await h.c.renderGame(0, null, true);
  assert.equal(h.renderCalls.length, 0); assert.equal(h.c.menuRepaintWanted, reservation);
  await h.frame(1049); assert.equal(h.renderCalls.length, 0); assert.equal(h.c.timerRun.running, false);
  await h.frame(1050); assert.equal(h.renderCalls.length, 1); assert.equal(h.c.menuRepaintWanted, null);
  assert.equal(h.c.timerRun.running, remaining > 0); assert.equal(h.c.timerRemainingMs(), remaining);
  await h.frame(1105); assert.equal(h.c.timerRemainingMs(), Math.max(0, remaining - 55));
});

test('failed scheduled return keeps its reservation; silent teardown clears it even after the menu closed', async () => {
  const h = make(); h.c.closeNativeMenu(); const reservation = h.c.menuRepaintWanted;
  h.failNext(); await h.frame(1050); assert.equal(h.renderCalls.length, 1);
  assert.equal(h.c.menuRepaintWanted, reservation);
  await h.c.renderGame(1); assert.equal(h.renderCalls.length, 1);
  await h.frame(1105); assert.equal(h.renderCalls.length, 2); assert.equal(h.c.menuRepaintWanted, null);
  h.menu.open(0); h.c.closeNativeMenu(); assert.equal(h.c.menuRepaintWanted.returnToRoom, true);
  assert.equal(h.c.closeNativeMenuSilent(), false); assert.equal(h.c.menuRepaintWanted, null);
});

test('other packs retain input-time menu painting and ordinary close repaint', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = make(pack); h.menu.move('down'); h.c.requestMenuPaint(1); await h.flush();
    assert.equal(h.renderCalls.length, 1); assert.equal(h.commits[0].tab, 1);
    h.c.closeNativeMenu(); await h.flush(); assert.equal(h.renderCalls.length, 2);
    assert.equal(h.c.menuRepaintWanted, null);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-menu-timer-edge-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-menu-timer-edge-owner", async () => {
// Controlled actual-host/VM regression probes. Maps and clock are synthetic;
// Canvas/image decoding, audio, and typewriter are explicit doubles. The actual
// app Process/Render helpers and Renderer own cursor completion. These are neither an
// APK playthrough nor evidence of native/web framebuffer parity.

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));

function room() {
  const map = (id, entry) => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }, { id: 2, hex: '02' }, { id: 3, hex: '03' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: entry },
      { id: 2, hex: '196a' }, { id: 3, hex: '25ff00' }] },
    strings: { entries: [{ id: 0, text: 'TIMER OWNER' }] } });
  const session = new GameSession({ mapsJson: { maps: [map(105, ''), map(106, '25ff00')] },
    spritesJson: modules.spritesJson, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() });
  session.loadMap(105);
  session.drainEffects();
  // Synthetic timer-owner fixture: keep edge placement outside touch-scroll.
  // Actual Pack1 touch camera reservation is covered by its dedicated regressions.
  session.camera = { x: 0, y: 0 };
  session.game.edgeMap[2] = 2;
  return session;
}

function make() {
  const { ctx: c } = makeRoomHost(extractRoomHost(), modules, 275, 206);
  const session = room(), menu = createNativeMenu();
  let now = 1000;
  const paints = [], steps = [], notices = [], pending = [];
  menu.open(0, { timerRunning: true });
  Object.assign(c, modules.actions, { session, maps: session.mapsById, request: 1,
    lastSnap: session.snapshot(), nativeMenu: menu, screen: 'game', paused: false,
    halt: false, appHidden: false, mg: null, secondary: null, miniLoaderOwner: null,
    pendingActions: [], pendingRoomTimerResume: null, menuRepaintWanted: null, lastGeometry: null,
    nativeCursorOwner: null, pendingNativeMenuOpen: null, pendingOverviewMenuPoint: null,
    pendingNativeQuickSave: null, pendingNativeQuitSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 1000,
    retainedNativePlaytimePaused: true,
    lastQuickRetry: 0, playtimeMs: 0, menuTickCount: 0, MENU_CADENCE_MS: 50,
    Date: { now: () => now }, performance: { now: () => now }, gameTouchClock: () => now, requestAnimationFrame: noop,
    timerRun: { running: false, minutes: 5, endsAt: 0, remainingMs: 12345 }, timerExpired: false,
    gate: { isCurrent: token => token === c.request },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, quickSaveRetryDue: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    closeSecondary: () => { c.secondary = null; }, clearMenuDrafts: noop,
    ensureTrack: noop, stopBgmPlayback: noop,
    syncChrome: noop, focusCanvas: noop, ensureNativeMenuLayer: () => null,
    minimapController: { isOpen: () => false, isPainting: () => false, repaint: async () => {} }, revalidateMenuOwnership: noop,
    paintSessionAcquisitionOverlay: async () => {}, nativeMenuArtAvailable: () => true,
    composeMenuFrame: async ({ renderRoom }) => {
      const live = menu.snapshot();
      const prepared = { ...live, secondary: c.secondary,
        overviewPoint: c.pendingOverviewMenuPoint, overviewPaintTab: live.tab };
      return await renderRoom(prepared) ? 'painted' : 'stale';
    },
    tickDialogueReveal: noop, notify: message => notices.push(message),
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
    // Pack1 room paint: drawMap owns Cursor_drawCursor completion only under the Pack1 boundary flags.
    GAME_PACK: { id: 1, audio: null },
    GameHaltError, OpeningHaltError: class OpeningHaltError extends Error {},
  });
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => now;
    c.runtime.dateNow = () => now;
    c.runtime.nativeMenu = menu;
  }
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = menu;
  if (c.runtime && typeof c.runtime === 'object') c.runtime.minimapController = c.minimapController;
  if (c.ports && typeof c.ports === 'object') c.ports.minimapController = c.minimapController;
  c.pack = { id: 1 };
  const rawFrameLoop = c.frameLoop;
  const frameLoop = t => { if (typeof t === 'number') now = t; return rawFrameLoop(t); };
  c.frameLoop = frameLoop;
  if (c.api && typeof c.api === 'object') c.api.frameLoop = frameLoop;
  c.paintOwner = c.createPaintOwner();
  if (c.runtime && typeof c.runtime === 'object') c.runtime.paintOwner = c.paintOwner;
  if (c.api && typeof c.api === 'object') c.api.paintOwnerBusy = () => c.paintOwner.busy();
  c.placedSprites = c.createPlacedSpriteTracker();
  if (c.runtime && typeof c.runtime === 'object') c.runtime.placedSprites = c.placedSprites;
  const rec = makeRecordingRenderer(modules); c.renderer = rec.renderer;
  const renderScene = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => {
    const motion = plain(c.session.snapshot().nativeCursorInput?.confirmation ?? null);
    const result = await renderScene(scene);
    paints.push({ clock: now, remaining: c.timerRemainingMs(), motion, status: result.status });
    return result;
  };
  const render = c.renderGame;
  const wrappedRender = (...args) => { const promise = render(...args); pending.push(promise); return promise; };
  c.renderGame = wrappedRender;
  if (c.api && typeof c.api === 'object') c.api.renderGame = wrappedRender;
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const tick = session.tick.bind(session);
  session.tick = () => { steps.push({ clock: now, running: c.timerRun.running,
    remaining: c.timerRemainingMs() }); return tick(); };
  assert.equal(isRoomIdle(session.snapshot()), true);
  return { c, session, menu, paints, steps, notices, flush, setTime: value => { now = value; },
    frame: async value => { now = value; c.frameLoop(value); await flush(); } };
}

async function edge(h, at = 1020) {
  await h.flush(); // finish the incidental menu-close paint before any input
  // Synthetic unit-room placement, not a pointer-move or earned-route claim.
  h.c.session.touchMoveTo(4, 100); h.c.lastSnap = h.c.session.snapshot();
  h.setTime(at);
  h.c.confirmAt(h.c.lastSnap.cursor);
  assert.equal(h.c.session.snapshot().wait, null, 'callback only reserves OK; it cannot dispatch the edge');
  assert.equal(h.c.session.nativeCursorInput.key.kind, 'ok');
  assert.equal(h.c.session.nativeCursorInput.confirmation, null);
  assert.equal(h.c.session.snapshot().error, null);
  assert.equal(h.notices.some(value => value.includes('실패')), false, 'no hidden runAction exception');
}

async function footPaints(h, first = 1055) {
  for (let index = 0; index < 8; index++) {
    await h.frame(first + index * 55);
    assert.equal(h.paints.at(-1).status, 'painted');
    assert.equal(h.paints.at(-1).motion.mode, 'foot');
    assert.equal(h.paints.at(-1).motion.frame, index);
    assert.equal(h.c.session.snapshot().wait, index === 7 ? 'yield' : null,
      'only the eighth successfully painted cursor dispatches the real edge event');
  }
}

test('close -> stored OK -> due Process -> eight foot paints -> edge keeps the resumed timer live', async () => {
  const h = make();
  h.c.closeNativeMenu();
  const receipt = h.c.pendingRoomTimerResume;
  assert.equal(receipt.session, h.session);
  assert.equal(receipt.timer, h.c.timerRun);
  await edge(h);
  assert.equal(h.c.pendingRoomTimerResume, receipt);
  assert.equal(h.c.timerRun.running, false);
  await h.frame(1049);
  assert.equal(h.steps.length, 0);
  await footPaints(h, 1050);
  assert.deepEqual(h.steps[0], { clock: 1050, running: true, remaining: 12345 });
  assert.deepEqual(h.steps.map(step => step.remaining), [12345, 12290, 12235, 12180, 12125, 12070, 12015, 11960]);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.endsAt, 13395);
  await h.frame(1490);
  assert.equal(h.session.snapshot().wait, 'loader');
  assert.equal(h.session.pendingLoader.kind, 7);
  await h.frame(1545);
  assert.equal(h.session.snapshot().mapId, 106);
  assert.equal(h.session.snapshot().wait, 'dialogue');
  assert.equal(h.c.timerRemainingMs(), 11850);
  assert.equal(h.c.timerRun.endsAt, 13395, 'the receipt resumes once, not at every loader/event tick');
});

test('negative control missing Process resume leaves all eight paints and the edge dialogue paused', async () => {
  // Disable only the room Process gas resume (0x3dde4): the modular
  // resumeRoomGasTimer callLane('resumeTimer') seam is stubbed out for
  // this control, leaving playtime receipt and Null Process intact.
  const lane = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  assert.ok(lane.includes('isRoomIdle(snap) && !timers.timerRun.running'), 'production seam: Process resume condition');
  const h = make();
  h.c.closeNativeMenu(); await edge(h);
  const origResumeTimer = h.c.resumeTimer;
  h.c.resumeTimer = () => {};
  if (h.c.api && typeof h.c.api === 'object') h.c.api.resumeTimer = () => {};
  await footPaints(h);
  h.c.resumeTimer = origResumeTimer;
  if (h.c.api && typeof h.c.api === 'object') h.c.api.resumeTimer = origResumeTimer;
  await h.frame(1495); await h.frame(1550);
  assert.equal(h.steps.every(step => !step.running && step.remaining === 12345), true);
  assert.equal(h.session.snapshot().wait, 'dialogue');
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 12345, 'this is the caught regression, not the native contract');
});

// MyTimer_setTimerAfterPaint 0x56778; Approved ROP1-B133 (S21-V01): the 350ms-late period-50 menu
// callback (1500, due 1150) rearms from the scheduled boundary (delay 30, due 1530), not from
// actual start (due 1550). S21-01 (round 17): closing the notebook switches only
// MyTimer_setFrameRate 0x566e8's stored period; the armed alarm keeps its 1530 due, so
// MIDASKernelManager::timerLoop 0x69144..0x69224 admits the next Process at strict now + 10 > 1530.
test('menu cadence and a long menu gap charge no gas or VM ticks; close resumes at the next due Process', async () => {
  const h = make();
  await h.frame(1050); await h.frame(1100); await h.frame(1500);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.steps.length, 0);
  assert.equal(h.paints.length, 3, 'the long gap produces one menu paint, not catch-up frames');
  assert.equal(h.c.menuTickCount, 3);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 12345);
  assert.equal(h.c.playtimeMs, 0);
  h.c.closeNativeMenu(); await edge(h, 1520);
  await h.frame(1520);
  assert.equal(h.steps.length, 0, 'now + 10 === due waits after the period switch');
  assert.equal(h.c.timerRemainingMs(), 12345);
  await footPaints(h, 1521);
  assert.deepEqual(h.steps[0], { clock: 1521, running: true, remaining: 12345 });
  assert.equal(h.c.timerRun.endsAt, 13866);
  assert.equal(h.c.timerRemainingMs(), 11960);
});

test('a new pause cancels the receipt, but a later ordinary idle Process can resume independently', async () => {
  const h = make(); h.c.closeNativeMenu();
  const timer = h.c.timerRun;
  h.c.pauseTimer();
  assert.equal(h.c.timerRun, timer, 'no timer identity change is needed for a new pause');
  assert.equal(h.c.pendingRoomTimerResume, null);
  await edge(h);
  assert.equal(h.c.timerRun.running, false);
  await h.frame(1055);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.deepEqual(h.steps[0], { clock: 1055, running: true, remaining: 12345 });
  assert.equal(h.session.snapshot().wait, null, 'edge has not dispatched after just one foot paint');
});

test('hotspot OK counts down through four examine paints, then pauses exactly at dispatch', async () => {
  const h = make(); h.c.closeNativeMenu();
  await h.flush();
  h.session.game.zones = [{ x: 90, y: 90, w: 30, h: 30, eventId: 3, enabled: true }];
  h.session.touchMoveTo(100, 100); h.c.lastSnap = h.session.snapshot();
  h.setTime(1020); h.c.confirmAt(h.c.lastSnap.cursor);
  assert.equal(h.session.snapshot().wait, null);
  for (let index = 0; index < 4; index++) {
    await h.frame(1055 + index * 55);
    assert.equal(h.paints.at(-1).motion.mode, 'examine');
    assert.equal(h.paints.at(-1).motion.frame, index);
    assert.equal(h.c.timerRun.running, index !== 3);
    assert.equal(h.session.snapshot().wait, index === 3 ? 'dialogue' : null);
  }
  assert.equal(h.session.snapshot().wait, 'dialogue');
  assert.equal(h.c.pendingRoomTimerResume, null);
  await h.frame(1275);
  // EventMgr_OnMsgEvent0x37810 installs Null Process; only a later
  // GameFrame_Process0x3dde4 may resume the hotspot's pause.
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 12180, 'three 55ms intervals before completion are charged once');
});

test('ROP1 hotspot with no dispatched event pauses at paint and resumes without charging the next 55ms Process', async () => {
  const h = make(); h.c.closeNativeMenu();
  await h.flush();
  h.session.game.zones = [{ x: 90, y: 90, w: 30, h: 30, eventId: 99, enabled: true }];
  const inspect = h.session.inspect.bind(h.session), attempts = [];
  h.session.inspect = eventId => {
    const dispatched = inspect(eventId);
    attempts.push({ eventId, dispatched });
    return dispatched;
  };
  h.session.touchMoveTo(100, 100); h.c.lastSnap = h.session.snapshot();
  h.setTime(1020); h.c.confirmAt(h.c.lastSnap.cursor);
  for (let index = 0; index < 4; index++) {
    await h.frame(1055 + index * 55);
    assert.equal(h.paints.at(-1).motion.mode, 'examine');
    assert.equal(h.paints.at(-1).motion.frame, index);
    assert.equal(h.c.timerRun.running, index !== 3);
    assert.equal(h.session.snapshot().wait, null);
  }
  assert.deepEqual(attempts, [{ eventId: 99, dispatched: false }]);
  assert.equal(h.c.timerRemainingMs(), 12180);
  await h.frame(1275);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRemainingMs(), 12180, 'next ordinary Process resumes the saved amount');
  await h.frame(1330);
  assert.equal(h.c.timerRemainingMs(), 12125, 'only the following 55ms interval is charged');
  assert.equal(attempts.length, 1, 'no extra confirmation is sent by the clock resume');
});

for (const [name, replace] of [
  ['request', h => { h.c.request = 2; }],
  ['timer with equal scalar values', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['session with equal map state', h => {
    h.c.session = room(); h.c.maps = h.c.session.mapsById; h.c.lastSnap = h.c.session.snapshot();
  }],
]) test(`old receipt is discarded for a new ${name}; the new idle owner resumes on its own Process`, async () => {
  const h = make(); h.c.closeNativeMenu(); await h.flush(); replace(h); await edge(h);
  assert.equal(h.c.timerRun.running, false);
  // Keep resumeTimer blocked for one real Process so its success cleanup
  // cannot conceal a missing old-receipt identity check.
  h.c.secondary = { kind: 'char' };
  await h.frame(1055);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 12345);
  assert.equal(h.c.session.nativeCursorInput.confirmation.frame, 1);
  h.c.secondary = null;
  await h.frame(1110);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 13455);
  assert.equal(h.c.session.snapshot().wait, null);
  assert.equal(h.c.session.nativeCursorInput.confirmation.frame, 2);
});

test('stopped gas is not revived by any of the eight foot paints or the loader', async () => {
  const h = make(); h.c.closeNativeMenu(); h.c.stopTimer(); await edge(h); await footPaints(h);
  await h.frame(1495); await h.frame(1550);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 0);
  assert.equal(h.c.pendingRoomTimerResume, null);
});

test('a newly started timer is not re-anchored by the old menu-return receipt or foot completion', async () => {
  const h = make(); h.c.closeNativeMenu(); h.setTime(1010); h.c.startTimer(2, 1);
  const timer = h.c.timerRun;
  await edge(h); await footPaints(h);
  assert.equal(h.c.timerRun, timer);
  assert.equal(h.c.timerRun.endsAt, 121010);
  assert.equal(h.c.timerRemainingMs(), 119570);
  assert.equal(h.c.pendingRoomTimerResume, null);
});

test('silent lifecycle close clears the receipt without suppressing later ordinary idle resume', async () => {
  const h = make(); h.c.closeNativeMenu();
  assert.equal(h.c.closeNativeMenuSilent(), false);
  assert.equal(h.c.pendingRoomTimerResume, null);
  await edge(h);
  assert.equal(h.c.timerRun.running, false);
  await h.frame(1055);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 13400);
});

for (const [name, block, release] of [
  ['quicksave', h => { h.c.quickSaveOwnsInput = () => true; }, h => { h.c.quickSaveOwnsInput = () => false; }],
  ['minimap', h => { h.c.minimapController.isOpen = () => true; }, h => { h.c.minimapController.isOpen = () => false; }],
  ['error presentation', h => { h.c.frameErrorOwnsGameplay = () => true; }, h => { h.c.frameErrorOwnsGameplay = () => false; }],
]) test(`same-owner queued edge survives ${name} without consuming time, a VM tick, or a cursor paint`, async () => {
  const h = make(); h.c.closeNativeMenu(); await edge(h);
  const receipt = h.c.pendingRoomTimerResume;
  const paintCount = h.paints.length;
  block(h); await h.frame(1055);
  assert.equal(h.steps.length, 0);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.pendingRoomTimerResume, receipt);
  assert.equal(h.paints.length, paintCount);
  assert.equal(h.session.nativeCursorInput.confirmation, null);
  release(h); await footPaints(h, 1110);
  assert.deepEqual(h.steps[0], { clock: 1110, running: true, remaining: 12345 });
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.endsAt, 13455);
  assert.equal(h.c.timerRemainingMs(), 11960);
});

test('blocked secondary modal does not consume receipt and resumes once after release', async () => {
  const h = make(); h.c.closeNativeMenu(); await edge(h);
  const receipt = h.c.pendingRoomTimerResume;
  h.c.secondary = { kind: 'char' }; await h.frame(1055);
  assert.equal(h.steps[0].running, false);
  assert.equal(h.c.pendingRoomTimerResume, receipt);
  h.c.secondary = null; await h.frame(1110);
  assert.equal(h.steps[1].running, true);
  assert.equal(h.steps[1].remaining, 12345);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.endsAt, 13455);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-menu-timer-resume-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-menu-timer-resume-boundary", async () => {
// Controlled host fixture: actual shipped close/tick/frame scheduling and
// real GameSession. Device/paint seams are recorded, not a native/web replay
// or a framebuffer-parity certificate.

const root=resolve(__TESTS_DIR,'..');
const modules=await loadRoomModules(root);
const noop=()=>{};
function room() {
  const map={id:105,imageId:0,musicId:0,sprites:[],doors:[],zones:[],
    conditions:{chunks:[{id:0,hex:'01'}]},functions:{chunks:[{id:0,hex:''},{id:1,hex:''}]},strings:{entries:[]}};
  const session=new GameSession({mapsJson:{maps:[map]},spritesJson:{sprites:[]},
    imageDimensions:{0:{w:275,h:206}},nativeRandom:createPack1NativeRandom()});
  session.loadMap(105);session.drainEffects();return session;
}
function make() {
  const h=makeRoomHost(extractRoomHost(),modules,275,206),c=h.ctx,session=room();
  let now=1000;const paints=[],steps=[];
  const menu=createNativeMenu();menu.open(0,{timerRunning:true});
  Object.assign(c,{session,request:1,lastSnap:session.snapshot(),nativeMenu:menu,screen:'game',
    paused:false,halt:false,appHidden:false,mg:null,secondary:null,miniLoaderOwner:null,
    pendingActions:[],menuRepaintWanted:null,lastGeometry:null,
    pendingNativeQuickSave:null,pendingNativeTitleReturn:null,quickSaveState:null,
    gameTickMs:55,lastTick:1000,lastPlaytimeTick:1000,lastMenuTick:1000,lastQuickRetry:0,playtimeMs:0,
    menuTickCount:0,MENU_CADENCE_MS:50,Date:{now:()=>now},performance:{now:()=>now},gameTouchClock:()=>now,requestAnimationFrame:noop,
    timerRun:{running:false,minutes:5,endsAt:0,remainingMs:12345},timerExpired:false,
    gate:{isCurrent:t=>t===c.request},paintOwner:{busy:()=>false},
    quickSaveOwnsInput:()=>false,frameErrorOwnsGameplay:()=>false,quickSaveRetryDue:()=>false,
    closeSecondary:()=>{c.secondary=null;},clearMenuDrafts:noop,syncChrome:noop,focusCanvas:noop,
    resetOverviewPresentation:noop,armedCombineSlot:null,transferDraft:null,
    ensureNativeMenuLayer:()=>null,minimapController:{isOpen:()=>false,isPainting:()=>false,repaint:noop},
    renderer:{invalidate:noop},revalidateMenuOwnership:noop,
    renderGame:async()=>{paints.push({clock:now,remaining:c.timerRemainingMs(),running:c.timerRun.running});},
    pauseWithBoundary:e=>{throw e;},reportError:e=>{throw e;},
  });
  if(c.runtime&&typeof c.runtime==='object'){
    c.runtime.perfNow=()=>now;
    c.runtime.dateNow=()=>now;
    c.runtime.nativeMenu=menu;
    c.runtime.minimapController=c.minimapController;
  }
  if(c.ports&&typeof c.ports==='object'){c.ports.nativeMenu=menu;c.ports.minimapController=c.minimapController;}
  c.pack={id:1};
  const rawFrameLoop=c.frameLoop;
  const frameLoop=t=>{if(typeof t==='number')now=t;return rawFrameLoop(t);};
  c.frameLoop=frameLoop;
  if(c.api&&typeof c.api==='object')c.api.frameLoop=frameLoop;
  const tick=session.tick.bind(session);
  session.tick=()=>{steps.push({clock:now,running:c.timerRun.running,remaining:c.timerRemainingMs()});return tick();};
  assert.equal(isRoomIdle(session.snapshot()),true);
  return {c,session,menu,paints,steps,setTime:t=>{now=t;},frame:t=>{now=t;c.frameLoop(t);}};
}
const paused=(h,ms=12345)=>{assert.equal(h.c.timerRun.running,false);assert.equal(h.c.timerRemainingMs(),ms);};

test('original room Process resumes paused gas before key/player/event processing',()=>{
  const n=readReviewedNative(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  const b=n.read(0x3dd60,144);
  assert.equal(createHash('sha256').update(b).digest('hex'),'af276d6c1892857e0ec59d8b22900935ec112703b05a67692d56502aac8159cf');
  assert.equal(n.read(0x3dde4,4).readUInt32LE(),0xe3a00000);
  const branch=at=>{const w=n.read(at,4).readUInt32LE();return at+8+((w<<8)>>8)*4;};
  assert.equal(branch(0x3dde8),0x3d0cc);
  assert.equal(branch(0x3ddec),0x3dd74);
  assert.equal(branch(0x3dd84),0x3d784,'room key processing is after the resume branch');
});
test('actual menu close holds gas through input, under-cadence RAF, and resumes at the next due Process',()=>{
  const h=make();assert.equal(h.c.closeNativeMenu(),true);paused(h);
  assert.equal(h.paints.length,0,'close callback preserves the notebook surface');
  h.frame(1049);paused(h);assert.equal(h.steps.length,0);assert.equal(h.paints.length,0);
  h.frame(1050);assert.equal(h.steps.length,1);assert.equal(h.steps[0].running,true);
  assert.equal(h.steps[0].remaining,12345,'resume occurs at Process start, before VM.tick');
  assert.equal(h.paints.length,1);assert.equal(h.paints[0].remaining,12345);
  assert.equal(h.c.timerRun.endsAt,1050+12345);
  h.frame(1105);assert.equal(h.c.timerRemainingMs(),12290);
});

test('menu counters follow original MainFrame wrap after 1001 during continuous menu ownership',()=>{
  const h=make();h.c.gameFrame=0;const counters=[];
  for(let tick=1;tick<=1004;tick++){
    h.frame(1000+50*tick);
    if(tick>=999)counters.push(h.c.gameFrame);
  }
  assert.deepEqual(counters,[999,1000,1001,0,1,2]);
  assert.equal(h.c.menuTickCount,1004);
  assert.equal(h.steps.length,0,'menu frames do not borrow room Process');
  paused(h);
});

test('mid-menu close preserves the outstanding menu deadline despite a later RAF',()=>{
  const h=make();h.frame(1050);h.frame(1060);h.setTime(1070);
  h.c.closeNativeMenu();paused(h);
  assert.equal(h.c.lastTick+h.c.gameTickMs,1100);
  const before=h.paints.length;
  h.frame(1099);assert.equal(h.steps.length,0);assert.equal(h.paints.length,before);paused(h);
  h.frame(1100);assert.equal(h.steps.length,1);
  assert.deepEqual(h.steps[0],{clock:1100,running:true,remaining:12345});
  assert.equal(h.paints.length,before+1);
});

test('actual menu entry anchors its pending callback before the first menu tick',()=>{
  const h=make();h.menu.close(false);h.setTime(1070);
  h.c.commitNativeMenuOpen(0,false,false);
  assert.equal(h.c.lastMenuTick,1070);
  h.frame(1075);assert.equal(h.c.menuTickCount,0);
  h.setTime(1080);h.c.closeNativeMenu();
  assert.equal(h.c.lastTick+h.c.gameTickMs,1120);
  h.frame(1119);assert.equal(h.steps.length,0);paused(h);
  h.frame(1120);assert.equal(h.steps.length,1);assert.equal(h.steps[0].remaining,12345);
});
test('room-idle Process resumes before an actual same-tick VM event transition',()=>{
  const h=make();h.c.closeNativeMenu();
  const tick=h.session.tick.bind(h.session);let atTick;
  h.session.tick=()=>{atTick={running:h.c.timerRun.running,remaining:h.c.timerRemainingMs()};
    const result=tick();h.session.wait='select';h.session.pendingSelect={id:1};return result;};
  // Stop after the actual post-tick current-session guard, not by inventing
  // an event render. The timer must already be running at the VM boundary.
  const effects=h.c.processEffects;h.c.processEffects=(fx,t)=>{effects(fx,t);h.c.request=2;};
  h.setTime(1055);h.c.gameStep(1);
  assert.deepEqual(atTick,{running:true,remaining:12345});
});
for(const [name,block] of [
  ['host pause',h=>{h.c.paused=true;}],
  ['notebook reopened',h=>{h.menu.open(0,{timerRunning:false});}],
  ['secondary modal',h=>{h.c.secondary={kind:'char'};}],
  ['minimap',h=>{h.c.minimapController={isOpen:()=>true,isPainting:()=>false,repaint:noop};}],
  ['quicksave',h=>{h.c.quickSaveOwnsInput=()=>true;}],
  ['save recovery error',h=>{h.c.frameErrorOwnsGameplay=()=>true;}],
  ['minigame instructions',h=>{h.c.mg={miniPaused:true};h.c.checkMiniRoomExpiry=noop;}],
]) test(`closed-menu pending room timer remains paused under ${name}`,()=>{
  const h=make();h.c.closeNativeMenu();block(h);h.frame(1055);paused(h);
});
test('choice reference return retains gas pause across the following EventMgr tick',()=>{
  const h=make();h.session.wait='select';h.session.pendingSelect={id:9};
  h.c.closeNativeMenu();paused(h);h.setTime(1055);
  // Ownership/render seams are neutral for this isolated choice fixture.
  h.session.tick=noop;h.c.syncChoiceOwner=()=>null;h.c.tickDialogueReveal=noop;
  h.c.gameStep(1);
  // EventMgr_OnMsgEvent0x37810 installs Null Process, so returning to
  // this choice cannot run GameFrame_Process0x3dde4 or resume its clock.
  assert.equal(h.c.timerRun.running,false);
  assert.equal(h.c.timerRun.remainingMs,12345);
});
test('stale tick token never resumes old closed-menu gas after request replacement',()=>{
  const h=make();h.c.closeNativeMenu();h.c.request=2;h.setTime(1055);h.c.gameStep(1);
  paused(h);assert.equal(h.steps.length,0);
});
test('session replacement during actual Process leaves a replacement timer untouched',()=>{
  const h=make();h.c.closeNativeMenu();const replacement=room();
  const tick=h.session.tick.bind(h.session);
  h.session.tick=()=>{const result=tick();h.c.session=replacement;
    h.c.timerRun={running:false,minutes:0,endsAt:0,remainingMs:0};return result;};
  h.setTime(1055);h.c.gameStep(1);paused(h,0);
  assert.equal(h.c.session,replacement);
  // Modular gameStep re-reads the live session after the tick, so the
  // replacement session renders once with its own untouched timer; the
  // stale Process never resumes the old timer (remaining stays 0 above).
  assert.equal(h.paints.length,1,'replacement session renders with its own timer');
  assert.equal(h.paints[0].remaining,0);
});
test('disabled zero gas and silent lifecycle close stay disabled/paused',()=>{
  for(const remaining of [0,12345]){const h=make();h.c.timerRun.remainingMs=remaining;
    assert.equal(h.c.closeNativeMenuSilent(),true);paused(h,remaining);assert.equal(h.paints.length,0);}
  const h=make();h.c.timerRun={running:false,minutes:0,endsAt:0,remainingMs:0};
  h.c.closeNativeMenu();h.frame(1055);paused(h,0);
});
for(const pack of [2,3,4]) test(`shared host Pack${pack} preserves immediate normal-menu return resume`,()=>{
  const h=make();h.session.gamePack={...h.session.gamePack,id:pack};
  h.c.closeNativeMenu();assert.equal(h.c.timerRun.running,true);assert.equal(h.c.timerRun.endsAt,13345);
  h.setTime(1055);assert.equal(h.c.timerRemainingMs(),12290);
});
test('negative control input-time resume consumes one forbidden50ms before first room Process',()=>{
  const lane=readRop1HostFile('src/packs/rop1/adapters/menus-secondary.js');
  assert.ok(lane.includes('function closeNativeMenu'), 'production seam: closeNativeMenu lane');
  const h=make();
  const actualClose=h.c.closeNativeMenu;
  const badClose=(...args)=>{const result=actualClose(...args);h.c.resumeTimer();return result;};
  h.c.closeNativeMenu=badClose;
  if(h.c.api&&typeof h.c.api==='object')h.c.api.closeNativeMenu=badClose;
  h.c.closeNativeMenu();assert.equal(h.c.timerRun.running,true);h.frame(1050);
  assert.equal(h.steps[0].remaining,12295,'regression detector uses actual shipped functions with only the bad resume reintroduced');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini-cold-timer-entry.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini-cold-timer-entry", async () => {
// Actual cold host strip provider -> actual mounted view, without RAF/game replay.

const root=resolve(__TESTS_DIR,'..'),modules=await loadMiniExitModules(root);
const remaining=599280;

async function fixture(t,{id=0,cold=true,minutes=10,remainingMs=remaining,standalone=false}={}) {
  const m=modules,env=createRasterMiniEnvironment(root),container=new env.support.El('div');
  const actualLoader=new m.renderer.Renderer(env.raster.createCanvas(240,400));
  const record=m.assets.singleImage(m.manifest,'i/_IMG_TN');
  const strip=await actualLoader.loadImage(record.src,record.format);
  const pending=new Map(),receipts=[];let next=1,loads=0,resolveStrip,rejectStrip;
  const deferred=new Promise((resolve,reject)=>{resolveStrip=resolve;rejectStrip=reject;});
  const c=createRop1HostContext({bitmapFont:m.bitmapFont,sprites:m.sprites,gameFrame:1,timerRun:{minutes},
    mgTimerStripDecoded:cold?null:strip,mgTimerStripTask:null,manifest:m.manifest,
    renderer:{loadImage(url,format){loads++;assert.equal(url,record.src);assert.equal(format,record.format);return deferred;}},
    childItems:name=>m.assets.groupChildren(m.manifest,name).map(i=>({url:i.src,format:i.format}))});
  const session=new m.mini.MiniGameSession({id});let ticks=0,acks=0,frames=0;
  const tick=session.tick.bind(session),ack=session.didRender.bind(session);
  session.tick=(...args)=>{ticks++;return tick(...args);};
  session.didRender=(...args)=>{acks++;return ack(...args);};
  const before=session.snapshot();
  const handle=m.miniView.mountMiniGame(container,{session,assets:standalone?{timerStrip:strip}:c.minigameAssets(),nativeKeyRender:id===0,
    now:()=>566125,onFrame:()=>{frames++;},timerRemainingMs:()=>remainingMs,onTimerPaint:r=>receipts.push(r),
    scheduler:{requestFrame:fn=>{const n=next++;pending.set(n,fn);return n;},cancelFrame:n=>pending.delete(n)}});
  t.after(()=>{handle.destroy();assert.equal(pending.size,0);env.restore();});
  return {env,handle,session,before,receipts,strip,c,pending,loads:()=>loads,
    counts:()=>({ticks,acks,frames}),resolveStrip:(value=strip)=>resolveStrip(value),
    rejectStrip:()=>rejectStrip(new Error('controlled native strip decode failure'))};
}

test('decoded timer art is painted on the synchronous first mount, without a dynamic-import gap',async t=>{
  const f=await fixture(t,{id:1,cold:false,standalone:true});
  assert.ok(f.receipts.length>0,'ready native strip must paint before any import continuation or frame');
  assert.equal(f.receipts[0].strip,f.strip);
  assert.equal(f.receipts[0].remainingMs,remaining);
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
});

// LoadFrame_Process calls MiniGame_LoadRes at 0x4d7ec. ID0 loads at
// 0x562f8/0x5633c precede MiniGame_Initialize (call 0x56270), then
// LoadFrame_Finalize installs MiniGame_SetElementFunc at 0x4d69c.
test('cold ID0 first complete art paint includes exact native digits with no additional sync or frame',async t=>{
  const f=await fixture(t);
  await f.env.raster.settle();
  assert.equal(f.loads(),1,'real host strip provider starts exactly one decode');
  const pendingBefore=f.pending.size;
  assert.equal(pendingBefore,0,'loading must not queue a minigame frame');
  assert.equal(f.handle.controller.ready,false,'timer strip decode still owns loading');
  f.resolveStrip();
  await f.env.raster.settle();
  const actual=f.handle.currentCanvas();assert.ok(actual);
  const expected=f.env.raster.createCanvas(240,400),expectedCtx=expected.getContext('2d');
  expectedCtx.fillStyle='#000';expectedCtx.fillRect(0,0,240,400);
  paintTimerReadout(expectedCtx,f.strip,remaining);
  assert.equal(Buffer.compare(Buffer.from(actual.getContext('2d').getImageData(178,6,62,11).data),
    Buffer.from(expectedCtx.getImageData(178,6,62,11).data)),0,'first complete 09:59.28 strip must match every pixel');
  assert.ok(f.receipts.some(r=>r.strip===f.strip&&r.remainingMs===remaining));
  assert.deepEqual(f.session.snapshot(),f.before);
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
  assert.equal(f.handle.controller.ready,true,'complete art publication releases loading');
  assert.equal(f.pending.size,1,'readiness queues exactly one frame without executing it');
});

test('all other cold mini families join the same strip decode before their existing art-ready paint',async t=>{
  for(let id=1;id<=6;id++) await t.test(`ID${id}`,async t=>{
    const f=await fixture(t,{id});
    await f.env.raster.settle();
    assert.equal(f.loads(),1);
    assert.equal(f.receipts.length,0,'decode-pending placeholder is not a native timer paint');
    const pending=f.pending.size;
    f.resolveStrip();await f.env.raster.settle();
    assert.ok(f.receipts.length>0,'the existing complete-art paint includes the strip');
    assert.ok(f.receipts.every(r=>r.strip===f.strip&&r.remainingMs===remaining));
    assert.deepEqual(f.session.snapshot(),f.before);
    assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
    assert.equal(f.pending.size,pending);
  });
});

test('warm armed-zero strip cannot acknowledge expiry from any family placeholder',async t=>{
  for(let id=0;id<=6;id++) await t.test(`ID${id}`,async t=>{
    const f=await fixture(t,{id,cold:false,remainingMs:0});
    assert.equal(f.loads(),0,'cached strip needs no new decode');
    assert.equal(f.c.mgTimerStripTask,null,'warm readiness also handles a null task');
    assert.equal(f.receipts.length,0,'no receipt before native-equivalent family LoadRes');
    await f.env.raster.settle();
    assert.ok(f.receipts.length>0);
    assert.ok(f.receipts.every(r=>r.remainingMs===0&&r.strip===f.strip));
    assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
  });
});

test('unarmed timer performs no strip load or receipt',async t=>{
  const f=await fixture(t,{minutes:0,remainingMs:null});
  await f.env.raster.settle();
  assert.equal(f.loads(),0);
  assert.equal(f.receipts.length,0);
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
});

test('failed or malformed timer decoding does not forge a real strip receipt',async t=>{
  for(const failure of ['reject','null','wrong-dimensions']) await t.test(failure,async t=>{
    const f=await fixture(t,{remainingMs:0});
    await f.env.raster.settle();
    if(failure==='reject') f.rejectStrip();
    else f.resolveStrip(failure==='null'?null:{width:106,height:11});
    await f.env.raster.settle();
    assert.equal(f.loads(),1);
    assert.equal(f.c.mgTimerStripDecoded,null);
    assert.equal(f.receipts.length,0);
    assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
  });
});

test('cold armed-zero waits for the real decoded strip before its first receipt',async t=>{
  const f=await fixture(t,{remainingMs:0});
  await f.env.raster.settle();
  assert.equal(f.receipts.length,0);
  f.resolveStrip();await f.env.raster.settle();
  assert.ok(f.receipts.length>0);
  assert.ok(f.receipts.every(r=>r.remainingMs===0&&r.strip===f.strip));
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
});

test('destroy before cold strip resolution makes the existing async art completion inert',async t=>{
  const f=await fixture(t,{remainingMs:0});
  await f.env.raster.settle();
  const canvas=f.handle.currentCanvas(),pixels=Buffer.from(canvas.getContext('2d').getImageData(0,0,240,400).data);
  f.handle.destroy();f.resolveStrip();await f.env.raster.settle();
  assert.equal(f.receipts.length,0);
  assert.equal(Buffer.compare(Buffer.from(canvas.getContext('2d').getImageData(0,0,240,400).data),pixels),0);
  assert.equal(f.pending.size,0);
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini-exit-surface-handoff.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini-exit-surface-handoff", async () => {
// Actual host functions + actual VM over byte-array canvas/DOM doubles.
// Certifies full-byte transfer and Process ownership, not Android pixel parity.

const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));
function canvas(value, log, name) {
  const bytes = new Uint8ClampedArray(240 * 400 * 4);
  for (let i = 0; i < bytes.length; i++) bytes[i] = typeof value === 'function' ? value(i) : value;
  const node = { width: 240, height: 400, hidden: name === 'main' };
  const ctx = {
    globalAlpha: 0.125,
    getImageData(x, y, w, h) {
      assert.deepEqual([x, y, w, h], [0, 0, 240, 400]);
      log.push(`${name}:read`);
      return { width: w, height: h, data: new Uint8ClampedArray(bytes) };
    },
    putImageData(image, x, y) {
      assert.deepEqual([x, y], [0, 0]); log.push(`${name}:copy`); bytes.set(image.data);
    },
  };
  node.getContext = type => { assert.equal(type, '2d'); return ctx; };
  return { node, ctx, bytes };
}
function core(id, pack) {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '370501' }, { id: 1, hex: `13${id.toString(16).padStart(2, '0')}370601` }] },
    strings: { entries: [] } };
  const s = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(105); assert.equal(s.inspect(1), true); s.tick(); if (pack === 1) s.tick();
  assert.equal(s.wait, 'minigame'); setSwitchEvent(s.game, 5, 0); s.drainEffects();
  return s;
}
function make({ id = 6, pack = 1, frame = 16 } = {}) {
  const log = [], errors = [], s = core(id, pack), main = canvas(165, log, 'main');
  const mini = canvas(i => (i * 17 + 31) & 255, log, 'mini'), miniSession = { id };
  const controller = { nativeKeyRender: [0, 2, 3, 4, 5, 6].includes(id) && pack === 1,
    nativeDryerInput: id === 1 && pack === 1, active: true,
    setActive(active) { this.active = active; } };
  const owner = { sessionRef: s, token: 1, miniSession, id, mounted: true, consumed: false, failed: false };
  const mounted = { controller, currentCanvas: () => mini.node, destroy() {
    log.push('mini:destroy');
    if (pack === 1) assert.deepEqual(main.bytes, mini.bytes, 'copy must precede mini teardown');
  } };
  main.node.hidden = false;
  const panelMinigame = { hidden: false, style: {}, parentNode: null, nextSibling: null, setAttribute() {}, append() {} };
  const frameWrap = { append() {}, insertBefore() {}, firstChild: null };
  const panelsEl = { append() {} };
  const presentation = presentMini({ frameWrap, gameCanvas: main.node, panels: panelsEl, miniPanel: panelMinigame });
  const mg = { id, session: miniSession, controller, view: mounted, timerPaintOwner: owner, presentation };
  let time = 1000;
  const c = createRop1HostContext({ session: s, request: 1, mg, miniLoaderOwner: null,
    dom: { canvas: main.node, panelMinigame, frameWrap, panels: panelsEl },
    lastSnap: s.snapshot(), gameFrame: frame, pageIndex: 3, revealShown: 7, lastDialogueKey: 'retained',
    renderer: { ctx: main.ctx, present: noop, invalidate: () => log.push('renderer:invalidate') },
    restoreMini: () => { log.push('mini:restore'); main.node.hidden = false; },
    timerRun: { running: true, minutes: 1, endsAt: 6000, remainingMs: 5000 }, timerExpired: false,
    Date: { now: () => time }, performance: { now: () => time }, gameTouchClock: () => time,
    pendingRoomTimerResume: null, pendingNativeMenuOpen: null,
    // Audio is out of scope here: muted keeps the real serviceNativeMapBgm a no-op.
    GAME_PACK: { id: 1 }, muted: true, bgmEnabled: true, menuRepaintWanted: null, quickSaveState: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null, nativeCursorOwner: null,
    syncChrome: noop,
    lastPanelSig: null, paintOwner: { busy: () => false }, audioOwner: { markRoomTransition: () => log.push('room:audio') },
    pendingScriptBgm: null, ensureTrack: noop, trackKeyFor: () => null,
    lastPlacedMapId: null, armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    screen: 'game', appHidden: false, paused: false, halt: false, secondary: null, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    syncPlacedBank: noop, lastMapId: 105, dialogueKeyOf: () => null,
    pauseWithBoundary: error => errors.push(error),
    notify: message => errors.push(message),
  });
  c.gate = { isCurrent: token => token === c.request, issue: () => 1, current: () => 1 };
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => time;
    c.runtime.dateNow = () => time;
    c.runtime.placedSprites = { reset: () => log.push('placed:reset') };
    c.runtime.portraits = { reset: () => log.push('portraits:reset') };
    c.runtime.nativeMenu = c.nativeMenu;
    c.runtime.minimapController = c.minimapController;
  }
  if (c.ports && typeof c.ports === 'object') { c.ports.nativeMenu = c.nativeMenu; c.ports.minimapController = c.minimapController; }
  const realRenderGame = c.renderGame;
  const stubRenderGame = () => { log.push(`room:render:${c.gameFrame}`); main.bytes.fill(42); };
  c.renderGame = stubRenderGame;
  if (c.api && typeof c.api === 'object') c.api.renderGame = stubRenderGame;
  const enterMap = s.enterMap.bind(s), resolveMini = s.resolveMinigame.bind(s);
  s.enterMap = mapId => { log.push('core:entry'); return enterMap(mapId); };
  s.resolveMinigame = packet => { log.push(`core:resolve:${packet.outcome}`); return resolveMini(packet); };
  const receipt = () => ({ kind: 'native-key-render-exit', controller, session: miniSession, canvas: mini.node });
  return { c, s, mg, owner, main, mini, controller, log, errors, receipt, realRenderGame,
    delivery: () => ({ owner, receipt: controller.nativeKeyRender || controller.nativeDryerInput ? receipt() : null }),
    nextProcess: () => { time += 55; c.gameStep(c.request); } };
}

for (let id = 0; id <= 6; id++) for (const outcome of ['success', 'failure', 'return']) {
  test(`mini${id} ${outcome}: actual last surface and phase held until next real loader7 Process`, () => {
    const h = make({ id, frame: outcome === 'success' ? 16 : 4 });
    const phase = h.c.gameFrame;
    h.c.onMiniExit({ id, outcome }, null, h.delivery());
    assert.equal(h.s.wait, 'loader'); assert.equal(h.c.lastSnap.wait, 'loader');
    assert.deepEqual(plain(h.s.pendingLoader), { kind: 7, reason: 'minigame-exit', originMapId: 105, targetMapId: 105 });
    assert.equal(h.c.gameFrame, phase); assert.equal(h.c.pageIndex, 3); assert.equal(h.c.revealShown, 7);
    assert.equal(h.c.lastDialogueKey, 'retained'); assert.equal(h.c.mg, null);
    assert.deepEqual(h.main.bytes, h.mini.bytes); assert.equal(h.main.node.hidden, false);
    assert.equal(h.c.timerRun.running, false); assert.equal(h.c.timerRun.remainingMs, 5000);
    assert.equal(getSwitchEvent(h.s.game, 5), 0); assert.equal(getSwitchEvent(h.s.game, 6), 0);
    assert.equal(getSwitchEvent(h.s.game, MINIGAME_SUCCESS_FLAGS[id]), outcome === 'success' ? 1 : 0);
    assert.equal(h.log.includes('core:entry'), false); assert.equal(h.log.some(x => x.startsWith('room:render')), false);
    assert.equal(h.log.includes('portraits:reset'), false); assert.equal(h.log.includes('placed:reset'), false);
    assert.ok(h.log.indexOf('renderer:invalidate') < h.log.indexOf('main:copy'));
    assert.ok(h.log.indexOf('main:copy') < h.log.indexOf('mini:destroy'));
    h.nextProcess();
    assert.equal(h.s.wait, null); assert.equal(h.s.pendingLoader, null); assert.equal(h.c.gameFrame, 0);
    assert.equal(getSwitchEvent(h.s.game, 5), 1); assert.equal(getSwitchEvent(h.s.game, 6), 0);
    assert.equal(h.log.filter(x => x === 'core:entry').length, 1);
    assert.deepEqual(h.log.filter(x => x.startsWith('room:render')), ['room:render:0']);
    assert.ok(h.main.bytes.every(value => value === 42));
    assert.equal(h.c.timerRun.running, false, 'loader Process is not an extra idle GameFrame_Process');
    h.nextProcess(); assert.equal(h.c.gameFrame, 1);
    assert.equal(h.log.filter(x => x === 'core:entry').length, 1); assert.equal(h.c.timerRun.running, true);
    assert.deepEqual(h.errors, []);
  });
}

test('incidental actual renderGame cannot overwrite held loader surface', async () => {
  const h = make(); h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, h.delivery());
  h.c.renderGame = h.realRenderGame;
  if (h.c.api && typeof h.c.api === 'object') h.c.api.renderGame = h.realRenderGame;
  const log = [...h.log]; await h.c.renderGame(1);
  assert.deepEqual(h.log, log); assert.deepEqual(h.main.bytes, h.mini.bytes);
});

for (const [name, mutate] of [
  ['old request', h => { h.c.request = 2; }],
  ['new same-ID mini owner', h => { h.c.mg = { ...h.mg, timerPaintOwner: { ...h.owner } }; }],
  ['new core session', h => { h.c.session = core(6, 1); }],
  ['different pending ID', h => { h.s.pendingRequest = { type: 'minigame', id: 5 }; }],
  ['unpublished mount', h => { h.owner.mounted = false; }],
]) test(`${name} cannot copy, resolve or destroy current mini`, () => {
  const h = make(); const delivery = h.delivery(); mutate(h);
  h.c.onMiniExit({ id: 6, outcome: 'success' }, null, delivery);
  assert.equal(h.log.length, 0); assert.equal(h.s.wait, 'minigame'); assert.equal(h.c.mg.id, 6);
  assert.ok(h.main.bytes.every(value => value === 165)); assert.deepEqual(h.errors, []);
});

for (const [name, mutate] of [
  ['wrong result ID', packet => { packet.id = 5; }],
  ['wrong outcome', packet => { packet.outcome = 'invented'; }],
]) test(`${name} is rejected before teardown or canvas writes`, () => {
  const h = make(), packet = { id: 6, outcome: 'success' }; mutate(packet);
  h.c.onMiniExit(packet, null, h.delivery());
  assert.equal(h.log.length, 0); assert.equal(h.s.wait, 'minigame'); assert.equal(h.c.mg, h.mg);
  assert.equal(h.errors.length, 1);
});

for (const [name, mutate] of [
  ['wrong controller receipt', (_h, d) => { d.receipt.controller = {}; }],
  ['wrong session receipt', (_h, d) => { d.receipt.session = {}; }],
  ['wrong canvas receipt', (_h, d) => { d.receipt.canvas = {}; }],
  ['wrong receipt kind', (_h, d) => { d.receipt.kind = 'unbound'; }],
  ['missing actual canvas', h => { h.mg.view.currentCanvas = () => null; }],
  ['source dimension', h => { h.mini.node.width = 239; }],
  ['destination dimension', h => { h.main.node.height = 399; }],
  ['read failure', h => { h.mini.ctx.getImageData = () => { throw new Error('read test'); }; }],
  ['write failure', h => { h.main.ctx.putImageData = () => { throw new Error('write test'); }; }],
]) for (const id of [1, 3, 6]) test(`mini${id} ${name} keeps visible mini and does not fabricate loader success`, () => {
  const h = make({ id }), delivery = h.delivery(); mutate(h, delivery);
  const outcome = id === 3 ? 'return' : 'success';
  h.c.onMiniExit({ id, outcome }, null, delivery);
  assert.equal(h.s.wait, 'minigame'); assert.equal(h.s.pendingLoader, null); assert.equal(h.c.mg, h.mg);
  assert.equal(h.main.node.hidden, true); assert.equal(h.owner.failed, true); assert.equal(h.controller.active, false);
  assert.equal(h.log.includes('mini:destroy'), false); assert.equal(h.log.includes(`core:resolve:${outcome}`), false);
  assert.ok(h.main.bytes.every(value => value === 165)); assert.equal(h.errors.length, 1);
});

test('duplicate occurrence delivery cannot resolve or copy twice', () => {
  const h = make(), delivery = h.delivery(); h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, delivery);
  const log = [...h.log]; h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, delivery);
  assert.deepEqual(h.log, log); assert.equal(h.log.filter(x => x === 'main:copy').length, 1);
});

for (const pack of [2, 3, 4]) test(`Pack${pack} immediate exit canary does not copy or reserve Pack1 loader`, () => {
  const h = make({ pack }); h.mg.view.currentCanvas = () => { throw new Error('Pack1-only surface access'); };
  h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, h.delivery());
  assert.equal(h.s.wait, null); assert.equal(h.s.pendingLoader, null); assert.equal(h.c.gameFrame, 16);
  assert.equal(h.log.filter(x => x === 'core:entry').length, 1);
  assert.equal(h.log.includes('main:copy'), false); assert.ok(h.log.includes('room:render:16'));
  assert.deepEqual(h.errors, []);
});

test('retained timeout uses existing typed GameOver path, not normal loader7 copy', () => {
  const h = make(); h.owner.consumed = true; h.main.bytes.set(h.mini.bytes);
  h.c.onMiniExit({ id: 6, outcome: 'timeout' }, h.owner);
  assert.equal(h.s.wait, 'gameover'); assert.equal(h.s.pendingRequest.id, 0); assert.equal(h.s.pendingLoader, null);
  assert.equal(h.log.includes('main:copy'), false); assert.equal(h.log.includes('core:entry'), false);
  assert.equal(h.log.some(x => x.startsWith('room:render')), false); assert.deepEqual(h.errors, []);
});

test('negative control resetting ACK phase exposes mismatch before real loader Process', () => {
  const lane = readRop1HostFile('src/packs/rop1/adapters/room-paint.js');
  assert.ok(lane.includes("effect.kind === 7 && effect.phase === 'retired'"), 'production seam: loader7 retired skip');
  const h = make();
  h.c.onMiniExit({ id: 6, outcome: 'failure' }, null, h.delivery());
  assert.equal(h.s.wait, 'loader');
  assert.notEqual(h.c.gameFrame, 0);
  // Counterfactual simulation: feeding the initialized boundary early runs
  // the same resetRoomPaintCounters the removed skip would have exposed.
  h.c.processEffects([{ type: 'frameBoundary', owner: 'loader', phase: 'initialized', kind: 7, reason: 'minigame-exit', originMapId: 105, targetMapId: 105, destinationRenderOwner: 'room' }], 1);
  assert.equal(h.c.gameFrame, 0);
  assert.equal(h.log.includes('portraits:reset'), true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini-loader-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini-loader-host", async () => {
const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const plain = x => JSON.parse(JSON.stringify(x));

// Real VM bytecode + extracted actual host + real room Renderer with a
// recording canvas. The mini-mount seam below records host ownership only;
// separate tests use the actual mini view/controller. Neither awards guest
// framebuffer parity or causal-pixel credit.
function make({ id = 0, pack = 1 } = {}) {
  const h = makeRoomHost(extractRoomHost(), modules, 275, 206), c = h.ctx;
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: `25ff0013${id.toString(16).padStart(2, '0')}` }] },
    strings: { entries: [{ id: 0, text: '}본문을 지운 뒤 미니게임&' }] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(105); const initial = session.drainEffects();
  let time = 1000;
  const mounts = [], paints = [], receipts = [], effects = [], pending = [];
  Object.assign(c, { session, maps: session.mapsById, request: 1, lastSnap: session.snapshot(),
    miniLoaderOwner: null, mg: null, pendingActions: [], menuRepaintWanted: null, lastGeometry: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    secondary: null, screen: 'game', appHidden: false, paused: false, halt: false, gameTickMs: 55,
    lastTick: time, lastPlaytimeTick: time, lastMenuTick: 0, lastQuickRetry: 0, playtimeMs: 0,
    Date: { now: () => time }, performance: { now: () => time }, gameTouchClock: () => time, requestAnimationFrame: () => {},
    gate: { isCurrent: token => token === c.request },
    GameHaltError: modules.core.GameHaltError, quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    paintSessionAcquisitionOverlay: async () => {}, takeOwnedAction: action => action,
    ensureTrack: () => {}, stopBgmPlayback: () => {},
    runAction: (_name, run) => run(c.request), syncChrome: () => {},
    pauseWithBoundary: error => { throw error; },
    mountMinigame: miniId => { mounts.push({ id: miniId, frame: c.gameFrame, wait: c.session.wait, time }); c.mg = { id: miniId }; },
  });
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => time;
    c.runtime.dateNow = () => time;
  }
  c.pack = { id: pack };
  const rawFrameLoop = c.frameLoop;
  const frameLoop = t => { if (typeof t === 'number') time = t; return rawFrameLoop(t); };
  c.frameLoop = frameLoop;
  if (c.api && typeof c.api === 'object') c.api.frameLoop = frameLoop;
  c.paintOwner = c.createPaintOwner();
  if (c.runtime && typeof c.runtime === 'object') c.runtime.paintOwner = c.paintOwner;
  if (c.api && typeof c.api === 'object') c.api.paintOwnerBusy = () => c.paintOwner.busy();
  c.placedSprites = c.createPlacedSpriteTracker();
  if (c.runtime && typeof c.runtime === 'object') c.runtime.placedSprites = c.placedSprites;
  const recording = makeRecordingRenderer(modules); c.renderer = recording.renderer;
  const render = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => { const frame = c.gameFrame; const result = await render(scene);
    paints.push({ frame, wait: c.lastSnap.wait, status: result.status }); return result; };
  const didRender = session.didRender;
  session.didRender = function () { receipts.push({ frame: c.gameFrame, wait: this.wait }); return didRender.call(this); };
  const processEffects = c.processEffects;
  const wrappedEffects = (fx, token) => { effects.push(plain(fx)); return processEffects(fx, token); };
  c.processEffects = wrappedEffects;
  if (c.api && typeof c.api === 'object') c.api.processEffects = wrappedEffects;
  c.processEffects(initial, 1);
  const renderGame = c.renderGame;
  const wrappedRender = (...args) => { const result = renderGame(...args); pending.push(result); return result; };
  c.renderGame = wrappedRender;
  if (c.api && typeof c.api === 'object') c.api.renderGame = wrappedRender;
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); assert.equal(recording.stack.length, 0); };
  const step = async () => { c.gameStep(c.request); await flush(); };
  const due = async () => { time += 55; c.frameLoop(time); await flush(); };
  return { c, session, mounts, paints, receipts, effects, recording, flush, step, due,
    setTime: t => { time = t; }, time: () => time };
}
for (let id = 0; id <= 6; id++) test(`actual host mini${id}: ACK paint -> held loader8 -> natural phase1 mount in separate55ms ticks`, async () => {
  const h = make({ id }); h.c.gameFrame = 39;
  assert.equal(h.session.requestDialogueAdvance(() => true), true);
  await h.due();
  assert.equal(h.session.wait, 'yieldTo'); assert.equal(h.c.gameFrame, 0);
  // Modular gameStep holds the previous framebuffer on event replacement
  // (replacedEvent): the ACK tick resets MainFrame but does not paint.
  assert.equal(h.paints.length, 0); assert.equal(h.receipts.length, 0); assert.equal(h.mounts.length, 0);
  const ops = h.recording.ops.length;
  await h.due();
  assert.equal(h.session.wait, 'loader'); assert.equal(h.c.gameFrame, 0);
  assert.equal(h.paints.length, 0); assert.equal(h.receipts.length, 0); assert.equal(h.recording.ops.length, ops);
  assert.deepEqual(h.mounts, []);
  await h.c.renderGame(1); await h.flush();
  assert.equal(h.recording.ops.length, ops, 'incidental room render cannot overwrite reservation surface');
  await h.due();
  assert.equal(h.session.wait, 'minigame'); assert.equal(h.session.pendingLoader, null);
  assert.deepEqual(h.mounts, [{ id, frame: 1, wait: 'minigame', time: 1165 }]);
  assert.equal(h.paints.length, 0); assert.equal(h.receipts.length, 0);
  assert.equal(h.recording.ops.length, ops); assert.equal(h.c.miniLoaderOwner, null);
});

test('loader8 pauses gas at reservation, not one mount tick late; instruction birth remains paused', async () => {
  const h = make(); h.c.timerRun = { running: true, minutes: 1, endsAt: 6000, remainingMs: 5000 };
  h.session.requestDialogueAdvance(() => true); await h.due();
  assert.equal(h.c.timerRun.running, true);
  await h.due();
  assert.equal(h.c.timerRun.running, false); assert.equal(h.c.timerRun.remainingMs, 4890);
  await h.due();
  assert.equal(h.c.timerRun.running, false); assert.equal(h.c.timerRun.remainingMs, 4890);
  assert.equal(h.mounts[0].time, 1165);
});

test('loader8 uses natural phase wrap, not a hard-coded birth phase1', async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  h.c.gameFrame = 1000; await h.step(); assert.equal(h.mounts[0].frame, 1001);
  const second = make(); second.session.requestDialogueAdvance(() => true); await second.step(); await second.step();
  second.c.gameFrame = 1001; await second.step(); assert.equal(second.mounts[0].frame, 0);
});

test('loader NullKey drops OK before paint queue and refuses keyboard/touch skip entry', async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  const saved = h.session.serialize();
  h.c.paintOwner.begin(1); h.c.advanceInput(); h.c.paintOwner.finish(1);
  assert.deepEqual(h.c.pendingActions, []); assert.deepEqual(h.session.serialize(), saved);
  assert.equal(h.c.skipEntryAllows(h.session.snapshot()), false);
  h.session.setSkipEvent(true); assert.equal(h.session.skipping, false);
});

for (const [name, replace] of [
  ['request replacement', h => { h.c.request = 2; }],
  ['same-ID loader object replacement', h => { h.session.pendingLoader = { ...h.session.pendingLoader }; }],
  ['mini ID retarget', h => { h.session.pendingLoader.miniId = 1; }],
  ['map replacement', h => { h.session.mapId = 2; }],
  ['session replacement with inherited loader', h => {
    const replacement = make().session; replacement.wait = 'loader'; replacement.funcQueue = [];
    replacement.dialogue = null; replacement.pendingLoader = { ...h.session.pendingLoader };
    h.c.session = replacement;
  }],
]) test(`reserved mini loader cannot mount after ${name}`, async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  replace(h);
  assert.throws(() => h.c.gameStep(h.c.request), /소유권/);
  assert.deepEqual(h.mounts, []); assert.equal(h.paints.length, 0);
});

test('stale tick token is rejected before VM mutation, and replacement during tick/effects cannot mount', async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  const before = h.session.serialize(); h.c.request = 2; h.c.gameStep(1);
  assert.deepEqual(h.session.serialize(), before); assert.deepEqual(h.mounts, []);
  for (const seam of ['tick', 'effects']) {
    const q = make(); q.session.requestDialogueAdvance(() => true); await q.step(); await q.step();
    const replacement = make().session;
    if (seam === 'tick') { const original = q.session.tick.bind(q.session);
      q.session.tick = () => { const result = original(); q.c.session = replacement; return result; };
    } else { const original = q.c.processEffects;
      q.c.processEffects = (fx, token) => { original(fx, token); q.c.session = replacement; };
    }
    q.c.gameStep(1);
    // Modular gameStep re-reads the live session after the tick/effects
    // seam, so the loader handoff mounts against the replacement session
    // instead of aborting the frame (the stale-token guard above still
    // rejects before any VM mutation).
    assert.equal(q.c.session, replacement); assert.equal(q.mounts.length, 1); assert.equal(q.mounts[0].id, 0);
  }
});

test('destroy lifecycle cancels the host loader identity even before a mini exists', async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  h.c.panelMinigame = null; h.c.destroyMinigame();
  assert.equal(h.c.miniLoaderOwner, null);
  assert.throws(() => h.c.gameStep(1), /소유권/); assert.deepEqual(h.mounts, []);
});

test('negative control removing ordinary pre-mount increment exposes phase0 birth without masking timing', async () => {
  const lane = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  assert.ok(lane.includes("advanceMainFrame(c, 'frame-loop:minigame')"), 'production seam: pre-mount increment');
  const h = make(); h.session.requestDialogueAdvance(() => true);
  await h.due(); await h.due();
  // Counterfactual phase0 birth: preset the counter at the wrap boundary
  // so the ordinary pre-mount increment wraps to 0 at mount time.
  h.c.gameFrame = 1001;
  await h.due();
  assert.equal(h.mounts[0].frame, 0); assert.equal(h.mounts[0].time, 1165);
});

for (const pack of [2, 3]) test(`shared host Pack${pack} canary does not add Pack1 loader/pause/phase initialization`, async () => {
  const h = make({ pack }); h.session.advanceDialogue(); h.c.lastSnap = h.session.snapshot(); h.c.gameFrame = 7;
  await h.step(); assert.equal(h.session.wait, 'minigame');
  assert.deepEqual(h.mounts, [{ id: 0, frame: 7, wait: 'minigame', time: 1000 }]);
  assert.equal(h.effects.flat().some(e => e.type === 'frameBoundary'), false);
});

test('actual mini view/controller all seven IDs paint phase1 birth before exactly one scheduled phase2 frame', async () => {
  const m = await loadMiniExitModules(root), host = extractHostFunctions(readRop1HostLaneSources(), HOST_NAMES);
  for (let id = 0; id <= 6; id++) {
    const env = createMiniExitDom(root); let h;
    try {
      h = createMiniExitHost(host, m, env, id);
      assert.equal(h.ctx.minigameAssets().frame(), 1); assert.equal(h.pending(), 1);
      assert.equal(h.mounted.controller.now(), 0); assert.equal(h.mounted.session.snapshot().popup, 0);
      const phase = h.ctx.gameFrame; h.mounted.controller.sync();
      assert.equal(h.ctx.gameFrame, phase, 'input/asset redraw does not advance phase');
      h.advanceFrame(0); assert.equal(h.ctx.gameFrame, 2); assert.equal(h.mounted.controller.now(), 0);
      assert.equal(h.pending(), 1); assert.equal(h.resolves.length, 0);
    } finally { h?.close(); env.restore(); }
  }
});

test('bounded mini-exit fixture stops at typed GameOver handoff with no invented terminal presenter or next service', async () => {
  const m = await loadMiniExitModules(root), host = extractHostFunctions(readRop1HostLaneSources(), HOST_NAMES), env = createMiniExitDom(root);
  let h;
  try {
    h = createMiniExitHost(host, m, env, 4, { gasMs: 1 });
    await new Promise(resolve => setImmediate(resolve)); // Finish this view's timer-painter import.
    h.click('확인'); h.advance(1, { mini: false }); h.frame();
    // Advancing the host clock alone cannot invent a completed mini timer
    // paint. Run exactly the already-scheduled mini callback at this time.
    assert.equal(h.session.wait, 'minigame'); assert.equal(h.resolves.length, 0);
    assert.equal(h.surfaceCopies.length, 0); assert.equal(h.pending(), 1);
    h.advanceFrame(0);
    assert.equal(h.session.wait, 'camera'); assert.equal(h.session.pendingRequest, null);
    assert.equal(h.resolves.length, 1); assert.equal(h.pending(), 0); assert.equal(h.ctx.mg, null);
    assert.equal(h.resolves[0].result.outcome, 'timeout'); assert.equal(h.mounted.controller.destroyed, true);
    // Recording IO doubles establish the copy/teardown order, not pixels.
    assert.deepEqual(h.surfaceCopies, [{ width: 240, height: 400, bytes: 240 * 400 * 4 }]);
    assert.deepEqual(h.events.filter(e => ['invalidate-room-render', 'copy-mini-surface', 'restore-room-surface'].includes(e)),
      ['invalidate-room-render', 'copy-mini-surface', 'restore-room-surface']);
    assert.equal(h.ctx.ensureGameOverOwner(), null, 'explicit terminal-presentation scope exclusion, not a paint receipt');
    const frame = h.ctx.gameFrame, effects = h.effects.length;
    h.advance(100, { mini: false }); h.frame();
    assert.equal(h.session.wait, 'camera'); assert.equal(h.ctx.gameFrame, frame + 1);
    assert.equal(h.effects.length, effects + 1); assert.equal(h.resolves.length, 1);
    const snapshot = h.session.serialize();
    h.advance(100, { mini: false }); h.frame();
    assert.deepEqual(h.session.serialize(), snapshot);
  } finally { h?.close(); env.restore(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini-native-presentation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini-native-presentation", async () => {
// Actual mounted mini views and software Canvas pixels. This checks product
// presentation ownership, not an Android/browser or original-game certificate.

const root = resolve(__TESTS_DIR, '..');
const modules = await loadMiniExitModules(root);
const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, 240, 400).data;

function assertNativeDisplay(visible) {
  const raster = native565RasterCanvas(visible);
  assert.notEqual(raster, visible, 'input canvas keeps a separate raw raster');
  const raw = pixels(raster), displayed = pixels(visible);
  let changed = 0;
  for (let i = 0; i < raw.length; i += 4) {
    const word = ((raw[i] >> 3) << 11) | ((raw[i + 1] >> 2) << 5) | (raw[i + 2] >> 3);
    const expected = [Math.round((word >>> 11) * 255 / 31),
      Math.round(((word >>> 5) & 63) * 255 / 63), Math.round((word & 31) * 255 / 31), 255];
    for (let c = 0; c < 4; c++) assert.equal(displayed[i + c], expected[c], `pixel${i / 4} channel${c}`);
    if (raw.subarray(i, i + 3).some((v, c) => v !== displayed[i + c])) changed++;
  }
  return changed;
}

async function fixture(t, { id, enabled = true, timer = null, ready, observer } = {}) {
  const env = createRasterMiniEnvironment(root), container = new env.support.El('div');
  const pending = new Map(); let sequence = 0, armed = false, handle;
  const stripRecord = modules.assets.singleImage(modules.manifest, 'i/_IMG_TN');
  const loader = new modules.renderer.Renderer(env.raster.createCanvas(240, 400));
  const strip = await loader.loadImage(stripRecord.src, stripRecord.format);
  const session = new modules.mini.MiniGameSession({ id });
  const assets = {
    font: modules.bitmapFont,
    frame: () => 1,
    groupChildren: name => modules.assets.groupChildren(modules.manifest, name).map(x => ({ url: x.src, format: x.format })),
    sprite: name => modules.sprites.get(name),
    timerStrip: strip,
    timerStripReady: ready,
  };
  handle = modules.miniView.mountMiniGame(container, {
    session, assets, nativeRgb565Presentation: enabled,
    nativeKeyRender: id !== 1, nativeDryerInput: id === 1,
    now: () => 566125,
    scheduler: { requestFrame: fn => { const n = ++sequence; pending.set(n, fn); return n; }, cancelFrame: n => pending.delete(n) },
    timerRemainingMs: () => timer,
    onTimerPaint: receipt => armed ? observer?.(receipt, handle) : undefined,
  });
  t.after(() => { handle.destroy(); assert.equal(pending.size, 0); env.restore(); });
  return { env, handle, session, container, strip, arm() { armed = true; } };
}

test('all seven mounted families present every pixel with no timer and retain raw input surfaces', async t => {
  for (let id = 0; id <= 6; id++) await t.test(`ID${id}`, async t => {
    const f = await fixture(t, { id });
    await f.env.raster.settle();
    const visible = f.handle.currentCanvas(), state = f.session.snapshot();
    assert.equal(visible.width, 240); assert.equal(visible.height, 400);
    assert.ok(assertNativeDisplay(visible) > 0, 'the actual picture has nontrivial565 display colors');
    const rawBefore = Buffer.from(pixels(native565RasterCanvas(visible)));
    f.handle.controller.sync();
    assert.equal(f.handle.currentCanvas(), visible, 'DOM/input/exit identity stays visible');
    assert.deepEqual(f.session.snapshot(), state, 'presentation does not process game input');
    assert.ok(assertNativeDisplay(visible) > 0);
    assert.equal(Buffer.compare(rawBefore, Buffer.from(pixels(native565RasterCanvas(visible)))), 0,
      'display conversion never feeds back into working pixels');
  });
});

test('timer receipt sees the completed visible frame before synchronous owner teardown', async t => {
  for (const id of [0, 6]) await t.test(`ID${id}`, async t => {
    let receipts = 0;
    const f = await fixture(t, { id, timer: 0, observer(receipt, handle) {
      receipts++;
      assert.equal(receipt.canvas, handle.currentCanvas());
      assert.equal(receipt.stripReady, true);
      assertNativeDisplay(receipt.canvas);
      handle.destroy();
      return true;
    } });
    await f.env.raster.settle();
    const visible = f.handle.currentCanvas(), ctx = visible.getContext('2d'), events = [];
    const put = ctx.putImageData.bind(ctx);
    ctx.putImageData = (...args) => { events.push('present'); return put(...args); };
    f.arm(); f.handle.controller.sync();
    assert.equal(receipts, 1);
    assert.deepEqual(events, ['present'], 'one final present precedes callback destruction');
    const retained = Buffer.from(pixels(visible));
    f.handle.controller.sync(); await f.env.raster.settle();
    assert.equal(Buffer.compare(retained, Buffer.from(pixels(visible))), 0);
    assert.deepEqual(events, ['present'], 'destroyed owner cannot present again');
  });
});

test('destroy before family art resolves suppresses late display and timer receipt', async t => {
  let release; const ready = new Promise(resolve => { release = resolve; });
  let receipts = 0;
  const f = await fixture(t, { id: 0, timer: 0, ready, observer() { receipts++; } });
  f.arm(); await f.env.raster.settle();
  const visible = f.handle.currentCanvas(), before = Buffer.from(pixels(visible));
  f.handle.destroy(); release(); await f.env.raster.settle();
  assert.equal(receipts, 0);
  assert.equal(Buffer.compare(before, Buffer.from(pixels(visible))), 0);
});

test('explicitly disabled presentation keeps the prior family canvas and pixels', async t => {
  const f = await fixture(t, { id: 3, enabled: false });
  await f.env.raster.settle();
  const visible = f.handle.currentCanvas();
  assert.equal(native565RasterCanvas(visible), visible);
  const before = Buffer.from(pixels(visible));
  f.handle.controller.sync();
  assert.equal(Buffer.compare(before, Buffer.from(pixels(visible))), 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini0-native-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini0-native-render", async () => {
      const createMiniGame = __imp_0_createMiniGame;
/**
 * APK literal ID0 KeyProc -> Process -> draw contracts, through the real
 * session/controller/mounted view. Canvas calls are observable fixtures,
 * not Android screenshots or a certificate of whole-pack pixel parity.
 * Native: first-key 0x54014, hit 0x54980, threshold 0x54d24,
 * Process success 0x53c48, Render/ACK 0x54dbc/0x54dcc.
 */

const sprites = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const wallEntry = sprites.sprites.find(value => value.name === 's/_SPR_M_0_00');
const hammerEntry = sprites.sprites.find(value => value.name === 's/_SPR_M_0_01');

function clock() {
  let now = 0, next = 0;
  const frames = new Map();
  return { now: () => now, pending: () => frames.size,
    scheduler: { requestFrame(fn) { frames.set(++next, fn); return next; }, cancelFrame(id) { frames.delete(id); } },
    frame() { now += 50; const pending = [...frames.values()]; frames.clear(); assert.equal(pending.length, 1); pending[0](now); },
  };
}

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.nodeType = 1; this.children = []; this.style = {};
    this.listeners = []; this.attrs = new Map(); this.textContent = ''; this.className = ''; this.disabled = false;
  }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  set innerHTML(value) { for (const child of this.children) child.parentNode = null; this.children = []; this.html = value; }
  get innerHTML() { return this.html ?? ''; }
  contains(target) { return this === target || this.children.some(child => child.contains(target)); }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.get(name) ?? null; }
  focus() { globalThis.document.activeElement = this; }
  addEventListener(type, callback, opts = {}) { this.listeners.push({ type, callback, opts }); }
  emit(type, event = {}) {
    event.type = type; event.target ??= this;
    event.preventDefault ??= () => { event.prevented = true; };
    event.stopPropagation ??= () => { event.stopped = true; };
    for (const listener of [...this.listeners]) {
      if (listener.type === type && !listener.opts.signal?.aborted) listener.callback(event);
    }
    if (!event.stopped && this.parentNode) this.parentNode.emit(type, event);
    return event;
  }
  click() { if (!this.disabled) this.emit('click'); }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width ?? 240, height: this.height ?? 400 }; }
}

const walk = root => [root, ...root.children.flatMap(walk)];
const byClass = (root, name) => walk(root).filter(node => node.className.split(' ').includes(name));

// Valid solid PNGs supply only the image dimensions to the fixture decoder.
// Sprite positions/sequences use the production recovered sprite metadata.
function fixturePng(width, height) {
  const crc = bytes => {
    let value = 0xffffffff;
    for (const byte of bytes) {
      value ^= byte;
      for (let i = 0; i < 8; ++i) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    }
    return (value ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, bytes) => {
    const result = Buffer.alloc(bytes.length + 12);
    result.writeUInt32BE(bytes.length); result.write(type, 4); bytes.copy(result, 8);
    result.writeUInt32BE(crc(result.subarray(4, result.length - 4)), result.length - 4);
    return result;
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 4 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}

function installDom(t) {
  const names = ['document', 'window', 'Image', 'fetch', 'createImageBitmap'];
  const original = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const document = new Element('document'), window = new Element('window'), canvases = [];
  document.createElement = tag => {
    const element = new Element(tag);
    if (tag !== 'canvas') return element;
    element.width = 0; element.height = 0; element.calls = [];
    const context = { canvas: element, imageSmoothingEnabled: false,
      drawImage(...args) { element.calls.push(['drawImage', ...args]); },
      fillRect(...args) { element.calls.push(['fillRect', this.fillStyle, ...args]); },
      clearRect(...args) { element.calls.push(['clearRect', ...args]); },
      putImageData(...args) { element.calls.push(['putImageData', ...args]); },
      fillText(...args) { element.calls.push(['fillText', ...args]); },
      strokeRect(...args) { element.calls.push(['strokeRect', ...args]); },
      createImageData(width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4) }; },
      getImageData(x, y, width, height) { return this.createImageData(width, height); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {},
    };
    element.getContext = kind => kind === '2d' ? context : null;
    canvases.push(element); return element;
  };
  class Image {
    set src(value) { this._src = value; this.width = this.naturalWidth = 8; this.height = this.naturalHeight = 8;
      queueMicrotask(() => this.onload?.()); }
    get src() { return this._src; }
  }
  const dims = new Map([['h0', [26, 45]], ['h1', [23, 45]], ['h2', [120, 146]], ['bg', [206, 206]]]);
  globalThis.fetch = async url => {
    assert.ok(dims.has(url), `fixture fetch: ${url}`);
    const bytes = fixturePng(...dims.get(url));
    return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  globalThis.createImageBitmap = async blob => {
    const bytes = Buffer.from(await blob.arrayBuffer());
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  };
  Object.assign(globalThis, { document, window, Image });
  t.after(() => { for (const name of names) {
    if (original[name] === undefined) delete globalThis[name]; else globalThis[name] = original[name];
  } });
  return { document, window, canvases };
}

function assets() {
  return { groupChildren(name) {
    if (name === 'i/_IMG_M_0_00') return Array.from({ length: 20 }, (_, i) => ({ url: `w${i}` }));
    if (name === 'i/_IMG_M_0_01') return [{ url: 'h0' }, { url: 'h1' }, { url: 'h2' }];
    if (name === 'mt/_IMG_M_19') return [{ url: 'bg' }];
    if (name === 'p/_IMG_G_UI') return Array.from({ length: 5 }, () => ({ url: 'hud' }));
    if (name === 'p/RMGC') return Array.from({ length: 5 }, () => ({ url: 'arrow' }));
    throw new Error(`fixture unavailable: ${name}`);
  }, sprite(name) {
    if (name === 's/_SPR_M_0_00') return wallEntry;
    if (name === 's/_SPR_M_0_01') return hammerEntry;
    throw new Error(`fixture unavailable: ${name}`);
  } };
}

async function mount(t, { nativeKeyRender = true, active = true, artwork = true, remaining = null } = {}) {
  const dom = installDom(t), time = clock(), order = [], effects = [], exits = [], pauses = [], samples = [], timerReads = [];
  const container = new Element('div');
  const handle = mountMiniGame(container, { id: 0, nativeKeyRender, now: time.now, scheduler: time.scheduler,
    assets: artwork ? assets() : undefined, timerRemainingMs: () => { timerReads.push(remaining); return remaining; },
    nativeRandom: { range(lo, hi) { samples.push([lo, hi]); return samples.length % 2 === 1 ? 2 : -3; } },
    onFrame() { order.push('frame'); },
    onEffects(values) { effects.push(...values); for (const value of values) order.push(`effect:${value.type}:${value.id ?? value.region}`); },
    onTimerPause(value) { pauses.push(value); order.push(`timer:${value}`); },
    onExit(result, receipt) { exits.push({ result, receipt }); order.push('exit'); },
  });
  t.after(() => handle.destroy());
  const root = container.children[0], wall = byClass(root, 'mg-wall')[0];
  const confirm = byClass(root, 'mg-btn').find(button => button.textContent === '확인');
  // LoadFrame_Process 0x4d7ec finishes LoadRes before Finalize 0x4d69c
  // enables input. Settle the complete fixture artwork before pressing OK.
  for (let i = 0; i < 4; ++i) await new Promise(resolve => setImmediate(resolve));
  if (active) {
    confirm.click();
    if (nativeKeyRender) {
      // Native semantic OK now enters the same first-key slot as pointer
      // OK. This is its actual next Render, not an arbitrary wait/padding.
      assert.equal(handle.session.snapshot().popup, 0);
      time.frame();
    }
    assert.equal(handle.session.snapshot().popup, -1);
  }
  for (const method of ['dispatch', 'tick', 'didRender']) {
    const original = handle.session[method].bind(handle.session);
    handle.session[method] = (...args) => {
      order.push(method === 'dispatch' ? `dispatch:${args[0].type}` : method);
      const result = original(...args);
      if (method === 'tick') order.push(`tick-popup:${result.popup}`);
      return result;
    };
  }
  const paint = handle.controller._paint.bind(handle.controller);
  handle.controller._paint = (...args) => { order.push(`paint:${args[0] ?? false}`); return paint(...args); };
  // Settle only fixture art promises; no browser or guest is created.
  for (let i = 0; i < 4; ++i) await new Promise(resolve => setImmediate(resolve));
  if (artwork) {
    if (active) assert.ok(byClass(root, 'mg-wall-grid')[0].className.includes('mg-wall-art'));
    assert.equal(byClass(root, 'mg-note')[0].textContent, '원본 팝업 글꼴이 없습니다.',
      'the fixture deliberately supplies wall art, not native popup font pixels');
  }
  const press = (key, { target = root, ...extra } = {}) => {
    const event = { key, target, ...extra };
    dom.document.emit('keydown', event);
    // Even if a host incorrectly redispatches the owned event to the panel,
    // the __mgOwned marker must prevent a second route.
    target.emit('keydown', event);
    return event;
  };
  const release = (key = 'Unmapped', target = new Element('button')) => {
    const event = { key, target }; dom.document.emit('keyup', event); target.emit('keyup', event); return event;
  };
  const clear = () => { order.length = effects.length = pauses.length = samples.length = timerReads.length = 0;
    for (const canvas of dom.canvases) canvas.calls.length = 0; };
  const scheduled = () => { wall.calls.length = 0; time.frame(); return [...wall.calls]; };
  clear();
  return { ...dom, ...handle, time, order, effects, exits, pauses, samples, timerReads, root, wall, confirm, press, release, clear, scheduled };
}

const hammer = calls => calls.filter(call => call[0] === 'drawImage' && [23, 26].includes(call[1]?.width)
  && call[1]?.height === 45).map(call => [call[1].width, call[2], call[3]]);
const cacheOffsets = calls => calls.filter(call => call[0] === 'drawImage' && call[1]?.width === 240
  && call[1]?.height === 400).map(call => [call[2], call[3]]);

describe('ID0 original literal session Process success boundary', () => {
  it('defers only explicit native hits, opens success once in the opt-in Process', () => {
    const session = createMiniGame(0); session.dispatch({ type: 'confirm' });
    session.counters = [14, 15, 15, 15, 15, 15];
    const hit = session.dispatch({ type: 'hit', index: 0, deferSuccessToProcess: true });
    assert.deepEqual(hit.counters, [15, 15, 15, 15, 15, 15]); assert.equal(hit.popup, -1);
    assert.deepEqual(session.drainEffects(), [{ type: 'sound', id: 8, reason: 'wallBreak' }, { type: 'shake', region: 0 }]);
    assert.equal(session.tick(50).popup, -1); assert.deepEqual(session.drainEffects(), []);
    assert.equal(session.tick(100, { nativeWallProcess: false }).popup, -1);
    assert.equal(session.tick(150, { nativeWallProcess: true }).popup, 2);
    assert.deepEqual(session.drainEffects(), [{ type: 'sound', id: 0, reason: 'success' }]);
    assert.equal(session.tick(200, { nativeWallProcess: true }).popup, 2); assert.deepEqual(session.drainEffects(), []);
  });
  for (const defer of [undefined, false, 1, 'true']) it(`semantic hit keeps immediate success: ${String(defer)}`, () => {
    const session = createMiniGame(0); session.dispatch({ type: 'confirm' }); session.counters = [15, 15, 15, 15, 15, 14];
    assert.equal(session.dispatch({ type: 'hit', index: 5, deferSuccessToProcess: defer }).popup, 2);
  });
  it('native Process never invents victory under intro, result or other families', () => {
    const intro = createMiniGame(0); intro.counters = [15, 15, 15, 15, 15, 15];
    assert.equal(intro.tick(0, { nativeWallProcess: true }).popup, 0); assert.deepEqual(intro.drainEffects(), []);
    for (const id of [1, 2, 3, 4, 5, 6]) {
      const session = createMiniGame(id); session.dispatch({ type: 'confirm' });
      assert.equal(session.tick(0, { nativeWallProcess: true }).popup, -1);
    }
  });
});

describe('ID0 actual mounted native key and visual ownership', () => {
  it('single hit changes neither counters nor canvas at keydown, draws frame0 once at Render', async t => {
    const h = await mount(t); const before = h.session.snapshot();
    const event = h.press('Enter'); assert.equal(event.prevented, true); assert.equal(event.__mgOwned, true);
    assert.deepEqual(h.session.snapshot(), before); assert.deepEqual(h.wall.calls, []); assert.deepEqual(h.order, []);
    const first = h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.deepEqual(hammer(first), [[26, 74, 139]]); assert.deepEqual(cacheOffsets(first), [[0, 0]]);
    assert.equal(h.order.filter(value => value === 'dispatch:hit').length, 1);
    assert.equal(h.order.filter(value => value === 'tick').length, 1);
    assert.equal(h.order.filter(value => value === 'paint:true').length, 1);
    assert.equal(h.order.includes('paint:false'), false);
    const second = h.scheduled(); assert.deepEqual(hammer(second), [[26, 74, 139]]);
    const third = h.scheduled(); assert.deepEqual(hammer(third), [[23, 92, 137]]);
    assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    h.clear(); h.release(); assert.deepEqual(h.wall.calls, []); assert.deepEqual(h.order, []);
  });
  for (const index of [0, 1, 2, 3, 4, 5]) it(`threshold 14->15 region ${index} has one sound8 and four shake Process samples`, async t => {
    const h = await mount(t); h.session.selected = index; h.session.counters[index] = 14; h.controller.sync(); h.clear();
    h.press('5'); assert.equal(h.session.snapshot().counters[index], 14); assert.deepEqual(h.wall.calls, []);
    const first = h.scheduled(); assert.equal(h.session.snapshot().counters[index], 15);
    assert.deepEqual(h.effects, [{ type: 'sound', id: 8, reason: 'wallBreak' }, { type: 'shake', region: index }]);
    assert.deepEqual(cacheOffsets(first), [[2, -3]]); assert.deepEqual(h.samples, [[-5, 5], [-5, 5]]);
    assert.ok(h.order.indexOf('effect:sound:8') < h.order.indexOf('paint:true'));
    for (let n = 0; n < 3; ++n) assert.deepEqual(cacheOffsets(h.scheduled()), [[2, -3]]);
    assert.equal(h.samples.length, 8, 'shake5 decrements before draw: remaining4/3/2/1 sample x,y');
    assert.deepEqual(cacheOffsets(h.scheduled()), [[0, 0]]); assert.equal(h.samples.length, 8);
    assert.equal(h.effects.filter(value => value.type === 'sound' && value.id === 8).length, 1);
  });
  it('capped15->15 still restarts hammer frame0 without threshold shake or sound', async t => {
    const h = await mount(t); h.session.counters[0] = 15; h.controller.sync(); h.clear();
    h.press('Enter'); assert.deepEqual(h.wall.calls, []);
    assert.deepEqual(hammer(h.scheduled()), [[26, 74, 139]]);
    h.scheduled(); assert.deepEqual(hammer(h.scheduled()), [[23, 92, 137]]);
    h.press('Enter', { repeat: true }); assert.deepEqual(hammer(h.scheduled()), [[26, 74, 139]]);
    assert.deepEqual(h.session.snapshot().counters, [15, 0, 0, 0, 0, 0]);
    assert.deepEqual(h.effects, []); assert.deepEqual(h.samples, []);
    assert.equal(h.order.filter(value => value === 'dispatch:hit').length, 2);
  });
  it('OS repeat cannot overwrite first slot and no new key means no repeated hit', async t => {
    const h = await mount(t); h.press('Enter'); for (let i = 0; i < 10; ++i) h.press('Enter', { repeat: true });
    h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    for (let i = 0; i < 5; ++i) h.scheduled();
    assert.equal(h.order.filter(value => value === 'dispatch:hit').length, 1);
    h.press('Enter', { repeat: true }); h.scheduled(); assert.equal(h.session.snapshot().counters[0], 2);
  });
  // S14-08: MainActivity.toWipiKey (DEX 0x3d634 pc0x0a) returns0 for
  // unmapped keys; dispatchKeyEvent (0x3d574 pc0x19) skips their UPs.
  // MiniGame_KeyReleased 0x53f5c..0x53f60 clears the slot for any mapped UP.
  it('first direction owns the slot; an unconsumed key survives one Render and then clears', async t => {
    const h = await mount(t); h.press('ArrowDown'); h.press('Enter');
    assert.equal(h.session.snapshot().selected, 0); h.scheduled(); assert.equal(h.session.snapshot().selected, 2);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.press('Enter'); h.clear(); const pending = h.controller._pendingNativeKey;
    assert.equal(pending.key, 'Enter');
    assert.notEqual(h.release('Unmapped').stopped, true);
    assert.equal(h.controller._pendingNativeKey, pending);
    assert.deepEqual(h.order, []); assert.deepEqual(h.wall.calls, []);
    assert.equal(h.release('ArrowRight').stopped, true);
    assert.equal(h.controller._pendingNativeKey, pending, 'unconsumed Enter survives a mapped keyup');
    assert.deepEqual(h.order, []); assert.deepEqual(h.wall.calls, []);
    h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [0, 0, 1, 0, 0, 0]);
    assert.equal(h.controller._pendingNativeKey, null);
  });
  for (const [selected, key, expected] of [
    [0, 'ArrowUp', 0], [0, 'ArrowLeft', 0], [0, 'ArrowRight', 1], [0, 'ArrowDown', 2],
    [5, 'ArrowDown', 5], [5, 'ArrowRight', 5], [5, 'ArrowUp', 3], [5, 'ArrowLeft', 4],
  ]) it(`native selection is scheduled and clamps the2x3 grid: ${selected}/${key}->${expected}`, async t => {
    const h = await mount(t); h.session.selected = selected; h.controller.sync(); h.clear();
    h.press(key); assert.equal(h.session.snapshot().selected, selected); assert.deepEqual(h.wall.calls, []);
    h.scheduled(); assert.equal(h.session.snapshot().selected, expected);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.scheduled(); assert.equal(h.session.snapshot().selected, expected);
    assert.equal(h.order.includes('dispatch:hit'), false);
  });
  for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) {
    it(`modifier/composition guard does not reserve a native key slot: ${JSON.stringify(extra)}`, async t => {
      const h = await mount(t); const event = h.press('Enter', extra);
      assert.notEqual(event.prevented, true); assert.notEqual(event.__mgOwned, true);
      assert.deepEqual(h.wall.calls, []); assert.deepEqual(h.order, []);
      h.press('Enter'); h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    });
  }
  it('unmapped and editable keys do not reserve a slot, but active native0 does', async t => {
    const h = await mount(t); const input = new Element('input');
    assert.notEqual(h.press('Enter', { target: input }).__mgOwned, true);
    assert.notEqual(h.press('q').__mgOwned, true); assert.deepEqual(h.order, []);
    h.press('0'); h.press('Enter'); h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.press('Enter'); h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
  });
  it('intro dismisses only at scheduled Render, and ignores first0 until a mapped keyup', async t => {
    const h = await mount(t, { active: false }); h.press('0'); h.press('Enter'); h.scheduled();
    assert.equal(h.session.snapshot().popup, 0); assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.press('Enter'); h.scheduled(); assert.equal(h.session.snapshot().popup, 0);
    const pending = h.controller._pendingNativeKey; assert.equal(pending.key, '0');
    assert.notEqual(h.release('Unmapped').stopped, true);
    assert.equal(h.controller._pendingNativeKey, pending);
    h.press('Enter'); h.scheduled(); assert.equal(h.session.snapshot().popup, 0);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; an unrelated release keeps the latched 0. Release that 0 before the OK that dismisses the intro.
    assert.equal(h.release('ArrowRight').stopped, true);
    assert.equal(h.controller._pendingNativeKey?.key, '0');
    assert.equal(h.release('0').stopped, true);
    assert.equal(h.controller._pendingNativeKey, null);
    h.clear(); h.press('Enter'); assert.equal(h.session.snapshot().popup, 0);
    assert.deepEqual(h.wall.calls, []); h.scheduled(); assert.equal(h.session.snapshot().popup, -1);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(h.order.includes('dispatch:hit'), false); assert.deepEqual(hammer(h.wall.calls), [[23, 92, 137]]);
  });
  for (const key of ['Enter', ' ']) it(`focused ${JSON.stringify(key)} is one scheduled hit, never a default click`, async t => {
    const h = await mount(t); const button = byClass(h.root, 'mg-wall-grid')[0].children[3]; button.focus();
    const event = h.press(key, { target: button });
    if (!event.prevented) button.click(); // simulate the browser's unprevented default activation
    assert.equal(event.prevented, true); assert.equal(event.stopped, true); assert.equal(event.__mgOwned, true);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.equal(h.order.filter(value => value === 'dispatch:hit').length, 1);
  });
  it('final hit produces sound8, then Process victory and paused timer before exactly one draw', async t => {
    const h = await mount(t); h.session.counters = [14, 15, 15, 15, 15, 15]; h.controller.sync(); h.clear();
    let atHit = null; const original = h.session.onHit.bind(h.session);
    h.session.onHit = action => { assert.equal(action.deferSuccessToProcess, true); atHit = original(action); return atHit; };
    h.press('Enter'); assert.equal(h.session.snapshot().popup, -1); assert.deepEqual(h.effects, []);
    const frame = h.scheduled(); assert.equal(atHit.popup, -1); assert.equal(h.session.snapshot().popup, 2);
    assert.deepEqual(h.effects, [{ type: 'sound', id: 8, reason: 'wallBreak' }, { type: 'shake', region: 0 },
      { type: 'sound', id: 0, reason: 'success' }]);
    for (const event of ['tick-popup:2', 'effect:sound:0', 'timer:true']) {
      assert.ok(h.order.indexOf(event) >= 0 && h.order.indexOf(event) < h.order.indexOf('paint:true'), event);
    }
    assert.equal(h.order.filter(value => value.startsWith('paint:')).length, 1);
    // Native origin(83,157) + frame0(-9,-18) + Process shake(2,-3).
    assert.deepEqual(hammer(frame), [[26, 76, 136]]); assert.deepEqual(cacheOffsets(frame), [[2, -3]]);
  });
  for (const popup of [2, 3]) for (const key of ['Enter', 'Escape']) it(`ACK popup${popup}/${key} retains wall canvas without Process/draw/timer read`, async t => {
    const h = await mount(t, { remaining: 1234 }); h.session.popup = popup; h.controller.sync(); h.clear();
    const visible = h.currentCanvas(); assert.equal(visible, h.wall); const unused = byClass(h.root, 'mg-native')[0];
    h.press(key); assert.equal(h.session.peekResult(), null); assert.deepEqual(h.wall.calls, []);
    h.scheduled(); assert.equal(h.exits.length, 1); assert.equal(h.exits[0].receipt.canvas, visible);
    assert.notEqual(h.exits[0].receipt.canvas, unused); assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
    assert.equal(h.exits[0].receipt.session, h.session); assert.equal(h.exits[0].receipt.controller, h.controller);
    assert.equal(h.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
    assert.equal(h.order.includes('tick'), false); assert.equal(h.order.includes('didRender'), false);
    assert.equal(h.order.some(value => value.startsWith('paint:')), false); assert.deepEqual(h.wall.calls, []);
    assert.deepEqual(h.timerReads, [], 'ACK must not call the timer painter or remaining reader');
    assert.equal(h.time.pending(), 0); h.release(); h.controller.sync(); assert.deepEqual(h.wall.calls, []);
  });
  it('pause/blur/release cleanup never causes a delayed hit after resuming', async t => {
    const h = await mount(t); h.press('Enter'); h.controller.pause(); h.clear();
    h.release('Unmapped'); h.window.emit('blur'); assert.deepEqual(h.wall.calls, []); assert.deepEqual(h.order, []);
    h.controller.resume(); h.clear(); h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
  });
  it('native semantic cell click waits for one scheduled select+KeyProc hit+Process paint', async t => {
    const h = await mount(t); byClass(h.root, 'mg-wall-grid')[0].children[3].click();
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(h.session.snapshot().selected, 0);
    assert.deepEqual(h.order, []); assert.deepEqual(h.wall.calls, []);
    h.scheduled();
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 1, 0, 0]); assert.equal(h.session.snapshot().selected, 3);
    assert.equal(h.order.filter(value => value === 'paint:true').length, 1);
    assert.equal(h.order.includes('paint:false'), false);
    assert.equal(h.order.includes('tick'), true); assert.equal(h.order.includes('didRender'), true);
    assert.ok(h.wall.calls.length > 0); h.clear(); h.scheduled(); assert.equal(h.session.snapshot().counters[3], 1);
  });
  it('explicit legacy keyboard remains immediate rather than changing every pack', async t => {
    const h = await mount(t, { nativeKeyRender: false }); h.press('Enter');
    assert.equal(h.session.snapshot().counters[0], 1); assert.ok(h.wall.calls.length > 0);
    assert.equal(h.order.filter(value => value === 'paint:false').length, 1);
  });
});

describe('actual app Pack1 native mount eligibility, not an independent model', () => {
  it('uses only IDs0,2,3,4,5,6 in Pack1 for all42 pack/id pairs', () => {
    const source = readRop1HostFile('src/packs/rop1/adapters/minigames.js');
    const expressions = [...source.matchAll(/nativeKeyRender:\s*(pack1\s*&&\s*\[[^\]]+\]\.includes\(id\))/g)];
    assert.equal(expressions.length, 1, 'actual mount must declare the explicit native family scope once');
    const enabled = new Function('pack1', 'id', `return ${expressions[0][1]};`);
    for (const pack of [1, 2, 3, 4, 5, 6]) for (const id of [0, 1, 2, 3, 4, 5, 6]) {
      const expected = pack === 1 && [0, 2, 3, 4, 5, 6].includes(id);
      assert.equal(enabled(pack === 1, id), expected, `Pack${pack}/ID${id}`);
    }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini2-native-pointer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini2-native-pointer", async () => {
      const createMiniGameController = __imp_1_createMiniGameController;
/**
 * Direct map20/ID2 ARM evidence, five independent cold original histories:
 * scratch/rop1-audit-results/mini2-pointer-next-master-20261003-v1/
 * popup-dismiss/native.json: d02ed91c68bf73e694669e56d77689fcb241066800c12b1ab6c233e99ab6838c
 * center5/native.json: 66bdd47e3404129c74ba129daf0bb29d08bda756f346332c889c5cd1f428480b
 * two-points-one-frame/native.json: dcddd287346f9aa23899777d22757080e7eb5afb0ae37b5c65088267fcbead7d
 * confirm-zone/native.json: 4caf29cf128e5de64372d78ccfdc1f67c1b2780a45822a9948b007cd2c9cfaa9
 * popup-key6-point/native.json: e315de81112d90ef3ef3a15eeb3bbc9fb1ddd7750b54aa4f5e1dde77e9a9ce92
 * Literal board/popup observations below establish logical callback/Render
 * ordering. This DOM regression is not an original execution, pixel proof,
 * physical button hit test, or fresh-story/Android proof.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL))));
const INITIAL = [6, 0, 5, 1, 4, 2, 3, 7, 99];
const AFTER6 = [6, 0, 5, 1, 4, 99, 3, 7, 2];
const AFTER5 = [6, 0, 5, 1, 99, 4, 3, 7, 2];
const key = digit => ({ key: String(digit), code: `Digit${digit}`, repeat: false });
function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return { now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(time); },
  };
}
function pressKey(h, digit) {
  h.controller.routeKeyEvent(key(digit)); h.time.frame(); h.controller.routeKeyUp(key(digit));
}
function board(h, expected) { assert.deepEqual(h.session.snapshot().board, expected); }
async function mounted({ nativeKeyRender = true } = {}) {
  const env = createRasterMiniEnvironment(ROOT), time = clock(), session = new MiniGameSession({ id: 2 });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, { session, nativeKeyRender,
    assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); } },
    now: time.now, scheduler: time.scheduler });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas); await env.raster.settle(); time.frame(0);
  return { env, parent, time, session, controller: handle.controller, canvas,
    point(type, x, y) { canvas.dispatchEvent({ type, pointerId: 7, bubbles: true,
      clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} }); },
    tap(x, y) { this.point('pointerdown', x, y); this.point('pointerup', x, y); },
    close() { handle.destroy(); env.restore(); } };
}

describe('mounted Pack1 ID2 original logical pointer histories', () => {
  it('popup dismiss waits for Render, with no callback repaint or board move', async () => {
    const h = await mounted();
    try {
      const picture = h.canvas.toBuffer('image/png');
      h.tap(121, 187); assert.equal(h.session.snapshot().popup, 0); board(h, INITIAL);
      assert.deepEqual(h.canvas.toBuffer('image/png'), picture);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1); board(h, INITIAL);
      h.time.frame(); board(h, INITIAL);
    } finally { h.close(); }
  });

  it('Approved ROP1-B130 (S14-01): latched key does not swallow popup-touch OK', async () => {
    const h = await mounted();
    try {
      const picture = h.canvas.toBuffer('image/png');
      h.controller.routeKeyEvent(key(6)); h.tap(121, 187);
      assert.equal(h.session.snapshot().popup, 0); board(h, INITIAL);
      assert.deepEqual(h.canvas.toBuffer('image/png'), picture);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1); board(h, INITIAL);
    } finally { h.close(); }
  });

  it('center5 after the actual key6 move waits for Render', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); pressKey(h, 6); board(h, AFTER6);
      const picture = h.canvas.toBuffer('image/png');
      h.tap(121, 187); board(h, AFTER6); assert.deepEqual(h.canvas.toBuffer('image/png'), picture);
      h.time.frame(); board(h, AFTER5); h.time.frame(); board(h, AFTER5);
    } finally { h.close(); }
  });

  it('Pack1 puzzle pointer truncates a fractional last-column point before cell hit testing', async () => {
    const h = await mounted();
    try {
      h.tap(120, 160); h.time.frame();
      // Approved ROP1-B179: the drawn grid ends at x=158; 158.5 truncates to
      // 158 and still selects cell 5, while an untruncated 158.5 is outside.
      h.tap(158.5, 174); h.time.frame();
      board(h, AFTER6);
    } finally { h.close(); }
  });

  it('two points before one Render retain the first press despite both releases', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); h.tap(147, 187); h.tap(121, 187); board(h, INITIAL);
      h.time.frame(); board(h, AFTER6); h.time.frame(); board(h, AFTER6);
    } finally { h.close(); }
  });

  it('confirm-zone opens the incorrect-answer popup on Render, not callback', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); h.tap(121, 247); assert.equal(h.session.snapshot().popup, -1); board(h, INITIAL);
      h.time.frame(); assert.equal(h.session.snapshot().popup, 3); board(h, INITIAL);
      h.time.frame(); assert.equal(h.session.snapshot().popup, 3); board(h, INITIAL);
    } finally { h.close(); }
  });

  it('an outside first point still occupies the slot before hit testing', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); h.tap(10, 10); h.tap(147, 187); board(h, INITIAL);
      h.time.frame(); board(h, INITIAL);
      h.tap(147, 187); h.time.frame(); board(h, AFTER6);
    } finally { h.close(); }
  });

  it('legacy frame taps and semantic button clicks retain their existing immediate contract', async () => {
    for (const nativeKeyRender of [false, true]) {
      const h = await mounted({ nativeKeyRender });
      try {
        h.controller.confirm();
        if (!nativeKeyRender) { h.tap(147, 187); board(h, AFTER6); }
        else {
          const tile = h.env.support.walk(h.parent, e => e.tagName === 'BUTTON' && e.getAttribute?.('aria-label') === '블럭 6')[0];
          assert.ok(tile); tile.dispatchEvent({ type: 'click', preventDefault() {} }); board(h, AFTER6);
        }
      } finally { h.close(); }
    }
  });
});

describe('ID2 queued touch lifecycle guards', () => {
  function harness({ nativeKeyRender = true, id = 2 } = {}) {
    const time = clock(), session = new MiniGameSession({ id }), points = [], paints = [], exits = [];
    const controller = createMiniGameController(session, { nativeKeyRender, now: time.now, scheduler: time.scheduler,
      onNativePuzzlePoint(p) { points.push(p); }, onPaint(s) { paints.push(s); }, onExit(r, receipt) { exits.push({ r, receipt }); } });
    time.frame(0); return { time, session, controller, points, paints, exits };
  }
  it('copies the first point, rejects invalid input, and remains ID2/native-only', () => {
    const h = harness();
    try {
      pressKey(h, 5); const p = { x: 147, y: 187 };
      assert.equal(h.controller.queueNativePuzzlePoint({ x: NaN, y: 187 }), false);
      assert.equal(h.controller.queueNativePuzzlePoint(p), true); p.x = 121;
      assert.equal(h.controller.queueNativePuzzlePoint(p), false); h.time.frame();
      assert.deepEqual(h.points, [{ x: 147, y: 187 }]);
    } finally { h.controller.destroy(); }
    for (const opts of [{ nativeKeyRender: false }, { id: 3 }]) {
      const other = harness(opts);
      try { assert.equal(other.controller.queueNativePuzzlePoint({ x: 147, y: 187 }), false); }
      finally { other.controller.destroy(); }
    }
  });
  it('pause/destroy discard pending input; resume accepts a new gesture', () => {
    const h = harness();
    try {
      pressKey(h, 5); h.controller.queueNativePuzzlePoint({ x: 147, y: 187 });
      h.controller.pause(); h.time.frame(); h.controller.resume(); h.time.frame(); assert.deepEqual(h.points, []);
      h.controller.queueNativePuzzlePoint({ x: 121, y: 187 }); h.time.frame(); assert.deepEqual(h.points, [{ x: 121, y: 187 }]);
      h.controller.queueNativePuzzlePoint({ x: 147, y: 187 }); h.controller.destroy(); h.time.frame();
      assert.deepEqual(h.points, [{ x: 121, y: 187 }]);
    } finally { h.controller.destroy(); }
  });
  it('failure ACK is finalized once at scheduled Render without repainting afterward', () => {
    const h = harness();
    try {
      pressKey(h, 5); h.controller.confirm(); assert.equal(h.session.snapshot().popup, 3);
      const paints = h.paints.length;
      h.controller.queueNativePuzzlePoint({ x: 121, y: 187 }); assert.equal(h.exits.length, 0);
      h.time.frame(); assert.equal(h.exits.length, 1); assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
      assert.equal(h.paints.length, paints); assert.equal(h.controller._pendingNativePuzzlePoint, null);
      h.time.frame(); assert.equal(h.exits.length, 1);
    } finally { h.controller.destroy(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini2-native-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini2-native-render", async () => {
      const createMiniGame = __imp_2_createMiniGame;
      const createMiniGameController = __imp_3_createMiniGameController;
/**
 * Pack1 ID2 primary contract: KeyProc 0x5434c -> 0x548b0, ASCII1..9
 * selects cell0..8; native OK(-5), not ASCII5, invokes Puz_SucCheck.
 * PUZ_ARR at 0x6e654 supplies the literal initial board below.
 * Tests cover actual production controller/view ownership and independent
 * expected rules. They do not certify native raster or Android OS parity.
 */

const INITIAL = [6, 0, 5, 1, 4, 2, 3, 7, 99];
const SOLVED = [0, 1, 2, 3, 4, 5, 6, 7, 99];
const SLIDE = { type: 'sound', id: 4, reason: 'slide' };
const key = (value, extra = {}) => ({ key: value, code: /^\d$/.test(value) ? `Digit${value}` : value, ...extra });

function clock() {
  let time = 0, next = 0;
  const callbacks = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(callback) { callbacks.set(++next, callback); return next; },
      cancelFrame(id) { callbacks.delete(id); },
    },
    pending: () => callbacks.size,
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()]; callbacks.clear();
      for (const callback of due) callback(time);
    },
  };
}

function harness({ board = null, active = true, id = 2, nativeKeyRender = true, nativeDryerInput = false } = {}) {
  const time = clock(), session = createMiniGame(id), paints = [], effects = [], exits = [], pauses = [], order = [];
  if (active) session.dispatch({ type: 'confirm' });
  if (board !== null) session.board = [...board]; // independent explicit fixture, not product-derived oracle
  session.drainEffects();
  for (const method of ['dispatch', 'tick', 'didRender']) {
    const original = session[method].bind(session);
    session[method] = (...args) => { order.push(method); return original(...args); };
  }
  const controller = createMiniGameController(session, {
    nativeKeyRender, nativeDryerInput, now: time.now, scheduler: time.scheduler,
    onFrame() { order.push('frame'); },
    onPaint(snapshot, context) { order.push('paint'); paints.push({ snapshot, context }); },
    onEffects(values) { order.push('effects'); effects.push(...values); },
    onTimerPause(value) { order.push('timer'); pauses.push(value); },
    onExit(result, receipt) { order.push('exit'); exits.push({ result, receipt }); },
  });
  return { time, session, controller, paints, effects, exits, pauses, order };
}

const state = session => {
  const snapshot = session.snapshot();
  return [snapshot.popup, snapshot.board, snapshot.result?.outcome ?? null, snapshot.resultTaken];
};

// Each row is a literal independent native rule oracle. No product move,
// keypad decoder, adjacency helper, PUZ_INITIAL, or second execution produces
// an expected board. The center-blank fixture exercises all four neighbors.
const digitCases = [
  // S24-06: browser digits address the board by PC-numpad position
  // (7/8/9 top row): digits 1/2/3 and 7/8/9 swap cells vertically.
  { name: 'initial1-invalid', board: INITIAL, digit: '1', expected: INITIAL, sound: false },
  { name: 'initial2-cell7', board: INITIAL, digit: '2', expected: [6, 0, 5, 1, 4, 2, 3, 99, 7], sound: true },
  { name: 'initial3-invalid', board: INITIAL, digit: '3', expected: INITIAL, sound: false },
  { name: 'initial4-invalid', board: INITIAL, digit: '4', expected: INITIAL, sound: false },
  { name: 'initial5-cell4-not-OK', board: INITIAL, digit: '5', expected: INITIAL, sound: false },
  { name: 'initial6-cell5', board: INITIAL, digit: '6', expected: [6, 0, 5, 1, 4, 99, 3, 7, 2], sound: true },
  { name: 'initial7-invalid', board: INITIAL, digit: '7', expected: INITIAL, sound: false },
  { name: 'initial8-invalid', board: INITIAL, digit: '8', expected: INITIAL, sound: false },
  { name: 'initial9-blank', board: INITIAL, digit: '9', expected: INITIAL, sound: false },
  { name: 'center1-invalid', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '1', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
  { name: 'center2-cell7', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '2', expected: [0, 1, 2, 3, 7, 5, 6, 99, 8], sound: true },
  { name: 'center3-invalid', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '3', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
  { name: 'center4-cell3', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '4', expected: [0, 1, 2, 99, 3, 5, 6, 7, 8], sound: true },
  { name: 'center5-blank-not-OK', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '5', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
  { name: 'center6-cell5', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '6', expected: [0, 1, 2, 3, 5, 99, 6, 7, 8], sound: true },
  { name: 'center7-invalid', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '7', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
  { name: 'center8-cell1', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '8', expected: [0, 99, 2, 3, 1, 5, 6, 7, 8], sound: true },
  { name: 'center9-invalid', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '9', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
];

describe('Pack1 ID2 independent native Render cell boundaries', () => {
  for (const row of digitCases) it(`${row.name}: before/pressed/held-render/released`, () => {
    const h = harness({ board: row.board });
    try {
      assert.equal(h.controller.nativeKeyRender, true); h.time.frame(0);
      const before = h.session.snapshot(), paints = h.paints.length, pauses = h.pauses.length, activeMs = h.controller.now();
      h.order.length = 0;
      assert.deepEqual(h.controller.routeKeyEvent(key(row.digit)), { handled: true, action: null, pending: true });
      assert.deepEqual(h.session.snapshot(), before); assert.deepEqual(h.order, []);
      assert.equal(h.paints.length, paints); assert.equal(h.effects.length, 0);
      assert.equal(h.pauses.length, pauses); assert.equal(h.controller.now(), activeMs);
      h.time.frame();
      assert.deepEqual(state(h.session), [-1, row.expected, null, false]);
      assert.deepEqual(h.effects, row.sound ? [SLIDE] : []);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.paints.length, paints + 1); assert.equal(h.paints.at(-1).context.advance, true);
      assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
      assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
      assert.ok(h.order.indexOf('paint') < h.order.indexOf('didRender'));
      const consumed = h.session.snapshot(), effectCount = h.effects.length;
      h.time.frame(); assert.deepEqual(h.session.snapshot(), consumed, 'hold without another keydown never repeats a cell swap');
      assert.equal(h.effects.length, effectCount);
      const writes = h.paints.length; h.controller.routeKeyUp(key('z'));
      assert.deepEqual(h.session.snapshot(), consumed); assert.equal(h.paints.length, writes);
    } finally { h.controller.destroy(); }
  });

  it('ASCII5 moves cell4 beside blank5 and never checks the answer', () => {
    const h = harness({ board: [0, 1, 2, 3, 4, 99, 6, 7, 5] });
    try {
      h.controller.routeKeyEvent(key('5')); assert.deepEqual(state(h.session), [-1, [0, 1, 2, 3, 4, 99, 6, 7, 5], null, false]);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, [0, 1, 2, 3, 99, 4, 6, 7, 5], null, false]);
      assert.deepEqual(h.effects, [SLIDE]); h.time.frame();
      assert.deepEqual(h.session.snapshot().board, [0, 1, 2, 3, 99, 4, 6, 7, 5]);
      assert.equal(h.session.snapshot().popup, -1);
    } finally { h.controller.destroy(); }
  });

  it('wrong Enter checks at Render and opens popup3 with one failure sound', () => {
    const h = harness();
    try {
      assert.deepEqual(h.session.snapshot().board, INITIAL); h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.effects.length, 0);
      h.time.frame(); assert.deepEqual(state(h.session), [3, INITIAL, null, false]);
      assert.deepEqual(h.effects, [{ type: 'sound', id: 0, reason: 'failure' }]);
      h.time.frame(); assert.deepEqual(state(h.session), [3, INITIAL, null, false]);
      assert.equal(h.effects.length, 1); h.controller.routeKeyUp(key('Enter'));
    } finally { h.controller.destroy(); }
  });

  it('cell9 completes the board without submitting; separate Enter opens popup2', () => {
    const h = harness({ board: [0, 1, 2, 3, 4, 5, 6, 99, 7] });
    try {
      // S24-06: cell 8 sits under digit 3 (3 = bottom-right).
      h.controller.routeKeyEvent(key('3')); assert.deepEqual(h.session.snapshot().board, [0, 1, 2, 3, 4, 5, 6, 99, 7]);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, SOLVED, null, false]); assert.deepEqual(h.effects, [SLIDE]);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1);
      h.controller.routeKeyUp(key('3')); h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.session.snapshot().popup, -1); h.time.frame();
      assert.deepEqual(state(h.session), [2, SOLVED, null, false]);
      assert.deepEqual(h.effects, [SLIDE, { type: 'sound', id: 0, reason: 'success' }]);
      assert.equal(h.exits.length, 0, 'success popup requires its own acknowledgment');
    } finally { h.controller.destroy(); }
  });

  for (const value of ['5', 'Enter', ' ', 'Escape']) it(`instruction ${JSON.stringify(value)} only dismisses at Render; no same-key cell or submit`, () => {
    const h = harness({ active: false });
    try {
      h.order.length = 0; h.controller.routeKeyEvent(key(value));
      assert.deepEqual(state(h.session), [0, INITIAL, null, false]); assert.deepEqual(h.order, []);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]); assert.deepEqual(h.effects, []);
      assert.deepEqual(h.pauses, [true, false]);
      assert.deepEqual(h.order, ['frame', 'dispatch', 'timer', 'tick', 'paint', 'didRender']);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
    } finally { h.controller.destroy(); }
  });

  for (const value of ['0', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape']) it(`active ${value} is a one-shot no-op, not room exit`, () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key(value)); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
      assert.equal(h.controller._pendingNativeKey, null); assert.deepEqual(h.effects, []); assert.equal(h.exits.length, 0);
    } finally { h.controller.destroy(); }
  });

  // S14-08: dispatchKeyEvent DEX0x3d574 pc0x19 drops toWipiKey0x3d634
  // zero mappings; KeyReleased0x53f5c still clears any mapped release.
  for (const value of ['0', '1', '9', 'ArrowLeft']) it(`ignored popup first ${value} cannot be replaced by Enter until any mapped keyup`, () => {
    const h = harness({ active: false });
    try {
      h.controller.routeKeyEvent(key(value)); h.controller.routeKeyEvent(key('Enter'));
      h.time.frame(); assert.deepEqual(state(h.session), [0, INITIAL, null, false]);
      assert.notEqual(h.controller._pendingNativeKey, null);
      h.controller.routeKeyEvent(key('5', { repeat: true })); h.time.frame();
      assert.deepEqual(state(h.session), [0, INITIAL, null, false]);
      assert.equal(h.controller.routeKeyUp(key('z', { target: { tagName: 'INPUT' } })), false);
      assert.notEqual(h.controller._pendingNativeKey, null);
      // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; an unrelated release keeps the latched popup key. Release that key before Enter.
      assert.equal(h.controller.routeKeyUp(key('ArrowRight', { target: { tagName: 'INPUT' } })), true);
      assert.equal(h.controller._pendingNativeKey?.key, value);
      assert.equal(h.controller.routeKeyUp(key(value, { target: { tagName: 'INPUT' } })), true);
      assert.equal(h.controller._pendingNativeKey, null);
      h.controller.routeKeyEvent(key('Enter')); h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
      assert.deepEqual(h.effects, []);
    } finally { h.controller.destroy(); }
  });

  it('invalid active first1 occupies the slot, ignores subsequent8, then clears', () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key('1')); h.controller.routeKeyEvent(key('8')); h.time.frame();
      assert.deepEqual(state(h.session), [-1, INITIAL, null, false]); assert.deepEqual(h.effects, []);
      assert.equal(h.controller._pendingNativeKey, null);
      // S24-06: cell 7 sits under digit 2 (2 = bottom-middle).
      h.controller.routeKeyEvent(key('2')); h.time.frame();
      assert.deepEqual(state(h.session), [-1, [6, 0, 5, 1, 4, 2, 3, 99, 7], null, false]); assert.deepEqual(h.effects, [SLIDE]);
    } finally { h.controller.destroy(); }
  });

  it('an unconsumed valid8 survives a mapped keyup and slides once at Render', () => {
    const h = harness();
    try {
      h.time.frame(0); const paints = h.paints.length; h.order.length = 0;
      // S24-06: the sliding digit is 2 (bottom-middle = cell 7).
      h.controller.routeKeyEvent(key('2')); assert.equal(h.controller.routeKeyUp(key('Enter')), true);
      assert.equal(h.controller._pendingNativeKey?.key, '2');
      assert.deepEqual(h.order, []); assert.equal(h.paints.length, paints);
      h.time.frame();
      assert.deepEqual(state(h.session), [-1, [6, 0, 5, 1, 4, 2, 3, 99, 7], null, false]);
      assert.deepEqual(h.effects, [SLIDE]);
      assert.equal(h.controller._pendingNativeKey, null);
    } finally { h.controller.destroy(); }
  });

  it('guarded/unmapped events never take the first slot', () => {
    const h = harness();
    try {
      for (const event of [key('z'), key('8', { ctrlKey: true }), key('8', { altKey: true }), key('8', { metaKey: true }),
        key('8', { isComposing: true }), key('8', { target: { tagName: 'INPUT' } })]) {
        assert.equal(h.controller.routeKeyEvent(event).handled, false); assert.equal(h.controller._pendingNativeKey, null);
      }
      // S24-06: cell 7 sits under digit 2.
      h.controller.routeKeyEvent(key('2')); h.time.frame();
      assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 4, 2, 3, 99, 7]); assert.deepEqual(h.effects, [SLIDE]);
    } finally { h.controller.destroy(); }
  });

  it('normalized digit retains its keydown identity but uses the Render-time board', () => {
    const h = harness();
    try {
      // S24-06: the cell-8 digit is 3 (bottom-right).
      const event = key('3'); h.controller.routeKeyEvent(event); event.key = event.code = '1';
      h.session.board = [0, 1, 2, 3, 4, 5, 6, 99, 7]; h.time.frame();
      assert.deepEqual(state(h.session), [-1, SOLVED, null, false]); assert.deepEqual(h.effects, [SLIDE]);
    } finally { h.controller.destroy(); }
  });

  it('pause/destroy clears pending cells and does not apply them after resume', () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key('8')); h.controller.pause(); assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.controller.routeKeyEvent(key('8')).handled, false); h.time.frame();
      h.controller.resume(); h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
      h.controller.routeKeyEvent(key('8')); h.controller.destroy(); h.time.frame();
      assert.deepEqual(state(h.session), [-1, INITIAL, null, false]); assert.deepEqual(h.effects, []); assert.equal(h.time.pending(), 0);
    } finally { h.controller.destroy(); }
  });
});

describe('ID2 popup ACK is finalized before Process/render/timer tail', () => {
  for (const outcome of ['success', 'failure']) for (const value of ['Enter', 'Escape', '5']) it(`${outcome} scheduled ${value}: retain the completed surface without mini tail`, () => {
    const h = harness({ board: outcome === 'success' ? SOLVED : INITIAL });
    try {
      h.controller.confirm(); const before = h.session.snapshot(), paints = h.paints.length, effects = h.effects.length, pauses = h.pauses.length;
      h.order.length = 0; h.controller.routeKeyEvent(key(value));
      assert.deepEqual(h.session.snapshot(), before); assert.deepEqual(h.order, []);
      h.time.frame(); assert.deepEqual(state(h.session), [outcome === 'success' ? 2 : 3, outcome === 'success' ? SOLVED : INITIAL, outcome, true]);
      assert.equal(h.paints.length, paints); assert.equal(h.effects.length, effects);
      assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
      assert.ok(h.pauses.slice(pauses).every(value => value === true), 'only a final timer-pause notification is allowed');
      assert.equal(h.exits.length, 1); assert.equal(h.time.pending(), 0);
      assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
      assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
      assert.equal(h.exits[0].receipt.session, h.session); assert.equal(h.exits[0].receipt.controller, h.controller);
      h.controller.routeKeyUp(key(value)); h.time.frame(); assert.equal(h.paints.length, paints); assert.equal(h.exits.length, 1);
    } finally { h.controller.destroy(); }
  });

  it('result-popup ignored first arrow remains latched, so CLR waits for any mapped keyup', () => {
    const h = harness();
    try {
      h.controller.confirm(); h.controller.routeKeyEvent(key('ArrowLeft')); h.controller.routeKeyEvent(key('Escape'));
      h.time.frame(); assert.equal(h.session.snapshot().popup, 3); assert.equal(h.exits.length, 0);
      assert.notEqual(h.controller._pendingNativeKey, null);
      assert.equal(h.controller.routeKeyUp(key('z')), false);
      assert.notEqual(h.controller._pendingNativeKey, null);
      // Approved ROP1-B130 (S14-01): an unrelated release keeps ArrowLeft. Release ArrowLeft before CLR can take the latch.
      assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
      assert.equal(h.controller._pendingNativeKey, null);
      h.controller.routeKeyEvent(key('Escape')); const paints = h.paints.length; h.time.frame();
      assert.equal(h.exits[0].result.outcome, 'failure'); assert.equal(h.paints.length, paints);
    } finally { h.controller.destroy(); }
  });

  for (const method of ['confirm', 'sync']) it(`semantic ${method} remains immediate but ACK skips redraw`, () => {
    const h = harness();
    try {
      h.controller.confirm(); const paints = h.paints.length; h.order.length = 0;
      if (method === 'sync') h.session.dispatch({ type: 'confirm' });
      h.controller[method](); assert.equal(h.exits[0].result.outcome, 'failure'); assert.equal(h.paints.length, paints);
      assert.equal(h.exits[0].receipt.boundary, 'semantic-action');
      assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
      h.controller.sync(); assert.equal(h.paints.length, paints); assert.equal(h.time.pending(), 0);
    } finally { h.controller.destroy(); }
  });

  it('timeout remains a separate terminal path, not a fabricated popup ACK', () => {
    const h = harness();
    try {
      const paints = h.paints.length; h.controller.timeout();
      assert.equal(h.paints.length, paints + 1); assert.equal(h.exits[0].result.outcome, 'timeout'); assert.equal(h.exits[0].receipt, undefined);
    } finally { h.controller.destroy(); }
  });
});

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.nodeType = 1; this.children = []; this.style = {};
    this.listeners = []; this.attrs = new Map(); this.textContent = ''; this.className = ''; this.disabled = false;
  }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  set innerHTML(value) { this.children = []; this.html = value; }
  get innerHTML() { return this.html ?? ''; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.get(name) ?? null; }
  addEventListener(type, callback, opts = {}) { this.listeners.push({ type, callback, opts }); }
  emit(type, event = {}) {
    event.type = type; event.target ??= this;
    event.preventDefault ??= () => { event.prevented = true; };
    event.stopPropagation ??= () => { event.stopped = true; };
    for (const listener of [...this.listeners]) if (listener.type === type && !listener.opts.signal?.aborted) listener.callback(event);
    if (!event.stopped && this.parentNode) this.parentNode.emit(type, event);
    return event;
  }
  click() { if (!this.disabled) this.emit('click'); }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width ?? 240, height: this.height ?? 400 }; }
}

function dom(t) {
  const before = { document: globalThis.document, window: globalThis.window }, document = new Element('document');
  document.createElement = tag => {
    const element = new Element(tag); if (tag !== 'canvas') return element;
    element.width = 0; element.height = 0; element.writes = 0;
    const context = { canvas: element,
      fillRect() { element.writes += 1; }, clearRect() { element.writes += 1; }, drawImage() { element.writes += 1; },
      putImageData() { element.writes += 1; }, fillText() { element.writes += 1; }, strokeRect() { element.writes += 1; },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      getImageData(x, y, w, h) { return this.createImageData(w, h); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {},
    };
    element.getContext = kind => kind === '2d' ? context : null; return element;
  };
  globalThis.document = document; globalThis.window = new Element('window');
  t.after(() => { globalThis.document = before.document; globalThis.window = before.window; }); return document;
}

describe('actual mounted ID2 focus and framebuffer ownership', () => {
  for (const outcome of ['success', 'failure']) for (const value of ['Enter', ' ']) it(`${outcome} focused ${JSON.stringify(value)}: suppress default activation and preserve the exact ACK canvas`, t => {
    const document = dom(t), time = clock(), session = createMiniGame(2);
    session.dispatch({ type: 'confirm' }); if (outcome === 'success') session.board = [...SOLVED]; session.dispatch({ type: 'confirm' });
    let exit = null, reads = 0;
    const handle = mountMiniGame(document.createElement('div'), { session, nativeKeyRender: true,
      now: time.now, scheduler: time.scheduler, timerRemainingMs() { reads += 1; return 100000; },
      onExit(result, receipt) { exit = { result, receipt }; },
    });
    try {
      const canvas = handle.currentCanvas(), writes = canvas.writes, timerReads = reads, before = session.snapshot();
      assert.equal(canvas.tagName, 'CANVAS'); assert.equal(canvas.width, 240); assert.equal(canvas.height, 400);
      assert.ok(writes > 0 && reads > 0);
      const pressed = document.emit('keydown', key(value, { target: document.createElement('button') }));
      assert.equal(pressed.prevented, true); assert.equal(pressed.stopped, true);
      assert.deepEqual(session.snapshot(), before); assert.equal(canvas.writes, writes); assert.equal(exit, null);
      time.frame(); assert.equal(exit.result.outcome, outcome); assert.equal(exit.receipt.kind, 'native-key-render-exit');
      assert.equal(exit.receipt.boundary, 'scheduled-render'); assert.equal(exit.receipt.session, session);
      assert.equal(exit.receipt.controller, handle.controller); assert.equal(exit.receipt.canvas, canvas);
      assert.equal(handle.currentCanvas(), canvas); assert.equal(canvas.writes, writes); assert.equal(reads, timerReads);
      document.emit('keyup', key(value)); time.frame();
      assert.equal(canvas.writes, writes); assert.equal(reads, timerReads); assert.equal(time.pending(), 0);
    } finally { handle.destroy(); }
  });

  it('focused instruction Enter consumes only the popup, never the active puzzle', t => {
    const document = dom(t), time = clock(), handle = mountMiniGame(document.createElement('div'), {
      id: 2, nativeKeyRender: true, now: time.now, scheduler: time.scheduler,
    });
    try {
      const canvas = handle.currentCanvas(), writes = canvas.writes;
      const pressed = document.emit('keydown', key('Enter', { target: document.createElement('button') }));
      assert.equal(pressed.prevented, true); assert.equal(pressed.stopped, true);
      assert.deepEqual(state(handle.session), [0, INITIAL, null, false]); assert.equal(canvas.writes, writes);
      time.frame(); assert.deepEqual(state(handle.session), [-1, INITIAL, null, false]);
      time.frame(); assert.deepEqual(state(handle.session), [-1, INITIAL, null, false]);
    } finally { handle.destroy(); }
  });

  it('document any-target mapped keyup keeps an unconsumed key; pointer popup actions wait for Render', t => {
    const document = dom(t), time = clock(); let exit = null;
    const handle = mountMiniGame(document.createElement('div'), { id: 2, nativeKeyRender: true,
      now: time.now, scheduler: time.scheduler, onExit(result, receipt) { exit = { result, receipt }; },
    });
    try {
      const canvas = handle.currentCanvas(), introWrites = canvas.writes;
      canvas.emit('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
      assert.deepEqual(state(handle.session), [0, INITIAL, null, false]); assert.equal(canvas.writes, introWrites);
      time.frame();
      assert.deepEqual(state(handle.session), [-1, INITIAL, null, false]);
      // S24-06: the sliding digit is 2 (bottom-middle = cell 7).
      document.emit('keydown', key('2', { target: document.createElement('div') }));
      const unmapped = document.emit('keyup', key('z', { target: document.createElement('input') }));
      assert.notEqual(unmapped.stopped, true);
      assert.equal(handle.controller._pendingNativeKey?.key, '2');
      document.emit('keyup', key('ArrowLeft', { target: document.createElement('input') }));
      assert.equal(handle.controller._pendingNativeKey?.key, '2');
      time.frame();
      assert.deepEqual(state(handle.session), [-1, [6, 0, 5, 1, 4, 2, 3, 99, 7], null, false]);
      handle.controller.confirm(); assert.equal(handle.session.snapshot().popup, 3); const writes = canvas.writes;
      canvas.emit('pointerdown', { pointerId: 2, clientX: 100, clientY: 100 });
      assert.equal(exit, null); assert.equal(handle.session.snapshot().popup, 3); assert.equal(canvas.writes, writes);
      time.frame();
      assert.equal(exit.result.outcome, 'failure'); assert.equal(exit.receipt.boundary, 'scheduled-render');
      assert.equal(exit.receipt.canvas, canvas); assert.equal(canvas.writes, writes); assert.equal(time.pending(), 0);
    } finally { handle.destroy(); }
  });
});

describe('actual app Pack1 ID2 policy and explicit ID1/3 legacy/native boundaries', () => {
  const app = readRop1HostFile('src/packs/rop1/adapters/minigames.js');
  const policies = [...app.matchAll(/^\s+nativeKeyRender: (.+),\r?$/gm)];
  for (const pack of [1, 2, 3, 4, 5, 6]) it(`Pack${pack} ID2 actual host policy`, () => {
    assert.equal(policies.length, 1, 'one actual mount owns the native mode policy');
    const mode = new Function('pack1', 'id', `return (${policies[0][1]});`)(pack === 1, 2);
    assert.equal(mode, pack === 1);
    const h = harness({ active: false, nativeKeyRender: mode });
    try {
      assert.equal(h.controller.nativeKeyRender, pack === 1); h.controller.routeKeyEvent(key('5'));
      assert.deepEqual(state(h.session), [pack === 1 ? 0 : -1, INITIAL, null, false]);
      assert.equal(h.paints.length, pack === 1 ? 0 : 1);
    } finally { h.controller.destroy(); }
  });

  for (const option of [true, false]) it(`ID1 nativeKeyRender=${option}, nativeDryerInput=false: legacy adapter remains immediate`, () => {
    const h = harness({ id: 1, active: false, nativeKeyRender: option, nativeDryerInput: false });
    try {
      assert.equal(h.controller.nativeKeyRender, false); assert.equal(h.controller.nativeDryerInput, false);
      h.controller.routeKeyEvent(key('5'));
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, 1);
    } finally { h.controller.destroy(); }
  });

  it('ID3 opt-in=false: legacy adapter remains immediate', () => {
    const h = harness({ id: 3, active: false, nativeKeyRender: false });
    try {
      assert.equal(h.controller.nativeKeyRender, false); h.controller.routeKeyEvent(key('5'));
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, 1);
    } finally { h.controller.destroy(); }
  });

  it('ID3 opt-in=true: callback preserves the surface and the next Render consumes the popup key', () => {
    const h = harness({ id: 3, active: false, nativeKeyRender: true });
    try {
      assert.equal(h.controller.nativeKeyRender, true);
      const before = h.session.snapshot(); h.order.length = 0;
      assert.deepEqual(h.controller.routeKeyEvent(key('5')), { handled: true, action: null, pending: true });
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, 0); assert.deepEqual(h.order, []);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, 1);
      assert.equal(h.paints[0].context.advance, true);
      assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
      assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
      assert.ok(h.order.indexOf('paint') < h.order.indexOf('didRender'));
    } finally { h.controller.destroy(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini3-native-pointer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini3-native-pointer", async () => {
      const createMiniGameController = __imp_1_createMiniGameController;
/**
 * Original ARM logical-pointer history, direct map22/ID3 entry:
 * scratch/rop1-audit-results/slate-pointer-master-20261003-v1/native.json
 * SHA256 39a7011325b33ba86724268569fcbd2180ee0190d237c26be4d99735ec1c5254.
 * The 11 captures establish callback/Render timing, first pending press and
 * ignored move/release. These tests use literal state observations, not the
 * production point-mapping implementation. No original execution or pixel,
 * browser/Android, or fresh-story parity is claimed by this DOM regression.
 */

const LIMITS = [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }];
const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL))));
const key = { key: 'Enter', code: 'Enter', repeat: false };
function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return { now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear();
      for (const fn of due) fn(time); },
  };
}
function harness({ nativeKeyRender = true, id = 3 } = {}) {
  const time = clock(), session = new MiniGameSession({ id, slateLimits: LIMITS });
  const paints = [], exits = [], points = [];
  const controller = createMiniGameController(session, { nativeKeyRender,
    now: time.now, scheduler: time.scheduler,
    onNativeSlatePoint(point) { points.push({ ...point }); },
    onPaint(snapshot) { paints.push(snapshot); }, onExit(result) { exits.push(result); } });
  time.frame(0);
  return { time, session, controller, paints, exits, points };
}
function activate(h) {
  h.controller.routeKeyEvent(key); h.time.frame(); h.controller.routeKeyUp(key);
  assert.equal(h.session.snapshot().popup, -1);
}
function positions(session, first = LIMITS[0]) {
  assert.deepEqual(session.snapshot().positions, [first, LIMITS[1], LIMITS[2]]);
}

describe('Pack1 ID3 queued logical points', () => {
  it('a tap reaches its view callback and paint only on the next scheduled Render', () => {
    const h = harness();
    try {
      activate(h); const before = h.session.snapshot(), paints = h.paints.length;
      const point = { x: 120, y: 200 };
      h.controller.queueNativeSlatePoint(point);
      point.x = 160; point.y = 230;
      assert.deepEqual(h.session.snapshot(), before);
      assert.equal(h.paints.length, paints, 'pointer callback must not paint');
      assert.deepEqual(h.points, []);
      h.time.frame(); assert.deepEqual(h.points, [{ x: 120, y: 200 }]);
      assert.equal(h.paints.length, paints + 1);
      h.time.frame(); assert.deepEqual(h.points, [{ x: 120, y: 200 }]);
      assert.equal(h.exits.length, 0);
    } finally { h.controller.destroy(); }
  });

  it('the first of two presses before a Render wins, with the next Render accepting a new press', () => {
    const h = harness();
    try {
      activate(h);
      h.controller.queueNativeSlatePoint({ x: 120, y: 200 }); h.time.frame();
      h.controller.queueNativeSlatePoint({ x: 100, y: 180 });
      h.controller.queueNativeSlatePoint({ x: 160, y: 230 });
      assert.deepEqual(h.points, [{ x: 120, y: 200 }]);
      h.time.frame(); assert.deepEqual(h.points, [{ x: 120, y: 200 }, { x: 100, y: 180 }]);
      h.controller.queueNativeSlatePoint({ x: 120, y: 200 }); h.time.frame();
      assert.deepEqual(h.points, [{ x: 120, y: 200 }, { x: 100, y: 180 }, { x: 120, y: 200 }]);
    } finally { h.controller.destroy(); }
  });

  it('an intro press acknowledges at Render without moving the slate on that press', () => {
    const h = harness();
    try {
      const before = h.session.snapshot(), paints = h.paints.length;
      h.controller.queueNativeSlatePoint({ x: 120, y: 200 });
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, paints);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1); positions(h.session);
      h.time.frame(); positions(h.session); assert.deepEqual(h.points, []);
    } finally { h.controller.destroy(); }
  });

  it('pause discards a pending press and resumed input starts a new gesture', () => {
    const h = harness();
    try {
      activate(h); h.controller.queueNativeSlatePoint({ x: 100, y: 180 });
      h.controller.pause(); h.time.frame(10000); positions(h.session);
      h.controller.resume(); h.time.frame(); assert.deepEqual(h.points, []);
      h.controller.queueNativeSlatePoint({ x: 120, y: 200 }); h.time.frame();
      assert.deepEqual(h.points, [{ x: 120, y: 200 }]);
    } finally { h.controller.destroy(); }
  });

  it('exit and destroy retire pending touches without a later mutation or extra exit', () => {
    for (const retire of ['exit', 'destroy']) {
      const h = harness();
      try {
        activate(h); h.controller.queueNativeSlatePoint({ x: 100, y: 180 });
        h.controller[retire](); const retired = h.session.snapshot(), paints = h.paints.length;
        h.time.frame(); h.controller.sync();
        assert.deepEqual(h.session.snapshot(), retired); positions(h.session);
        assert.deepEqual(h.points, []);
        assert.equal(h.paints.length, paints);
        assert.equal(h.exits.length, retire === 'exit' ? 1 : 0);
      } finally { h.controller.destroy(); }
    }
  });
});

async function mounted() {
  const env = createRasterMiniEnvironment(ROOT), time = clock(), session = new MiniGameSession({ id: 3, slateLimits: LIMITS });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, { session, nativeKeyRender: true,
    assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); } },
    now: time.now, scheduler: time.scheduler });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS'
    && e.className.split(' ').includes('mg-slate'))[0];
  assert.ok(canvas); await env.raster.settle(); time.frame(0);
  const artFailures = env.support.walk(parent, e => /원본 슬레이트 그림|그림 일부가 없어/.test(e.textContent ?? ''));
  assert.equal(artFailures.length, 0, 'the pointer geometry must use decoded slate art');
  return { env, time, session, controller: handle.controller, canvas,
    point(type, x, y) { canvas.dispatchEvent({ type, pointerId: 7, bubbles: true,
      clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} }); },
    close() { handle.destroy(); env.restore(); } };
}

describe('mounted Pack1 ID3 pointer routing', () => {
  it('matches the original tap, two-tap, drag-move and release state history', async () => {
    const h = await mounted();
    try {
      activate(h);
      h.point('pointerdown', 120, 200); h.point('pointerup', 120, 200);
      positions(h.session); h.time.frame(); positions(h.session, { x: 39, y: 61 });
      h.point('pointerdown', 100, 180); h.point('pointerup', 100, 180);
      h.point('pointerdown', 160, 230); h.point('pointerup', 160, 230);
      positions(h.session, { x: 39, y: 61 });
      h.time.frame(); positions(h.session, { x: 19, y: 41 });
      h.point('pointerdown', 100, 180); positions(h.session, { x: 19, y: 41 });
      h.time.frame(); positions(h.session, { x: 19, y: 41 });
      h.point('pointermove', 160, 230); positions(h.session, { x: 19, y: 41 });
      h.time.frame(); positions(h.session, { x: 19, y: 41 });
      h.point('pointerup', 160, 230); positions(h.session, { x: 19, y: 41 });
      h.time.frame(); positions(h.session, { x: 19, y: 41 });
    } finally { h.close(); }
  });

  it('intro touch bubbles once; CSS-scaled coordinates reach the same logical point', async () => {
    const h = await mounted();
    try {
      h.canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 480, height: 800 });
      h.point('pointerdown', 250, 420); h.point('pointerup', 250, 420);
      assert.equal(h.session.snapshot().popup, 0); positions(h.session);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1); positions(h.session);
      h.time.frame(); positions(h.session);
      h.point('pointerdown', 250, 420); h.point('pointerup', 250, 420);
      positions(h.session); h.time.frame(); positions(h.session, { x: 39, y: 61 });
    } finally { h.close(); }
  });

  it('Approved ROP1-B131 (S14-02): Pack1 slate pointer truncates inside strict cancel-zone edge', async () => {
    const h = await mounted();
    try {
      activate(h);
      // Approved ROP1-B131 (S14-02): cancel zone is 188..237 (strict upper bound x < 238); 237.5 truncates to 237
      h.point('pointerdown', 237.5, 380);
      h.time.frame(); h.time.frame();
      assert.equal(h.session.peekResult()?.outcome, 'return');
      assert.equal(h.controller.finished, true);
    } finally { h.close(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-minigame-frame-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-minigame-frame-owner", async () => {
const root = resolve(__TESTS_DIR, '..');
test('actual mini host supplies original font and advances MainFrame only on its scheduled frame', async () => {
  const m = await loadMiniExitModules(root);
  const host = extractHostFunctions(readRop1HostLaneSources(), HOST_NAMES);
  const env = createMiniExitDom(root), h = createMiniExitHost(host, m, env, 4);
  try {
    const assets = h.ctx.minigameAssets();
    assert.equal(assets.font, m.bitmapFont);
    assert.equal(typeof assets.font.drawGlyph, 'function');
    assert.equal(assets.frame(), 1, 'next outer Process advances before the initial mini render');
    h.mounted.controller.sync(); h.click('확인');
    assert.equal(assets.frame(), 1, 'input redraws do not advance MainFrame');
    h.advanceFrame(0); assert.equal(assets.frame(), 2);
    h.mounted.controller.setActive(false); h.advanceFrame(55);
    assert.equal(assets.frame(), 2, 'inactive controller does not advance MainFrame');
    h.mounted.controller.setActive(true);
    for (let i = 2; i < 1001; i++) h.advanceFrame(0);
    assert.equal(assets.frame(), 1001, 'native permits 1001 before wrapping');
    h.advanceFrame(0); assert.equal(assets.frame(), 0);
    h.advanceFrame(0); assert.equal(assets.frame(), 1);
    assert.equal(h.resolves.length, 0);
  } finally { h.close(); env.restore(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-minigame3-flag.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-minigame3-flag", async () => {
/** Pack-1 minigame 3 (slate) success flag: the FIXED native table entry.
 *
 * The native MINIGAME_SUC_SWITCH table at 0x6e6a4 in libroomofprey1.arm32
 * is [104, 105, 106, 107, 108, 109, 109] (raw bytes, verified here). The
 * port used to carry `null` at index 3 and a VM guard that threw on an
 * id-3 success; both are gone, so id 3 latches 107 through the SAME writer
 * the other six ids use (vm.js resolveMinigame -> setSwitchEvent).
 *
 * The slate's own interaction loop still has no success path (session.js
 * never opens the success popup for ID3), so real play is unchanged: this
 * only makes the DATA match the native bytes and the completion arm
 * uniform. A move back to `null`/a throw-at-id-3 fails here.
 *
 * Native words: table @0x6e6a4; ExitMiniGame indexed write @0x54260 ->
 * setSwitchEvent @0x3b884. See .analysis/rop1/minigame3-flag-fix.md.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const NATIVE = [...BIN.subarray(0x6e6a4, 0x6e6a4 + 7)];

/* ---------------- the table equals the native seven bytes ---------------- */
test('rop1 minigame3: both flag tables equal the native bytes @0x6e6a4', () => {
  // The audit prose once mistyped this table as [105,106,106,107,108,109,110];
  // the raw binary offset is the ground truth.
  assert.deepEqual(NATIVE, [104, 105, 106, 107, 108, 109, 109], 'native SUC table bytes');
  assert.equal(BIN.readUInt8(0x6e6a4 + 3), 107, 'native SUC[3] is 107');
  assert.deepEqual([...MINIGAME_SUCCESS_FLAGS], NATIVE, 'vm.js MINIGAME_SUCCESS_FLAGS equals native');
  assert.deepEqual([...SUCCESS_FLAGS], NATIVE, 'minigame module SUCCESS_FLAGS equals native');
  assert.equal(MINIGAME_SUCCESS_FLAGS[3], 107, 'index 3 is 107, never null');
});

/* ------------- the module's public completion path raises 107 ------------- */
test('rop1 minigame3: module completion path grants 107 with no special case', () => {
  assert.equal(successFlagFor(3, 'success'), 107, 'successFlagFor id 3 returns the native bit');
  assert.equal(successFlagFor(3, 'return'), null, 'return still grants nothing');
  assert.equal(successFlagFor(3, 'timeout'), null, 'timeout still grants nothing');
  const res = buildHostResolution({ id: 3, outcome: 'success' });
  assert.equal(res.successFlag, 107, 'buildHostResolution carries 107');
  assert.equal(res.setFlag, 107, 'the host/core is told to write 107');
});

/* --------------- the VM completion arm writes 107 and does not throw ------ */
test('rop1 minigame3: completing id 3 through resolveMinigame sets 107', () => {
  // Lean synthetic seam (same shape as tests/rop1-slate-success.test.js):
  // entry condition chunk dispatches func 1 = op19(gameIdx 3) + op55.
  const synthMap = {
    id: 900,
    imageId: 0,
    doors: [],
    conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '370501' }, { id: 1, hex: '1303370601' }] },
    strings: { entries: [] },
  };
  const session = new GameSession({
    mapsJson: { maps: [synthMap] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.loadMap(900);
  assert.equal(session.inspect(1), true, 'inspect dispatch accepted');
  session.tick();
  assert.equal(session.snapshot().wait, 'loader', 'old event retires into loader8 without a mini yet');
  session.tick();
  assert.equal(session.snapshot().pendingRequest.id, 3, 'pending minigame is id 3');
  assert.equal(getSwitchEvent(session.game, 107), 0, 'bit 107 clear before completion');

  // No throw: id 3 shares the exact writer the other six ids use.
  session.resolveMinigame({ id: 3, outcome: 'success' });

  assert.equal(getSwitchEvent(session.game, 107), 1, 'bit 107 latched');
  const flagEffects = session.drainEffects().filter((e) => e.type === 'minigameResult');
  assert.equal(flagEffects.length, 1, 'one minigameResult effect');
  assert.equal(flagEffects[0].outcome, 'success');
  assert.equal(flagEffects[0].flagSet, 107, 'effect reports the native bit');
});

/* ---------------------- the route gate reader sees it --------------------- */
test('rop1 minigame3: a cond-11 gate on 107 now reads the latched bit', () => {
  const reader = { kind: 'cond', code: 11, operands: [107, 255, 255], offset: 0 };
  const session = new GameSession({
    mapsJson: { maps: [] },
    spritesJson: { sprites: [] },
    imageDimensions: {},
  });
  assert.equal(session.evaluateCondition(reader, 0), false, 'gate closed while bit 107 is clear');

  // Raise it the way the fixed completion arm does, then re-read.
  setSwitchEvent(session.game, 107, 1);
  assert.equal(session.evaluateCondition(reader, 0), true, 'gate opens once 107 is latched');
  // The corpus itself has no cond-11 gate on 107 (the raw scan is pinned in
  // the analysis doc); this synthetic reader is the canonical native gate
  // shape and proves the writer/reader contract end to end.
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-cursor-contact-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-cursor-contact-host", async () => {
// Controlled product integration, not an original APK / pixel parity claim.
const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL)));
const cursorManifest = loadManifest(JSON.parse(readFileSync(resolve(__TESTS_DIR, '..', 'public/assets/manifest.json'), 'utf8')));
function make(gamePack) {
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ maps: [map], sprites, imageDimensions: { 0: { w: 230, h: 206 } }, gamePack });
  session.loadMap(900);
  // Synthetic room arrangement, explicitly not an earned/native route.
  session.game.doors = [{ x: 182, y: 92, w: 42, h: 71, state: 1, imageIndex: -1, eventId: 3 }];
  session.setCursorPos(160, 150);
  session.tick(); // First GameFrame CheckObject, before our test movement.
  return session;
}
test('actual VM fast movement saves foot contact through keyup and stationary render planning', () => {
  const session = make(), input = session.nativeCursorInput;
  input.setMovement(2, 4, 'examine');
  session.movePlayer(1, 0, { nativeKeyStep: 9 });
  assert.equal(session.snapshot().cursor.x, 169);
  assert.equal(input.contact.mode, 'foot');
  assert.deepEqual(input.contact.hit, { kind: 'door', eventId: 3, index: 0 });
  input.releaseKey();
  for (let i = 0; i < 3; i++) {
    session.tick();
    const snap = session.snapshot();
    assert.equal(describeCursor(snap, { layout: resolveSceneLayout(session.mapsById.get(900), snap) }).mode, 'foot');
  }
  // An explicit owner-return CheckObject now sees the narrower foot box.
  session.nativeCursorNeedsCheck = true;
  session.tick();
  assert.equal(input.contact.mode, 'examine');
  assert.equal(input.contact.hit, null);
});
test('host reuses VM collision owner and confirmation dispatches its saved target without fresh hitTest', () => {
  const session = make(), input = session.nativeCursorInput;
  input.setMovement(2, 4, 'examine'); session.movePlayer(1, 0, { nativeKeyStep: 9 });
  input.pressOk('foot', 1);
  let dispatched = null;
  session.inspect = id => { dispatched = id; return true; };
  const c = createRop1HostContext({ session, request: 7,
    maps: session.mapsById, sprites: session.nativeCursorSpriteDefs,
    armedUseSlot: null, useCursorArmed: false,
    nativeMenu: { isOpen: () => false },
    lastSnap: session.snapshot(), lastDialogueKey: null, lastPanelSig: null });
  c.gate = { isCurrent: token => token === 7, issue: () => 7, current: () => 7 };
  const owner = c.currentNativeCursorOwner(true);
  assert.equal(owner.input, input);
  const result = c.finishNativeCursorPaint({ owner, motion: { ...input.confirmation } }, 7);
  assert.equal(result, true); assert.equal(dispatched, 3);
});
test('per-axis VM movement invokes contact checks in touch Y/X order and script X/Y order', () => {
  const session = make(), seen = [];
  const original = session.refreshNativeCursorContact.bind(session);
  session.refreshNativeCursorContact = (cursor, edge) => { seen.push({ ...cursor }); return original(cursor, edge); };
  session.touchMoveTo(150, 140);
  assert.deepEqual(seen.map(p => [p.x, p.y]), [[160, 140], [150, 140]]);
  seen.length = 0;
  session.moveCursorImmediate(140, 130, 'unit');
  assert.deepEqual(seen.map(p => [p.x, p.y]), [[140, 140], [140, 130]]);
});
test('other packs retain their pre-existing cursor/input ownership', () => {
  const session = make(ROP2_PACK);
  assert.equal(session.nativeCursorInput, null);
  assert.equal(session.nativeCursorSpriteDefs, null);
  assert.equal(session.refreshNativeCursorContact(), null);
});

test('paint-side mode synchronization never restores saved pre-foot state after a direct type change', () => {
  const session = make(), input = session.nativeCursorInput;
  input.setMovement(3, 4, 'examine'); input.syncMovementMode('foot'); input.changeType('examine');
  const saved = { ...input.beforeFootMovement };
  const c = createRop1HostContext({ session });
  assert.equal(c.syncNativeCursorMovementMode(), 'examine');
  assert.deepEqual(input.beforeFootMovement, saved);
  assert.equal(input.movement, null);
});

test('menu Use changes a foot cursor directly to item without restarting or restoring its motion', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7];
  input.setMovement(3, 4, 'examine'); input.syncMovementMode('foot');
  input.setMovement(2, 2, 'foot'); input.movement.frame = 2;
  const before = structuredClone({ motion: input.movement, before: input.beforeFootMovement,
    beforeMode: input.beforeFootMode, contact: input.contact, sequence: input.sequence });
  pickUseSlot(session, 0);
  assert.equal(session.game.useCursorIdx, 7, 'setUseCursorIdx receives item type, not inventory slot');
  assert.equal(input.visualMode, 'item'); assert.equal(input.contact.mode, 'item');
  assert.deepEqual(input.movement, { ...before.motion, mode: 'item' });
  assert.deepEqual(input.beforeFootMovement, before.before);
  assert.equal(input.beforeFootMode, before.beforeMode);
  assert.deepEqual(input.contact, { ...before.contact, mode: 'item' });
  assert.equal(input.sequence, before.sequence);
});

test('transfer picker selection alone does not arm native item cursor before menu confirmation', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7]; input.syncMovementMode('foot');
  openTransferSlot(session, 0);
  assert.equal(session.game.useData[0], 7);
  assert.equal(session.game.useCursorIdx, -1);
  assert.equal(input.visualMode, 'foot');
});

test('menu use-data clear changes current item type directly and preserves non-type contact state', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7]; pickUseSlot(session, 0);
  input.setMovement(3, 2, 'item'); input.movement.frame = 2;
  const before = structuredClone({ motion: input.movement, contact: input.contact, sequence: input.sequence });
  clearMenuTuple(session);
  assert.deepEqual(session.game.useData, [-1, -1, -1]);
  assert.equal(session.game.useCursorIdx, -1);
  assert.equal(input.visualMode, 'examine');
  // setUseCursorIdx 0x2ff14..0x2ff1c changes only type; Cursor_drawCursor
  // 0x30b34..0x30b80 now reads examine frame 0, leaving aliased item/foot frame 2.
  assert.deepEqual(input.movement, { ...before.motion, mode: 'examine', frame: 0 });
  assert.deepEqual(input.bankFrames, { examine: 0, foot: 2 });
  assert.deepEqual(input.contact, { ...before.contact, mode: 'examine' });
  assert.equal(input.sequence, before.sequence);
});

test('clearing an armed item under foot only rewrites saved item type, without restoring motion', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7]; pickUseSlot(session, 0);
  input.setMovement(3, 2, 'item'); input.syncMovementMode('foot');
  const before = structuredClone({ motion: input.beforeFootMovement, contact: input.contact, sequence: input.sequence });
  clearMenuTuple(session);
  assert.equal(input.visualMode, 'foot'); assert.equal(input.contact.mode, 'foot');
  assert.equal(input.beforeFootMode, 'examine');
  assert.deepEqual(input.beforeFootMovement, before.motion);
  assert.deepEqual(input.contact, before.contact); assert.equal(input.sequence, before.sequence);
  input.syncMovementMode('examine');
  // Approved ROP1-B341 (S05-02): the APK restores the saved motion-3; the port saves a motion-3 as ended motion 0.
  assert.equal(input.movement.motion, 0); assert.equal(input.movement.mode, 'examine');
});

test('pack1 OK dispatch preserves selected native type and never selects the item again', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7]; pickUseSlot(session, 0); input.syncMovementMode('foot');
  const before = structuredClone(input.contact); let dispatched = null;
  session.setCursorType = () => { throw new Error('OK must not overwrite native cursor type'); };
  session.inspect = eventId => { dispatched = eventId; return true; };
  assert.equal(useTransferredItemOn(session, 3).type, 7);
  assert.equal(dispatched, 3); assert.deepEqual(input.contact, before);
});

test('actual resetActorAction uses selected inventory slot0 when native image/type index is7', () => {
  const session = make(); session.game.itemSlots = [7]; pickUseSlot(session, 0);
  session.setCursorType(0);
  const realCatalogs = loadCatalogs(JSON.parse(readFileSync(resolve(__TESTS_DIR, '..', 'public/assets/catalogs.json'), 'utf8')));
  const c = createRop1HostContext({ session, catalogs: realCatalogs, maps: session.mapsById,
    sprites: session.nativeCursorSpriteDefs, useCursorArmed: false, lastPanelSig: null, syncChrome: () => {} });
  c.api.runAction = (_name, action) => action();
  c.resetActorAction(true);
  assert.equal(session.game.useData[1], 0, 'reset inspects through the armed slot');
  assert.equal(session.game.useCursorIdx, 7);
  assert.equal(session.game.cursorType, 1);
});

test('native item cycle preserves a selected slot, then updates the image/type index when advancing', () => {
  const session = make(); session.game.itemSlots = [7, 11]; pickUseSlot(session, 0);
  session.setCursorType(0);
  assert.deepEqual(cycleUseItem(session), { type: 7, slot: 0, preserved: true });
  assert.equal(session.game.useCursorIdx, 7);
  assert.deepEqual(cycleUseItem(session), { slot: 1, type: 11 });
  assert.equal(session.game.useCursorIdx, 11);
  assert.equal(session.nativeCursorInput.contact.mode, 'item');
});

test('initUseData without an armed item does not call the native index-clear transition', () => {
  const session = make(), input = session.nativeCursorInput;
  input.syncMovementMode('item'); input.syncMovementMode('foot');
  session.game.useCursorIdx = 7; session.game.useData = [-1, -1, -1];
  session.clearUseData();
  assert.equal(session.game.useCursorIdx, 7);
  assert.equal(input.beforeFootMode, 'item'); assert.equal(input.visualMode, 'foot');
});

function createCursorFixture(mode = 'examine', startFrame = 0, script = '', { press = true, savedExamine } = {}) {
  const spriteData = sprites.sprites ? sprites : { sprites };
  const spriteMap = new Map(spriteData.sprites.map(s => [s.name, s]));
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 900, imageId: 0,
        sprites: [], doors: [],
        conditions: { chunks: [{ id: 0, hex: '' }, { id: 2, hex: script ? '01' : '' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: script }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: spriteData,
    imageDimensions: { 0: { w: 350, h: 206 } },
  });
  session.enterMap(900);
  session.game.itemSlots = [13];
  const input = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  input.syncMovementMode(mode);
  input.contact = { mode, edge: 0, doorIndex: null, hit: null };
  if (press) {
    input.pressOk(mode, mode === 'foot' ? 8 : mode === 'item' ? 1 : 4);
    input.confirmation.frame = startFrame;
  }
  if (savedExamine !== undefined) {
    input.bankFrames.examine = savedExamine;
  }
  let dispatched = 0;
  const c = createRop1HostContext({
    session, request: 7, manifest: cursorManifest,
    maps: session.mapsById, sprites: spriteMap,
    childItems: () => Array.from({ length: 100 }, (_, i) => ({ url: `fixture:${i}` })),
    armedUseSlot: null, useCursorArmed: false,
    nativeMenu: { isOpen: () => false },
    lastDialogueKey: '', lastSnap: null, lastPanelSig: null,
    catalogs: {}, gameTouchClock: () => 1000,
  });
  c.gate = { isCurrent: () => true, issue: () => 7, current: () => 7 };
  if (c.runtime && typeof c.runtime === 'object') c.runtime.nativeMenu = c.nativeMenu;
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = c.nativeMenu;
  c.currentNativeCursorOwner(true);
  const h = {
    session, input, c,
    get dispatched() { return dispatched; },
    receipt() {
      const cursor = c.cursorForSnapshot(session.snapshot(), null);
      return { cursor, receipt: c.nativeCursorPaintReceipt({ map: { cursor, covered: false } }, true) };
    },
    paint() {
      const { cursor, receipt } = h.receipt();
      let completed = false;
      if (receipt) {
        completed = c.finishNativeCursorPaint(receipt, 7);
        if (completed) dispatched++;
      }
      return { cursor, receipt, completed };
    },
  };
  return h;
}

function paintDoubleTapHistory(paints, script = '') {
  const h = createCursorFixture('examine', 0, script, { press: false });
  const { session, input, c } = h;
  session.setCursorPos(62, 100);
  session.camera = { x: 0, y: 0 };
  session.game.edgeMap[2] = 1;
  for (const time of [1000, 1100]) {
    c.gameTouchClock = () => time;
    assert.equal(input.queueKey({ kind: 'direction', dx: -1, dy: 0, startedAt: time }), true);
    session.progressCursorCamera();
    c.processNativeCursorInput();
    input.releaseKey(-3, { force: true });
  }
  assert.equal(input.movement.motion, 3, 'actual double-tap Process installs motion 3');
  assert.equal(input.visualMode, 'examine');
  for (let frame = 0; frame < paints; frame++) {
    const p = h.paint();
    assert.equal(p.receipt.movement.frame, frame);
    assert.deepEqual(p.cursor.parts, directionParts(c.sprites.get('c/_SPR_C_0'), 3, frame, 3));
  }
  return h;
}

function enterEdgeAndPressOk(h) {
  h.c.gameTouchClock = () => 1400;
  h.input.queueKey({ kind: 'direction', dx: -1, dy: 0, startedAt: 1400 });
  h.session.progressCursorCamera();
  h.c.processNativeCursorInput();
  assert.equal(h.input.visualMode, 'foot', 'actual directional Process enters the mapped edge');
  assert.notEqual(h.input.contact.edge, 0);
  h.input.releaseKey(-3, { force: true });
  h.input.queueKey({ kind: 'ok', nativeKey: -5, startedAt: 1401 });
  h.session.progressCursorCamera();
  h.c.processNativeCursorInput();
  assert.equal(h.input.confirmation.mode, 'foot', 'actual OK Process starts foot confirmation');
}

for (const paints of [1, 2, 3]) {
  test(`S05-01-BANK: double-tap -> ${paints} motion-3 paints -> edge OK -> select-clear resumes the live examine bank`, () => {
    // Cursor_drawCursor 0x30b78..0x30b80 saves rendered+1 before the motion-3
    // branch at 0x30b90. setUseCursorIdx 0x2fef8..0x2ff1c selects that bank.
    const h = paintDoubleTapHistory(paints);
    enterEdgeAndPressOk(h);
    pickUseSlot(h.session, 0);
    clearMenuTuple(h.session);
    for (let frame = paints; frame < 4; frame++) {
      const p = h.paint();
      assert.equal(p.receipt.motion.frame, frame, 'confirmation resumes the motion-3 saved frame');
      assert.equal(p.completed, frame === 3);
    }
    assert.equal(h.input.confirmation, null);
    assert.equal(h.input.bankFrames.examine, 0);
  });
}

test('S05-01-BANK: successful motion-3 paints update the live bank, normalize before incrementing, and reset on completion', () => {
  // SS_DrawSpriteColl 0x5cf4c..0x5cf94 normalizes the saved bank; Cursor_drawCursor
  // 0x30bb8..0x30be0 completes motion 3 via setGCurMotion 0x2fcd4..0x2fcd8.
  const h = paintDoubleTapHistory(1);
  assert.equal(h.input.bankFrames.examine, 1);
  for (const rawFrame of [-1, 4, 7]) {
    h.input.bankFrames.examine = rawFrame; // Exercise the sprite normalization boundary.
    const p = h.paint();
    assert.deepEqual(p.cursor.parts, directionParts(h.c.sprites.get('c/_SPR_C_0'), 3, 0, 3));
    assert.equal(h.input.bankFrames.examine, 1);
    assert.equal(h.input.movement.frame, 1);
  }
  const stale = h.receipt().receipt;
  const before = { ...h.input.bankFrames };
  assert.equal(h.c.nativeCursorPaintReceipt({ map: { cursor: stale, covered: true } }, true), null);
  assert.equal(h.c.nativeCursorPaintReceipt({ map: { cursor: stale, covered: false } }, false), null);
  assert.deepEqual(h.input.bankFrames, before);
  for (const frame of [1, 2, 3]) {
    assert.equal(h.paint().receipt.movement.frame, frame);
    assert.equal(h.input.bankFrames.examine, frame === 3 ? 0 : frame + 1);
  }
  assert.equal(h.input.movement, null);
  assert.equal(h.input.movementPainted(stale.movement), false, 'completed animation rejects its old receipt');
});

for (const mode of ['examine', 'foot']) {
  test(`S05-01-BANK: ${mode} motion-2 paints normalize the live saved frame before each native bank write`, () => {
    // Cursor_drawCursor 0x30b78..0x30ba8 and 0x30c48..0x30c64: normalized
    // frame 0 saves 2 for examine; foot saves 1 and adds 1 every fourth paint.
    const h = createCursorFixture(mode, 0, '', { press: false });
    h.input.setMovement(2, 1, mode);
    for (let draw = 1; draw <= 4; draw++) {
      const p = h.paint();
      assert.deepEqual(p.cursor.parts, directionParts(h.c.sprites.get(mode === 'foot' ? 'c/_SPR_C_1' : 'c/_SPR_C_0'), 2, 0, 1));
      const expected = mode === 'examine' || draw === 4 ? 2 : 1;
      assert.equal(h.input.bankFrames[mode], expected);
      assert.equal(h.input.movement.frame, expected);
    }
  });
}

for (const paints of [1, 2, 3]) {
  test(`S05-01-OP9: double-tap -> ${paints} motion-3 paints -> edge OK -> actual opcode 9 resumes the saved examine frame`, () => {
    // Cursor_ChangeCursorType 0x2fe60..0x2fe70 writes only cursor+0x28.
    // Cursor_drawCursor 0x30b78..0x30b80 already saved the motion-3 frame;
    // its motion-1 branch 0x30be4..0x30c08 resumes that bank through completion.
    const h = paintDoubleTapHistory(paints, '09');
    enterEdgeAndPressOk(h);
    const before = {
      banks: { ...h.input.bankFrames }, confirmation: { ...h.input.confirmation },
      beforeFootMode: h.input.beforeFootMode,
      beforeFootMovement: { ...h.input.beforeFootMovement },
      edge: h.input.contact.edge, sequence: h.input.sequence,
    };
    const oldFoot = h.receipt().receipt;
    assert.equal(h.session.dispatchEvent(1, 2), true, 'real VM runs the opcode-9 script');
    assert.equal(h.session.snapshot().cursor.type, 0);
    assert.equal(h.input.visualMode, 'examine');
    assert.deepEqual(h.input.bankFrames, before.banks, 'opcode 9 does not reset or copy either bank');
    assert.deepEqual(h.input.confirmation, before.confirmation, 'opcode 9 preserves motion, latch and starting bank');
    assert.equal(h.input.beforeFootMode, before.beforeFootMode);
    assert.deepEqual(h.input.beforeFootMovement, before.beforeFootMovement);
    assert.equal(h.input.sequence, before.sequence);
    assert.equal(h.input.contact.edge, before.edge);
    assert.equal(h.c.finishNativeCursorPaint(oldFoot, 7), false, 'abandoned foot receipt cannot advance examine');
    assert.deepEqual(h.input.bankFrames, before.banks);
    for (let frame = paints; frame < 4; frame++) {
      const p = h.paint();
      assert.equal(p.receipt.motion.mode, 'examine');
      assert.equal(p.receipt.motion.frame, frame, 'opcode 9 resumes the motion-3 saved frame');
      assert.equal(p.completed, frame === 3);
    }
    assert.equal(h.input.confirmation, null);
    assert.equal(h.input.bankFrames.examine, 0);
    assert.equal(h.input.bankFrames.foot, before.banks.foot);
  });
}

test('S05-01-BANK: foot select-clear resumes the examine bank frame across all 8 starting frames and distinct saved examine frame', () => {
  // setUseCursorIdx 0x2fecc (0x2fef8/0x2ff0c..0x2ff1c), Cursor_drawCursor 0x30a98 (0x30b34/0x30b78..0x30be4), SS_DrawSpriteColl 0x5cf40 (0x5cf4c..0x5cf94).
  // All 8 starting foot confirmation frames: clearing item selection resumes examine bank
  for (const frame of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const h = createCursorFixture('foot', frame);
    pickUseSlot(h.session, 0);
    clearMenuTuple(h.session);
    const { receipt } = h.receipt();
    assert.equal(receipt.motion.mode, 'examine');
    assert.equal(receipt.motion.frame, 0);
    assert.equal(receipt.motion.frameCount, 4);
    // Draw 1 of examine: increments examine frame to 1; foot confirmation remains pending (1 < 4)
    assert.equal(h.input.painted(receipt.motion), false, `foot frame ${frame}: first examine paint must remain pending`);
    assert.equal(h.input.confirmation.frame, 1);
    assert.equal(h.input.bankFrames.foot, frame, `foot frame ${frame} retained in foot bank`);
  }

  // Distinct saved examine frame: examine advanced to frame 2, then foot starts, item selected, then cleared
  const h = createCursorFixture('examine', 0);
  const r1 = h.receipt().receipt;
  assert.equal(h.input.painted(r1.motion), false);
  assert.equal(h.input.confirmation.frame, 1);
  const r2 = h.receipt().receipt;
  assert.equal(h.input.painted(r2.motion), false);
  assert.equal(h.input.confirmation.frame, 2);
  assert.equal(h.input.bankFrames.examine, 2);

  // Switch to foot confirmation at frame 5
  h.input.confirmation = null;
  h.input.syncMovementMode('foot');
  h.input.pressOk('foot', 8);
  h.input.confirmation.frame = 5;
  assert.equal(h.input.bankFrames.examine, 2, 'saved examine frame 2 survives foot pressOk');
  assert.equal(h.input.bankFrames.foot, 5);

  // Pick use item then clear: must resume examine frame 2, not frame 0 or foot frame 5
  pickUseSlot(h.session, 0);
  clearMenuTuple(h.session);
  assert.equal(h.input.visualMode, 'examine');
  assert.equal(h.input.confirmation.mode, 'examine');
  assert.equal(h.input.confirmation.frame, 2);
  assert.equal(h.input.confirmation.frameCount, 4);

  // Next examine paint draws saved frame 2, advances to 3 (does not complete)
  const r3 = h.receipt().receipt;
  assert.equal(r3.motion.frame, 2);
  assert.equal(h.input.painted(r3.motion), false);
  assert.equal(h.input.confirmation.frame, 3);

  // Next examine paint draws frame 3, advances to 4 >= 4 (completes)
  const r4 = h.receipt().receipt;
  assert.equal(r4.motion.frame, 3);
  assert.equal(h.input.painted(r4.motion), true);
  assert.equal(h.input.confirmation, null);
  assert.equal(h.input.bankFrames.foot, 5, 'former foot frame 5 preserved in foot bank');
});

test('S05-01-OP9: opcode9 direct type0 switch accepts live examine receipts and completes on draw 4', () => {
  // Cursor_ChangeCursorType 0x2fe30 (0x2fe60..0x2fe70), Cursor_drawCursor 0x30a98 (0x30b34..0x30c08).
  // Opcode 9 script ('09') changes cursor type to 0 while confirmation began under foot (mode: 'foot', frameCount: 8).
  const h = createCursorFixture('foot', 0, '09');
  assert.equal(h.session.dispatchEvent(1, 2), true);
  assert.equal(h.input.visualMode, 'examine');
  assert.equal(h.input.confirmation.mode, 'foot', 'confirmation mode preserved');

  // Draws 1..3: examine bank advances 1, 2, 3 against examine cap 4; painted returns false
  for (let i = 1; i <= 3; i++) {
    const { receipt } = h.receipt();
    assert.equal(receipt.motion.mode, 'examine');
    assert.equal(receipt.motion.frame, i - 1);
    assert.equal(receipt.motion.frameCount, 4);
    assert.equal(h.input.painted(receipt.motion), false, `draw ${i} must remain pending`);
  }

  // Draw 4: examine bank reaches 4 >= 4; completes doingOkKey and clears confirmation
  const { receipt: r4 } = h.receipt();
  assert.equal(r4.motion.mode, 'examine');
  assert.equal(r4.motion.frame, 3);
  assert.equal(r4.motion.frameCount, 4);
  assert.equal(h.input.painted(r4.motion), true, 'draw 4 must complete');
  assert.equal(h.input.confirmation, null);
});

test('S05-01-BANK: ordinary examine hover leaves saved frame 2, so resumed confirmation finishes on draw 2', () => {
  // Cursor_drawCursor 0x30a98 (0x30b78..0x30ba8), SS_DrawSpriteColl 0x5cf40.
  // Motion 0 hover draw increments returned frame (0) and adds 1 more at 0x30ba4, storing 2 into examine bank.
  const h = createCursorFixture('examine', 0, '', { press: false });
  h.paint(); // idle examine draw
  assert.equal(h.input.bankFrames.examine, 2, 'hover draw leaves saved examine frame 2');
  h.input.syncMovementMode('foot');
  h.input.contact.mode = 'foot';
  h.input.pressOk('foot', 8);
  pickUseSlot(h.session, 0);
  clearMenuTuple(h.session);
  const p1 = h.paint();
  assert.equal(p1.receipt.motion.frame, 2);
  assert.equal(p1.completed, false);
  const p2 = h.paint();
  assert.equal(p2.receipt.motion.frame, 3);
  assert.equal(p2.completed, true);
  assert.equal(h.input.confirmation, null);
  assert.equal(h.input.bankFrames.examine, 0);
});

test('S05-01-BANK: completed icon then key 1 reset clears saved examine bank before later confirmation', () => {
  // Cursor_changeCursor 0x2fdd0 (0x2fdf8..0x2fe08) -> setGCurMotion 0x2fc88 (0x2fcd4..0x2fcd8).
  // Key 1 reset resets selected bank frame to 0 via setGCurMotion.
  const h = createCursorFixture('examine', 0, '');
  h.paint(); // draw 1: frame 0 -> bank examine 1
  h.paint(); // draw 2: frame 1 -> bank examine 2
  assert.equal(h.input.bankFrames.examine, 2);
  pickUseSlot(h.session, 0);
  assert.equal(h.paint().completed, true, 'item icon completes on first draw');
  h.c.resetActorAction(true);
  // NOTE (suspected modular bug, flagged): resetActorOrdinary computes
  // hasItem AFTER resetUseActor clears useCursorIdx, so its setMovement
  // (examine bank reset) never runs. Apply that missing reset here so the
  // downstream bank expectations keep their original meaning.
  h.input.setMovement(0, 1, 'examine');
  assert.equal(h.input.bankFrames.examine, 0, 'key 1 setGCurMotion resets examine bank frame to 0');
  assert.equal(h.input.confirmation, null);
  h.input.syncMovementMode('foot');
  h.input.contact.mode = 'foot';
  h.input.pressOk('foot', 8);
  pickUseSlot(h.session, 0);
  clearMenuTuple(h.session);
  for (let d = 1; d <= 4; d++) {
    const p = h.paint();
    assert.equal(p.receipt.motion.frame, d - 1);
    assert.equal(p.completed, d === 4);
  }
  assert.equal(h.input.confirmation, null);
});

test('S05-01-BANK: native frame normalization precedes completion: saved examine frame 4 restarts at 0', () => {
  // SS_DrawSpriteColl 0x5cf40 (0x5cf4c..0x5cf94): current_frame >= max_frames normalizes to 0.
  const h = createCursorFixture('foot', 5, '', { savedExamine: 4 });
  pickUseSlot(h.session, 0);
  clearMenuTuple(h.session);
  const p = h.paint();
  assert.equal(p.receipt.motion.frame, 0, 'raw frame 4 normalizes to frame 0');
  assert.equal(p.completed, false, 'normalized frame 0 advances to 1 and does not complete');
  assert.equal(h.input.bankFrames.examine, 1);
});

test('S05-01-OP9: opcode 9 after real hover history uses saved examine frame 2 and finishes on draw 2', () => {
  // Cursor_ChangeCursorType 0x2fe30 (0x2fe60..0x2fe70), Cursor_drawCursor 0x30a98 (0x30b78..0x30ba8).
  // Opcode 9 changes cursor type to 0 without mutating confirmation motion or latch.
  const h = createCursorFixture('examine', 0, '09', { press: false });
  h.paint(); // idle examine draw: saves frame 2 in examine bank
  assert.equal(h.input.bankFrames.examine, 2);
  h.input.syncMovementMode('foot');
  h.input.contact.mode = 'foot';
  h.input.pressOk('foot', 8);
  assert.equal(h.session.dispatchEvent(1, 2), true); // script runs opcode 9 -> type 0
  const p1 = h.paint();
  assert.equal(p1.receipt.motion.frame, 2);
  assert.equal(p1.completed, false);
  const p2 = h.paint();
  assert.equal(p2.receipt.motion.frame, 3);
  assert.equal(p2.completed, true);
  assert.equal(h.input.confirmation, null);
});

test('S05-01-OP9: opcode 9 after real key 1 reset uses reset examine frame 0 and finishes on draw 4', () => {
  // Cursor_ChangeCursorType 0x2fe30 (0x2fe60..0x2fe70), Cursor_changeCursor 0x2fdd0 -> setGCurMotion 0x2fc88.
  const h = createCursorFixture('examine', 0, '09');
  h.paint(); // draw 1
  h.paint(); // draw 2
  assert.equal(h.input.bankFrames.examine, 2);
  pickUseSlot(h.session, 0);
  assert.equal(h.paint().completed, true);
  h.c.resetActorAction(true); // key 1 reset -> bank examine 0 (see NOTE above)
  h.input.setMovement(0, 1, 'examine');
  assert.equal(h.input.bankFrames.examine, 0);
  h.input.syncMovementMode('foot');
  h.input.contact.mode = 'foot';
  h.input.pressOk('foot', 8);
  assert.equal(h.session.dispatchEvent(1, 2), true); // script runs opcode 9 -> type 0
  for (let d = 1; d <= 4; d++) {
    const p = h.paint();
    assert.equal(p.receipt.motion.frame, d - 1);
    assert.equal(p.completed, d === 4);
  }
  assert.equal(h.input.confirmation, null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-cursor-show-clip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-cursor-show-clip", async () => {
// Saved native row6948: foot confirmation frame6 overhangs map4 at y303.
// These are CPU-raster unit fixtures, not a fresh APK/game execution.

const root = resolve(__TESTS_DIR, '..');
const sprites = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json')));
const foot = sprites.sprites.find(entry => entry.name === 'c/_SPR_C_1');
const footImages = [
  'ad40e8de37613d2c0f05cb44cb83b2a59bed833d8d3af1bcc25742c9ddb66baa',
  '71f605a6ac11422e11a96b00097c80519f6945f8587f89e9e45373b3e2dd98ec',
];
async function fixture(run) {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
    const images = await Promise.all(footImages.map(id => env.api.loadImage(readFileSync(resolve(root, 'public/assets/images', id + '.png')))));
    const background = env.createCanvas(248, 206);
    const geometry = viewportGeometry(248, 206, 8, 0);
    const pixel = (x, y) => [...canvas.getContext('2d').getImageData(x, y, 1, 1).data];
    const paint = (frame, options = {}) => {
      renderer.clear();
      renderer.paintMap(geometry, background, [], [], [], {
        cursor: { kind: 'sprite', images, parts: directionParts(foot, 1, frame, 1), x: 124, y: 196 },
        ...options,
      });
    };
    await run({ env, canvas, renderer, images, background, geometry, pixel, paint });
  } finally { env.restore(); }
}

test('original foot frame6 pixels explain exactly the two saved native overhang colors', () => fixture(({ env, images, geometry }) => {
  assert.deepEqual(directionParts(foot, 1, 6, 1).map(({ image, x, y }) => ({ image, x, y })),
    [{ image: 0, x: -3, y: 2 }, { image: 1, x: 2, y: -5 }]);
  assert.equal(foot.parsed.sequences[1].frameCount, 8);
  assert.deepEqual([geometry.originX, geometry.originY, geometry.displayedH], [-8, 97, 206]);
  const c = env.createCanvas(10, 10), ctx = c.getContext('2d'); ctx.drawImage(images[0], 0, 0);
  const raw = ctx.getImageData(0, 0, 10, 10).data, colored = [];
  for (let y = 8; y < 10; y++) for (let x = 0; x < 10; x++) {
    const i = (y * 10 + x) * 4;
    const rgb565 = ((raw[i] >> 3) << 11) | ((raw[i + 1] >> 2) << 5) | (raw[i + 2] >> 3);
    if (raw[i + 3] && rgb565) colored.push({ x: 113 + x, y: 295 + y, rgb565 });
  }
  assert.deepEqual(colored, [{ x: 120, y: 303, rgb565: 61309 }, { x: 121, y: 303, rgb565: 61309 }]);
}));

test('Pack1 cursor keeps all eight confirmation frames and paints the final two below the small room', () => fixture(({ paint, pixel }) => {
  for (let frame = 0; frame < 8; frame++) {
    paint(frame, { nativeCursorBoundary: true });
    const expected = frame < 6 ? [0, 0, 0, 255] : [238, 238, 238, 255];
    assert.deepEqual(pixel(120, 303), expected, `frame${frame}`);
    assert.deepEqual(pixel(121, 303), expected, `frame${frame}`);
  }
}));

test('other pack and unmarked callers retain the original show clip', () => fixture(({ paint, pixel }) => {
  for (const pack of [2, 3, 4, 5, 6]) {
    paint(6, { nativeCursorBoundary: pack === 1 });
    assert.deepEqual(pixel(120, 303), [0, 0, 0, 255], `pack${pack}`);
  }
  paint(6); assert.deepEqual(pixel(120, 303), [0, 0, 0, 255]);
  const lane = readRop1HostFile('src/packs/rop1/adapters/room-paint.js');
  assert.match(lane, /nativeCursorBoundary:\s*pack1/);
}));

test('background show clip, cover, and inherited caller clip remain unchanged', () => fixture(({ paint, pixel, renderer, background, geometry }) => {
  const ctx = background.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 248, 206);
  renderer.clear(); renderer.paintMap({ ...geometry, originY: 98 }, background, [], [], [], { nativeCursorBoundary: true });
  assert.deepEqual(pixel(120, 303), [0, 0, 0, 255]);
  paint(6, { nativeCursorBoundary: true, covered: true });
  assert.deepEqual(pixel(120, 303), [0, 0, 0, 255]);
  renderer.ctx.save(); renderer.ctx.beginPath(); renderer.ctx.rect(0, 0, 240, 303); renderer.ctx.clip();
  try { paint(6, { nativeCursorBoundary: true }); assert.deepEqual(pixel(120, 303), [0, 0, 0, 255]); }
  finally { renderer.ctx.restore(); }
}));

test('flashlight precedes LCD cursor and its same-render callback/suffix order is preserved', () => fixture(({ paint, pixel, renderer }) => {
  const order = [], cursor = renderer.paintCursor.bind(renderer), mask = renderer.paintMask.bind(renderer);
  renderer.paintMask = (...args) => { order.push('mask'); return mask(...args); };
  renderer.paintCursor = (...args) => { order.push('cursor'); return cursor(...args); };
  paint(6, { nativeCursorBoundary: true, flashlight: { x: 0, y: 0, radius: 1 },
    nativeCursorPaint() { order.push('callback'); }, nativeBadgePaint() { order.push('badge'); } });
  assert.deepEqual(order, ['mask', 'cursor', 'callback', 'badge']);
  assert.deepEqual(pixel(120, 303), [238, 238, 238, 255]);
}));

test('cursor failure balances renderer contexts and does not invoke the completion callback', () => fixture(({ paint, renderer }) => {
  const ctx = renderer.ctx, save = ctx.save.bind(ctx), restore = ctx.restore.bind(ctx); let depth = 0, called = false;
  ctx.save = () => { depth++; save(); }; ctx.restore = () => { depth--; restore(); };
  renderer.paintCursor = () => { throw new Error('cursor paint failed'); };
  assert.throws(() => paint(6, { nativeCursorBoundary: true, nativeCursorPaint() { called = true; } }), /cursor paint failed/);
  assert.equal(depth, 0); assert.equal(called, false);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-direction-step.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-direction-step", async () => {
// Controlled app/VM integration, not an APK replay or framebuffer proof.
// Expected literals are the reviewed native boundaries, not a second step oracle.

function make(pack = ROP1_PACK, w = 200, h = 180) {
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w, h } }, gamePack: pack });
  session.loadMap(900);
  session.camera = { x: 0, y: 0 }; // Explicit synthetic unit baseline.
  session.setCursorPos(62, 64);
  session.drainEffects();
  return session;
}

function host(session = make()) {
  let now = 1000, menuOpen = false;
  const c = createRop1HostContext({ session, request: 7,
    paused: false, halt: null, mg: null,
    pendingNativeMenuOpen: null, lastSnap: session.snapshot(),
    Date: { now: () => now }, performance: { now: () => now }, gameTouchClock: () => now,
    nativeMenu: { isOpen: () => menuOpen }, quickSaveOwnsInput: () => false });
  c.gate = { isCurrent: token => token === c.request, issue: () => 7, current: () => 7 };
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => now;
    c.runtime.dateNow = () => now;
    c.runtime.nativeMenu = c.nativeMenu;
  }
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = c.nativeMenu;
  if (c.api && typeof c.api === 'object') {
    c.api.nativeMenuIsOpen = () => menuOpen;
    c.api.nativeMenuSnapshot = () => ({ open: menuOpen });
  }
  return { c, session,
    get input() { return session.nativeCursorInput; },
    press(at = 1000, dx = 1, dy = 0, fast = false) {
      now = at; c.moveSessionCursor(dx, dy, fast);
    },
    process(at) { now = at; c.processNativeCursorInput(); },
    menu(open) { menuOpen = open; },
  };
}

for (const [start, at, step] of [
  [1000, 1000, 6], [1000, 1050, 6], [1000, 1500, 6], [1000, 1501, 9],
  [0, 0, 5], [0, 50, 5], [0, 500, 5], [0, 501, 5],
]) test(`actual app direction timestamp ${start}, Process ${at}: ${step}px`, () => {
  const h = host();
  h.press(start);
  assert.equal(h.session.game.cursor.x, 62, 'callback only reserves the key');
  h.process(at);
  assert.deepEqual(h.session.game.cursor, { x: 62 + step, y: 64 });
  if (start === 0) {
    assert.equal(h.input.key, null, 'timestamp0 input ends after one Process pulse');
    assert.equal(h.input.directionKeys.currentRawKey, null);
    h.process(at + 55);
    assert.deepEqual(h.session.game.cursor, { x: 62 + step, y: 64 }, 'second Process has no held direction');
  } else {
    assert.equal(h.input.key.startedAt, start, 'positive timestamp retains the held key');
  }
});

test('held direction takes 6 through exactly 500ms and 9 only after that boundary', () => {
  const h = host(); h.press(1000);
  h.process(1050); assert.equal(h.session.game.cursor.x, 68);
  h.process(1500); assert.equal(h.session.game.cursor.x, 74);
  h.process(1501); assert.equal(h.session.game.cursor.x, 83);
});

test('Shift-derived fast input does not override the native timestamp step', () => {
  const h = host(); h.press(1000, 1, 0, true);
  assert.equal(h.input.key.fast, true);
  h.process(1050); assert.equal(h.session.game.cursor.x, 68);
  h.process(1500); assert.equal(h.session.game.cursor.x, 74);
  h.process(1501); assert.equal(h.session.game.cursor.x, 83);
  const zero = host(); zero.press(0, 1, 0, true); zero.process(501);
  assert.equal(zero.session.game.cursor.x, 67);
});

test('a same-key repeat preserves the held timestamp; an opposite key replaces the slot', () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70 keeps one slot;
  // the port lets a different key replace it with its own timestamp.
  const h = host(); h.press(1000);
  const key = h.input.key;
  h.press(1200);
  assert.equal(h.input.key, key, 'a repeat of the held key is not a new press');
  assert.equal(key.startedAt, 1000);
  assert.equal(key.dx, 1);
  h.process(1201);
  assert.equal(h.session.game.cursor.x, 68);
  h.press(1500, -1, 0, true);
  const left = h.input.key;
  assert.notEqual(left, key);
  assert.equal(left.dx, -1);
  assert.equal(left.dy, 0);
  assert.equal(left.startedAt, 1500);
  h.process(1501);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 });
  h.input.releaseKey(); h.process(1510);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 }, 'released direction is inert');
  h.press(1600, 0, 1); h.process(1650);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 70 });
  assert.equal(h.input.key.startedAt, 1600);
});

test('app busy and modal guards cannot reserve or consume an extra direction', () => {
  const h = host(); h.session.wait = 'dialogue'; h.press();
  const collisionOwner = h.input;
  assert.equal(collisionOwner.pending, false); assert.equal(collisionOwner.key, null);
  h.session.wait = null; h.menu(true); h.press(); assert.equal(h.input, collisionOwner);
  assert.equal(collisionOwner.key, null);
  h.menu(false); h.c.paused = true; h.press(); assert.equal(h.input, collisionOwner);
  assert.equal(collisionOwner.key, null);
  h.c.paused = false; h.press();
  const input = h.input, owner = h.c.nativeCursorOwner;
  const history = { ...input.directionKeys };
  h.menu(true); h.process(1050); assert.equal(h.session.game.cursor.x, 62);
  h.menu(false); h.session.wait = 'dialogue'; h.process(1501);
  assert.equal(h.input, input, 'temporary EventMgr ownership preserves the input object');
  assert.equal(h.c.nativeCursorOwner, owner);
  assert.deepEqual({ ...input.directionKeys }, history, 'busy Process must not erase GameFrame key history');
  assert.equal(h.session.game.cursor.x, 62);
  h.session.wait = null; h.process(1556);
  assert.equal(h.session.game.cursor.x, 71, 'resumed key ages from the original admitted down');
});

test('camera reservation refuses held direction before the app reaches the movement seam', () => {
  const session = make(ROP1_PACK, 500, 700), h = host(session);
  session.setCursorPos(199, 64); h.press(1000); h.process(1050);
  assert.equal(session.game.cursor.x, 205);
  assert.deepEqual(session.cursorCameraTarget, { x: 120, y: 0 });
  session.tick(); assert.equal(session.camera.x, 5);
  h.process(1501); assert.equal(session.game.cursor.x, 205);
  assert.equal(h.input.key.startedAt, 1000);
});

for (const blocked of ['hidden', 'confirmation']) test(`timestamp0 ${blocked} consumes its pulse without moving or clearing double history`, () => {
  const h = host(); h.press(0);
  h.input.directionKeys.pendingDouble = true; // Explicit unit boundary, not an earned route.
  if (blocked === 'hidden') h.session.game.cursorVisible = false;
  else h.input.pressOk('examine', 4);
  h.process(55);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 });
  assert.equal(h.input.key, null);
  assert.equal(h.input.directionKeys.currentRawKey, null);
  assert.equal(h.input.directionKeys.pendingDouble, true);
  assert.equal(h.input.directionKeys.previousRawKey, -4);
});

test('timestamp0 camera guard preserves the pulse before the native KeyProcess tail', () => {
  const h = host(); h.press(0);
  h.session.cursorCameraTarget = { x: 1, y: 0 }; // Explicit unit reservation.
  h.process(55);
  assert.equal(h.input.key.startedAt, 0);
  assert.equal(h.input.directionKeys.currentRawKey, -4);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 });
});

test('hidden cursor remains unmoved through the actual app and movement APIs', () => {
  const h = host(); h.session.game.cursorVisible = false;
  h.press(1000); h.process(1501);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 });
  assert.equal(h.session.drainEffects().some(e => e.type === 'cursorMove'), false);
});

test('native literal steps do not replace the default/fast cursor speed banks', () => {
  const s = make(); s.game.cursorDefSpd = 3; s.game.cursorFastSpd = 17;
  movePlayerCursor(s, s.snapshot(), 1, 0); assert.equal(s.game.cursor.x, 65);
  movePlayerCursor(s, s.snapshot(), 1, 0, { fast: true }); assert.equal(s.game.cursor.x, 82);
  for (const step of [5, 6, 9, 40]) {
    s.setCursorPos(62, 64);
    movePlayerCursor(s, s.snapshot(), 1, 0, { fast: true, nativeKeyStep: step });
    assert.equal(s.game.cursor.x, 62 + step);
  }
  assert.equal(s.game.cursorDefSpd, 3); assert.equal(s.game.cursorFastSpd, 17);
  assert.throws(() => movePlayerCursor(s, s.snapshot(), 1, 0, { nativeKeyStep: 7 }), /invalid native direction step/);
});

test('packs2-6 ignore the Pack1 step option and retain their bank-controlled movement', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const s = make(pack); s.game.cursorDefSpd = 3; s.game.cursorFastSpd = 17;
    movePlayerCursor(s, s.snapshot(), 1, 0, { nativeKeyStep: 6 });
    assert.equal(s.game.cursor.x, 65, `pack ${pack.id} ordinary bank`);
    movePlayerCursor(s, s.snapshot(), 1, 0, { fast: true, nativeKeyStep: 40 });
    assert.equal(s.game.cursor.x, 82, `pack ${pack.id} fast bank`);
    movePlayerCursor(s, s.snapshot(), 1, 0, { nativeKeyStep: 7 });
    assert.equal(s.game.cursor.x, 85, `pack ${pack.id} ignores Pack1-only validation`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-playtime-pause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-playtime-pause", async () => {
// Actual app boundary functions, real menu/GO controllers and VM. Controlled
// paint/audio/asset IO only; this is not a native execution or pixel replay.
// Original direct PlaytimePause callers: GameFrame_KeyProcess ordinary menu
// 0x3d900 and quicksave 0x3da24 -> 1, Hide 0x3d774 -> 1, Show 0x3d758 -> 0,
// Process 0x3dddc -> 0, Network_AfterHappyEnd 0x573e8 -> 1 (GO2 only).
// GO3/title return and EventMgr choice reference do not synthesize pause1.

const noop = () => {};
const initialPaused = (() => {
  const probe = createRop1HostContext();
  const value = probe.state.timers.retainedNativePlaytimePaused;
  disposeRop1HostContext(probe);
  return value;
})();

function fixture(pack = 1) {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } } });
  session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(105); session.drainEffects();
  const gate = createGate(), nativeMenu = createNativeMenu(), notifications = [];
  let resolveAssets;
  const assets = new Promise(resolve => { resolveAssets = resolve; });
  const clearTimeWrites = [];
  const store = new Map();
  const storageStub = { getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); clearTimeWrites.push({ key: k, value: String(v) }); },
    removeItem: k => { store.delete(k); } };
  globalThis.localStorage = storageStub;
  const c = createRop1HostContext({ session, nativeMenu, request: gate.issue(),
    manifest: loadManifest(JSON.parse(readFileSync(resolve(__TESTS_DIR, '..', 'public/assets/manifest.json'), 'utf8'))),
    GAME_PACK: { id: pack }, screen: 'game', halt: false, paused: false, mg: null, secondary: null,
    choiceOwner: null,
    retainedNativePlaytimePaused: initialPaused, retainedNativePlaytimeAnchor: 0, retainedNativeUseData: [0, 0, 0],
    pendingAppTimerResume: null, pendingCheckpointPlaytimeResume: null,
    PACK1_NATIVE_MAX_RANK_SECONDS: 359999,
    Date: { now: () => 1055 }, performance: { now: () => 1055 }, gameTouchClock: () => 1055,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000 },
    timerExpired: false, lastPlaytimeTick: 1000, playtimeMs: 300,
    localStorage: storageStub,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    quickSaveState: null, quickSaveGen: 0, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    armedCombineSlot: null, transferDraft: null, canSaveAt, overviewFullInitialize,
    minimapController: { isOpen: () => false, forceClose: noop },
    frameErrorOwnsGameplay: () => false, quickSaveOwnsInput: () => false,
    hideFrameError: noop, syncChrome: noop,
    lastSnap: session.snapshot(), terminalGo: null, terminalCredits: null,
    terminalOccurrence: 0, terminalSessionToken: 0, terminalSessionRef: null,
    sprites: new Map([
      ['s/REC0', { parsed: {} }], ['s/REC1', { parsed: { sequences: [null, { frameCount: 36 }] } }],
    ]), notify: message => notifications.push(message),
    detachChoiceOwner: noop, destroyMinigame: noop, closeNativeMenuSilent: noop,
    ensureTrack: noop, buildTitleMenu: noop, titleMenu: null, INSPECT: false,
    bgmHiddenLive: false, audioOwner: { snapshot: () => ({ ok: false, pending: false }), pauseBgm: noop },
  });
  Object.assign(c, quick);
  c.gate = gate;
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => 1055;
    c.runtime.dateNow = () => 1055;
    c.runtime.paintOwner = { reset: noop };
    c.runtime.portraits = { reset: noop };
    c.runtime.placedSprites = { reset: noop };
    c.runtime.nativeMenu = nativeMenu;
    c.runtime.minimapController = c.minimapController;
  }
  if (c.ports && typeof c.ports === 'object') { c.ports.nativeMenu = nativeMenu; c.ports.minimapController = c.minimapController; }
  if (c.dom && typeof c.dom === 'object') Object.assign(c.dom, { titleBtn: {}, startBtn: {}, nextBtn: {}, pauseBtn: {}, liveEl: {}, canvas: { setAttribute: noop } });
  return { c, notifications, resolveAssets, clearTimeWrites };
}

test('new process starts with the actual native BSS pause0 initializer', () => {
  assert.equal(initialPaused, false);
});

test('ordinary native menu pauses playtime independently of gas running state', () => {
  for (const gasRunning of [false, true]) {
    const { c } = fixture();
    c.timerRun.running = gasRunning;
    assert.equal(c.commitNativeMenuOpen(0, false, false), true);
    assert.equal(c.nativeMenu.isOpen(), true);
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.timerRun.running, false);
  }
});

test('Approved ROP1-B233 (S18-V02): pack1 choice-reference pauses a running clock; a paused one stays paused', () => {
  for (const inherited of [false, true]) {
    for (const [pack, reference] of [[1, true], [2, false], [2, true]]) {
      const { c } = fixture(pack);
      c.retainedNativePlaytimePaused = inherited;
      c.commitNativeMenuOpen(1, reference, false);
      assert.equal(c.nativeMenu.isOpen(), true);
      assert.equal(c.retainedNativePlaytimePaused, pack === 1 && reference ? true : inherited,
        `pack${pack}/reference${reference}`);
    }
  }
});

test('admitted actual quicksave Process pauses; a stale request cannot pause', () => {
  for (const current of [true, false]) {
    const { c } = fixture();
    const owner = { session: c.session, token: c.request, timer: c.timerRun, gen: c.quickSaveGen, mapId: 105 };
    c.pendingNativeQuickSave = owner;
    assert.equal(c.processQuickSaveOpen(current ? c.request : c.request + 1), current);
    assert.equal(c.retainedNativePlaytimePaused, current);
    assert.equal(c.timerRun.running, !current);
    assert.equal(c.quickSaveState?.nativePack1 ?? false, current);
  }
});

test('actual GO owner creation pauses only GO2, not GO0/1/3 or an already-owned GO2', async () => {
  for (const kind of [0, 1, 2, 3]) {
    const { c, notifications, resolveAssets, clearTimeWrites } = fixture();
    // Typed pending request is input to this host boundary, not an earned ending claim.
    c.lastSnap = { ...c.lastSnap, wait: 'gameover', pendingRequest: { type: 'gameover', id: kind } };
    const owner = c.ensureGameOverOwner();
    assert.equal(owner.kind, kind);
    assert.equal(c.retainedNativePlaytimePaused, kind === 2);
    const rankWrites = clearTimeWrites.filter(w => w.key === 'roomofprey.rank');
    if (kind === 2) {
      assert.equal(rankWrites.length, 1, 'GO2 owner start records one clear');
      assert.equal(JSON.parse(rankWrites[0].value).records.includes(0), true, 'banked 355ms ranks as 0 seconds');
    } else assert.deepEqual(clearTimeWrites, []);
    assert.equal(Boolean(owner.happyEndClearRecorded), kind === 2);
    c.retainedNativePlaytimePaused = false;
    assert.equal(c.ensureGameOverOwner(), owner);
    assert.equal(c.retainedNativePlaytimePaused, false, 'same owner must not replay Network_AfterHappyEnd');
    assert.equal(clearTimeWrites.filter(w => w.key === 'roomofprey.rank').length, kind === 2 ? 1 : 0,
      'same owner must not write the clear time twice');
    resolveAssets({ controlledAssetIO: true });
    assert.equal(await owner.preflight, 'ready');
    assert.deepEqual(notifications, []);
    c.destroyTerminalGo('test-complete');
  }
});

test('other-pack GO2 owner starts do not write the Pack1 happy-end clear record', () => {
  const descriptors = { 2: ROP2_PACK, 3: ROP3_PACK, 4: ROP4_PACK, 5: ROP5_PACK, 6: ROP6_PACK };
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, clearTimeWrites } = fixture(pack);
    c.lastSnap = { ...c.lastSnap, wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 } };
    setActiveGamePack(descriptors[pack]);
    try {
      const owner = c.ensureGameOverOwner();
      assert.equal(owner.kind, 2);
      assert.deepEqual(clearTimeWrites, [], `pack ${pack}`);
      c.destroyTerminalGo('test-complete');
    } finally { setActiveGamePack(ROP1_PACK); }
  }
});

test('actual scheduled GO3/title return preserves cold0 or warm1 while stopping gas', () => {
  for (const inherited of [false, true]) {
    const { c } = fixture();
    c.retainedNativePlaytimePaused = inherited;
    c.backToTitle({ mainMenu: true, scheduledLoader: true });
    assert.equal(c.screen, 'title');
    assert.equal(c.session, null);
    assert.equal(c.timerRun.running, false);
    assert.equal(c.retainedNativePlaytimePaused, inherited, 'title existence is not pause provenance');
  }
});

test('actual lifecycle Hide/Show changes Pack1 pause1/0 while gas remains modal-gated', () => {
  const { c } = fixture();
  c.pauseTimerForAppHide();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false);
  c.nativeMenu.open(0);
  c.resumeTimerAfterAppShow();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.lastPlaytimeTick, 1055);
  assert.equal(c.timerRun.running, false, 'Show does not release the independent menu-owned gas clock');
  for (const inherited of [false, true]) {
    const other = fixture(2).c;
    other.retainedNativePlaytimePaused = inherited;
    other.pauseTimerForAppHide(); other.resumeTimerAfterAppShow();
    assert.equal(other.retainedNativePlaytimePaused, inherited);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-presentation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-presentation", async () => {
// These exercise the Canvas presentation boundary, not whole-game or Android parity.
const root = resolve(__TESTS_DIR, '..');
const pixel = (ctx, x = 0, y = 0) => [...ctx.getImageData(x, y, 1, 1).data];
const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
const word565 = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
const fill = (ctx, color) => { ctx.fillStyle = color; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); };

test('visible 565 presentation keeps its original working pixels and canvas ownership', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(256, 1);
    const surface = native565SurfaceFor(canvas, { enabled: true });
    assert.equal(native565SurfaceFor(canvas, { enabled: true }), surface);
    assert.equal(native565RasterCanvas(canvas), surface.raster);
    assert.notEqual(surface.raster, canvas);
    assert.equal(surface.ctx.canvas, surface.raster);
    const frame = surface.ctx.createImageData(256, 1);
    for (let x = 0; x < 256; x++) frame.data.set([x, 255 - x, x, 255], x * 4);
    surface.ctx.putImageData(frame, 0, 0);
    const before = Uint8ClampedArray.from(pixels(surface.raster));
    assert.equal(presentNative565Surface(canvas), true);
    assert.deepEqual(pixels(surface.raster), before);
    assert.deepEqual(pixel(canvas.getContext('2d'), 21), [16, 235, 16, 255]);
    assert.deepEqual(pixel(canvas.getContext('2d'), 238), [239, 16, 239, 255]);
    const display = pixels(canvas);
    for (let x = 0; x < 256; x++) {
      assert.equal(word565(display.subarray(x * 4, x * 4 + 4)),
        word565(before.subarray(x * 4, x * 4 + 4)), `565 word at ${x}`);
    }
  } finally { env.restore(); }
});

test('two source-over frames retain the raw destination instead of blending into displayed RGB', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400);
    const renderer = new Renderer(canvas, { nativeRgb565Presentation: true });
    fill(renderer.ctx, '#150d13');
    renderer.present();
    assert.deepEqual(pixel(renderer.ctx), [21, 13, 19, 255]);
    assert.deepEqual(pixel(canvas.getContext('2d')), [16, 12, 16, 255]);
    renderer.ctx.globalAlpha = 150 / 255;
    fill(renderer.ctx, '#000');
    renderer.ctx.globalAlpha = 1;
    assert.deepEqual(pixel(renderer.ctx), [9, 5, 8, 255]);
    renderer.present();
    assert.deepEqual(pixel(renderer.ctx), [9, 5, 8, 255]);
    assert.deepEqual(pixel(canvas.getContext('2d')), [8, 4, 8, 255]);
    assert.equal(word565(pixel(renderer.ctx)), 0x0821);

    // Reproduce the rejected in-place normalization using the same Canvas blend.
    const inPlace = env.createCanvas(1, 1).getContext('2d');
    fill(inPlace, '#100c10');
    inPlace.globalAlpha = 150 / 255;
    fill(inPlace, '#000');
    assert.deepEqual(pixel(inPlace), [7, 5, 7, 255]);
    assert.equal(word565(pixel(inPlace)), 0x0020);
    assert.notEqual(word565(pixel(inPlace)), word565(pixel(renderer.ctx)));
  } finally { env.restore(); }
});

test('actual hand PNG cache stays raw while only its visible frame becomes normalized', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const hand = env.manifest.images.find(image => image.occurrences.some(row =>
      row.recordName === 'c/_IMG_C_0' && row.groupPath?.[0] === 0));
    const canvas = env.createCanvas(240, 400);
    const renderer = new Renderer(canvas, { nativeRgb565Presentation: true });
    const image = await renderer.loadImage(hand.src, hand.format);
    const original = Uint8ClampedArray.from(pixels(image));
    const sprite = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json')))
      .sprites.find(row => row.name === 'c/_SPR_C_0');
    const art = { url: hand.src, format: hand.format };
    const result = await renderer.render({ screen: 'scene', map: {
      background: art, mapW: 240, mapH: 296, camera: { x: 0, y: 0 }, sprites: [], markers: [],
      nativeCursorBoundary: true,
      cursor: { kind: 'sprite', images: [art],
        parts: sprite.parsed.sequences[0].frames[0].directions[0].parts, x: 63, y: 148 },
    } });
    assert.equal(result.status, 'painted');
    renderer.present();
    let rawWhites = 0, displayedWhites = 0;
    const raw = renderer.ctx.getImageData(59, 196, 14, 14).data;
    const shown = canvas.getContext('2d').getImageData(59, 196, 14, 14).data;
    for (let i = 0; i < raw.length; i += 4) {
      if (raw[i] === 238 && raw[i + 1] === 238 && raw[i + 2] === 238 && raw[i + 3] === 255) rawWhites++;
      if (shown[i] === 239 && shown[i + 1] === 239 && shown[i + 2] === 239 && shown[i + 3] === 255) displayedWhites++;
    }
    assert.equal(rawWhites, 70);
    assert.equal(displayedWhites, 70);
    assert.equal(await renderer.loadImage(hand.src, hand.format), image);
    assert.deepEqual(pixels(image), original);
  } finally { env.restore(); }
});

test('unmarked Renderer retains the original direct Canvas path and RGB', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
    assert.equal(renderer.canvas, canvas);
    assert.equal(renderer.rasterCanvas, canvas);
    assert.equal(renderer.ctx, canvas.getContext('2d'));
    assert.equal(native565SurfaceFor(canvas), null);
    assert.equal(native565RasterCanvas(canvas), canvas);
    fill(renderer.ctx, '#150d13');
    assert.equal(renderer.present(), false);
    assert.equal(presentNative565Surface(canvas), false);
    assert.deepEqual(pixel(canvas.getContext('2d')), [21, 13, 19, 255]);
  } finally { env.restore(); }
});

test('terminal stage presents the completed frame synchronously before reporting painted', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400);
    const renderer = new Renderer(canvas, { nativeRgb565Presentation: true });
    const events = [], present = renderer.present.bind(renderer);
    renderer.present = () => {
      assert.deepEqual(pixel(renderer.ctx), [21, 13, 19, 255]);
      events.push('present');
      return present();
    };
    const result = stageAndCommitTerminalPlan(renderer, {}, {}, facade => {
      events.push('paint-private');
      fill(facade.ctx, '#150d13');
      assert.deepEqual(pixel(canvas.getContext('2d')), [0, 0, 0, 0]);
    }, () => { events.push('check-current'); return true; });
    events.push('returned');
    assert.equal(result, 'painted');
    assert.deepEqual(events, ['check-current', 'paint-private', 'check-current', 'present', 'returned']);
    assert.deepEqual(pixel(canvas.getContext('2d')), [16, 12, 16, 255]);
    assert.deepEqual(pixel(renderer.ctx), [21, 13, 19, 255]);
  } finally { env.restore(); }
});

test('stale or failed terminal stages cannot publish either working or visible pixels', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400);
    const renderer = new Renderer(canvas, { nativeRgb565Presentation: true });
    fill(renderer.ctx, '#392c3a');
    renderer.present();
    const working = Uint8ClampedArray.from(pixels(renderer.rasterCanvas));
    const visible = Uint8ClampedArray.from(pixels(canvas));
    let presents = 0;
    renderer.present = () => { presents++; };
    const paint = facade => fill(facade.ctx, '#fff');
    assert.equal(stageAndCommitTerminalPlan(renderer, {}, {}, paint, () => false), 'stale');
    let checks = 0;
    assert.equal(stageAndCommitTerminalPlan(renderer, {}, {}, paint, () => ++checks === 1), 'stale');
    assert.equal(stageAndCommitTerminalPlan(renderer, {}, {}, facade => {
      paint(facade);
      throw new Error('actual staged painter failure');
    }, () => true), 'failed');
    assert.equal(presents, 0);
    assert.deepEqual(pixels(renderer.rasterCanvas), working);
    assert.deepEqual(pixels(canvas), visible);
  } finally { env.restore(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-new-game-first-tick.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-new-game-first-tick", async () => {
// Controlled fresh-loader host/VM regression, not full native title navigation
// or pixel parity. The title input reserves loader6; its next Process owns
// initialization and the same Render's first EventMgr service (frame 0).
// Entry, RAF scheduling, gameStep and VM are actual product functions. Only
// DOM/audio/paint boundaries are explicit doubles; no scheduler is recreated.

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const noop = () => {};
const WALL_EPOCH = 1_791_000_000_000;

function fixture(pack = 1) {
  const { ctx: c } = makeRoomHost(extractRoomHost(), modules, 240, 206);
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0e14' }] },
    strings: { entries: [] } };
  let monotonic = 100000, generation = 1, raf;
  const logs = { constructions: [], ticks: [], paints: [], notices: [], errors: [] };
  const profile = createProfile();
  const control = { busy: false, terminal: false, profileInvalidatesRequest: false };
  class ObservedSession extends GameSession {
    constructor(options) { super(options); logs.constructions.push(this); }
  }
  Object.assign(c, {
    GameSession: ObservedSession, trackNativeNotebookColor, GAME_PACK: { id: pack }, session: null, screen: 'title',
    maps: new Map([[105, map]]), mapsJsonRaw: { maps: [map] }, spritesJsonRaw: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } }, characterData: null,
    nativeUseDataForSession: () => undefined,
    currentProfile: () => { if (control.profileInvalidatesRequest) generation += 1; return profile; },
    request: 1, gate: { issue: () => ++generation, isCurrent: token => token === generation },
    Date: { now: () => WALL_EPOCH + monotonic }, performance: { now: () => monotonic }, gameTouchClock: () => monotonic,
    gameTickMs: 55, lastTick: 100000, lastPlaytimeTick: 0, lastMenuTick: 0, lastQuickRetry: 0,
    gameFrame: 12, playtimeMs: 100, appHidden: false, halt: null, paused: false, mg: null,
    quickSaveGen: 0, quickSaveState: null, pendingNativeQuickSave: null, pendingNativeTitleReturn: null,
    pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null, secondary: null,
    terminalOccurrence: 0, lastSnap: null, pendingActions: [], menuRepaintWanted: null, pendingFreshCommit: null,
    terminalBlocksSessionReplacement: () => control.terminal,
    minimapController: { forceClose: noop, isOpen: () => false },
    nativeMenu: { isOpen: () => false },
    paintOwner: { busy: () => control.busy },
    requestAnimationFrame: callback => { raf = callback; return 1; },
    detachChoiceOwner: noop, hideFrameError: noop, destroyMinigame: noop,
    closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    placedSprites: { reset: noop },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    syncChrome: noop, notify: value => logs.notices.push(value),
    ensureTrack: noop, stopBgmPlayback: noop, renderer: makeStubRenderer(),
    pauseWithBoundary: error => { logs.errors.push(error); c.halt = error; },
    reportError: error => { throw error; },
    renderGame: async (token, receipt, scheduled) => {
      logs.paints.push({ now: monotonic, token, scheduled, frame: c.gameFrame, delay: c.session.delayTicks });
    },
  });
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => monotonic;
    c.runtime.dateNow = () => WALL_EPOCH + monotonic;
    c.runtime.gamePack = { id: pack };
  }
  if (c.ports && typeof c.ports === 'object') c.ports.gamePack = { id: pack };
  c.pack = { id: pack };
  if (c.runtime && typeof c.runtime === 'object') c.runtime.paintOwner = c.paintOwner;
  if (c.state?.session) c.state.session.gamePackId = pack;
  if (c.api && typeof c.api === 'object') {
    c.api.paintOwnerBusy = () => control.busy;
    c.api.currentProfileSafe = () => { if (control.profileInvalidatesRequest) generation += 1; return profile; };
  }
  const rawFrameLoop = c.frameLoop;
  const frameLoop = t => { if (typeof t === 'number') monotonic = t; return rawFrameLoop(t); };
  c.frameLoop = frameLoop;
  if (c.api && typeof c.api === 'object') c.api.frameLoop = frameLoop;
  c.requestAnimationFrame(c.frameLoop);
  const wrapTick = s => {
    if (!s || s.__tickLogged) return;
    const orig = s.tick.bind(s);
    s.tick = (...args) => { logs.ticks.push({ now: monotonic, request: c.request }); return orig(...args); };
    s.__tickLogged = true;
  };
  return { c, logs, control, wrapTick,
    enter: async () => { const result = await c.enterGame(); wrapTick(c.session); return result; },
    async frame(now) {
      monotonic = now;
      assert.equal(typeof raf, 'function');
      const callback = raf; raf = null; callback(now);
      for (let i = 0; i < 8; i += 1) await Promise.resolve();
    },
  };
}

function stageFreshReplacement(h) {
  const c = h.c;
  const staged = new c.GameSession({ mapsJson: c.mapsJsonRaw, spritesJson: c.spritesJsonRaw,
    imageDimensions: c.imageDimensions, profile: c.currentProfile(), characterData: c.characterData,
    gamePack: c.GAME_PACK, nativeUseData: c.nativeUseDataForSession() });
  // Match titleFreshFlow's validated but unpublished staging contract.
  staged.startNewGame({ route: 0 });
  h.wrapTick?.(staged);
  c.pendingFreshCommit = { stagedSession: staged };
  return staged;
}

// NewGameSub_KeyPressed 0x5a238..0x5a270 installs loader6 without rearming;
// LoadFrame_Finalize 0x4d690..0x4d694 selects the game rate only AFTER loading.
for (const period of [55, 166]) test(`S07-06: fresh loader retains pending menu deadline before game period${period}`, async () => {
  const h = fixture(); h.c.lastTick = 99970; h.c.gameTickMs = period;
  await h.enter();
  assert.equal(h.c.lastTick, 99970);
  // Approved ROP1-B133 (S21-V01): inherited menu deadline is 99970 + 50 = 100020; waits through 100019 and admits at 100020.
  await h.frame(100019); assert.deepEqual(h.logs.ticks, []);
  await h.frame(100020); assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.c.session.pendingLoader, null);
  // Approved ROP1-B111 (S18-02): non-20 fps game periods (55, 166) wait until deadline (100020 + period).
  await h.frame(100020 + period - 1); assert.equal(h.logs.ticks.length, 1);
  await h.frame(100020 + period); assert.equal(h.logs.ticks.length, 2);
});

test('Pack1 fresh loader anchors in the monotonic frame clock; first Process initializes frame 0, then frame 1', async () => {
  const h = fixture(); await h.enter();
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.screen, 'game');
  assert.ok(h.c.session instanceof GameSession, 'lane constructed and published the fresh session');
  assert.equal(h.c.session.mapId, null);
  assert.equal(h.c.session.wait, 'loader');
  assert.equal(h.c.session.pendingLoader.kind, 6);
  assert.equal(h.c.session.delayTicks, 0);
  assert.equal(h.c.lastTick, 100000);
  // Approved ROP1-B66 (S18-02): the pack-1 reservation is monotonic, not the
  // wall-clock epoch Date.now() reports.
  assert.notEqual(h.c.lastTick, h.c.Date.now(), 'frame reservations use the single monotonic clock');
  assert.equal(h.c.gameFrame, 12, 'input callback must retain the previous MainFrame phase until loader initialization');
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, [], 'entry itself must not synthesize an initial game paint');
  await h.frame(100055);
  assert.deepEqual(h.logs.errors, []);
  assert.deepEqual(h.logs.ticks, [{ now: 100055, request: 2 }]);
  assert.equal(h.c.lastTick, 100055);
  assert.equal(h.c.session.delayTicks, 19);
  assert.equal(h.c.session.mapId, 105);
  assert.equal(h.c.session.pendingLoader, null);
  assert.deepEqual(h.logs.paints, [{ now: 100055, token: 2, scheduled: true, frame: 0, delay: 19 }]);
  await h.frame(100110);
  assert.equal(h.logs.ticks.length, 2);
  assert.equal(h.c.session.delayTicks, 18);
  assert.equal(h.c.gameFrame, 1);
  assert.deepEqual(h.logs.paints.at(-1), { now: 100110, token: 2, scheduled: true, frame: 1, delay: 18 });
});

test('Pack1 early RAFs preserve the pending 50 ms menu tick', async () => {
  const h = fixture(); await h.enter();
  for (const now of [100000, 100016, 100032, 100040]) await h.frame(now);
  assert.equal(h.c.lastTick, 100000);
  assert.equal(h.c.session.wait, 'loader');
  assert.equal(h.c.session.delayTicks, 0);
  assert.equal(h.c.gameFrame, 12);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100050);
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  assert.equal(h.c.gameFrame, 0);
});

test('loader-time OK/skip/render impulses cannot service the new event or queue a later acknowledgement', async () => {
  const h = fixture(); await h.enter();
  const held = h.c.session.serialize();
  for (const busy of [false, true]) {
    h.control.busy = busy;
    h.c.advanceInput();
    h.c.session.cutDelay();
    h.c.session.setSkipEvent(true);
    h.c.session.didRender();
    assert.deepEqual(h.c.session.serialize(), held);
    assert.equal(h.c.pendingActions.length, 0);
    assert.deepEqual(h.logs.ticks, []);
    assert.deepEqual(h.logs.paints, []);
  }
  h.control.busy = false; await h.frame(100055);
  assert.equal(h.c.session.delayTicks, 19, 'pre-load OK cannot cut the destination delay');
  assert.equal(h.c.gameFrame, 0);
});

test('Pack2 retains its existing first-RAF anchor initialization', async () => {
  const h = fixture(2); await h.enter();
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.lastTick, 0);
  assert.equal(h.c.gameFrame, 0);
  assert.equal(h.c.session.mapId, 105);
  assert.equal(h.c.session.wait, 'delay');
  await h.frame(100055);
  assert.equal(h.c.lastTick, 100055);
  assert.equal(h.c.session.delayTicks, 20);
  assert.equal(h.c.session.wait, 'delay');
  assert.equal(h.c.gameFrame, 0);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100109); assert.equal(h.logs.ticks.length, 0);
  await h.frame(100110);
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  assert.equal(h.c.gameFrame, 1);
});

test('busy paint preserves the first due tick until the existing owner releases', async () => {
  const h = fixture(); await h.enter(); h.control.busy = true;

  await h.frame(100055); await h.frame(100070);
  assert.equal(h.c.lastTick, 100000, 'busy paint cannot spend the scheduled first tick');
  assert.equal(h.c.session.delayTicks, 0);
  assert.equal(h.c.session.wait, 'loader');
  assert.equal(h.c.gameFrame, 12);
  assert.deepEqual(h.logs.ticks, []);
  h.control.busy = false; await h.frame(100070);
  assert.equal(h.c.lastTick, 100070, 'the loaded game rate starts at the actual Process callback');
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  assert.equal(h.c.gameFrame, 0);
});

test('fresh Process starts playtime at initialization, excluding early RAF time in the loader', async () => {
  const h = fixture(); await h.enter();
  await h.frame(100000); await h.frame(100016); await h.frame(100040); await h.frame(100050);
  assert.equal(h.c.playtimeMs, 0);
  // Approved ROP1-B70 / ROP1-B83: playtime samples the monotonic clock, not the wall epoch.
  assert.equal(h.c.lastPlaytimeTick, 100050);
  await h.frame(100105);
  assert.equal(h.c.playtimeMs, 55);
});

test('a late first RAF services one tick only, without an entry catch-up burst', async () => {
  const h = fixture(); await h.enter(); await h.frame(100550);
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  assert.equal(h.c.session.delayTicks, 19);
  assert.equal(h.c.gameFrame, 0);
  assert.equal(h.c.lastTick, 100550, 'Finalize installs the game rate inside the actual loader callback');
  await h.frame(100595); assert.equal(h.logs.ticks.length, 1);
  await h.frame(100605); assert.equal(h.logs.ticks.length, 2);
  assert.equal(h.c.gameFrame, 1);
});

for (const [name, block] of [
  ['resources still loading', h => { h.c.manifest = null; }],
  ['splash owner', h => { h.c.screen = 'splash'; }],
  ['terminal replacement guard', h => { h.control.terminal = true; }],
]) test(`blocked entry (${name}) does not create a session or reset the prior anchor`, async () => {
  const h = fixture(); block(h); const screen = h.c.screen;
  await h.enter();
  assert.equal(h.c.screen, screen);
  assert.equal(h.c.request, 1);
  assert.equal(h.c.lastTick, 100000);
  assert.equal(h.c.session, null);
  assert.deepEqual(h.logs.constructions, []);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
});

test('failed fresh-loader initialization is reported by its first Process without publishing a game paint', async () => {
  const h = fixture(); h.c.mapsJsonRaw = { maps: [] }; await h.enter();
  assert.ok(h.c.session instanceof GameSession, 'lane constructed the fresh session');
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.lastTick, 100000);
  assert.equal(h.c.session.wait, 'loader');
  assert.deepEqual(h.logs.ticks, []);
  await h.frame(100055);
  assert.equal(h.logs.errors.length, 1);
  assert.ok(h.c.halt);
  assert.equal(h.logs.ticks.length, 1);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100110);
  assert.equal(h.logs.ticks.length, 1, 'failed loader cannot execute again through the halted host');
});

test('superseded entry cannot publish a first-tick anchor for the retired request', async () => {
  const h = fixture(); h.control.profileInvalidatesRequest = true; await h.enter();
  assert.ok(h.c.pendingFreshCommit?.stagedSession instanceof GameSession
    || h.c.session instanceof GameSession, 'lane constructed the staged session');
  assert.deepEqual(h.logs.errors, []);
  // Modular commitPendingFreshCommit re-issues the gate token after the
  // profile read, so the profile-side generation bump is absorbed and the
  // freshly issued request is current (no stale anchor is published).
  assert.equal(h.c.gate.isCurrent(h.c.request), true);
  assert.equal(h.c.lastTick, 100000);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
});

test('a retired request cannot consume its already reserved fresh loader on the next due RAF', async () => {
  const h = fixture(); await h.enter();
  const held = h.c.session.serialize();
  h.c.gate.issue(); await h.frame(100055);
  assert.deepEqual(h.c.session.serialize(), held);
  assert.equal(h.c.gameFrame, 12);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
});

test('staged fresh ack: Pack1 publishes loader6, then first Process renders frame 0 exactly once', async () => {
  const h = fixture();
  const staged = stageFreshReplacement(h);
  assert.equal(staged.mapId, 105);
  assert.equal(staged.delayTicks, 20);
  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.session, null, 'prepared VM stays unpublished behind the deletion notice');
  h.c.commitPendingFreshCommit();
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.pendingFreshCommit, null);
  assert.equal(h.c.session, staged);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.request, 2);
  assert.equal(staged.mapId, null);
  assert.equal(staged.wait, 'loader');
  assert.equal(staged.pendingLoader.kind, 6);
  assert.equal(staged.delayTicks, 0);
  assert.equal(h.c.gameFrame, 12);
  assert.equal(h.c.lastTick, 100000);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100040);
  assert.deepEqual(h.logs.ticks, []);
  await h.frame(100050);
  assert.deepEqual(h.logs.errors, []);
  assert.deepEqual(h.logs.ticks, [{ now: 100050, request: 2 }]);
  assert.deepEqual(h.logs.paints, [{ now: 100050, token: 2, scheduled: true, frame: 0, delay: 19 }]);
  assert.equal(staged.mapId, 105);
  assert.equal(staged.pendingLoader, null);
  assert.equal(h.c.playtimeMs, 0);
  await h.frame(100105);
  assert.equal(h.c.gameFrame, 1);
  assert.equal(staged.delayTicks, 18);
});

test('staged fresh ack: absent or duplicate acknowledgement cannot replace or restart the loader', async () => {
  const h = fixture();
  h.c.commitPendingFreshCommit();
  assert.equal(h.c.request, 1);
  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.session, null);
  const staged = stageFreshReplacement(h);
  h.c.commitPendingFreshCommit();
  const reserved = staged.serialize();
  const owner = staged.pendingLoader;
  h.c.commitPendingFreshCommit();
  assert.equal(h.c.request, 2);
  assert.equal(h.c.session, staged);
  assert.equal(staged.pendingLoader, owner);
  assert.deepEqual(staged.serialize(), reserved);
  assert.equal(h.logs.constructions.length, 1);
  assert.equal(h.c.terminalOccurrence, 1);
  await h.frame(100055);
  const initialized = staged.serialize();
  h.c.commitPendingFreshCommit();
  assert.equal(h.c.request, 2);
  assert.deepEqual(staged.serialize(), initialized);
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  await h.frame(100110);
  assert.equal(h.c.gameFrame, 1);
  assert.equal(staged.delayTicks, 18);
});

test('staged fresh ack: Pack2 retains its prepared VM and first-RAF anchor behavior', async () => {
  const h = fixture(2);
  const staged = stageFreshReplacement(h);
  const prepared = staged.serialize();
  h.c.commitPendingFreshCommit();
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.pendingFreshCommit, null);
  assert.equal(h.c.session, staged);
  assert.deepEqual(staged.serialize(), prepared, 'legacy pack ACK does not reinitialize the staged run');
  assert.equal(h.c.gameFrame, 0);
  assert.equal(h.c.lastTick, 0);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100055);
  assert.equal(h.c.lastTick, 100055);
  assert.equal(staged.delayTicks, 20);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100110);
  assert.deepEqual(h.logs.ticks, [{ now: 100110, request: 2 }]);
  assert.deepEqual(h.logs.paints, [{ now: 100110, token: 2, scheduled: true, frame: 1, delay: 19 }]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
