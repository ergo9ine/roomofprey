// Consolidated unit suite (15 source files): tests/unit/rop4/rop4-native-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP4Boot } from '../../../src/packs/rop4/core/boot.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/core/cond.js';
import { EVTFX4 } from '../../../src/packs/rop4/core/event-effects.js';
import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/core/opcode.js';
import { createUmRand } from '../../../src/packs/rop4/core/rng.js';
import { loadRoP4Cash, ROP4_EXCLUDED_LANES, ROP4_OPTION_DEFAULTS, ROP4_SAVED_LANES, saveRoP4Cash } from '../../../src/packs/rop4/core/save.js';
import { loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { extendRoP4State, getSwitchKeyword4 } from '../../../src/packs/rop4/core/state.js';
import { closePlate, createTextBox, initTextBox, keyPressedInTextBox, openPlate, sceneView } from '../../../src/packs/rop4/core/textbox.js';
import { ROP4_FRAME_CLASSES, ROP4_OPTION_BYTES, ROP4_SYSTEM_MENU, ROP4_TITLE_ROW_TARGETS, ROP4_VERBS, setRoP4OptionByte } from '../../../src/packs/rop4/core/titleflow.js';
import { ROP4_BLOCK_PATTERNS, ROP4_FUNCTION_ROUTES, RoP4GameSession as __imp_0_RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { ACHIEVEMENT_BAR_ANCHOR_COMP, ACHIEVEMENT_BAR_ANCHOR_ROP4, ACHIEVEMENT_BAR_FILL_ASSET, ACHIEVEMENT_BAR_HEAD_ASSET, ACHIEVEMENT_BAR_TAIL_ASSET, achievementBarAnchor, buildAchievementBarSegments, calculateAchievementBudget, planAchievementBarForFrame, renderAchievementBarForFrame, resolveAchievementFrameState } from '../../../src/packs/rop4/legacy-v1/render/achievement.js';
import { buildRoP4MissionPage, getRoP4MissionSwitch, hitRoP4Mission, MISSION_SCENE9_BLOBS, paintRoP4MissionPage, ROP4_CM_TAB_BUTTONS, ROP4_MISSION_TOTAL, roP4MissionAttainment, roP4MissionTabList, setRoP4MissionSwitch } from '../../../src/packs/rop4/legacy-v1/render/mission.js';
import { buildKeywordFrame, ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT } from '../../../src/packs/rop4/legacy-v1/render/notebook.js';
import { buildRoP4OptionsPlan, paintRoP4Options, ROP4_OPTIONS_CELLS, ROP4_OPTIONS_FAIL_CLOSED, ROP4_OPTIONS_FRAME, ROP4_OPTIONS_NATIVE, ROP4_OPTIONS_POPUP, ROP4_OPTIONS_ROWS, rop4OptionsComponentPos, rop4OptionsPopupAnchor } from '../../../src/packs/rop4/legacy-v1/render/options.js';
import { ROP4_CHARHUB_LANDINGS_ROP4, ROP4_CHARHUB_LOCKED_POPUP_ROP4 } from '../../../src/packs/rop4/legacy-v1/ui/charhub.js';
import { createRoP4MissionController, ROP4_MISSION_SFX } from '../../../src/packs/rop4/legacy-v1/ui/mission.js';
import { applyRoP4OptionAction, ROP4_OPTIONS_ARMS, ROP4_OPTIONS_FRESH, ROP4_OPTIONS_TAPS, roP4OptionInvert, roP4OptionsBack, roP4OptionsCompTap, roP4OptionWrapDown, roP4OptionWrapUp } from '../../../src/packs/rop4/legacy-v1/ui/options.js';
import { SCREEN_ROP4, SELECT_SYSTEM_MENU_ROP4, UISCENE_BLOB_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { maxLinesForOp, openDialogueBox } from '../../../src/packs/rop4/render/dialoguepaint.js';
import { describeRoP4ItemPopupDraw, layoutRoP4ItemPopup, ROP4_ITEMPOPUP_CHROME } from '../../../src/packs/rop4/render/itempopup.js';
import { countRop4PaintedPixels } from '../../../src/packs/rop4/render/layout-helpers.js';
import { createOpPainter } from '../../../src/packs/rop4/render/op-painter.js';
import { prepareImage } from '../../../src/packs/rop4/render/ui565.js';
import { rop4BgDims } from '../../../src/packs/rop4/resources/bg-dimensions.js';
import { Contact, CONTACT_CONTAINERS, createContact } from '../../../src/packs/rop4/ui/frames/contact.js';
import { createFrontEnd } from '../../../src/packs/rop4/ui/frontend.js';
import { createMinigamePresenter } from '../../../src/packs/rop4/ui/minigame.js';
import { createRoP4OfflineService } from '../../../src/packs/rop4/ui/offline-service.js';
import { createPageHooks, ROP4_CONTACT_LINKS } from '../../../src/packs/rop4/ui/page-hooks.js';
import { makeHost } from '../../helpers/rop4-ui-host.js';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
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

// --- tests/rop4-greedy2.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-greedy2", async () => {
      const RoP4GameSession = __imp_0_RoP4GameSession;
/** RoP4 greedy-2: ops 113/114/38/47/34/15/27 — reverse + VM landing.
 *
 * Owns: this file (no new fixtures: corpus numbers replayed live from
 * tests/fixtures/rop4-scenario/scenario.json). Reads (never writes):
 * src/game/rop4/* (opcode widths, VM routes, minigame host). No browser.
 * No src/ writes. Skip qa-static.
 *
 * Native ground (all `libroomofprey4.arm32`, Capstone 5.0.7 re-decode;
 * widths READ from `src/packs/rop4/core/opcode.js`, never re-derived):
 * - op113 `saveFlag` @0x8b494 (w1): `gd+0x187E := u8(t0)`, `mov r5,#0`,
 *   TickMovie-113 -> DEFAULT @0x86d30 (one-frame yield). No cond/TickMovie/
 *   op reader (all 83 `mov *,#0x1840` sites classified) — banked STATE
 *   anyway (persistent gd byte, exact FS_LoadDGameData round-trip).
 * - op114 `keywordWrite` @0x8b3fc (w3, op110's trampoline): SetSwitch
 *   number 0x72 -> tier-1 @0x87cf8 -> tier-2 slot 74 @0x87c90 -> worker
 *   @0x87d7c (cur>0/equal skip; `SetSwitchKeyword @0x90494` guard id>199;
 *   [1,*,1] tail = StopSkip + @0x95d6c popup). Reader: cond 7
 *   `keywordSwitchEq @0x8bcdc` — STATE. Flag-1+popup parks `itemPopup`
 *   (TickMovie-114 @0x871ec polls @0x7e904; MovieSkip-114 @0x86970-86a30
 *   releases); otherwise one-frame yield.
 * - op38 `qteInit` @0x8b6e4 (w6): StopSkip, QTE object at ev+0xbc,
 *   `[ev+#0xba] := 1`, `QTE::init @0xc55cc`, skip-flag yield;
 *   TickMovie-38 @0x8715c holds while +0xba != 0 (the `qte` park; skip
 *   releases via MovieSkip-38 @0x8697c). Verdict `getProcEvtNum @0xc49d0`:
 *   WIN -> da (operand 4), LOSE -> db (operand 5).
 * - op47 `itemRemove` @0x8b09c (w1): SetItemScript 0x2f arm -> @0xa3c84
 *   compacts out every slot holding the item (cond-6 bank: STATE) +
 *   @0x9371c use-item clear, `mov r5,#1` CONTINUE.
 * - op34 `minigameLaunch` @0x8b814 (w4): StopSkip, f4 := 0, f5 <- d8 (WIN),
 *   f6 <- d9 (LOSE), `mov r5,#0`; TickMovie-34 @0x8716c holds while
 *   f4 <= 1 (the `minigame` park; skip does NOT release — MovieSkip
 *   forwards into the minigame @0xafbb8). Verdicts write NO bank.
 * - op15 `cursorType` @0x8b540 (w2): SetCursorType @0x888ac, `mov r5,#1`
 *   CONTINUE. (0,0) deselect clears use-item (cond-14 cell); (1,X) with a
 *   slot holding X selects (use-item := X, cursor := 1 — cond-14/cond-2
 *   cells: STATE); (1,X) with no such slot writes nothing.
 * - op27 `soundFlag` @0x8b1dc (w0): `[ev+#0xb9] := 1`, StopSound tail,
 *   `mov r5,#0` (TickMovie-27 DEFAULT: one-frame yield). +0xb9 read only
 *   by the TickEvent pump reroute (@0x8948c -> ChangeFrame(3,6)): effect.
 *
 * Label discipline: d8 is WIN and d9 is LOSE for op34 (FinishMiniGame
 * bool-1 -> f5 <- d8 @0x8986c), da is WIN and db is LOSE for op38
 * (ldrbne +0x5b @0xc49d8) — both opposite the recon labels.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const W = [...FUNCTION_WIDTHS_ROP4];

function synthMap(id, funcHex, strings = { count: 0, entries: [] }) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function runChunk(session, id) {
  session.enterMap(id);
  return session.snapshot();
}

function decodeCorpusSites(op) {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const out = [];
  const recs = scenario.scenes.map((r) => [r.id, r.functions.chunks])
    .concat(scenario.systemBanks.map((r) => [`bank:${r.assetId}`, r.functions.chunks]));
  for (const [rid, chunks] of recs) {
    for (const c of chunks) {
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const ops = [...b.subarray(i, i + W[o])];
        i += W[o];
        if (o === op) out.push({ id: rid, chunk: c.id, ops });
      }
    }
  }
  return out;
}

// ---------- green: geometry + fingerprints ----------

test('rop4 greedy2: native case addresses + widths for 15/27/34/38/47/113/114', () => {
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(15), 0x8b540);
  assert.equal(at(27), 0x8b1dc);
  assert.equal(at(34), 0x8b814);
  assert.equal(at(38), 0x8b6e4);
  assert.equal(at(47), 0x8b09c);
  assert.equal(at(113), 0x8b494);
  assert.equal(at(114), 0x8b3fc);
  assert.deepEqual(
    [W[15], W[27], W[34], W[38], W[47], W[113], W[114]],
    [2, 0, 4, 6, 1, 1, 3],
  );
  for (const op of [15, 27, 34, 38, 47, 113, 114]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op ${op} runs`);
  }
});

test('rop4 greedy2: corpus fingerprints reproduce live', () => {
  assert.equal(decodeCorpusSites(113).length, 295);
  assert.equal(decodeCorpusSites(114).length, 267);
  assert.equal(decodeCorpusSites(47).length, 246);
  assert.equal(decodeCorpusSites(38).length, 125);
  assert.equal(decodeCorpusSites(15).length, 99);
  assert.equal(decodeCorpusSites(27).length, 51);
  assert.equal(decodeCorpusSites(34).length, 31);
  // op114: byte2 is ALWAYS 1; byte0 == 1 on 232/267 (all [1,*,1] popup sites).
  const s114 = decodeCorpusSites(114);
  assert.ok(s114.every((s) => s.ops[2] === 1), 'op114 value byte always 1');
  assert.equal(s114.filter((s) => s.ops[0] === 1).length, 232);
  assert.ok(Math.max(...s114.map((s) => s.ops[1])) <= 199, 'op114 ids pass the <= 199 guard');
  // op15: (0,0) x96 + three (1,X) selects.
  assert.deepEqual(
    decodeCorpusSites(15).filter((s) => s.ops[0] !== 0).map((s) => s.ops).sort((a, b) => a[1] - b[1]),
    [[1, 12], [1, 112], [1, 146]],
  );
  // op34 covers all 11 minigame slots; op38 all 8 QTE kinds.
  assert.deepEqual(
    [...new Set(decodeCorpusSites(34).map((s) => s.ops[0]))].sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  assert.deepEqual(
    [...new Set(decodeCorpusSites(38).map((s) => s.ops[2]))].sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  // The embedded block-pattern table matches the minigames fixture exactly.
  const pat = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-minigames', 'blockpuzzle-patterns.json'), 'utf8'));
  assert.deepEqual(ROP4_BLOCK_PATTERNS.map((r) => [...r]), pat.rows);
});

// ---------- green: VM behaviour ----------

test('rop4 greedy2 VM: op113 banks the save byte and yields one frame', () => {
  const session = freshSession([synthMap(900, '7105')]);
  runChunk(session, 900);
  assert.equal(session.game.saveByte4, 5);
  assert.equal(session.snapshot().wait, 'yield');
  const fx = session.effects.find((e) => e.opcode === 113);
  assert.deepEqual([fx.type, fx.value], ['saveByte', 5]);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie-113 DEFAULT releases');
  // Checkpoint carries the lane (native FS_LoadDGameData round-trip): use
  // an op-free chunk so the import entry cannot rewrite the restored byte.
  const idle = freshSession([synthMap(915, '11')]);
  idle.enterMap(915);
  assert.equal(idle.snapshot().wait, null);
  idle.game.saveByte4 = 9;
  const cp = idle.exportRoP4Checkpoint();
  assert.equal(cp.saveByte4, 9);
  idle.game.saveByte4 = 0;
  idle.importRoP4Checkpoint(cp);
  assert.equal(idle.game.saveByte4, 9);
});

test('rop4 greedy2 VM: op47 removes every matching slot and continues', () => {
  const session = freshSession([synthMap(901, '2f07')]);
  session.game.itemSlots.push(7, 9, 7);
  runChunk(session, 901);
  assert.equal(session.snapshot().wait, null, 'op47 CONTINUES (mov r5,#1)');
  assert.deepEqual(session.game.itemSlots, [9], 'all occurrences compacted out');
  assert.equal(session.game.useData[0], -1, '@0x9371c clears the use-item cell');
  const fx = session.effects.find((e) => e.opcode === 47);
  assert.deepEqual([fx.type, fx.item, fx.removed], ['itemRemove', 7, 2]);
  // READER check: cond 6 haveItem(7) now reads false, haveItem(9) true.
  assert.equal(session.evaluateCondition({ code: 6, operands: [7], offset: 0 }, 0), false);
  assert.equal(session.evaluateCondition({ code: 6, operands: [9], offset: 0 }, 0), true);
});

test('rop4 greedy2 VM: op15 deselect clears use-item; select needs the slot', () => {
  const session = freshSession([synthMap(902, '0f0000')]);
  session.game.useData[0] = 12;
  session.game.cursorType = 1;
  runChunk(session, 902);
  assert.equal(session.snapshot().wait, null, 'op15 CONTINUES');
  assert.equal(session.game.useData[0], -1, 'deselect clears +0x1852');
  // The deselect tail is `GameData::InitUseData @0x9371c` + `Cursor::
  // DefTypeBefCursor` + `Cursor::ChangeHandCursor @0x889b4-0x889c0`, whose
  // `SetCursorMot(0,0,0) @0x5e250` stores `[cursor+0x14] := 0` (`strb r1,
  // [r0,#0x14] @0x5e258`): the hand cursor, for EVERY prior type (real op15
  // under unicorn: types 0..3 -> 0, with or without an armed item). The old pin
  // ("cursor-type untouched") was the pre-H8 reading of the call chain.
  assert.equal(session.game.cursorType, 0, 'deselect = ChangeHandCursor: cursor type := 0');
  // Select with no slot holding the item: total no-op.
  const sel = freshSession([synthMap(903, '0f010c')]);
  runChunk(sel, 903);
  assert.equal(sel.game.useData[0], -1);
  assert.equal(sel.game.cursorType, 0);
  // Select with the slot present: both cond cells latch.
  sel.game.itemSlots.push(12);
  sel.enterMap(903);
  assert.equal(sel.game.useData[0], 12, '+0x1852 := item (cond-14 cell)');
  assert.equal(sel.game.cursorType, 1, '+0x14 := 1 (cond-2 cell)');
  assert.equal(sel.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), true);
  assert.equal(sel.evaluateCondition({ code: 2, operands: [1], offset: 0 }, 0), true);
});

test('rop4 greedy2 VM: op27 stops sound and yields one frame', () => {
  const session = freshSession([synthMap(905, '1b')]);
  runChunk(session, 905);
  assert.equal(session.snapshot().wait, 'yield');
  const fx = session.effects.find((e) => e.opcode === 27);
  assert.deepEqual([fx.type, fx.flagByte, fx.via], ['soundStop', 0xb9, 'StopSound']);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie-27 DEFAULT releases');
});

test('rop4 greedy2 VM: op114 flag-0 writes the keyword bank and yields', () => {
  const session = freshSession([synthMap(906, '72000501')]);
  runChunk(session, 906);
  assert.equal(getSwitchKeyword4(session.game, 5), 1, 'gd+0x10b field latched');
  assert.equal(session.snapshot().wait, 'yield');
  // READER check: cond 7 keywordSwitchEq(5,1) reads the latched field back.
  assert.equal(session.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), true);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie-114 flag-0 releases via DEFAULT');
  // Equal write is a native no-op (beq @0x87d30): effect records wrote:false.
  const session2 = freshSession([synthMap(907, '72000501')]);
  session2.game.keywordBytes4 = [...session.game.keywordBytes4];
  session2.enterMap(907);
  const fx2 = session2.effects.find((e) => e.opcode === 114);
  assert.equal(fx2.wrote, false);
  assert.equal(fx2.popupFired, false);
});

test('rop4 greedy2 VM: op114 flag-1 fires the popup: the card is queued and the op yields one frame (no park)', () => {
  // [rop4-parity-ui] was "parks itemPopup / skip releases": non-native. SetSwitch(114) tails SetCollectPopup(2, id) @0x87df4 (queue, free-running
  // card) after StopSkip; TickMovie-114 @0x871ec polls EvtPopup::IsEvtPopup @0x7e904 (kind 0 only) and releases on its first tick.
  const session = freshSession([synthMap(908, '72010501')]);
  runChunk(session, 908);
  assert.equal(getSwitchKeyword4(session.game, 5), 1);
  assert.equal(session.snapshot().wait, 'yield', 'one yielded frame');
  const fx = session.effects.find((e) => e.opcode === 114);
  assert.equal(fx.popupFired, true);
  assert.deepEqual(session.collectPopups4, [{ kind: 2, id: 5 }], 'SetCollectPopup(2, 5) queued');
  assert.equal(session.tick().wait, null);
  // Skipping does not change it: StopSkip @0x87e84-class clears the skip byte the op then returns.
  const session2 = freshSession([synthMap(909, '72010601')]);
  session2.enterMap(909);
  assert.equal(session2.snapshot().wait, 'yield');
  assert.deepEqual(session2.collectPopups4, [{ kind: 2, id: 6 }]);
});

test('rop4 greedy2 VM: op34 launches the minigame and parks; verdict dispatches', () => {
  const strings = { count: 1, entries: [{ id: 49, hex: '41', text: 'ABC' }] };
  const session = freshSession([synthMap(910, '2205310c0d', strings)]);
  runChunk(session, 910);
  assert.equal(session.snapshot().wait, 'minigame', 'TickMovie-34 @0x8716c parks');
  assert.equal(session.skipping, false, 'op34 StopSkips');
  const fx = session.effects.find((e) => e.opcode === 34);
  // d8 is WIN and d9 is LOSE (opposite the recon labels).
  assert.deepEqual([fx.gameIdx, fx.textId, fx.winEvt, fx.loseEvt], [5, 49, 12, 13]);
  assert.equal(session.minigame.gameIdx, 5);
  assert.equal(session.minigame.winEvt, 12);
  assert.equal(session.minigame.loseEvt, 13);
  // Ticks stay parked, even while skipping (MovieSkip forwards into the game).
  session.tick();
  assert.equal(session.snapshot().wait, 'minigame');
  session.skipping = true;
  session.tick();
  assert.equal(session.snapshot().wait, 'minigame');
  session.skipping = false;
  // Wrong-wait guards fail closed like the select seams.
  assert.throws(() => session.resolveQte(true), /resolveQte: not waiting for QTE verdict/);
  // WIN resolves to d8 through the shared dynamic helper (miss = silent).
  session.resolveMinigame(true);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.minigame, null, 'FreeMiniGame clears the session (f4 = 2)');
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 12, 255]);
});

test('rop4 greedy2 VM: op34 MicroScope parks display-only (no verdict)', () => {
  const strings = { count: 1, entries: [{ id: 20, hex: '41', text: 'SCOPE' }] };
  const session = freshSession([synthMap(911, '2202140a0b', strings)]);
  runChunk(session, 911);
  assert.equal(session.snapshot().wait, 'minigame');
  assert.equal(session.minigame.gameIdx, 2);
  assert.throws(() => session.resolveMinigame(true), /no verdict/);
  assert.equal(session.snapshot().wait, 'minigame', 'failed resolve keeps the park');
});

test('rop4 greedy2 VM: op38 launches the QTE and parks; verdict dispatches', () => {
  const session = freshSession([synthMap(912, '261e3203021011')]);
  runChunk(session, 912);
  assert.equal(session.snapshot().wait, 'qte', 'TickMovie-38 @0x8715c parks');
  assert.equal(session.skipping, false, 'op38 StopSkips');
  const fx = session.effects.find((e) => e.opcode === 38);
  // da is WIN and db is LOSE (opposite the recon evtFail/evtSucc labels).
  assert.deepEqual(
    [fx.xPct, fx.yPct, fx.kind, fx.aux, fx.winEvt, fx.loseEvt],
    [30, 50, 3, 2, 16, 17],
  );
  assert.equal(session.qte.winEvt, 16);
  assert.equal(session.qte.loseEvt, 17);
  session.tick();
  assert.equal(session.snapshot().wait, 'qte');
  assert.throws(() => session.resolveMinigame(true), /resolveMinigame: not waiting/);
  // LOSE resolves to db through the shared dynamic helper (miss = silent).
  session.resolveQte(false);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.qte, null, 'FreeQTE clears the session');
  const verdict = session.effects.find((e) => e.type === 'qteVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [false, 17, 255]);
  // WIN takes the in-window tap path to da.
  const session2 = freshSession([synthMap(913, '261e3203021011')]);
  session2.enterMap(913);
  session2.resolveQte(true);
  const verdict2 = session2.effects.find((e) => e.type === 'qteVerdict');
  assert.deepEqual([verdict2.win, verdict2.event], [true, 16]);
});

test('rop4 greedy2 VM: skipping does NOT release the QTE park (MovieSkip-38 = default slot)', () => {
  // `MovieSkip @0x86758` slot 38 is the DEFAULT arm @0x8697c (`mov r0,#0`, not
  // handled): TickMovie @0x86d54-0x86d5c falls through to the normal class
  // @0x8715c, which holds while `[evmgr+#0xba] != 0` (the QTE is live). The real
  // TickMovie under unicorn keeps returning 1 for all 25 corpus op38 sites with
  // the skip flag set; only QTE::proc / resolveQte ends it. (The old pin claimed
  // a release path at @0x8697c — that address is the refusal.)
  const session = freshSession([synthMap(914, '261e3203021011')]);
  session.enterMap(914);
  assert.equal(session.snapshot().wait, 'qte');
  session.skipping = true;
  session.tick();
  assert.equal(session.snapshot().wait, 'qte');
  assert.notEqual(session.qte, null, 'the QTE session survives the skip pulse');
});

test('rop4 greedy2: hub F28 keyword writes land (cond-7 wall falls)', () => {
  // Scene-163 F28's four op114 [0,id,1] sites used to halt at 0x8b3fc; now
  // they latch keyword ids 0..3 and the chunk runs to its trailing op81.
  // Drive the real scene entry (F0 ends at the op35[24] tail-dispatch, the
  // next tick takes C24's else arm to F28 since keyword 0 starts unset).
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const rec = scenario.scenes.find((r) => r.id === 163);
  const session = freshSession([{
    id: rec.id,
    imageId: 0,
    doors: [],
    functions: rec.functions,
    conditions: rec.conditions,
    strings: rec.strings,
  }]);
  session.enterMap(163);
  let guard = 0;
  while (guard++ < 1000 && session.error === null) {
    const w = session.snapshot().wait;
    if (w === null) break;
    if (w === 'dialogue') session.advanceDialogue();
    else if (w === 'itemPopup') session.dismissItemPopup();
    else if (w === 'showTitle') break;
    else session.tick();
  }
  assert.equal(session.error, null, 'entry + F28 no longer halt');
  for (const id of [0, 1, 2, 3]) {
    assert.equal(getSwitchKeyword4(session.game, id), 1, `keyword ${id} latched`);
  }
  assert.equal(session.evaluateCondition({ code: 7, operands: [0, 1], offset: 0 }, 28), true);
  assert.equal(session.snapshot().wait, 'showTitle', 'F28 reaches its trailing op81');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-lastmile.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-lastmile", async () => {
      const RoP4GameSession = __imp_0_RoP4GameSession;
/** GAME-PACK 4 (RoP4) last mile: six opcodes between the port and its first ending.
 *
 * Status: GREEN. The `lastmile.md` §7 VM diff landed in
 * `src/packs/rop4/core/vm.js` (SCOPE 69 -> 74: ops 18/20/64/115/120, the
 * session-level `cutin` wait + `tickCutin`, the mission-switch guard); all 14
 * tests below pass. The file also pins the cond-6 `haveItem` u8-domain fix
 * (native `Item::HaveItem @0xa3d00` -> `@0xa3c6c` reads `ldrsh == u8`, so
 * corpus ids 128..179 evaluate instead of throwing RoP1's signed bound).
 *
 * Native ground (all `libroomofprey4.arm32`, re-derived for this file; widths
 * are READ from `src/packs/rop4/core/opcode.js`, never re-derived):
 * - op115 `missionSwitch` — case @0x8b4e0 (width 1): `mov r1,#0x73` trampoline
 *   into SetSwitch @0x87b00; tier-1 number 0x73 -> @0x87d04 (1 token byte) ->
 *   tier-2 slot 75 @0x87c94 -> worker @0x87df8: `ldrb r1,[d6]`, `mov r2,#1`,
 *   tail `GameData::SetMissionSwitch @0x92a48` (id = u8 operand, value = 1;
 *   id > 23 takes the @0x92b00 pop-return = native silent drop). Skip-flag
 *   yield; TickMovie case 115 -> DEFAULT @0x86d30. Reader sweep (B+BL
 *   whole-binary): `GameData::GetMissionSwitch @0x90f50` has 17 BL callers
 *   (Mission UI 0x516a0/0x5185c/0x51c84/0x53854, GameData cluster
 *   0x91644/0x91670/0x91684/0x91698, mission cluster
 *   0x92ab8/0x92af4(self)/0x92b84/0x92c0c/0x92c84/0x92cec/0x92d10/0x92d5c,
 *   0x9a0ec) — NONE in onCondition (0x8ba6c..0x8bf00), TickMovie
 *   (0x86ac8..0x87268), or any onFunction case. EFFECT, no bank, no park.
 *   Domain (11 sites): {0,4,10,11,13,14,15,16,17,18} — mission ids (<= 23
 *   guard), NOT ending ids (zero guard sites; scene:23:F1 uses id 10).
 * - op120 `timelineWrite` — case @0x8b770 (width 4): `mov r1,r6` into SetSwitch
 *   @0x87b00; tier-1 number 0x78 -> @0x87cac (4 token bytes, straight to the
 *   worker, NO tier-2): s16(d6,d7) via UM_ByteToInt16 @0xd2818, s8(d6)/s8(d7),
 *   tail `GameData::SetTimeLineData @0x90fa4`
 *   (`strh [obj+((5*s8d7+s8d6+0xB5C)<<1)] := s16`, its ONLY caller is the
 *   `b @0x87cf4` tail). `mov r5,#0` UNCONDITIONAL yield; TickMovie case 120
 *   -> DEFAULT @0x86d30. Reader sweep: `GameData::GetTimeLineData @0x90f70`
 *   has ZERO callers (dead getter); the only other table actor is
 *   ResetTimeLineData @0x90fc0 <- `b @0x87d44` (op41's tier-2 worker, pending
 *   routeselect — same table, no conflict since nothing is banked). EFFECT,
 *   no bank, no park. Domain (300 sites): t0 {0..4}, t1 {3..32} (index
 *   parts), t2 full-u8, t3 {0,1}; d8/d9 are fetched but never read (dead
 *   bytes — WHY they vary is UNKNOWN).
 * - op64 `cutinTimer` — case @0x8b04c (width 2) -> SetTextScript @0x89ec8 ->
 *   token slot 9 @0x884cc (2 bytes) -> op dispatch slot 9 -> arm @0x89fa0
 *   (op 0x40 != 0x46): `LoadCutInImage @0x81de4(u8 t0)`; counter +0x35c :=
 *   u8(t1), and if t1 == 1: counter := 0 AND flag +0x358 := 1 (else flag :=
 *   0 @0x8a2fc). Skip-flag yield at the case epilogue; while skipping,
 *   SetTextScript @0x89f20 bypasses the arm entirely (no-op). TickMovie case
 *   64 -> @0x86da4: flag != 0 -> @0x86d88 (skip-eating HOLD, the op35 arm);
 *   else counter-- per frame, <= 0 -> @0x87268 (`FreeCloseImage @0x81c7c`,
 *   then @0x86df0 -> @0x86d30 release); skip during the count -> @0x86e20
 *   (still BUSY: the count IGNORES skip). Other +0x358 readers: the
 *   skip-path clearer @0x86448/0x86454 (latch-0x40 arm) and the tone-region
 *   gate @0x86f38; writers: op64 @0x89fa0, op72 tail @0x8a220, battle setup
 *   @0x89c30, init @0x8c18c. PARKS on a 4th contract (`cutin`: flag-hold +
 *   frame-counted free — NOT op97's ProcEvt countdown, NOT op81's bare
 *   hold, NOT op41's route answer; checked). Domain (34 sites): t0 =
 *   cut-in image id {0..12,14}, t1 = frames {5,10,40} — t1 == 1 (infinite
 *   hold) has ZERO corpus sites.
 * - op18 `effectFreeAll` — case @0x8b15c (width 0, shared SetEffectImage
 *   @0x87a0c dispatcher) -> slot 0 @0x87af4: `FreeAllSpr @0x80d10`
 *   ([ev+0x860]-gated double @0x80cb4 + clear). Returns 0 -> `mov r5,#0`
 *   UNCONDITIONAL yield; TickMovie case 18 -> DEFAULT @0x86d30. 203 sites,
 *   argless. EFFECT.
 * - op20 `effectImage` — same case @0x8b15c -> slot 2 @0x87a38: StopSkip,
 *   4 token bytes, `LoadEvtSpr @0x81100(s8 t0..t2, s8 t3 on stack)`; iff
 *   token byte t2 ([ev+#0xd8]) == 0: [ev+#0x788] := 1 (@0x87ac8) and return
 *   1 -> onFunction DEFAULT epilogue @0x8b000 (skip-flag yield); else
 *   return 0 -> unconditional yield. TickMovie case 20 -> DEFAULT @0x86d30.
 *   +0x788 reader sweep (ldrb/strb-imm whole-binary, 5 sites): write @0x87ac8
 *   (this path); read @0x869e4 (latch-20/21 arms of the UNREACHABLE query fn
 *   @0x86760 — zero callers); render-loop `strbgt [r8,#0x788]` @0x839a0
 *   (r8-base 2-iteration +0x4c-stride sprite array, render-side by shape);
 *   init zeroes @0x8c39c/@0x8c878. No cond, no TickMovie, no op reader.
 *   EFFECT. Domain (188 sites): t0 image-ish
 *   {0,3,6,7,12..29}, t1 {0..4}, t2 {0,1} (the branch), t3 {1,2,3,4,6};
 *   t2 == 0 (flag+continue path) at 151/188 sites. op21 (always flag path)
 *   is NOT in scope — named only so the reader sweep covers both writers.
 * - op63 — ALREADY COMMITTED (case @0x8b04c -> slot @0x8a284: LoadCutInImage
 *   (t0) + SetTextBox(t2, 0), dialogue park; TickMovie 63 -> @0x86fc4).
 *   Verified, no diff. Domain (54 sites): t0 image {0..14}, t1 mode-ish
 *   {0..8,100,102,255}, t2 string id (wide). scene:154:F2's [9,255,35]
 *   shares image 9 with its op64 [9,5].
 *
 * Co-occurrence (drain context): 159 chunks carry op18, 154 carry op20, 153
 * carry both (6 only-18, 1 only-20) — each has ZERO marginal drain alone;
 * they pay off as a pair (+39 in the greedy cover).
 *
 * Measurement (fixtures, re-based on the landed 76-set; the pre-landing
 * 51-set blockers stand in lastmile.md §6): scene:23:F1, scene:60:F12 and
 * scene:154:F2 all drain under committed (endings 6/13/31). Reachable (153
 * scenes / 107 banks / 32 ending scenes, verdicts fixpoint) AND draining:
 * YES — 106 op111 chunks, the three targets plus bank:350:F25,
 * bank:456:F1, bank:459:F1 (op115 sites), scene:58:F1, scene:86:F1, the six
 * flashreverse scene chunks (6:F52, 67:F38, 70:F14, 71:F20, 77:F2, 79:F5)
 * and the pending set (fully absorbed: pending == landed).
  */


const dir = (p) => fileURLToPath(new URL(p, __TESTS_URL));
const scenarioFile = dir('./fixtures/rop4-scenario/scenario.json');
const coverageFile = dir('./fixtures/rop4-coverage/coverage.json');
const sitesFile = dir('./fixtures/rop4-lastmile/six-sites.json');
const measureFile = dir('./fixtures/rop4-lastmile/lastmile-measure.json');
const sites = JSON.parse(fs.readFileSync(sitesFile, 'utf8')).sites;
const measure = JSON.parse(fs.readFileSync(measureFile, 'utf8'));

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

/** Byte-walk the whole corpus (scenes + system banks) for one op's operands. */
function census(op) {
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const out = [];
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        const args = [...b.subarray(i, i + n)];
        i += n;
        if (o === op) out.push(args);
      }
    }
  }
  return out;
}

test('rop4 lastmile: native case addresses + widths are frozen', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[18].addr, 0x8b15c);
  assert.equal(ROP4_FUNCTION_ROUTES[20].addr, 0x8b15c);
  assert.equal(ROP4_FUNCTION_ROUTES[63].addr, 0x8b04c);
  assert.equal(ROP4_FUNCTION_ROUTES[64].addr, 0x8b04c);
  assert.equal(ROP4_FUNCTION_ROUTES[115].addr, 0x8b4e0);
  assert.equal(ROP4_FUNCTION_ROUTES[120].addr, 0x8b770);
  assert.equal(FUNCTION_WIDTHS_ROP4[18], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[20], 4);
  assert.equal(FUNCTION_WIDTHS_ROP4[63], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[64], 2);
  assert.equal(FUNCTION_WIDTHS_ROP4[115], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[120], 4);
  // op63 already runs (committed dialogue); the other five halt today —
  // pinned by the eight red-by-design VM tests below, not by a route
  // assertion here (routes flip to 'run' when the diff lands).
  assert.equal(ROP4_FUNCTION_ROUTES[63].route, 'run');
});

test('rop4 lastmile: census tallies reproduce live (op115/120/64/63/18/20)', () => {
  assert.equal(census(115).length, sites[115].count);
  assert.equal(census(120).length, sites[120].count);
  assert.equal(census(64).length, sites[64].count);
  assert.equal(census(63).length, sites[63].count);
  assert.equal(census(18).length, sites[18].count);
  assert.equal(census(20).length, sites[20].count);
  assert.deepEqual(
    [sites[115].count, sites[120].count, sites[64].count, sites[63].count, sites[18].count, sites[20].count],
    [11, 300, 34, 54, 203, 188],
  );
});

test('rop4 lastmile: operand domains are mission/timeline/cutin namespaces', () => {
  // op115: mission ids, all within the native <= 23 silent-drop guard.
  assert.deepEqual(sites[115].domains, [[0, 4, 10, 11, 13, 14, 15, 16, 17, 18]]);
  assert.ok(Math.max(...sites[115].domains[0]) <= 23);
  // op120: t0 {0..4}, t1 {3..32} index parts; t3 flag-shaped {0,1}.
  assert.deepEqual(sites[120].domains[0], [0, 1, 2, 3, 4]);
  assert.deepEqual(sites[120].domains[3], [0, 1]);
  assert.ok(Math.min(...sites[120].domains[1]) >= 3);
  assert.ok(Math.max(...sites[120].domains[1]) <= 32);
  // op64: cut-in image ids + frame counts {5,10,40}; the t1==1 infinite hold
  // never appears in the corpus.
  assert.ok(Math.max(...sites[64].domains[0]) <= 14);
  assert.deepEqual(sites[64].domains[1], [5, 10, 40]);
  // op20: t2 is the flag branch {0,1}; the flag path dominates.
  assert.deepEqual(sites[20].domains[2], [0, 1]);
  const s20 = census(20);
  assert.equal(s20.filter((a) => a[2] === 0).length, 151);
});

test('rop4 lastmile: ops 18 and 20 have zero marginal drain alone, co-occur', () => {
  assert.deepEqual(measure.coChunk, { has18: 159, has20: 154, both: 153, only18: 6, only20: 1 });
});

test('rop4 lastmile: all three target chunks drain under the landed set', () => {
  // Re-based post-landing (committed 76, lastmile five + flashreverse two in): every target's
  // blocker set is empty under committed, pending AND mine — the pre-landing
  // 51-set blockers (23:F1 {115,120}, 60:F12 {39,68,93,118}, 154:F2
  // {18,20,42,64} -> pending {18,20,64}) stand in lastmile.md §6.
  const byKey = new Map(measure.targets.map((t) => [t.key, t]));
  for (const key of ['scene:23:F1', 'scene:60:F12', 'scene:154:F2']) {
    assert.deepEqual(byKey.get(key).committed, [], `${key} drains under committed`);
    assert.deepEqual(byKey.get(key).pending, [], `${key} drains under pending`);
    assert.deepEqual(byKey.get(key).all, [], `${key} drains under mine`);
  }
  for (const [s, ok] of measure.reachScenesIncludes) assert.equal(ok, true, `scene ${s} reachable`);
});

test('rop4 lastmile: reachable op111 chunks drain (endings 6/13/31), pending absorbed', () => {
  for (const key of ['scene:23:F1', 'scene:60:F12', 'scene:154:F2']) {
    assert.ok(measure.op111BothAll.includes(key), `${key} reachable+draining`);
  }
  // The three target chunks' ending unlocks are already live ops.
  assert.equal(ROP4_FUNCTION_ROUTES[26].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[111].route, 'run');
  // Post-landing the pending 18 are all committed, so the pending set drains
  // exactly the landed set (106 reachable+draining op111 chunks: the "100
  // with mine" board prediction plus the six flashreverse scene chunks) —
  // pinned exactly, not as a subset.
  assert.equal(measure.op111BothAll.length, 106);
  assert.deepEqual(measure.op111BothPending, measure.op111BothAll);
  // The seven chunks the six ops made drain (pre-landing extras over the
  // pending-only 93) are all in the landed reachable+draining set.
  for (const key of ['scene:23:F1', 'scene:154:F2', 'bank:350:F25', 'bank:456:F1', 'bank:459:F1', 'scene:58:F1', 'scene:86:F1']) {
    assert.ok(measure.op111BothAll.includes(key), `${key} reachable+draining with mine`);
  }
});

test('rop4 lastmile: op115 mission id 10 lands with diff (effect + skip yield)', () => {
  const session = freshSession([synthMap(720, '730a')]);
  assert.equal(session.loadMap(720).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'missionSwitch'),
    {
      type: 'missionSwitch', mapId: 720, opcode: 115, operands: [10],
      id: 10, value: 1, wrote: true, via: 'SetMissionSwitch',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op115 id above the native guard lands as unwritten', () => {
  const session = freshSession([synthMap(721, '7318')]);
  assert.equal(session.loadMap(721).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'missionSwitch'),
    {
      type: 'missionSwitch', mapId: 721, opcode: 115, operands: [24],
      id: 24, value: 1, wrote: false, via: 'SetMissionSwitch',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op120 timeline write lands with diff (effect + one-frame yield)', () => {
  // value = s16 of token bytes 2..3 (`UM_ByteToInt16` @0x87cd0 over d8,d9), NOT
  // bytes 0..1 (the row/col pair the old pin read as 1|23<<8 = 5889): the real
  // EventMgr::onFunction under unicorn stores 33 at gd+0x16B8+2*(5*23+1)
  // (rop4-vm-cpu.py ops: 261 corpus op120 sites x 3 random pre-states).
  const session = freshSession([synthMap(722, '7801172100')]);
  assert.equal(session.loadMap(722).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'timelineData'),
    {
      type: 'timelineData', mapId: 722, opcode: 120, operands: [1, 23, 33, 0],
      row: 1, col: 23, value: 33, index: 3024, via: 'SetTimeLineData',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op18 free-all lands with diff (effect + one-frame yield)', () => {
  const session = freshSession([synthMap(723, '12')]);
  assert.equal(session.loadMap(723).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectImage'),
    {
      type: 'effectImage', mapId: 723, opcode: 18, operands: [],
      freed: true, via: 'FreeAllSpr',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op20 yield path lands with diff (t2 == 1)', () => {
  const session = freshSession([synthMap(724, '141d000104')]);
  assert.equal(session.loadMap(724).wait, 'yield');
  const found = session.effects.find((e) => e.type === 'effectImage');
  assert.deepEqual(found, {
    type: 'effectImage', mapId: 724, opcode: 20, operands: [29, 0, 1, 4],
    image: 29, flag: false, via: 'LoadEvtSpr',
  });
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op20 flag path lands with diff (t2 == 0 keeps pumping)', () => {
  const session = freshSession([synthMap(725, '1407000004')]);
  assert.equal(session.loadMap(725).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectImage'),
    {
      type: 'effectImage', mapId: 725, opcode: 20, operands: [7, 0, 0, 4],
      image: 7, flag: true, via: 'LoadEvtSpr',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op64 counted path lands with diff (5-frame cutin park)', () => {
  const session = freshSession([synthMap(726, '400905')]);
  assert.equal(session.loadMap(726).wait, 'cutin');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'cutinShow'),
    {
      type: 'cutinShow', mapId: 726, opcode: 64, operands: [9, 5],
      image: 9, frames: 5, via: 'LoadCutInImage',
    },
  );
  for (let f = 0; f < 4; f += 1) assert.equal(session.tick().wait, 'cutin', `frame ${f}`);
  assert.equal(session.tick().wait, null);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'cutinFree'),
    { type: 'cutinFree', mapId: 726, opcode: 64, via: 'FreeCloseImage' },
  );
});

test('rop4 lastmile: op64 hold path lands with diff (t1 == 1 parks until skip)', () => {
  const session = freshSession([synthMap(727, '400901')]);
  assert.equal(session.loadMap(727).wait, 'cutin');
  session.setSkipEvent(true);
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: cond 6 haveItem spans the native u8 domain (scene-91 C0 evaluates)', () => {
  // Native ground: cond 6 @0x8bcb8 does `ldrb r1,[r5,#0xcc]` (u8 operand)
  // then tails to `Item::HaveItem @0xa3d00`, whose scan at `@0xa3c6c`
  // compares `ldrsh [obj+i*2+#0x2e] == u8(item)` — UNSIGNED, so the domain
  // is the full u8 (corpus cond-6 ids run 1..179, op48 writers 1..180).
  // The old routing through the shared RoP1-signed haveItem seam threw
  // `RangeError: haveItem: expected signed item type -128..127` on every id
  // 128..255 (16 corpus sites, incl. scene 91 C0's 174..177 ladder).
  const session = freshSession([synthMap(730, '11')]);
  session.loadMap(730);
  const evalHave = (id) => session.evaluateCondition(
    { code: 6, operands: Uint8Array.from([id]), offset: 0 }, 0,
  );
  // Empty inventory: every corpus-boundary id reads false — and evaluates
  // instead of throwing (fails on the old signed bound for id >= 128).
  for (const id of [1, 127, 128, 130, 174, 175, 176, 177, 179, 180, 255]) {
    assert.equal(evalHave(id), false, `haveItem(${id}) on empty inventory`);
  }
  // Banked items (the op48 `itemSlots` seam) read back exactly.
  session.game.itemSlots.push(174);
  assert.equal(evalHave(174), true);
  assert.equal(evalHave(175), false);
  // Scene 91's entry C0 — the reachable crash site — evaluates end to end.
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const s91 = raw.scenes.find((s) => s.id === 91);
  const c0 = s91.conditions.chunks.find((c) => c.id === 0);
  const nodes = parseRoP4ConditionChunk(
    Uint8Array.from(Buffer.from(c0.hex, 'hex')), s91.functions.chunks.length, {},
  );
  const walk = (ns) => {
    for (const n of ns) {
      if (n.kind === 'cond') session.evaluateCondition(n, 0);
      if (n.kind === 'branch') for (const b of n.branches) walk(b);
    }
  };
  walk(nodes); // throws before the fix (haveItem 174/175/176/177)
  assert.equal(evalHave(174), true, 'scene-91 C0 ladder head reads the banked item');
});

// [P4-C30] The op64 cut-in park against the original. Scene 6 F13 `20(29,0,1,4) 64(1,5) 63(1,255,82) 18 73(2,83)` with scene 6's
// strings, run under unicorn on the shipped game (tools/rop-audit/rop4_game_oracle.py booted to free roam, the chunk set through
// EventMgr::SetEventData and dispatched with CheckAndDoEvent(-1, 1), frames stepped with GameImpl::update + SDKCanvas::paint; B-S09
// design Appendix B). After the dispatch frame (op20): f0 runs op64 (LoadCutInImage(1), +0x35c 5), f1..f4 +0x35c 4..1, f5 the count
// ends (FreeCloseImage @0x87268) and op63 runs in the same TickEvent. A skip key released before f2: in f2 MovieSkip(64) -> InitTextBox,
// op63 is bypassed and op18 parks. An OK key during the count changes nothing. A key hold 64(1,1) let go before f4: f4 releases and
// runs op63. After Interpreter::stopScript, CheckAndDoEvent(-1, 2) over the parked cut-in runs one TickMovie-64 pass: +0x35c 4 -> 3
// (event 2's op63 waits, then runs in the third frame), or at +0x35c 1 the release and op63 inside the call.
const CUTIN_S6 = JSON.parse(fs.readFileSync(scenarioFile, 'utf8')).scenes.find((s) => s.id === 6);
const CUTIN_F13 = '141d000104' + '400105' + '3f01ff52' + '12' + '490253';
function cutinSession(funcs, conds = [{ id: 0, hex: '00' }]) {
  return freshSession([{
    id: 741,
    imageId: 0,
    doors: [],
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, hex })) },
    conditions: { count: conds.length, chunks: conds },
    strings: CUTIN_S6.strings,
  }]);
}
const cutinFx = (s, mark) => s.effects.slice(mark)
  .filter((e) => ['cutinShow', 'cutinFree', 'dialogue', 'effectImage'].includes(e.type))
  .map((e) => [e.type, e.opcode, e.via ?? null]);

test('[P4-C30] op64 parks its picture id and operand and counts +0x35c frame for frame with the original (scene 6 F13)', () => {
  const s = cutinSession([CUTIN_F13]);
  assert.equal(s.loadMap(741).wait, 'yield', 'the dispatch frame runs op20');
  const left = [];
  for (let f = 0; f <= 4; f += 1) {
    assert.equal(s.tick().wait, 'cutin', `f${f}`);
    assert.deepEqual([s.cutin.image, s.cutin.frames, s.cutin.flag], [1, 5, 0]);
    left.push(s.cutin.left);
  }
  assert.deepEqual(left, [5, 4, 3, 2, 1], '+0x35c after f0..f4');
  const mark = s.effects.length;
  assert.equal(s.tick().wait, 'dialogue', 'f5: the count ends and op63 parks its line in the same frame');
  assert.deepEqual(cutinFx(s, mark), [['cutinFree', 64, 'FreeCloseImage'], ['dialogue', 63, null]]);
  assert.equal(s.cutin, null);
});

test('[P4-C30] a counted cut-in ignores the OK key; a skip ends it in its frame (MovieSkip -> InitTextBox) and op63 is bypassed', () => {
  const s = cutinSession([CUTIN_F13]);
  s.loadMap(741);
  s.tick();
  s.tick(); // f0, f1
  assert.equal(s.cutin.left, 4);
  assert.equal(s.cutinKey4(), false, '`beq` @0x86450: no key hold, nothing to let go');
  assert.deepEqual([s.cutin.flag, s.cutin.left], [0, 4]);
  s.plate4 = { textId: 0, hex: '00', mapId: 741 }; // no shipped chunk shows a plate over a cut-in: this pins the InitTextBox half only
  const mark = s.effects.length;
  s.setSkipEvent(true);
  assert.equal(s.tick().wait, 'yield', 'f2: op18 parks');
  s.setSkipEvent(false);
  assert.deepEqual(cutinFx(s, mark), [['cutinFree', 64, 'MovieSkip'], ['dialogue', 63, 'skip'], ['effectImage', 18, 'FreeAllSpr']]);
  assert.equal(s.cutin, null);
  assert.equal(s.plate4, null, 'the VM half of MovieSkip\'s InitTextBox (@0x86a78)');
});

test('[P4-C30] a key hold 64(1,1): cutinKey4 lets it go and the next frame releases it and runs op63 (@0x86454, @0x86db0)', () => {
  const s = cutinSession(['141d000104' + '400101' + '3f01ff52']);
  s.loadMap(741);
  for (let f = 0; f <= 3; f += 1) {
    assert.equal(s.tick().wait, 'cutin', `f${f}`);
    assert.deepEqual([s.cutin.flag, s.cutin.left], [1, 0]);
  }
  assert.equal(s.cutinKey4(), true, 'the OK release before f4');
  assert.deepEqual([s.cutin.flag, s.cutin.left], [0, 0]);
  const mark = s.effects.length;
  assert.equal(s.tick().wait, 'dialogue', 'f4');
  assert.deepEqual(cutinFx(s, mark), [['cutinFree', 64, 'FreeCloseImage'], ['dialogue', 63, null]]);
  assert.equal(s.cutinKey4(), false, 'no cut-in parked');
});

test('[P4-C30] a continuation over a parked cut-in runs one TickMovie-64 pass (tickParkOnce4, the B-S03 park hand-off)', () => {
  const funcs = ['141d000104' + '400105', '3f01ff52'];
  const conds = [{ id: 0, hex: '00' }, { id: 1, hex: '00' }, { id: 2, hex: '01' }];
  const a = cutinSession(funcs, conds);
  a.loadMap(741);
  a.tick();
  a.tick(); // f0, f1: +0x35c 4
  assert.equal(a.interpreterStopScript4('test'), true);
  assert.equal(a.checkAndDoEvent4(255, 2), true);
  assert.deepEqual([a.wait, a.cutin.left], ['cutin', 3], 'one pass: 4 -> 3, event 2 waits behind the park');
  assert.equal(a.tick().wait, 'cutin');
  assert.equal(a.tick().wait, 'cutin');
  const markA = a.effects.length;
  assert.equal(a.tick().wait, 'dialogue', 'the third frame after: the release, then op63');
  assert.deepEqual(cutinFx(a, markA), [['cutinFree', 64, 'FreeCloseImage'], ['dialogue', 63, null]]);
  const b = cutinSession(funcs, conds);
  b.loadMap(741);
  for (let f = 0; f <= 4; f += 1) b.tick(); // f0..f4: +0x35c 1
  assert.equal(b.cutin.left, 1);
  assert.equal(b.interpreterStopScript4('test'), true);
  const markB = b.effects.length;
  assert.equal(b.checkAndDoEvent4(255, 2), true);
  assert.equal(b.wait, 'dialogue', 'the pass releases and op63 runs inside the call');
  assert.deepEqual(cutinFx(b, markB), [['cutinFree', 64, 'FreeCloseImage'], ['dialogue', 63, null]]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-minigame-commit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-minigame-commit", async () => {
      const RoP4GameSession = __imp_0_RoP4GameSession;
/** GAME-PACK 4 (RoP4) gameplay-latched minigame commit through the real path.
 *
 * Owns: this file. Reads (never writes): src/game/rop4/vm-rop4.js (op34 +
 * resolveMinigame), tests/fixtures/rop4-minigame-ui/vectors.json (frozen
 * block-puzzle winning line). No render, no browser, no images.
 *
 * Native ground: `MiniGame::Result @0xafc1c` latches `[this+0xe]` exactly once
 * (`bxne lr` guard) during play — every family injector auto-fires it (block
 * `moveTile -> processTick`, DoorBlock submit, Synchro cap/miss drain, Lock
 * turn, KeyPad attempt) — and the script-side commit is the SEPARATE
 * `FinishMiniGame @0x89810` step (TimerPause(1) -> FreeMiniGame -> StopScript
 * -> `CheckAndDoEvent(ev,-1,N) @0x88eb8`, trigger 0xFF; bool-1 -> f5 <- d8
 * `@0x8986c` WIN, bool-0 -> f6 <- d9 `@0x89880` LOSE). The old
 * `resolveMinigame` conflated Result+Finish into one `session.resolve(win)`,
 * so a gameplay-latched (already-`_latched`) parked session hit the guard,
 * returned null, and the VM parked forever with no d8/d9 dispatch. The fix
 * performs Finish for latched sessions — sampling the latched TRANSITION —
 * without touching the host guard (`resolveCount` stays 1, never re-latches).
 */


const __dirname = path.dirname(fileURLToPath(__TESTS_URL));
const vectors = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'fixtures', 'rop4-minigame-ui', 'vectors.json'), 'utf8'));

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

// Chunk 0 runs op34; chunk 8 (d8) marks menuByte4=1 via op36, chunk 9 (d9)
// marks menuByte4=0. All other chunks are inert single-op yields.
function tripMap(mapId, op34Hex) {
  const chunks = [];
  for (let id = 0; id < 10; id += 1) chunks.push({ id, hex: '11' });
  chunks[0] = { id: 0, hex: op34Hex };
  chunks[8] = { id: 8, hex: '2401' };
  chunks[9] = { id: 9, hex: '2400' };
  return {
    id: mapId,
    imageId: 0,
    doors: [],
    functions: { count: 10, chunks },
    conditions: {
      count: 10,
      chunks: Array.from({ length: 10 }, (_, id) => ({ id, hex: id.toString(16).padStart(2, '0') })),
    },
    strings: { count: 1, entries: [{ id: 7, text: 'TWOTEN', hex: null }] },
  };
}

function installSeededRowZeroRng(session) {
  // UtilMgr::UM_Rand analogue: deal ROP4_BLOCK_PATTERNS[0] deterministically via session RNG injection.
  session.rng4 = (lo) => lo;
}

test('rop4 commit: block win played on the parked session commits d8 through the real path', () => {
  assert.deepEqual(vectors.blockWin.row, [2, 0, 5, 1, 6, 3, 4, 7, 8],
    'frozen winning line targets pattern row 0 (precondition for the stubbed deal)');
  const session = freshSession([tripMap(740, '2200070809')]);
  installSeededRowZeroRng(session);
  session.loadMap(740);
  assert.equal(session.snapshot().wait, 'minigame', 'op34 parks the minigame wait');
  assert.equal(session.minigame.gameIdx, 0);

  // Play ON the parked session — no surface mirror. The winning press latches
  // Result gameplay-side (the transition is sampled synchronously with it).
  const parked = session.minigame;
  for (const { a, b } of vectors.blockWin.moves) {
    assert.equal(parked.moveTile(a, b), true, `press (${a},${b}) slides`);
  }
  assert.equal(parked.isSolved(), true);
  assert.deepEqual(parked.dispatches, [{ trigger: 0xff, event: 8, bool: true }],
    'gameplay latched the WIN transition (d8) on the parked session');
  assert.equal(parked.resolveCount, 1);
  assert.equal(session.snapshot().wait, 'minigame',
    'the gameplay latch does NOT release the script wait — only Finish does');

  // The host commits the sampled bool; Finish fires CheckAndDoEvent(0xFF, d8).
  session.resolveMinigame(true);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 8, 255]);
  assert.equal(verdict.gameIdx, 0);
  assert.equal(parked.resolveCount, 1, 'the guard never re-latched: exactly-once holds');
  assert.equal(session.minigame, null, 'FreeMiniGame clears the session (f4 = 2)');
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.menuByte4, 1, 'VM continued into the d8 win chunk');
  assert.throws(() => session.resolveMinigame(true), /not waiting for minigame/,
    'verdict is one-shot at the VM seam too');
});

test('rop4 commit: keypad loss played on the parked session commits d9 through the real path', () => {
  const session = freshSession([tripMap(741, '2208070809')]);
  session.loadMap(741);
  assert.equal(session.snapshot().wait, 'minigame');
  assert.equal(session.minigame.gameIdx, 8);
  assert.equal(session.minigame.answer, 'TWOTEN', 'KeyPad-8 answers the prompt verbatim');

  const parked = session.minigame;
  const latched = parked.attempt('WRONG');
  assert.deepEqual(latched, { trigger: 0xff, event: 9, bool: false },
    'gameplay latched the LOSE transition (d9) on the parked session');
  assert.equal(parked.resolveCount, 1);

  // Pre-arm the marker so the lose chunk's write is observable (not a default).
  session.game.menuByte4 = 1;
  session.resolveMinigame(false);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [false, 9, 255]);
  assert.equal(parked.resolveCount, 1, 'the guard never re-latched: exactly-once holds');
  assert.equal(session.minigame, null);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.menuByte4, 0, 'VM continued into the d9 lose chunk');
});

// P4-C33 (F2): EventMgr::FinishMiniGame @0x89810 runs GameData::TimerPause(1) @0x91cd8 at @0x89840 (live arm) /
// @0x89894 (freed arm) BEFORE FreeMiniGame @0x84864 / StopScript @0x847e8 / CheckAndDoEvent. So every commit that
// resolveMinigame performs (latched WIN/LOSE and give-up) folds and pauses the CHAPTER clock first; both arms call
// only 0x91cd8, never InsTimerPause @0x91b28.

test('FinishMiniGame folds and pauses the chapter clock before the d9 give-up dispatch (TimerPause(1) @0x89840)', () => {
  const session = freshSession([tripMap(743, '2c3c0001' + '2202070809')]); // op44(60,0,1) arms 60 s; op34 idx 2 MicroScope
  session.loadMap(743);
  assert.equal(session.snapshot().wait, 'minigame');
  assert.equal(session.minigame.gameIdx, 2);
  const t = session.game.insTimer4;
  assert.deepEqual([t.accMs, t.paused, t.elapsedMs], [60000, 1, 0], 'TimerOn @0x92964 arms paused');
  session.tick(10000);
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 10000, 0], 'the minigame launch resumes the clock (@0x89548 analogue)');
  session.tick(15000);
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 10000, 0]);
  session.minigame.finish(false); // give-up: MiniGame::onReleasedComponent comp 0x13 @0xafc10
  session.resolveMinigame(false);
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs, t.accMs], [1, 5000, 10000, 60000], 'fold + pause at the commit frame');
  assert.equal(session.game.menuByte4, 0, 'the d9 lose chunk ran');
  assert.equal(session.snapshot().wait, null);
  session.tick(15020);
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 15020, 5000], 'the next gate resumes (room idle)');
  assert.equal(session.timerRemain4(20000), 50020);
});

test('a WIN commit pauses too (MiniGame_Result @0xafc48 -> FinishMiniGame(true))', () => {
  const session = freshSession([tripMap(746, '2c3c0001' + '2208070809')]);
  session.loadMap(746);
  const t = session.game.insTimer4;
  session.tick(10000);
  session.tick(15000);
  session.minigame.attempt('TWOTEN');
  session.resolveMinigame(true);
  assert.deepEqual([t.paused, t.elapsedMs], [1, 5000]);
  assert.equal(session.game.menuByte4, 1);
});

test('no armed chapter clock: TimerPause(1) is a no-op (limit gate @0x91cec-0x91d84)', () => {
  const session = freshSession([tripMap(747, '2208070809')]); // no op44
  session.loadMap(747);
  const before = JSON.stringify(session.game.insTimer4);
  session.tick(10000);
  session.minigame.attempt('WRONG');
  session.resolveMinigame(false);
  assert.equal(JSON.stringify(session.game.insTimer4), before);
  assert.equal(session.game.menuByte4, 0);
});

test('a refused commit (contradicting bool) leaves the clock running', () => {
  const session = freshSession([tripMap(748, '2c3c0001' + '2208070809')]);
  session.loadMap(748);
  const t = session.game.insTimer4;
  session.tick(10000);
  session.tick(15000);
  session.minigame.attempt('TWOTEN');
  assert.throws(() => session.resolveMinigame(false), /contradicts/);
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs], [0, 0, 10000]);
});

test('rop4 commit: host bool contradicting the latched verdict halts fail-closed', () => {
  const session = freshSession([tripMap(742, '2208070809')]);
  session.loadMap(742);
  const parked = session.minigame;
  parked.attempt('TWOTEN'); // gameplay latches WIN (d8)
  assert.equal(parked.resolveCount, 1);

  // Finish takes no second bool in the native (@0x89810 samples the latch via
  // @0x8986c/@0x89880): a contradicting host bool is caller misuse, not a coin flip.
  assert.throws(() => session.resolveMinigame(false), /contradicts gameplay-latched verdict/,
    'mismatched commit halts naming the latch');
  assert.equal(session.snapshot().wait, 'minigame', 'failed commit keeps the park');
  assert.equal(session.minigame, parked, 'failed commit keeps the session');
  assert.equal(parked.resolveCount, 1, 'failed commit latches nothing');
  assert.equal(session.effects.find((e) => e.type === 'minigameVerdict'), undefined);

  // The park survives the halt: the sampled bool still commits after it.
  session.resolveMinigame(true);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 8, 255]);
  assert.equal(session.game.menuByte4, 1, 'VM continued into the d8 win chunk');
});

// P4-C05 (BD-04 / MB-05 / SYN-04): one native frame is SDKMIDlet::run @0x741c0 = GameImpl::update (@0x74230 -> GameFrame::Process
// -> EventMgr::Process @0x8acd8 -> MiniGame_Process @0xb0818, whose Result commits FinishMiniGame @0x89810 inside that Process)
// and only then SDKCanvas::paint (@0x74254 -> PostRender: the DrawTimer arms, EventMgr::PostRender sb = 1 @0x8a898 behind the
// [ev+0xf4] == 1 gate @0x8a640, GameFrame::PostRender state 3 @0x9653c). `tick(nowMs, { hostProcess })` runs the host's Process
// share after the frame-start gate and before the DrawTimer lanes. Expected values: the original GameData / EventMgr::FinishMiniGame
// / DrawTimer / AllTimerPause run under unicorn (B-S02 design §1.4, runs A-D).
const commitWinInProcess = (session) => () => {
  session.minigame.attempt('TWOTEN'); // MiniGame::Result(true) latches [this+0xe] @0xafc1c ...
  session.resolveMinigame(true); // ... and tail-calls FinishMiniGame (`b @0xafc48`) in the same Process
};

test('P4-C05: a Result in the expiry frame commits d8 before the DrawTimer zero arm (run A: d8, then TimerGameOver -> event 3)', () => {
  const session = freshSession([tripMap(749, '2c3c0000' + '2208070809')]); // op44(60 s, show 0) + op34 KeyPad-8
  session.loadMap(749);
  session.tick(10000); // the launch arm's TimerPause(0) @0x89548: the clock runs from 10000
  const t = session.game.insTimer4;
  let seen = null;
  const mark = session.effects.length;
  session.tick(70000, {
    hostProcess: () => {
      seen = [session.nowMs4, t.paused, session.wait]; // this frame's clock reaches the commit (B-S00 hand-off)
      commitWinInProcess(session)();
    },
  });
  assert.deepEqual(seen, [70000, 0, 'minigame']);
  const fx = session.effects.slice(mark).filter((e) => e.type === 'minigameVerdict' || e.type === 'timerExpiry');
  assert.deepEqual(fx.map((e) => [e.type, e.win ?? null, e.event, e.via ?? null]), [
    ['minigameVerdict', true, 8, null],
    ['timerExpiry', null, 3, 'drawTimerHandoff'],
  ], 'run A: CheckAndDoEvent(-1, 8) in Process, then DrawTimer(sb 0) -> TimerGameOver -> CheckAndDoEvent(-1, 3)');
  assert.equal(session.game.menuByte4, 1, 'the d8 chunk ran');
  assert.deepEqual([t.accMs, t.runFlag], [0, 0], 'TimerOff @0x92044 (run A: limit 0)');
  assert.deepEqual([session.wait, session.rop4PendingGoto], ['yield', 3], 'event 3 rides the deferred tail (port adaptation)');
});

test('P4-C05: without a Process commit the same frame is the sb = 1 DrawTimer arm (run B: FinishMiniGame(false) @0x928d4 -> d9)', () => {
  const session = freshSession([tripMap(750, '2c3c0000' + '2208070809')]);
  session.loadMap(750);
  session.tick(10000);
  session.tick(70000);
  const v = session.effects.filter((e) => e.type === 'minigameVerdict');
  assert.deepEqual(v.map((e) => [e.win, e.event, e.via]), [[false, 9, 'DrawTimerExpiry']]);
});

test('P4-C05: the DUR arm (op46 1 s, event 3): a Result at remaining 1000 ms commits d8, then event 3 fires and is consumed (run C)', () => {
  const session = freshSession([tripMap(751, '2c3c0000' + '2e010003' + '2208070809')]);
  session.loadMap(751);
  session.tick(10000);
  const mark = session.effects.length;
  session.tick(69000, { hostProcess: commitWinInProcess(session) });
  const fx = session.effects.slice(mark).filter((e) => e.type === 'minigameVerdict' || e.type === 'timerExpiry');
  assert.deepEqual(fx.map((e) => [e.type, e.win ?? null, e.event, e.via ?? null]), [
    ['minigameVerdict', true, 8, null],
    ['timerExpiry', null, 3, 'drawTimerDurThreshold'],
  ]);
  const t = session.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, t.paused, t.elapsedMs, t.durSs, t.expiryEvt], [60000, 1, 1, 59000, -1, 0xff],
    'run C: still armed, paused at elapsed 59000, dur / evt consumed to -1 (@0x92358-0x92370)');
});

test('P4-C05: the commit frame keeps TimerPause(1) @0x89840; the clock resumes in the next frame (run D: AllTimerPause(0) @0x96850)', () => {
  const session = freshSession([tripMap(752, '2c3c0000' + '2208070809')]);
  session.loadMap(752);
  session.tick(10000);
  session.tick(15000, { hostProcess: commitWinInProcess(session) });
  const t = session.game.insTimer4;
  assert.equal(session.wait, null, 'the d8 chunk ended: the room is idle inside the commit frame');
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs], [1, 5000, 10000], 'folded at 15000, not resumed by the closing gate');
  session.tick(15033);
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 15033, 5000]);
  assert.equal(session.timerRemain4(15066), 54967, 'run D: GetCurRemainTime @0x91c44 = 54967 (a commit-frame resume gives 54934)');
});

test('P4-C05 (A-01): a gameplay-latched WIN on the parked session commits d8 before DrawTimer arms in VM-only tick without hostProcess', () => {
  const session = freshSession([tripMap(753, '2c3c0000' + '2208070809')]); // op44(60 s, show 0) + op34 KeyPad-8
  session.loadMap(753);
  session.tick(10000);
  const parked = session.minigame;
  const latched = parked.attempt('TWOTEN'); // gameplay API latches WIN/d8=8 on the parked session
  assert.deepEqual(latched, { trigger: 255, event: 8, bool: true });
  assert.equal(session.wait, 'minigame');
  const mark = session.effects.length;
  session.tick(70000); // VM-only interface; no hostProcess hook required
  const fx = session.effects.slice(mark).filter((e) => e.type === 'minigameVerdict' || e.type === 'timerExpiry');
  assert.deepEqual(fx.map((e) => [e.type, e.win ?? null, e.event, e.via ?? null]), [
    ['minigameVerdict', true, 8, null],
    ['timerExpiry', null, 3, 'drawTimerHandoff'],
  ], 'already-latched WIN commits d8 before timer handling; no synthetic d9 is fabricated');
  assert.equal(session.game.menuByte4, 1, 'the d8 win chunk ran');
  assert.deepEqual([session.wait, session.rop4PendingGoto], ['yield', 3]);
});

// P4-C06 (F1 / MS-007): the DrawTimer arms that meet a LIVE minigame (sb = 1: EventMgr::PostRender @0x8a898 behind
// [ev+0xf4] == 1 @0x8a640). Both arms open with FinishMiniGame(false) @0x89810 (TimerPause(1) @0x89840, FreeMiniGame,
// StopScript @0x89850, CheckAndDoEvent(-1, d9) @0x8986c: the d9 chunk runs to its first park), then Interpreter::stopScript
// @0x928dc / @0x9292c frees that chunk (the current token only, @0x9fbbc-0x9fbd8) while its park survives. The zero arm goes
// on into TimerGameOver @0x921d8 (TimerOff, StopScript, CheckAndDoEvent(-1, 3) @0x92208), the DUR arm into
// CheckAndDoEvent(-1, s8[gd+0x189c]) @0x92314 and the hit-only consume @0x92320-0x92370; both dispatches APPEND behind the
// surviving park (Interpreter::doEvent push @0x9fea0). Expected values: the original DrawTimer / FinishMiniGame / Interpreter /
// TickEvent on the shipped banks under unicorn (B-S03 design §1.5): scenes 154 (zero) and 83 (DUR) run d9's op109(34) and
// park on op16(10); after the frame the dead counter reads 9 and event 3's chunk starts at the 9th TickEvent. Every chunk
// below marks itself with a distinct op36 operand: d9 = op109(34) + op16(10) + op36(9), event 3 = op36(3).
const c06Map = (id, timerHex, d9Hex = '6d22' + '100a' + '2409', ev3Hex = '2403') => {
  const m = tripMap(id, timerHex + '2208070809'); // + op34 KeyPad-8 (d8 8, d9 9)
  m.functions.chunks[9] = { id: 9, hex: d9Hex };
  m.functions.chunks[3] = { id: 3, hex: ev3Hex };
  return m;
};
const c06Fx = (fx) => fx
  .filter((e) => ['timerExpiry', 'minigameVerdict', 'scriptStopped', 'sound', 'menuByte'].includes(e.type))
  .map((e) => [e.type, e.via ?? null, e.event ?? e.soundId ?? e.operands?.[0] ?? null]);

test('P4-C06: the zero arm over a live minigame runs d9 to its first park, kills it, turns the clock off and queues event 3 behind the dead op16 (unicorn scene 154)', () => {
  const session = freshSession([c06Map(760, '2c3c0000')]); // op44(60 s, show 0)
  session.loadMap(760);
  session.tick(10000); // the launch arm's TimerPause(0) @0x89548
  session.game.menuByte4 = 2; // sentinel
  const mark = session.effects.length;
  session.tick(70000); // remaining 0, the KeyPad live: DrawTimer(sb = 1) -> @0x928c4
  assert.deepEqual(c06Fx(session.effects.slice(mark)), [
    ['timerExpiry', 'drawTimerZeroHandoff', 9],
    ['minigameVerdict', 'DrawTimerExpiry', 9],
    ['scriptStopped', 'finishMiniGame', null], // StopScript @0x89850: the op34 chunk
    ['sound', 'PlaySound', 0x652 + 34], // the d9 prefix ran (op109(34))
    ['scriptStopped', 'drawTimerStopScript', null], // Interpreter::stopScript @0x928dc: d9, parked on op16(10)
    ['timerExpiry', 'drawTimerHandoff', 3], // TimerGameOver @0x921d8
  ]);
  const t = session.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, t.durSs, t.expiryEvt, session.timerShow4], [0, 0, -1, 0xff, 0], 'TimerOff @0x92044');
  assert.equal(session.game.menuByte4, 2, 'the d9 marker behind op16 never ran: the chunk was killed');
  assert.deepEqual([session.wait, session.delayTicks, session.latch4], ['delay', 9, 16],
    'the dead op16 park survives; the dispatch\'s own TickEvent counted 10 -> 9 (unicorn: [ev+0xc4] = 9)');
  assert.deepEqual(session.funcQueue.map((e) => [e.id, e.pc]), [[3, 0]], 'event 3 queued behind it (doEvent push @0x9fea0)');
  assert.equal(session.rop4PendingGoto, null, 'no deferred tail');
  for (let i = 1; i <= 8; i += 1) {
    session.tick(70000 + 33 * i);
    assert.deepEqual([session.wait, session.delayTicks], ['delay', 9 - i], `TickMovie case 16 @0x87104, frame +${i}`);
  }
  const mark9 = session.effects.length;
  session.tick(70000 + 33 * 9);
  assert.deepEqual(c06Fx(session.effects.slice(mark9)), [['menuByte', 'op36', 3]], 'unicorn: event 3 starts at the 9th TickEvent');
  assert.equal(session.wait, null);
});

test('P4-C06: the DUR arm over a live minigame kills d9 the same way; the programmed event queues behind the dead op16 and dur / evt are consumed on the hit (unicorn scene 83)', () => {
  const session = freshSession([c06Map(761, '2c3c0000' + '2e010003')]); // op44(60 s) + op46(1 s, event 3)
  session.loadMap(761);
  session.tick(10000);
  const mark = session.effects.length;
  session.tick(69500); // remaining 500 <= 1 * 1000 (@0x922b4 / @0x922c4)
  const fx = session.effects.slice(mark);
  assert.deepEqual(c06Fx(fx), [
    ['timerExpiry', 'drawTimerDurThreshold', 9],
    ['minigameVerdict', 'DrawTimerExpiry', 9],
    ['scriptStopped', 'finishMiniGame', null],
    ['sound', 'PlaySound', 0x652 + 34],
    ['scriptStopped', 'drawTimerStopScript', null], // @0x9292c
    ['timerExpiry', 'drawTimerDurThreshold', 3], // b @0x922e8 -> CheckAndDoEvent(-1, 3) @0x92314
  ]);
  const dur = fx.filter((e) => e.type === 'timerExpiry').pop();
  assert.deepEqual([dur.hit, dur.consumed, dur.remainingMs, dur.keepScript], [true, true, 500, false]);
  const t = session.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, t.paused, t.elapsedMs, t.durSs, t.expiryEvt], [60000, 1, 1, 59500, -1, 0xff],
    'unicorn: the limit is kept, paused at the frame (TimerPause(1) @0x922d8), dur / evt -1 (@0x9236c / @0x92370)');
  assert.deepEqual([session.wait, session.delayTicks], ['delay', 9]);
  assert.deepEqual(session.funcQueue.map((e) => e.id), [3]);
  for (let i = 1; i <= 8; i += 1) session.tick(69500 + 33 * i);
  const mark9 = session.effects.length;
  session.tick(69500 + 33 * 9);
  assert.deepEqual(c06Fx(session.effects.slice(mark9)), [['menuByte', 'op36', 3]]);
});

test('P4-C06: a d9 chunk that ends without parking leaves no park; TimerGameOver runs event 3 in the same frame', () => {
  const session = freshSession([c06Map(762, '2c3c0000', '2409')]); // d9 = op36(9) only
  session.loadMap(762);
  session.tick(10000);
  const mark = session.effects.length;
  session.tick(70000);
  assert.deepEqual(c06Fx(session.effects.slice(mark)), [
    ['timerExpiry', 'drawTimerZeroHandoff', 9],
    ['minigameVerdict', 'DrawTimerExpiry', 9],
    ['scriptStopped', 'finishMiniGame', null],
    ['menuByte', 'op36', 9],
    ['timerExpiry', 'drawTimerHandoff', 3],
    ['menuByte', 'op36', 3],
  ], 'the second stopScript finds no current token (@0x9fbcc); CheckAndDoEvent(-1, 3) runs event 3 at once');
  assert.deepEqual([session.wait, session.funcQueue.length, session.rop4PendingGoto], [null, 0, null]);
});

test('P4-C06: the DUR consume re-reads durSs after the dispatch: a chunk that programs a lower threshold keeps it (@0x92328-0x92350)', () => {
  // op46(5 s, event 3); d9 = op36(9) ends at once; event 3 = op46(2 s, event 3) + op36(3), run inside the dispatch
  const session = freshSession([c06Map(763, '2c3c0000' + '2e050003', '2409', '2e020003' + '2403')]);
  session.loadMap(763);
  session.tick(10000);
  const mark = session.effects.length;
  session.tick(65500); // remaining 4500 <= 5 * 1000
  const dur = session.effects.slice(mark).filter((e) => e.type === 'timerExpiry').pop();
  assert.deepEqual([dur.event, dur.hit, dur.consumed, dur.remainingMs], [3, true, false, 4500]);
  const t = session.game.insTimer4;
  assert.deepEqual([t.durSs, t.expiryEvt], [2, 3], 'remaining 4500 > the new 2 * 1000: the consume is skipped (bgt @0x92350)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-minigame-presenter.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-minigame-presenter", async () => {
// The minigame presenter lifecycle: src/ui/rop4/minigame.js over src/game/rop4/minigame4/*
// (the bodies themselves are replayed against the shipped code under Unicorn by
// tests/rop4-parity-minigames.test.js). This file proves the frame wiring with the real
// staged art: the native state-2 DrawDefSingle tail (sidebar + give-up button,
// EventMgr::DrawDefSingle @0x7eed8 via GameFrame::PostRender @0x96338) and the
// FinishMiniGame first-wins + synchronous free (EventMgr::FinishMiniGame @0x89810 /
// FreeMiniGame @0x84864): a give-up during the win-settle frame must latch loss.

const root = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', 'public');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(root, String(p).replace(/^\//, '')), 'utf8'));
const regionsOf = (ops) => ops.filter((o) => o.op === 'region' || o.op === 'region2');
const hex = (ids) => ids.map((s) => `0x${s.toString(16)}`);

async function open() {
  let t = 1000;
  const sounds = [];
  const pres = await createMinigamePresenter({ fetchJson, root: 'assets4', clock: () => t, font: null });
  // the caller-owned clock advances one applied FPS period per native frame (fresh trunc(1000/30) = 33 ms), like framehost.step()
  const step = (n = 1) => { let ops = []; for (let i = 0; i < n; i += 1) { t += Math.trunc(1000 / 30); ops = pres.step(); } return ops; };
  const tap = (x, y) => { pres.pointer('press', x, y); step(); pres.pointer('release', x, y); step(); };
  const begin = (gameIdx, { str = null, rand = null } = {}) => pres.begin({
    gameIdx, str, getSwitchEvent: () => 0, rand: rand ?? createUmRand(1),
    sinks: { sound: (id) => sounds.push(id) },
  });
  return { pres, sounds, step, tap, begin };
}

/** BFS-solve the dealt Block board with real taps (verify-muse-codex repro-bd02 route). */
async function solveBlock(h) {
  const { pres, tap } = h;
  await h.begin(0);
  h.step();
  const mg = pres.mg;
  const cell = (a, b) => mg.m.s8(0xe9 + 3 * a + b);
  const goal = (s) => s[0] === 1 && s[1] === 4 && s[2] === 7 && s[3] === 2 && s[4] === 5 && s[5] === 8 && s[6] === 3 && s[7] === 6;
  const key = (s) => s.join(',');
  const start = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => cell(Math.trunc(k / 3), k % 3));
  const prev = new Map([[key(start), null]]);
  const q = [start];
  let found = goal(start) ? start : null;
  while (q.length && !found) {
    const s = q.shift();
    const gi = s.indexOf(0);
    const ga = Math.trunc(gi / 3); const gb = gi % 3;
    for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const na = ga + da; const nb = gb + db;
      if (na < 0 || na > 2 || nb < 0 || nb > 2) continue;
      const s2 = [...s]; const ni = na * 3 + nb;
      s2[gi] = s2[ni]; s2[ni] = 0;
      const k = key(s2);
      if (prev.has(k)) continue;
      prev.set(k, { from: key(s), tap: [na, nb] });
      if (goal(s2)) { found = s2; break; }
      q.push(s2);
    }
  }
  assert.ok(found, 'the seed-1 board is solvable');
  const moves = [];
  for (let k = key(found); prev.get(k); k = prev.get(k).from) moves.unshift(prev.get(k).tap);
  const PX = [100, 180, 260]; const PY = [50, 110, 170];
  for (const [a, b] of moves) tap(PX[a], PY[b]);
  return moves.length;
}

test('minigame frame 1 paints the sidebar and give-up singles after the puzzle (DrawDefSingle @0x7eed8 scene-1 tail)', async () => {
  const h = await open();
  await h.begin(0);
  const recs = regionsOf(h.step()).map((o) => o.rec);
  assert.ok(recs.includes('df2166_0'), 'the Block puzzle still draws (preRender)');
  assert.ok(recs.includes('df1893_0'), 'comp 6 sidebar single is painted');
  assert.ok(recs.includes('df1896_0'), 'comp 0x13 give-up single is painted');
  const lastPuzzle = recs.lastIndexOf('df2166_0');
  const firstUi = Math.min(recs.indexOf('df1893_0'), recs.indexOf('df1896_0'));
  assert.ok(lastPuzzle >= 0 && firstUi >= 0 && lastPuzzle < firstUi, 'puzzle (PreRender) precedes the UI singles (PostRender tail)');
});

test('the painted give-up button is live, then goes dark with the freed puzzle (single(0x13,false) @0x848b8)', async () => {
  const h = await open();
  await h.begin(0);
  h.step();
  const n0 = h.sounds.length;
  h.pres.pointer('press', 379, 220);
  h.pres.pointer('release', 379, 220);
  h.step();
  assert.deepEqual(h.pres.takeVerdict(), { win: false }, 'MiniGame::onReleasedComponent @0xafbb8 -> FinishMiniGame(false)');
  assert.deepEqual(hex(h.sounds.slice(n0)), ['0x656'], 'the give-up sound only');
  const recs = regionsOf(h.step()).map((o) => o.rec);
  assert.ok(!recs.includes('df1896_0'), 'the back single is off after FreeMiniGame');
  assert.ok(recs.includes('df1893_0'), 'the sidebar comp 6 stays single');
  assert.ok(!recs.includes('df2166_0'), 'the freed puzzle no longer renders');
});

test('give-up during the Block win-settle frame latches loss (first FinishMiniGame wins @0x89810)', async () => {
  const h = await open();
  const moves = await solveBlock(h);
  assert.equal(moves, 10, 'the seed-1 solution length is pinned');
  const mg = h.pres.mg;
  assert.equal(mg.m.s8(0xe8), 2, 'the win is pending (phase 2)');
  assert.equal(mg.m.u8(0xe), 0, 'MiniGame_Result has not run yet');
  assert.equal(h.pres.takeVerdict(), null, 'no verdict before the give-up');
  const n0 = h.sounds.length;
  h.pres.pointer('press', 379, 220);
  h.pres.pointer('release', 379, 220);
  h.step();
  assert.deepEqual(h.pres.takeVerdict(), { win: false }, 'native: loss (the free stops the pending win)');
  assert.deepEqual(hex(h.sounds.slice(n0)), ['0x656'], 'no win sound 0x673 after the free');
  assert.equal(h.pres.mg, null, 'the object is detached ([ev+0xf0] = 0)');
  assert.equal(h.pres.isOpen, false);
  h.step(3);
  assert.equal(h.pres.takeVerdict(), null, 'nothing pending can overwrite the latched loss');
  assert.equal(h.sounds.length, n0 + 1, 'the detached object stays silent');
});

test('give-up during the keypad win hold latches loss (scene 25 answer 12369#)', async () => {
  const h = await open();
  const str = Uint8Array.from('12369#', (ch) => ch.charCodeAt(0) & 0xff);
  await h.begin(8, { str, rand: { next: () => 0 } });
  h.step();
  const m = h.pres.mg.m;
  const tapKey = (n) => {
    const x = [140, 185, 225][(n - 1) % 3];
    const y = [110, 143, 172, 200][Math.trunc((n - 1) / 3)];
    h.pres.pointer('press', x, y);
    h.pres.pointer('release', x, y);
    h.step();
    for (let i = 0; i < 8 && m.s8(0xfb) !== -1; i += 1) h.step();
  };
  for (const n of [1, 2, 3, 6, 9, 12]) tapKey(n);
  let guard = 0;
  while (!(m.s8(0x12b) === 5 && m.u8(0x12c) === 15) && guard++ < 60) h.step();
  assert.equal(m.s8(0x12b), 5, 'armed in the phase-5 win hold');
  assert.equal(m.u8(0x12c), 15);
  assert.equal(h.pres.takeVerdict(), null, 'no verdict before the give-up');
  const n0 = h.sounds.length;
  h.pres.pointer('press', 380, 220);
  h.step();
  h.pres.pointer('release', 380, 220);
  h.step();
  assert.deepEqual(h.pres.takeVerdict(), { win: false }, 'native: loss + event d9, not win + d8');
  assert.ok(!h.sounds.slice(n0).includes(0x673), `no win sound after the free (tail ${hex(h.sounds.slice(n0))})`);
  assert.ok(h.sounds.slice(n0).includes(0x656), 'the give-up sound plays');
  assert.equal(h.pres.mg, null, 'the object is detached');
});

test('a settled win is not overwritten by a later give-up tap (second finish is a no-op)', async () => {
  const h = await open();
  await solveBlock(h);
  h.step();
  assert.deepEqual(h.pres.takeVerdict(), { win: true }, 'phase 2 settles the win on the next frame');
  const n0 = h.sounds.length;
  assert.ok(h.sounds.includes(0x673), 'the win sound plays');
  h.pres.pointer('press', 379, 220);
  h.pres.pointer('release', 379, 220);
  h.step(2);
  assert.equal(h.pres.takeVerdict(), null, 'no second verdict (native f4=2 never reaches MiniGame::onReleasedComponent)');
  assert.equal(h.sounds.length, n0, 'no give-up sound after the free');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-minimap-frame-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-minimap-frame-faithful", async () => {
/** GAME-PACK 4 (RoP4) MINIMAP FRAME (2,15) FAITHFUL TEST
 *
 * Byte-level native reversal and comparison of Pack 4's minimap frame:
 * - Frame locator: CreateFrame @0x97f88 sub-index 15 -> MiniMap ctor @0xb49b8,
 *   alloc 0x88 bytes, UI scene 11 (11_GITA_MINIMAP, 14 comps).
 * - Init @0xb47b8: reads curRoomId [g_pGame+4], Table 9 ([pCSVData+0x3c]) row
 *   pitch 12 to mapId; stamps visited bank gd+0x16AE via SetMiniMapSwitch @0x92dfc;
 *   loads map image df2188_0..df2194_0 (0x88c + mapId - 1) and marker df2195_0 (0x88c + 7);
 *   sets comps 0..7 single, comps 8/10 activated, comp 8 action 0xd, comp 11 action mapId;
 *   loads Table 10 via LoadCsvData(10) @0x4f8bc.
 * - Readers: Table 9 (df1591_0) read by Init (mapId) and PostRender (roomName, markerX, markerY).
 *   Table 10 (df1592_0) read by PostRender (mapTitle, mapDesc).
 *   Visited bank gd+0x16AE written on open, read ONLY by mission-19 all-complete check
 *   inside SetMiniMapSwitch; NEVER read by draw ("effect, not state").
 * - PreRender @0xb4640: clears black 0xff000000, draws comps 0..7 via UI_DrawSingleComponent,
 *   fills 320x240 rect with color 0xff6e685c via DrawFillRect @0x9c970.
 * - PostRender @0xb4368: gates on comp 8 action == 1; font color 0x00222222, outline 0x00cbc4ba;
 *   paints roomName at (W/2+5, H/2-80), mapTitle at (W/2-98, H/2+72), mapDesc at (W/2-98, H/2+89);
 *   blits map image at (W/2-59, H/2-63); blits room marker frame 4 at (W/2-59+markerX, H/2-63+markerY)
 *   guarded by markerX != -1. Zero door/route lines, zero per-room highlights.
 * - Touch @0xb4290: release checks cmp r1, #0xc (comp 12 ONLY); non-12 silently drops.
 *   Tapping a room does NOT move the player. Tapping floor does NOT switch floors.
 *   Comp 12 triggers comp 8 close motion 0xe + sound 0x652; UI_OnSpriteEndFrame @0xb4214
 *   fires ChangeFrame(3, 2) = verb 3 ReturnFrame POP @0x4a138.
 *
 * Hard rule: no image is ever opened or viewed.
 */



const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const WORDS_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop4-minimap-frame-faithful', 'words.json');
const SCENE11_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop4-minimap', 'scene11.json');
const REC_DIR = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');

const bin = fs.readFileSync(BIN4);
const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @0x${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const guestBlTarget = (at) => {
  const word = guestW32(at);
  assert.equal((word >>> 24) & 0xf, 0xb, `word @0x${at.toString(16)} is not a BL`);
  return guestBranchTarget(at);
};

const wordsFixture = JSON.parse(fs.readFileSync(WORDS_PATH, 'utf8'));
const scene11Fixture = JSON.parse(fs.readFileSync(SCENE11_PATH, 'utf8'));

/* =========================================================================
 * 1. FRAME LOCATOR & CLASS DISPATCH
 * ========================================================================= */

test('rop4 minimap frame: CreateFrame @0x97f88 sub-index 15 jump table and ctor', () => {
  // CreateFrame @0x97f88:
  // cmp r0, #0x1e @0x97fa8
  // addls pc, pc, r0, lsl #2 @0x97fac -> table base 0x97fb4 = PC+8
  assert.equal(guestW32(0x00097fa8), 0xe350001e, 'CreateFrame cmp r0, #0x1e');
  assert.equal(guestW32(0x00097fac), 0x908ff100, 'CreateFrame addls pc, pc, r0, lsl #2');

  // Sub-index 15 slot at 0x97fb4 + 15*4 = 0x97ff0
  assert.equal(guestBranchTarget(0x00097ff0), 0x00098518, 'sub-index 15 slot -> 0x98518');

  // Allocation & Ctor:
  // mov r0, #0x88 @0x98520 (136 bytes)
  // bl operator new @0x61514 @0x98524
  // bl MiniMap::MiniMap @0xb49b8 @0x9852c
  assert.equal(guestW32(0x00098520), 0xe3a00088, 'alloc size 0x88 bytes');
  assert.equal(guestBlTarget(0x00098524), 0x00061514, 'calls operator new');
  assert.equal(guestBlTarget(0x0009852c), 0x000b49b8, 'calls MiniMap::MiniMap ctor');

  // Frame class registry: frame 15 is MiniMap with scene 11_GITA_MINIMAP
  assert.equal(ROP4_FRAME_CLASSES[15].cls, 'MiniMap');
  assert.equal(ROP4_FRAME_CLASSES[15].ctor, '0xb49b8');
  assert.equal(ROP4_FRAME_CLASSES[15].uiScene, '11_GITA_MINIMAP');
});

test('rop4 minimap frame: scene 11 component layout and close button rect', () => {
  assert.equal(scene11Fixture.sceneName, '11_GITA_MINIMAP');
  assert.equal(scene11Fixture.comps.length, 14);

  // Comps 0..7: submenu chrome (wire arts 8..15)
  const expectedLabels = [
    '01_m_bg', '01_m_hand', '01_m_chang', '01_m_inven',
    '01_m_collect', '01_m_time', '01_m_map', '01_m_menu',
    '06_map_bg', '06_map_line', '06_map_chain', '06_map_floor',
    '00_c_close', '03_i_btn_back',
  ];
  assert.deepEqual(scene11Fixture.comps.map((c) => c.label), expectedLabels);

  // Comp 12 (00_c_close): wire art 2, runtime rect (310, 0, 28, 30)
  const comp12 = scene11Fixture.comps[12];
  assert.equal(comp12.art, 2);
  assert.equal(comp12.label, '00_c_close');
});

/* =========================================================================
 * 2. INIT: MAP SELECTION, MARKER POSITION & VISITED STAMP
 * ========================================================================= */

test('rop4 minimap init: reads curRoomId, Table 9 mapId, and stamps visited bank', () => {
  // MiniMap::Init @0xb47b8:
  // ldrh r1, [r5, #4] @0xb47d4 -> curRoomId (0..74)
  // ldr r0, [r5, #0xa8] @0xb47d8 -> pCSVData
  // ldr r0, [r0, #0x3c] @0xb47e4 -> Table 9 pointer
  // mul r3, ip, r3 @0xb47ec (ip = 12 bytes per row @0xb47d0)
  // ldrb r3, [r0, r3] @0xb47f4 -> mapId (floor)
  // strb r3, [r4, #0x84] @0xb47fc -> stored in [this+0x84]
  assert.equal(guestW32(0x000b47d4), 0xe1d510b4, 'read curRoomId: ldrh r1, [r5, #4]');
  assert.equal(guestW32(0x000b47d0), 0xe3a0c00c, 'Table 9 row pitch: mov ip, #0xc');
  assert.equal(guestW32(0x000b47e4), 0xe590003c, 'Table 9 pointer: ldr r0, [r0, #0x3c]');
  assert.equal(guestW32(0x000b47f4), 0xe7d03003, 'read mapId: ldrb r3, [r0, r3]');
  assert.equal(guestW32(0x000b47fc), 0xe5c43084, 'store mapId: strb r3, [r4, #0x84]');

  // Visited stamp: GameData::SetMiniMapSwitch(roomId, 1) @0x92dfc called @0xb4804
  assert.equal(guestW32(0x000b4800), 0xe5950090, 'r0 = pGameData: ldr r0, [r5, #0x90]');
  assert.equal(guestBlTarget(0x000b4804), 0x00092dfc, 'calls SetMiniMapSwitch');
});

test('rop4 minimap init: image loaders (map 0x88c+b-1 and marker 0x88c+7=2195)', () => {
  // MiniMap::LoadMiniMapImg @0xb41d8:
  // add r0, r1, #0x880 @0xb41d8
  // add r0, r0, #0xc @0xb41dc -> id = r1 + 0x88c
  // b GrpMgr::LoadGbm @0x9ead8 @0xb41e0
  assert.equal(guestW32(0x000b41d8), 0xe2810d22, 'loader add r0, r1, #0x880');
  assert.equal(guestW32(0x000b41dc), 0xe280000c, 'loader add r0, r0, #0xc (base 0x88c = 2188)');
  assert.equal(guestBranchTarget(0x000b41e0), 0x0009ead8, 'loader -> LoadGbm');

  // Init calls loader with (mapId - 1) @0xb48f0, stores in [this+0x7c]
  assert.equal(guestW32(0x000b48e8), 0xe2411001, 'sub r1, r1, #1 (mapId - 1)');
  assert.equal(guestBlTarget(0x000b48f0), 0x000b41d8, 'calls LoadMiniMapImg(mapId - 1)');
  assert.equal(guestW32(0x000b48f4), 0xe584007c, 'stores map Gbm handle in [this+0x7c]');

  // Init calls loader with 7 @0xb4900 (2188 + 7 = 2195), stores in [this+0x80]
  assert.equal(guestW32(0x000b48fc), 0xe3a01007, 'mov r1, #7');
  assert.equal(guestBlTarget(0x000b4900), 0x000b41d8, 'calls LoadMiniMapImg(7)');
  assert.equal(guestW32(0x000b4904), 0xe5840080, 'stores marker Gbm handle in [this+0x80]');
});

test('rop4 minimap init: sets component states and loads Table 10', () => {
  // Comps 0..7 set to single @0xb4814..0xb4884
  assert.equal(guestBlTarget(0x000b4814), 0x00049584, 'comp 0 UI_SetComponentSingle');
  assert.equal(guestBlTarget(0x000b4884), 0x00049584, 'comp 7 UI_SetComponentSingle');

  // Comps 8 & 10 activated, comp 8 action 0xd, comp 11 action mapId
  assert.equal(guestBlTarget(0x000b4894), 0x000493c8, 'comp 8 UI_SetComponentActivated(8, 1)');
  assert.equal(guestBlTarget(0x000b48a4), 0x000493c8, 'comp 10 UI_SetComponentActivated(10, 1)');
  assert.equal(guestW32(0x000b48b0), 0xe3a0200d, 'comp 8 action 0xd (show motion)');
  assert.equal(guestBlTarget(0x000b48b8), 0x000492e4, 'comp 8 UI_SetComponentAction');
  assert.equal(guestW32(0x000b48c4), 0xe1d428d4, 'comp 11 action = [this+0x84] (mapId)');
  assert.equal(guestBlTarget(0x000b48cc), 0x000492e4, 'comp 11 UI_SetComponentAction');

  // Table 10 loaded via LoadCsvData(10) @0x4f8bc @0xb48d8
  assert.equal(guestW32(0x000b48d0), 0xe3a0100a, 'mov r1, #0xa (Table 10)');
  assert.equal(guestBlTarget(0x000b48d8), 0x0004f8bc, 'calls LoadCsvData(10)');
});

/* =========================================================================
 * 3. CSV TABLES: TABLE 9 (ROOM MARKERS) & TABLE 10 (MISSION TEXT)
 * ========================================================================= */

test('rop4 minimap csv: LoadCsvData @0x4f8bc jump table dispatches Table 9 and 10', () => {
  // LoadCsvData @0x4f8bc:
  // cmp r4, #0xc @0x4f8f8
  // addls pc, pc, r4, lsl #2 @0x4f8fc -> table base 0x4f904 = PC+8
  assert.equal(guestW32(0x0004f8f8), 0xe354000c, 'LoadCsvData cmp r4, #0xc');
  assert.equal(guestW32(0x0004f8fc), 0x908ff104, 'LoadCsvData addls pc, pc, r4, lsl #2');

  // Slot 9 (Table 9 parser): 0x4f904 + 9*4 = 0x4f928 -> 0x4f970 -> bl 0x4e794
  assert.equal(guestBranchTarget(0x0004f928), 0x0004f970, 'Table 9 slot -> 0x4f970');
  assert.equal(guestBlTarget(0x0004f978), 0x0004e794, 'Table 9 arm calls parser @0x4e794');
  // Slot 10 (Table 10 parser): 0x4f904 + 10*4 = 0x4f92c -> 0x4f960 -> bl 0x4e6bc
  assert.equal(guestBranchTarget(0x0004f92c), 0x0004f960, 'Table 10 slot -> 0x4f960');
  assert.equal(guestBlTarget(0x0004f968), 0x0004e6bc, 'Table 10 arm calls parser @0x4e6bc');

  // Table 9 parser: 12 bytes per row @0x4e7b0, stored at [pCSVData+0x3c] @0x4e7c8
  assert.equal(guestW32(0x0004e7b0), 0xe3a0300c, 'Table 9 row pitch 12 bytes');
  assert.equal(guestW32(0x0004e7c8), 0xe584003c, 'Table 9 stored at [pCSVData+0x3c]');

  // Table 10 parser: 8 bytes per row @0x4e6e0 (lsl #3), stored at [pCSVData+0x38] @0x4e6f0
  assert.equal(guestW32(0x0004e6e0), 0xe1a00180, 'Table 10 row pitch 8 bytes (lsl #3)');
  assert.equal(guestW32(0x0004e6f0), 0xe5840038, 'Table 10 stored at [pCSVData+0x38]');
});

test('rop4 minimap csv: df1591_0 (Table 9) matches 75 rooms with marker coords', () => {
  // df1591_0 record (0657-e74a9ece.bin): 75 rooms
  const b9 = fs.readFileSync(path.join(REC_DIR, '0657-e74a9ece.bin'));
  assert.equal(b9.readUInt16LE(0), 75, 'df1591_0 has exactly 75 rooms (ids 0..74)');

  // Decode row 0: map=7, marker=(112, 26)
  let off = 2;
  const map0 = b9[off++];
  const slen0 = b9[off++];
  const name0 = b9.subarray(off, off + slen0);
  off += slen0;
  const mx0 = b9.readInt16LE(off);
  const my0 = b9.readInt16LE(off + 2);
  assert.equal(map0, 7, 'room 0 mapId is 7');
  assert.equal(mx0, 112, 'room 0 markerX is 112');
  assert.equal(my0, 26, 'room 0 markerY is 26');
});

test('rop4 minimap csv: df1592_0 (Table 10) matches 94 mission objective texts', () => {
  // df1592_0 record (0658-e74aa30f.bin): 94 mission texts indexed by saveByte4
  const b10 = fs.readFileSync(path.join(REC_DIR, '0658-e74aa30f.bin'));
  assert.equal(b10.readUInt16LE(0), 94, 'df1592_0 has exactly 94 mission entries');
});

/* =========================================================================
 * 4. PAINT: PRERENDER & POSTRENDER
 * ========================================================================= */

test('rop4 minimap paint: PreRender background clear, comps 0..7, and 320x240 fill', () => {
  // MiniMap::PreRender @0xb4640:
  // Black clear 0xff000000 @0xb4658
  assert.equal(guestW32(0x000b4658), 0xe3a014ff, 'mov r1, #0xff000000 (black clear)');

  // Comps 0..7 drawn via UI_DrawSingleComponent @0x49964
  assert.equal(guestBlTarget(0x000b4694), 0x00049964, 'draw comp 0');
  assert.equal(guestBlTarget(0x000b4704), 0x00049964, 'draw comp 7');

  // Full-screen fill rect: DrawFillRect(graphics, 0, 0, 320, 240, 3, 0xff6e685c) @0xb4730
  // h = 240 (0xf0) @0xb4708, w = 320 (0x140) @0xb4728, color 0xff6e685c @0xb473c
  assert.equal(guestW32(0x000b4708), 0xe3a0c0f0, 'fill rect h = 240 (0xf0)');
  assert.equal(guestW32(0x000b4728), 0xe3a03d05, 'fill rect w = 320 (0x140)');
  assert.equal(guestBlTarget(0x000b4730), 0x0009c970, 'calls DrawFillRect @0x9c970');
  assert.equal(guestW32(0x000b473c), 0xff6e685c, 'background color 0xff6e685c');
});

test('rop4 minimap paint: PostRender font colors and 3 text layouts', () => {
  // MiniMap::PostRender @0xb4368:
  // Checks comp 8 action == 1 @0xb4374..0xb438c
  assert.equal(guestW32(0x000b4374), 0xe3a01008, 'comp 8 action check: mov r1, #8');
  assert.equal(guestBlTarget(0x000b437c), 0x000492b0, 'calls UI_GetComponentAction');
  assert.equal(guestW32(0x000b438c), 0xe3580001, 'cmp r8, #1');

  // Font colors: text 0x00222222 @0xb4634, outline 0x00cbc4ba @0xb4638
  assert.equal(guestW32(0x000b4634), 0x00222222, 'font color 0x00222222');
  assert.equal(guestW32(0x000b4638), 0x00cbc4ba, 'font outcolor 0x00cbc4ba');

  // Text 1 (Room Name): from Table 9 roomId offset +4
  // X = W/2 + 5 @0xb43fc, Y = H/2 - 80 @0xb441c -> (205, 40) at 400x240
  assert.equal(guestW32(0x000b43fc), 0xe2833005, 'roomName X: add r3, r3, #5 (W/2 + 5)');
  assert.equal(guestW32(0x000b441c), 0xe24bb050, 'roomName Y: sub fp, fp, #0x50 (H/2 - 80)');

  // Text 2 (Map Title): from Table 10 saveByte4 offset +0
  // X = W/2 - 98 @0xb4480, Y = H/2 + 72 @0xb44a0 -> (102, 192) at 400x240
  assert.equal(guestW32(0x000b4480), 0xe2433062, 'title X: sub r3, r3, #0x62 (W/2 - 98)');
  assert.equal(guestW32(0x000b44a0), 0xe28bb048, 'title Y: add fp, fp, #0x48 (H/2 + 72)');

  // Text 3 (Map Desc): from Table 10 saveByte4 offset +4
  // X = W/2 - 98 @0xb4518, Y = H/2 + 89 @0xb451c -> (102, 209) at 400x240
  assert.equal(guestW32(0x000b4518), 0xe24bb062, 'desc X: sub fp, fp, #0x62 (W/2 - 98)');
  assert.equal(guestW32(0x000b451c), 0xe2899059, 'desc Y: add sb, sb, #0x59 (H/2 + 89)');
});

test('rop4 minimap paint: PostRender map image and room marker placement', () => {
  // Map Image: drawn at (W/2 - 59, H/2 - 63) -> (141, 57) at 400x240
  assert.equal(guestW32(0x000b456c), 0xe242203b, 'map X: sub r2, r2, #0x3b (W/2 - 59)');
  assert.equal(guestW32(0x000b4574), 0xe243303f, 'map Y: sub r3, r3, #0x3f (H/2 - 63)');
  assert.equal(guestBlTarget(0x000b4594), 0x0009e6d4, 'calls DrawEffect for map image');

  // Room Marker:
  // Guard: if markerX == -1 (cmn r3, #1 @0xb45c8), skips draw
  assert.equal(guestW32(0x000b45c8), 0xe3730001, 'marker guard: cmn r3, #1');

  // Position: (W/2 - 59 + markerX, H/2 - 63 + markerY) -> (141 + markerX, 57 + markerY)
  assert.equal(guestW32(0x000b4608), 0xe242203b, 'marker X: sub r2, r2, #0x3b');
  assert.equal(guestW32(0x000b460c), 0xe243303f, 'marker Y: sub r3, r3, #0x3f');

  // Sprite Frame: frame 4 @0xb45f0
  assert.equal(guestW32(0x000b45f0), 0xe3a04004, 'marker frame 4: mov r4, #4');
  assert.equal(guestBlTarget(0x000b4624), 0x0009e6d4, 'calls DrawEffect for marker');
});

/* =========================================================================
 * 5. TOUCH DISPATCH & CLOSE FLOW
 * ========================================================================= */

test('rop4 minimap touch: release dispatches ONLY on comp 12 (00_c_close)', () => {
  // MiniMap::onReleasedComponent @0xb4290:
  // cmp r1, #0xc @0xb4298 -> only comp 12 fires
  // beq @0xb42b0 @0xb42a8
  // pop {r4, r5, r6, pc} @0xb42ac -> non-12 silently ignored
  assert.equal(guestW32(0x000b4298), 0xe351000c, 'cmp r1, #0xc');
  assert.equal(guestBranchTarget(0x000b42a8), 0x000b42b0, 'beq to comp-12 arm');
  assert.equal(guestW32(0x000b42ac), 0xe8bd8070, 'pop return for all other comps');

  // Comp 12 arm: hides comps 9, 11, 12, sets comp 8 action 0xe (close motion)
  assert.equal(guestW32(0x000b42e0), 0xe3a01008, 'comp 8 action');
  assert.equal(guestW32(0x000b42e4), 0xe3a0200e, 'motion 0xe (close motion)');
  assert.equal(guestBlTarget(0x000b42ec), 0x000492e4, 'calls UI_SetComponentAction');

  // Sound 0x652 @0xb42f4..0xb430c
  assert.equal(guestW32(0x000b42f4), 0xe3a01e65, 'mov r1, #0x650');
  assert.equal(guestW32(0x000b42f8), 0xe2811002, 'add r1, r1, #2 (sound 0x652)');
  assert.equal(guestBlTarget(0x000b430c), 0x000c9574, 'calls SoundMgr::PlaySound');

  // Tails to touch reset @0x97d98 with NO direct ChangeFrame
  assert.equal(guestBranchTarget(0x000b4314), 0x00097d98, 'tails to touch reset tail');
});

test('rop4 minimap touch: sprite-end (8, 0xe) triggers ChangeFrame(3, 2) = verb 3 POP', () => {
  // MiniMap::UI_OnSpriteEndFrame @0xb4214:
  // cmp r1, #8 @0xb4214
  // cmp r2, #0xe @0xb4234 (close motion)
  // mov r0, #3 @0xb423c
  // mov r1, #2 @0xb4240
  // b ChangeFrame @0x97bc8 @0xb4248
  assert.equal(guestW32(0x000b4214), 0xe3510008, 'cmp r1, #8');
  assert.equal(guestW32(0x000b4234), 0xe352000e, 'cmp r2, #0xe');
  assert.equal(guestW32(0x000b423c), 0xe3a00003, 'mov r0, #3');
  assert.equal(guestW32(0x000b4240), 0xe3a01002, 'mov r1, #2');
  assert.equal(guestBranchTarget(0x000b4248), 0x00097bc8, 'calls ChangeFrame(3, 2)');

  // ChangeFrame(3, 2) corresponds to verb 3 ReturnFrame POP @0x4a138
  assert.equal(ROP4_VERBS[3].method, 'BaseFrame::ReturnFrame');
  assert.equal(ROP4_VERBS[3].addr, '0x4a138');
  assert.equal(ROP4_VERBS[3].semantics, 'pop');
});

/* =========================================================================
 * 6. DEFECT COMPARISON (DEFECT-GREEN WITH "FIX MEANS" LINES)
 * ========================================================================= */

test('rop4 minimap DEFECT 1 MOVED (was ABSENT): pack 4 minimap renderer built at src/render/rop4/minimap.js', () => {
  // The renderer is now BUILT (this job): src/render/rop4/minimap.js paints
  // the 400x240 minimap (clear 0xff000000, 0xff6e685c fill, map picture,
  // marker, three text lines) and src/ui/rop4/minimap.js wires the close.
  // The app.js MOUNT stays a reported DIFF (spec-content/minimap-build.md).
  // fix means / MOVE BACK means: deleting src/render/rop4/minimap.js
  // re-creates the renderer-ABSENT state this test pinned at decode time.
  const files = fs.readdirSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render'));
  const minimapRenderers = files.filter((f) => /minimap/i.test(f));
  assert.deepEqual(minimapRenderers, ['minimap.js'], 'minimap renderer built at src/render/rop4/minimap.js');
});

test('rop4 minimap DEFECT 2 FIXED: extendRoP4State models the gd+0x16AE visited bank (miniMapBytes4)', () => {
  // Native stamps gd+0x16AE (10 bytes, 1-bit LSB-first) on room entry in Init @0xb4804.
  // [rop4-parity-saves] The "fix means" of this pin landed: state4.js models the 10-byte visited bank
  // (`miniMapBytes4`, the Common record's +0x5d lane — `memcpy rec+0x5d <- gd+0x16ae len 0xa @0x8e338`,
  // `FS_LoadCommonDGameData @0x8d5a8-@0x8d5b0` — written by `SetMiniMapSwitch @0x92dfc`, which awards
  // mission 19; src/game/rop4/common4.js, Unicorn vectors tests/fixtures/rop4-parity-saves/common-vectors.json).
  const s = extendRoP4State({});
  assert.equal(s.saveByte4, 0, 'saveByte4 exists in port state');
  const minimapLanes = Object.keys(s).filter((k) => /minimap/i.test(k));
  assert.deepEqual(minimapLanes, ['miniMapBytes4'], 'the visited bank gd+0x16AE is modelled in state');
  assert.deepEqual(s.miniMapBytes4, new Array(10).fill(0));
});

test('rop4 minimap DEFECT 3 MOVED (was unserved): map images df2188_0..df2194_0 and marker df2195_0 staged', () => {
  // STAGED as loose-id UI rows by the minimap staging (MiniMap::LoadMiniMapImg
  // @0xb41d8, 0x88c base). A move BACK to unserved means the staging was
  // reverted and the (2,15) frame has no map/marker bytes to blit (the wired
  // paint throws "map picture record df2194_0 not handed in").
  const stagedManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', 'manifest.json'), 'utf8'));
  const unref = new Set(stagedManifest.coverage.unreferenced);
  for (const img of ['df2188_0', 'df2189_0', 'df2194_0', 'df2195_0']) {
    assert.ok(!unref.has(img), `${img} no longer sits in the unreferenced list (staged)`);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', `${img}.json`)), `${img} staged file on disk`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-mission-frame-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-mission-frame-faithful", async () => {
/** Pack-4 Mission frame (9_COLLEC_MISS / Mission) faithfulness:
 *  frame id, ctor @0x53288, +0x92 writer, achievement bar division by 24,
 *  UI components, tabs, cell readers, and touch routing.
 *  Every claim is pinned against the native binary
 *  .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 *  READ-ONLY job; no git commit.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-mission-frame-faithful', 'mission.json'), 'utf8'));
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));

const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ---------------- 0. Fixture & Native Word Pins ---------------- */

test('mission-faithful fixture: every native word matches the binary byte-for-byte', () => {
  for (const [va, word] of Object.entries(FIX.wordTable)) {
    assert.equal(u32(parseInt(va, 16)).toString(16).padStart(8, '0'), word, `word @${va}`);
  }
});

test('PC+8: all three mission dispatches use addls+8 as table base and addls+4 as DEFAULT', () => {
  for (const spec of FIX.jumpTables) {
    assert.equal(u32(spec.addls) >>> 8, 0x908ff1, `addls pc,pc,rX,lsl#2 @${spec.addlsHex}`);
    assert.equal(spec.base, spec.addls + 8, `base = addls+8 @${spec.addlsHex} (PC+8 applied)`);
    assert.equal(branchTarget(spec.addls + 4), spec.def, `DEFAULT slot (+4) @${spec.addlsHex} -> @${spec.defHex}`);
  }
});

/* ---------------- 1. Locate the Mission Frame ---------------- */

test('mission frame identity: sub 9, class Mission, ctor @0x53288, scene 9_COLLEC_MISS', () => {
  assert.equal(ROP4_FRAME_CLASSES[9].cls, 'Mission');
  assert.equal(ROP4_FRAME_CLASSES[9].ctor, '0x53288');
  assert.equal(ROP4_FRAME_CLASSES[9].uiScene, '9_COLLEC_MISS');
  assert.equal(u32(0x53288), 0xe92d4070, 'push {r4, r5, r6, lr} @0x53288 (Mission::Mission ctor)');
  assert.equal(branchTarget(0x53294), 0x4a620, 'bl BaseFrame ctor @0x4a620');
});

test('mission routing: CharMenu hub (2,4) comp 7 and ColEnd (2,8) comp 7 open (5,9) Mission', () => {
  // CharMenu comp 7 arm -> (5,9)
  assert.equal(u32(0x508dc), 0xe3a00005, 'mov r0,#5 @0x508dc (verb 5 sibling)');
  assert.equal(u32(0x508e0), 0xe3a01009, 'mov r1,#9 @0x508e0 (sub 9 Mission)');
  assert.equal(branchTarget(0x508e4), 0x508a8, 'b ChangeFrame branch point @0x508a8');

  // ColEnd comp 7 arm -> (5,9)
  assert.equal(u32(0xd45a0), 0xe3a00005, 'mov r0,#5 @0xd45a0 (verb 5 sibling)');
  assert.equal(u32(0xd45a4), 0xe3a01009, 'mov r1,#9 @0xd45a4 (sub 9 Mission)');
  assert.equal(branchTarget(0xd45a8), 0x97bc8, 'bl ChangeFrame @0x97bc8');
});

test('mission nav: onReleasedComponent @0x51e84 routes comps 4/5/6 to siblings (5,4)/(5,7)/(5,8) and 28 to TopState', () => {
  // comp 4 -> (5,4) ProfileBase
  assert.equal(branchTarget(0x51ea8), 0x51fdc, 'comp 4 arm @0x51fdc');
  assert.equal(u32(0x51fdc), 0xe3a00005, 'mov r0,#5 @0x51fdc');
  assert.equal(u32(0x51fe0), 0xe3a01004, 'mov r1,#4 @0x51fe0');
  assert.equal(branchTarget(0x51fe4), 0x97bc8, 'bl ChangeFrame @0x97bc8');
  assert.equal(u32(0x51ff0), 0xe2811006, 'add r1,r1,#6 @0x51ff0 (SFX 0x656)');

  // comp 5 -> (5,7) Keyword
  assert.equal(branchTarget(0x51eac), 0x5201c, 'comp 5 arm @0x5201c');
  assert.equal(u32(0x5201c), 0xe3a00005, 'mov r0,#5 @0x5201c');
  assert.equal(u32(0x52020), 0xe3a01007, 'mov r1,#7 @0x52020');

  // comp 6 -> (5,8) ColEnd gallery
  assert.equal(branchTarget(0x51eb0), 0x5202c, 'comp 6 arm @0x5202c');
  assert.equal(u32(0x5202c), 0xe3a00005, 'mov r0,#5 @0x5202c');
  assert.equal(u32(0x52030), 0xe3a01008, 'mov r1,#8 @0x52030');

  // comp 28 (0x1c) -> ChangeFrame(4,0) TopState (Back)
  assert.equal(branchTarget(0x51f08), 0x51f18, 'comp 28 arm @0x51f18');
  assert.equal(u32(0x51f5c), 0xe3a00004, 'mov r0,#4 @0x51f5c (verb 4 TopState)');
  assert.equal(branchTarget(0x51f60), 0x97bc8, 'bl ChangeFrame @0x97bc8');
  assert.equal(u32(0x51f74), 0xe2811002, 'add r1,r1,#2 @0x51f74 (SFX 0x652)');
});

/* ---------------- 2. The +0x92 Writer & Achievement Formula ---------------- */

test('mission +0x92: ctor zeroes +0x92 @0x532d0; writer CM_GetAttainmentCnt @0x51bc0 counts completed missions', () => {
  // Ctor zeroes +0x92
  assert.equal(u32(0x532d0), 0xe5c43092, 'strb r3, [r4, #0x92] @0x532d0 (zeroed on construct)');

  // CM_GetAttainmentCnt resets +0x92 to 0
  assert.equal(u32(0x51c5c), 0xe5c54092, 'strb r4, [r5, #0x92] @0x51c5c (zeroed before loop, r4=0)');

  // Loop reads GetMissionSwitch @0x90f50 and increments +0x92 if != 0
  assert.equal(u32(0x51c80), 0xe1d310f6, 'ldrsh r1, [r3, #6] @0x51c80 (mission_id from gd+0x167e)');
  assert.equal(branchTarget(0x51c84), 0x90f50, 'bl GameData::GetMissionSwitch @0x51c84');
  assert.equal(u32(0x51c88), 0xe3500000, 'cmp r0, #0 @0x51c88 (switch check)');
  assert.equal(u32(0x51c98), 0x12822001, 'addne r2, r2, #1 @0x51c98 (increment unlocked count)');
  assert.equal(u32(0x51c9c), 0x15c52092, 'strbne r2, [r5, #0x92] @0x51c9c (store back to cell +0x92)');
});

test('mission achievement bar: CM_DrawAchievement @0x5265c divides by 24 (NOT 20), scales by 216', () => {
  assert.equal(u32(0x52660), 0xe1d039d2, 'ldrsb r3, [r0, #0x92] @0x52660 (reads scalar)');
  assert.equal(u32(0x52664), 0xe3a02064, 'mov r2, #0x64 @0x52664 (scalar * 100)');
  assert.equal(u32(0x5266c), 0xe0020293, 'mul r2, r3, r2 @0x5266c');

  // Division by 24 via magic multiplier 0x2aaaaaab
  assert.equal(u32(0x52b04), 0x2aaaaaab, 'constant 0x2aaaaaab @0x52b04 (2^34 / 24 = 715827882.666...)');
  assert.equal(u32(0x52684), 0xe0622143, 'rsb r2, r2, r3, asr #2 @0x52684 (division by 24 completed)');

  // Scale 216
  assert.equal(u32(0x52688), 0xe3a030d8, 'mov r3, #0xd8 @0x52688 (216 pixel strip scale)');
  assert.equal(u32(0x5268c), 0xe0030392, 'mul r3, r2, r3 @0x5268c');

  // Division by 100 via magic multiplier 0x51eb851f
  assert.equal(u32(0x52b08), 0x51eb851f, 'constant 0x51eb851f @0x52b08 (2^37 / 100 = 1374389534.72)');
  assert.equal(u32(0x526a8), 0xe062b2cb, 'rsb fp, r2, fp, asr #5 @0x526a8 (division by 100 completed: fp = budget in px)');

  // Verify the formula against calculateAchievementBudget(scalar, 24)
  for (let scalar = 0; scalar <= 24; scalar += 1) {
    const pct = Math.floor((scalar * 100) / 24);
    const expectedBudget = Math.floor((pct * 216) / 100);
    assert.equal(calculateAchievementBudget(scalar, 24), expectedBudget, `budget for scalar ${scalar}/24`);
  }
  assert.equal(calculateAchievementBudget(24, 24), 216, 'full 24/24 -> 216 px');
  assert.equal(calculateAchievementBudget(0, 24), 0, 'zero count -> 0 px');
});

test('mission PostRender wrapper @0x52b20 calls CM_DrawAchievement at BL @0x52b5c on action(2)==3', () => {
  assert.equal(u32(0x52b2c), 0xe3a01002, 'mov r1, #2 @0x52b2c (comp 2)');
  assert.equal(branchTarget(0x52b34), 0x492b0, 'bl BaseFrame::UI_GetComponentAction @0x52b34');
  assert.equal(u32(0x52b40), 0xe3500403, 'cmp r0, #0x3000000 @0x52b40 (action == 3 gate)');
  assert.equal(branchTarget(0x52b5c), 0x5265c, 'bl Mission::CM_DrawAchievement @0x52b5c');
});

/* ---------------- 3. Render: Cells, Tabs, and Text ---------------- */

test('mission cells: 12 cells/page comps 16..27, states 1 (done) / 4 (not done), 2 rows of 6', () => {
  assert.equal(u32(0x517dc), 0xe3a0b00c, 'mov fp, #0xc @0x517dc (12 cells per page)');
  assert.equal(u32(0x517f8), 0xe3a05010, 'mov r5, #0x10 @0x517f8 (comp 16 start)');
  assert.equal(u32(0x51824), 0xe3a02001, 'mov r2, #1 @0x51824 (action 1 if done)');
  assert.equal(u32(0x51890), 0xe3a02004, 'mov r2, #4 @0x51890 (action 4 if not done)');

  // Paging arrows
  assert.equal(u32(0x517a0), 0xe3a0100c, 'mov r1, #0xc @0x517a0 (comp 12 next button)');
  assert.equal(u32(0x517c4), 0xe3a0100d, 'mov r1, #0xd @0x517c4 (comp 13 prev button)');
});

test('mission tabs: comps 9/10/11/31 -> tabs 0/1/2/3, text IDs 0xcb..0xce', () => {
  // Tab dispatch in CM_TabInit @0x51d0c
  assert.equal(u32(0x51e6c), 0xe5c430b2, 'strb r3, [r4, #0xb2] @0x51e6c (comp 9 -> tab 0 tep_all, r3=0)');
  assert.equal(u32(0x51e50), 0xe5c420b2, 'strb r2, [r4, #0xb2] @0x51e50 (comp 10 -> tab 1 tep_m01, r2=1)');
  assert.equal(u32(0x51e30), 0xe5c430b2, 'strb r3, [r4, #0xb2] @0x51e30 (comp 11 -> tab 2 tep_m02, r3=2)');
  assert.equal(u32(0x51e04), 0xe5c430b2, 'strb r3, [r4, #0xb2] @0x51e04 (comp 31 -> tab 3 tep_m03, r3=3)');

  // Tab text ID: [this+0xb2] + 0xcb @0x52b80
  assert.equal(u32(0x52b78), 0xe1d50bd2, 'ldrsb r0, [r5, #0xb2] @0x52b78 (current tab 0..3)');
  assert.equal(u32(0x52b80), 0xe28000cb, 'add r0, r0, #0xcb @0x52b80 (text IDs 0xcb..0xce)');
});

test('mission live halves: PostRender and CM_DrawMissionInfo read W/2 and H/2 live (DEVICE-DERIVED)', () => {
  // PostRender live halves @0x52b90-0x52bc0
  assert.equal(u32(0x52bb0), 0xe1a080c8, 'asr r8, r8, #1 @0x52bb0 (W/2 live)');
  assert.equal(u32(0x52bb4), 0xe2488056, 'sub r8, r8, #0x56 @0x52bb4 (W/2 - 86)');
  assert.equal(u32(0x52ba0), 0xe1a060c2, 'asr r6, r2, #1 @0x52ba0 (H/2 live)');
  assert.equal(u32(0x52bc0), 0xe286605a, 'add r6, r6, #0x5a @0x52bc0 (H/2 + 90)');

  // CM_DrawMissionInfo live halves @0x513e4-0x51444
  assert.equal(u32(0x513e4), 0xe1a010c1, 'asr r1, r1, #1 @0x513e4 (W/2 live)');
  assert.equal(u32(0x513e8), 0xe1a020c2, 'asr r2, r2, #1 @0x513e8 (H/2 live)');
  assert.equal(u32(0x513f0), 0xe2411056, 'sub r1, r1, #0x56 @0x513f0 (W/2 - 86)');
  assert.equal(u32(0x513f4), 0xe282205b, 'add r2, r2, #0x5b @0x513f4 (H/2 + 91)');
});

/* ---------------- 4. Anchor & Component Provenance ---------------- */

test('mission anchor: component 8 in df1882_0 is 04_c_box at byte offset 7705', () => {
  assert.equal(ACHIEVEMENT_BAR_ANCHOR_ROP4.label, '04_c_box');

  const anchor = achievementBarAnchor('mission');
  assert.equal(anchor.scene, 9);
  assert.equal(anchor.comp, ACHIEVEMENT_BAR_ANCHOR_COMP);
  assert.equal(anchor.blobAt, 7705);
  assert.equal(anchor.baseX, -94);
  assert.equal(anchor.baseY, -78);
  assert.equal(anchor.wPct, 50);
  assert.equal(anchor.hPct, 50);

  // Position derived from live SCREEN_ROP4 (400x240)
  assert.equal(anchor.x, -94 + Math.trunc(50 * SCREEN_ROP4.w / 100)); // 106
  assert.equal(anchor.y, -78 + Math.trunc(50 * SCREEN_ROP4.h / 100)); // 42
  assert.equal(anchor.x, 106);
  assert.equal(anchor.y, 42);

  // Bar tile start: compX + 10, compY + 31
  assert.equal(anchor.x + 10, 116);
  assert.equal(anchor.y + 31, 73);
});

/* ---------------- 5. Port Status: ABSENT & Fail Closed ---------------- */

// Pin MOVED FORWARD by the mission build job (gallery-mount.md §6 / cea1620
// hub-faithful precedent — the same falsified-by-design shape): the paint +
// touch modules are now BUILT and pinned WIRED by
// tests/rop4-mission-frame-wired.test.js; the app.js mount stays a reported
// DIFF. Move BACK means: deleting src/render/rop4/mission.js and
// src/ui/rop4/mission.js re-creates the renderer/UI-ABSENT state this test
// pinned at decode time. The charhub placeholder and the achievement
// fail-closed pins below are UNMOVED (their files were not touched).
test('mission port status: renderer + UI built (pin moved forward), gauges resolver +0x92 still fails closed by name', () => {
  // Renderer built under src/packs/rop4/legacy-v1/render/ (was [] at decode time)
  const renderers = fs.readdirSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render'));
  assert.deepEqual(renderers.filter((f) => /mission/i.test(f)), ['mission.js'], 'mission renderer built at src/packs/rop4/legacy-v1/render/mission.js');

  // UI built under src/packs/rop4/legacy-v1/ui/ (was [] at decode time)
  const uis = fs.readdirSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'ui'));
  assert.deepEqual(uis.filter((f) => /mission/i.test(f)), ['mission.js'], 'mission UI built at src/packs/rop4/legacy-v1/ui/mission.js');

  // The hub landing of the Mission frame is a NATIVE frame now: CharMenu::onReleasedComponent comp 7 -> ChangeFrame(5, 9) @0x508a0.. leads to
  // the ported Mission frame (src/ui/rop4/frames/mission.js, replayed against the shipped class under Unicorn by
  // tests/rop4-parity-notebook-mission.test.js, mounted by src/ui/rop4/frontmount.js). The old 'placeholder' / 'Mission frame (5,9) — ABSENT'
  // pin described a port state the binary does not have.
  assert.equal(ROP4_CHARHUB_LANDINGS_ROP4['5,9'].landing, 'native-frame');
  assert.equal(ROP4_CHARHUB_LANDINGS_ROP4['5,9'].nativeFrame, 'Mission');
  assert.equal(ROP4_CHARHUB_LANDINGS_ROP4['5,9'].absentInPort, undefined);

  // Achievement resolution fails closed by name
  const reason = /Mission frame state source \(cell \+0x92 @0x52660\) is unmodelled in the port \(fail closed\)/;
  assert.throws(() => resolveAchievementFrameState('mission', { opened: 12 }), reason);
  assert.throws(() => planAchievementBarForFrame('mission', { count: 12 }), reason);
  assert.throws(() => renderAchievementBarForFrame('mission', {}, {}), reason);
});

test('catalog mission counts: content.json confirms 24 total missions across 3 groups (6, 10, 8)', () => {
  assert.equal(CONTENT.counts.missions, 24, 'catalog counts.missions == 24');
  assert.equal(CONTENT.missions.length, 24, 'catalog missions array length == 24');

  const g0 = CONTENT.missions.filter((m) => m.group === 0);
  const g1 = CONTENT.missions.filter((m) => m.group === 1);
  const g2 = CONTENT.missions.filter((m) => m.group === 2);

  assert.equal(g0.length, 6, 'group 0 (Level 0 / tab tep_m01) has 6 missions');
  assert.equal(g1.length, 10, 'group 1 (Level 1 / tab tep_m02) has 10 missions');
  assert.equal(g2.length, 8, 'group 2 (Level 2 / tab tep_m03) has 8 missions');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-mission-frame-wired.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-mission-frame-wired", async () => {
/** RoP4 mission frame WIRED: paint (src/render/rop4/mission.js) + touch
 *  (src/ui/rop4/mission.js) against the native Mission frame 9
 *  (9_COLLEC_MISS, ctor @0x53288) contract — the +0x92 count derived from
 *  the 24-bit bank gd+0x167a at every tab init (CM_GetAttainmentCnt @0x51bc0
 *  fold: reset @0x51c5c, GetMissionSwitch @0x90f50 -> GetBitSwitch @0x8fefc
 *  LSB-first, increment @0x51c9c), the 12-cell page comps 16..27 with
 *  reader-decided actions 1/4 (CM_PageComponentSet @0x5171c), paging through
 *  CM_MovePage @0x515c0 whose @0xab700 guard clamps and whose @0x520bc/@0x52418
 *  arms wrap, tabs 9/10/11/31 -> CM_TabInit @0x51d0c, nav 4/5/6 ->
 *  (5,4)/(5,7)/(5,8) with SFX 0x656=1622 @0x51ff0, close 28 -> TopState(4,0)
 *  with SFX 0x652=1618 @0x51f74 — every comp laid on the LIVE halves (blob
 *  record df1882_0 scene 9, byte offsets 7496..8424, re-walked below; the
 *  400x240 -> 800x480 pair shifts every anchored comp exactly (+200,+120)).
 *  The achievement bar equals the gauges job's own segment plan
 *  (buildAchievementBarSegments, div-by-24/x216 magics) and is the ONLY
 *  staged paint; every unstaged UI-auto art record and the undecoded string
 *  bank (0xcb..0xce @0x77748) FAIL CLOSED BY NAME. No image is opened; no
 *  browser run; no git.
 *
 *  Synthetic bank: ids 1,6,9,14,16,19,23 set through setRoP4MissionSwitch
 *  (the @0x8fefc arithmetic, guard @0x92a70) — expected tab counts 7/1/3/3
 *  against the served catalog groups (6/10/8, pinned by
 *  tests/rop4-mission-frame-faithful.test.js §catalog).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const RECORDS = {
  [ACHIEVEMENT_BAR_FILL_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_FILL_ASSET}.json`), 'utf8')),
  [ACHIEVEMENT_BAR_TAIL_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_TAIL_ASSET}.json`), 'utf8')),
  // segment 0 of the frame bars is the df2185_0 head cap (CM_DrawAchievement @0x5278c; Unicorn: tests/rop4-parity-saves-achievement.test.js)
  [ACHIEVEMENT_BAR_HEAD_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_HEAD_ASSET}.json`), 'utf8')),
};

/** A putImageData-backed 2D context over a real RGBA buffer (no DOM). */
function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    width: w, height: h, data,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
        }
      }
    },
  };
}

/** Synthetic live gd+0x167a bank through the port reader's own writer. */
function syntheticBank() {
  const bank = [0, 0, 0];
  for (const id of [1, 6, 9, 14, 16, 19, 23]) setRoP4MissionSwitch(bank, id, 1);
  return bank;
}

function planOf(over = {}) {
  return buildRoP4MissionPage({ w: 400, h: 240, bank: syntheticBank(), missions: CONTENT.missions, ...over });
}

function controllerOf(over = {}) {
  return createRoP4MissionController({ bank: syntheticBank(), missions: CONTENT.missions, ...over });
}

/* ---------------- 1. live halves ---------------- */

test('400x240 -> 800x480 shifts every half-anchored comp exactly (+200,+120); bg comps are not anchored', () => {
  const a = planOf();
  const b = planOf({ w: 800, h: 480 });
  assert.equal(a.comps.length, 32, '32 scene-9 components (byte offsets 7496..8424)');
  let anchored = 0;
  for (let i = 0; i < 32; i += 1) {
    const ca = a.comps[i]; const cb = b.comps[i];
    assert.equal(cb.comp, ca.comp, 'native comp index carried');
    assert.equal(cb.blobAt, ca.blobAt, 'blob byte offset carried');
    assert.equal(cb.art, ca.art, 'art record carried');
    if (ca.anchored) {
      anchored += 1;
      assert.equal(cb.x - ca.x, 200, `comp ${ca.comp} x shift`);
      assert.equal(cb.y - ca.y, 120, `comp ${ca.comp} y shift`);
      if (ca.rect) {
        assert.equal(cb.rect.x - ca.rect.x, 200, `comp ${ca.comp} rect x shift`);
        assert.equal(cb.rect.y - ca.rect.y, 120, `comp ${ca.comp} rect y shift`);
        assert.equal(cb.rect.w, ca.rect.w, 'rect w/h are blob constants, not device-scaled');
        assert.equal(cb.rect.h, ca.rect.h);
      }
    } else {
      assert.deepEqual([ca.x, ca.y, cb.x, cb.y], [0, 0, 0, 0], `comp ${ca.comp} bg has no half anchor`);
    }
  }
  assert.equal(anchored, 28, 'comps 2..28 + 31 ride the live halves');
  // the bar anchor is the LIVE comp-8 position (gauges (106,42) at 400x240)
  assert.deepEqual([a.achievement.anchorX, a.achievement.anchorY], [106, 42]);
  assert.deepEqual([b.achievement.anchorX, b.achievement.anchorY], [306, 162]);
  assert.deepEqual([a.achievement.startX, a.achievement.startY], [116, 73]);
  assert.deepEqual([b.achievement.startX, b.achievement.startY], [316, 193]);
  // tab-title + detail text slots sit on the live halves (@0x52bb0/@0x52bc0)
  assert.deepEqual([a.tabTitleText.x, a.tabTitleText.y], [114, 210]);
  assert.deepEqual([b.tabTitleText.x, b.tabTitleText.y], [314, 330]);
  for (const s of a.detailPopup.slots) {
    const same = b.detailPopup.slots.find((t) => t.slot === s.slot);
    assert.equal(same.x - s.x, 200, `detail slot ${s.slot} x shift`);
    assert.equal(same.y - s.y, 120, `detail slot ${s.slot} y shift`);
  }
  assert.throws(() => buildRoP4MissionPage({ bank: syntheticBank(), missions: CONTENT.missions }),
    /DEVICE-DERIVED.*never baked/, 'no display halves -> fail closed');
  assert.throws(() => planOf({ w: 400, h: 0 }), /DEVICE-DERIVED/);
});

/* ---------------- 2. the bank is the reader: +0x92 per tab ---------------- */

test('synthetic bank {1,6,9,14,16,19,23}: +0x92 per CM_TabInit arm = 7/1/3/3, cell actions 1/4', () => {
  const bank = syntheticBank();
  const g0 = CONTENT.missions.filter((m) => m.group === 0).map((m) => m.id);
  const g1 = CONTENT.missions.filter((m) => m.group === 1).map((m) => m.id);
  const g2 = CONTENT.missions.filter((m) => m.group === 2).map((m) => m.id);
  assert.deepEqual([g0.length, g1.length, g2.length], [6, 10, 8], 'catalog groups match the tab totals');
  const p0 = planOf({ bank, tab: 0 });
  const p1 = planOf({ bank, tab: 1 });
  const p2 = planOf({ bank, tab: 2 });
  const p3 = planOf({ bank, tab: 3 });
  assert.equal(p0.attained, 7, 'tab0 all 24 -> +0x92 = 7 (CM_GetAttainmentCnt @0x51c70-@0x51ca8)');
  assert.equal(p1.attained, 1, 'tab1 group0 {1} -> 1');
  assert.equal(p2.attained, 3, 'tab2 group1 {6,9,14} -> 3');
  assert.equal(p3.attained, 3, 'tab3 group2 {16,19,23} -> 3');
  assert.equal(p0.attained, roP4MissionAttainment(bank, roP4MissionTabList(CONTENT.missions, 0)));
  assert.deepEqual([...p0.list], [...Array(24).keys()], 'tab0 id list = gd+0x167e catalog order 0..23');
  // reader-decided cell actions on tab0 page1: id1 achieved=1, id0 locked=4
  assert.equal(p0.cells[1].action, 1, 'achieved -> UI_SetComponentAction 1 (@0x51824)');
  assert.equal(p0.cells[0].action, 4, 'locked -> UI_SetComponentAction 4 (@0x51890)');
  assert.equal(p0.cells[6].id, 6, 'page1 cell6 = list[6] = id 6');
  const page2 = planOf({ bank, tab: 0, page: 2 });
  assert.equal(page2.cells[2].id, 14, 'page 2: (page-1)*12+2 = list[14] (@0x51844)');
  assert.equal(page2.cells[2].action, 1, 'id 14 achieved');
  assert.equal(page2.cells[0].action, 4, 'id 12 locked');
  // partial-page tab: the 6-id tab deactivates cells 6..11 (@0x51754/@0x5176c)
  for (let k = 0; k < 6; k += 1) assert.equal(p1.cells[k].activated, true);
  for (let k = 6; k < 12; k += 1) {
    assert.equal(p1.cells[k].activated, false, `cell ${k} past total 6 deactivated`);
    assert.equal(p1.cells[k].id, null);
    assert.equal(p1.cells[k].action, null);
  }
  // bank change flips state on the next build (the reader decides — no cache)
  setRoP4MissionSwitch(bank, 0, 1);
  assert.equal(planOf({ bank, tab: 0 }).cells[0].action, 1, 'READER decides: id 0 now achieved');
  assert.equal(planOf({ bank, tab: 0 }).attained, 8);
});

test('reader guards: id 24 outside the 24-bit bank (guard #0x17 @0x92a70), bank shape fails closed', () => {
  const bank = [0, 0, 0];
  assert.throws(() => getRoP4MissionSwitch(bank, 24), /outside 0\.\.23/);
  assert.throws(() => setRoP4MissionSwitch(bank, 24, 1), /@0x92a70/);
  assert.throws(() => getRoP4MissionSwitch([0, 0], 0), /3-byte gd\+0x167a/);
  assert.throws(() => createRoP4MissionController({ bank: [0, 0, 0, 0] }), /gd\+0x167a/);
  assert.equal(getRoP4MissionSwitch([0b00001000, 0, 0], 3), 1, 'LSB-first @0x8fefc fold (byte id>>3, bit id&7)');
});

/* ---------------- 3. the achievement bar IS the gauges plan ---------------- */

test('bar plan equals buildAchievementBarSegments(scalar,24,live comp8) and the painted pixels equal it', () => {
  const plan = planOf({ tab: 0 }); // attained 7
  assert.equal(plan.achievement.scalar, 7);
  assert.equal(plan.achievement.total, ROP4_MISSION_TOTAL);
  const helper = buildAchievementBarSegments({ scalar: 7, total: 24, anchorX: 106, anchorY: 42, head: true });
  assert.equal(plan.achievement.budget, calculateAchievementBudget(7, 24));
  assert.deepEqual(plan.achievement.segments.map((s) => ({ ...s })), helper.segments.map((s) => ({ ...s })),
    'segments identical to the gauges job helper — pixels never re-derived here');
  assert.match(plan.achievement.drawOrder, /@0x52b5c/);
  assert.equal(plan.barGate.needAction, 3, 'gate action(2)==3 @0x52b40 (04_c_misbg panel)');
  // the gauges resolver STILL fails closed for mission (pin unmoved) — this
  // plan composes the helper primitives, never the throwing resolver:
  assert.throws(() => planAchievementBarForFrame('mission', { count: 7 }), /unmodelled in the port \(fail closed\)/);
  const ctx = fakeCtx(400, 240);
  const receipt = paintRoP4MissionPage(ctx, plan, { records: RECORDS });
  assert.equal(receipt.bar.budget, helper.budget);
  assert.equal(countRop4PaintedPixels(ctx.data, 400 * 240), helper.budget * 12,
    'pixels == budget columns x 12 rows — cells/tabs/nav/chrome add nothing');
  assert.throws(() => paintRoP4MissionPage(fakeCtx(400, 240), plan, null),
    /fill and tail pixel bytes/, 'non-empty bar without the staged strips fails closed');
  // 800x480: the same count-driven budget lands on the shifted live anchor
  const big = planOf({ tab: 0, w: 800, h: 480 });
  assert.equal(big.achievement.budget, helper.budget, 'device-independent count arithmetic');
  assert.equal(big.achievement.startX, 316);
});

/* ---------------- 4. paging: clamp like CM_MovePage, wrap per the arms ---------------- */

test('paging: tab0 1<->2 with wrap (@0x520bc/@0x52418), single-page tabs clamp (@0xab700), detail clears', () => {
  const ctl = controllerOf();
  const next1 = ctl.tapPage(12);
  assert.equal(next1.page, 2, 'tab0 next -> page 2 (@0x522d8 SetPage(12*page))');
  assert.equal(next1.pageCount, 2, '24/12 = 2 pages');
  assert.equal(next1.sfx, 1622, '@0x52138 add #6 (0x656)');
  const next2 = ctl.tapPage(12);
  assert.equal(next2.page, 1, 'next from the last page wraps to 1 (@0x520bc SetPage(0))');
  const prev = ctl.tapPage(13);
  assert.equal(prev.page, 2, 'prev from page 1 wraps to the last (@0x52168 -> @0x52418 SetPage(12*(max-1)))');
  ctl.tapDetail();
  assert.equal(ctl.snapshot().detail, true);
  ctl.tapPage(12);
  assert.equal(ctl.snapshot().detail, false, 'paging clears the [frame,#0x98] flag (@0x52120/@0x521e0)');
  // tab1: 6 ids -> 1 page; the @0xab700 guard refuses any advance
  ctl.tapTab(10);
  assert.equal(ctl.snapshot().page, 1);
  assert.equal(ctl.tapPage(12).page, 1, 'single-page next clamps');
  assert.equal(ctl.tapPage(13).page, 1, 'single-page prev clamps');
  assert.equal(ctl.tapPage(12).pageCount, 1);
  const p1 = ctl.plan({ w: 400, h: 240 });
  assert.equal(p1.cells[5].listIndex, 5, '6-id tab: page 1 rows 0..5');
  assert.equal(p1.cells[5].activated, true);
});

/* ---------------- 5. tabs recount from the bank, never a cache ---------------- */

test('tab tap recounts after the bank changes under it; CM_TabInit totals 24/6/10/8', () => {
  const bank = syntheticBank();
  const ctl = controllerOf({ bank, sfx: () => {} });
  assert.equal(ctl.tapTab(9).attained, 7, 'tab0 -> 7');
  assert.equal(ctl.tapTab(10).attained, 1, 'tab1 -> 1');
  setRoP4MissionSwitch(bank, 2, 1); // group 0 gains id 2 (bank changes under the controller)
  const re = ctl.tapTab(9);
  assert.equal(re.tab, 0);
  assert.equal(re.total, 24);
  assert.equal(re.attained, 8, 'READER is the bank: recount @0x51bc0 sees the new bit');
  assert.equal(ctl.tapTab(10).attained, 2, 'tab1 recount sees id 2 too');
  assert.equal(ctl.tapTab(11).attained, 3, 'tab2 {6,9,14}');
  assert.equal(ctl.tapTab(31).tab, 3);
  assert.equal(ctl.tapTab(31).total, 8);
  assert.deepEqual(ROP4_CM_TAB_BUTTONS.map((t) => t.total), [24, 6, 10, 8], '@0x90f0c arms');
  assert.deepEqual(ROP4_CM_TAB_BUTTONS.map((t) => t.comp), [9, 10, 11, 31]);
  assert.throws(() => ctl.tapTab(12), /outside CM_TabInit buttons/);
  // tab tap resets page + detail + selection (CM_TabInit re-arm @0xab6d4/@0xab71c/@0xab6f0)
  ctl.tapPage(12);
  ctl.tapDetail();
  const t0 = ctl.tapTab(9);
  assert.equal(t0.page, 1);
  assert.equal(ctl.snapshot().detail, false, 'tab arm clears [frame,#0x98] (@0x52074-@0x52078)');
  assert.equal(ctl.snapshot().selected, null, 'tab arm clears the selection flag (@0x52064-@0x52068)');
});

/* ---------------- 6. nav + back + SFX seams ---------------- */

test('nav 4/5/6 -> (5,4)/(5,7)/(5,8) + SFX 1622; comp 7 noop; back 28 -> TopState(4,0) + SFX 1618', () => {
  const played = [];
  const switched = [];
  const ctl = controllerOf({ sfx: (id) => played.push(id), changeFrame: (v, s) => switched.push([v, s]) });
  const a4 = ctl.tapNav(4);
  assert.deepEqual([a4.verb, a4.frame, a4.screen], [5, 4, 'ProfileBase'], 'comp 4 -> (5,4) @0x51fdc');
  assert.equal(a4.sfx, 1622);
  assert.match(a4.via, /@0x51fd/);
  const a5 = ctl.tapNav(5);
  assert.deepEqual([a5.verb, a5.frame, a5.screen], [5, 7, 'Keyword'], 'comp 5 -> (5,7) @0x5201c');
  const a6 = ctl.tapNav(6);
  assert.deepEqual([a6.verb, a6.frame, a6.screen], [5, 8, 'ColEnd'], 'comp 6 -> (5,8) @0x5202c (SFX 1622 @0x51ff0)');
  assert.equal(ctl.tapNav(7).action, 'noop', 'comp 7 = self, table slot @0x51eb4 -> @0x51fcc');
  const back = ctl.tapBack();
  assert.deepEqual([back.verb, back.sub, back.screen], [4, 0, 'TopState'], 'comp 28 -> TopState(4,0) @0x51f5c');
  assert.equal(back.sfx, 1618, 'SFX 0x652 @0x51f74');
  assert.match(back.via, /@0x51f5c/);
  assert.deepEqual(switched, [[5, 4], [5, 7], [5, 8], [4, 0]], 'the host changeFrame seam carried every frame pair');
  assert.deepEqual(played, [1622, 1622, 1622, 1618], 'the host sfx seam played exactly the named ids');
  assert.deepEqual([ROP4_MISSION_SFX.nav, ROP4_MISSION_SFX.back], [1622, 1618], 'tap-table ids (0x656/0x652)');
});

/* ---------------- 7. tap(x,y,{w,h}) routes the LIVE rects ---------------- */

test('tap(x,y,{w,h}) resolves tabs/cells/back/pages/detail from the live plan at both sizes', () => {
  const ctl = controllerOf({ sfx: () => {}, changeFrame: () => {} });
  for (const display of [{ w: 400, h: 240 }, { w: 800, h: 480 }]) {
    ctl.tapTab(9); // reset selection/detail/page per size leg
    const plan = ctl.plan(display);
    const tab31 = plan.tabs.find((t) => t.comp === 31);
    assert.equal(ctl.tap(tab31.rect.x + 5, tab31.rect.y + 5, display).tab, 3, 'tep_m03 tap -> CM_TabInit(31)');
    const next = plan.pageComps.next;
    assert.equal(ctl.tap(next.rect.x + 3, next.rect.y + 3, display).action, 'page');
    const cell = plan.cells[0];
    const cellTap = ctl.tap(cell.rect.x + 2, cell.rect.y + 2, display);
    assert.equal(cellTap.action, 'mission-cell', 'id 0 selected (locked cell is still selectable @0x52208)');
    assert.equal(cellTap.sfx, 1642, 'cell tap SFX 0x66a @0x52354');
    const detail = plan.detailToggle;
    assert.equal(ctl.tap(detail.rect.x + 5, detail.rect.y + 5, display).action, 'mission-detail');
    const back = plan.back;
    assert.equal(ctl.tap(back.rect.x + 2, back.rect.y + 2, display).action, 'back');
    assert.equal(ctl.tap(0, 0, display).action, 'none', 'empty space hits nothing');
    // deactivated past-total cells are NOT hittable (tab1: cells 6..11)
    ctl.tapTab(10);
    const p1 = ctl.plan(display);
    assert.equal(hitRoP4Mission(p1, p1.cells[9].rect.x + 1, p1.cells[9].rect.y + 1), null,
      'comp 25 deactivated on a 6-id tab — no tap (@0x51754)');
    assert.deepEqual(hitRoP4Mission(p1, p1.cells[1].rect.x + 1, p1.cells[1].rect.y + 1).id, 1);
  }
});

/* ---------------- 8. cells, detail toggle, CollectDetail STATE ---------------- */

test('cell select/unselect + detail toggle flip + already-open arms carry the CollectDetail (2,6) STATE', () => {
  const switched = [];
  const ctl = controllerOf({ sfx: () => {}, changeFrame: (v, s) => switched.push([v, s]) });
  const sel = ctl.tapCell(1);
  assert.equal(sel.action, 'mission-cell');
  assert.equal(sel.id, 1);
  assert.equal(sel.achieved, true);
  assert.match(sel.via, /CM_SetMissionInfo @0x514a8/);
  const un = ctl.tapCell(1);
  assert.equal(un.action, 'mission-cell-unselect', 'second tap deselects (@0x5224c-@0x522d0 -> action 4)');
  const d1 = ctl.tapDetail();
  assert.equal(d1.action, 'mission-detail');
  assert.equal(d1.detail, true, 'flip [frame,#0x98] (mission-frame.md §1/§3)');
  assert.equal(d1.sfx, 1622, '@0x51fb8 add r1,#6 (0x656)');
  assert.equal(d1.collectDetail, undefined, 'first flip only arms the popup');
  ctl.tapCell(1); // reselect with detail up
  const d2 = ctl.tapDetail();
  assert.equal(d2.detail, false);
  assert.deepEqual(d2.collectDetail.changeFrame, [2, 6], 'already-open path @0x523f8 ChangeFrame(2,6)');
  assert.match(d2.collectDetail.returnMarker, /@0x52410/);
  assert.deepEqual(switched.at(-1), [2, 6]);
  assert.equal(ctl.snapshot().selected, 1, 'the CollectDetail arm keeps the selection (@0x523f8 touches only the flag path)');
  assert.equal(ctl.tapCell(1).action, 'mission-cell-unselect');
  const sel2 = ctl.tapCell(1);
  assert.equal(sel2.action, 'mission-cell');
  ctl.tapDetail(); // detail up again
  const cd = ctl.tapCell(1);
  assert.equal(cd.action, 'collect-detail', 'selected cell + detail -> CollectDetail @0x5239c');
  assert.deepEqual(cd.changeFrame, [2, 6]);
  assert.match(cd.paintFailClosed.paint, /PD_SetInfo @0x5397c/);
  assert.match(cd.paintFailClosed.paint, /hub-faithful\.md/);
  assert.deepEqual(switched.at(-1), [2, 6]);
  // deactivated past-total cells take no tap at all
  ctl.tapTab(10); // tab1: 6 ids
  const off = ctl.tapCell(6);
  assert.equal(off.action, 'none');
  assert.match(off.note, /deactivated past-total/);
});

/* ---------------- 9. pixels: only the bar paints, blank canvas 0 ---------------- */

test('empty bank: budget 0 paints NOTHING (canvas scores 0); full-page paint adds only bar columns', () => {
  const plan = planOf({ bank: [0, 0, 0], tab: 0 });
  assert.equal(plan.attained, 0);
  assert.equal(plan.achievement.budget, 0);
  const ctx = fakeCtx(400, 240);
  const receipt = paintRoP4MissionPage(ctx, plan, null); // no strips needed at budget 0
  assert.equal(receipt.paintedPixels, 0);
  assert.equal(countRop4PaintedPixels(ctx.data, 400 * 240), 0, 'blank canvas scores 0');
  const full = fakeCtx(400, 240);
  const seven = planOf({ tab: 0 });
  const r2 = paintRoP4MissionPage(full, seven, { records: RECORDS });
  assert.equal(seven.achievement.budget, 62, '7/24 -> pct 29 -> floor(29*216/100) = 62');
  assert.equal(r2.paintedPixels, 62 * 12);
  assert.equal(countRop4PaintedPixels(full.data, 400 * 240), 62 * 12,
    'only the bar columns land — 12-cell page, tabs, nav, chrome add zero pixels');
});

/* ---------------- 10. fails closed BY NAME (art + strings) ---------------- */

test('unstaged art and undecoded strings fail closed by NAME (cell frames still painted in the plan)', () => {
  const plan = planOf({ tab: 3, detail: true, selected: 0 });
  const names = JSON.stringify({
    comps: plan.comps.map((c) => c.artFailClosed),
    cells: plan.cells.map((c) => c.artFailClosed),
    tabs: plan.tabs.map((t) => [t.artFailClosed, t.titleFailClosed]),
    nav: plan.nav.map((n) => n.artFailClosed),
    back: plan.back.artFailClosed,
    pages: [plan.pageComps.next.artFailClosed, plan.pageComps.prev.artFailClosed],
    detail: plan.detailToggle.artFailClosed,
    chrome: plan.chromeFailClosed.map((c) => `${c.label}:${c.art}`),
    text: plan.textFailClosed,
  });
  for (const label of ['04_c_miss01', '04_c_miss12', '04_c_tep_all', '04_c_tep_m01', '04_c_tep_m02', '04_c_tep_m03',
    '04_c_m_pro', '04_c_m_key', '04_c_m_end', '04_c_m_miss', '00_c_close', '04_c_box_nex', '04_c_box_pre',
    '04_c_boxmore', '04_c_misbg', '04_c_chain', '04_c_scrollbar', '04_c_box', '01_m_bg', '03_i_btn_back',
    '03_i_btn_next', '03_i_btn_pre', 'tag_GbmData_for_UI']) {
    assert.ok(names.includes(label), `${label} named in the fail-closed set`);
  }
  assert.equal(plan.comps.find((c) => c.comp === 31).art, 171, 'tab-3 art id carried (UI-auto unstaged)');
  assert.match(plan.comps.find((c) => c.comp === 31).artFailClosed, /04_c_tep_m03/);
  // the string bank: ids decoded, strings UNDECODED -> named, never invented
  assert.match(plan.tabTitleText.failClosed, /tab title text 206 .*@0x77748 UNDECODED/, 'tab3 title text 206 fails closed by name');
  assert.match(plan.tabTitleText.paintedBy, /host text pass/);
  const category = plan.detailPopup.slots.find((s) => s.slot === 'category');
  assert.equal(category.text, null);
  assert.equal(category.textId, 206, '0xcc + group(id 16 == 2) @0x515ac');
  assert.match(category.failClosed, /category label text.*UNDECODED/);
  // catalog text is data, not invented: the selected row's title/dsc ride through
  assert.equal(plan.list[0], 16, 'tab3 (group 2) list starts at catalog id 16');
  assert.equal(plan.detailPopup.selected.id, 16);
  assert.equal(plan.detailPopup.slots.find((s) => s.slot === 'title').text, CONTENT.missions.find((m) => m.id === 16).title);
  assert.equal(plan.detailPopup.slots.find((s) => s.slot === 'dsc').text, CONTENT.missions.find((m) => m.id === 16).dsc);
  // cell frames (rects) are painted in the PLAN even while the art fails closed
  for (const c of plan.cells) assert.ok(c.rect.w > 0 && c.rect.h > 0, `${c.label} rect carried`);
});

/* ---------------- 11. geometry provenance: re-walk the staged blob ---------------- */

test('scene-9 blob cells re-walked from record df1882_0 match the table the paint embeds (32 comps, exact EOF)', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = new Map(MISSION_SCENE9_BLOBS.comps.map((c) => [c.comp, c]));
  assert.equal(want.size, 32);
  const seen = new Map();
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1;
    const sceneName = blob.toString('latin1', p, p + sl); p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    const hit = sceneName.includes('9_COLLEC_MISS');
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1;
      const frames = [];
      for (let f = 0; f < nf; f += 1) {
        frames.push({ dx: blob.readInt16LE(p + f * 8), dy: blob.readInt16LE(p + 2 + f * 8), w: blob.readInt16LE(p + 4 + f * 8), h: blob.readInt16LE(p + 6 + f * 8) });
      }
      p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (hit) seen.set(c, { at, label, x, y, wp, hp, art, frames });
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk (19718/19718)');
  assert.equal(seen.size, 32, 'all 32 scene-9 comps found');
  for (const [comp, cell] of want) {
    const got = seen.get(comp);
    assert.equal(got.at, cell.at, `comp ${comp} blob offset (7496..8424)`);
    assert.equal(got.label, cell.label);
    assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
      { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
      `comp ${comp} cell values`);
    if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `comp ${comp} state cell`);
    else assert.equal(got.frames.length, 0, `comp ${comp} frameless`);
  }
});

/* ---------------- 12. plan shape: per-comp native index + art + live pos ---------------- */

test('plan carries native comp indices 0..31, art records, live positions, and the reader fields', () => {
  const plan = planOf({ tab: 0, page: 2 });
  assert.deepEqual([...new Set(plan.comps.map((c) => c.comp))], [...Array(32).keys()], 'every native comp index');
  assert.equal(plan.cls, 'Mission');
  assert.equal(plan.uiScene, '9_COLLEC_MISS');
  assert.deepEqual(plan.primary, [2, 9]);
  assert.equal(plan.frame, 9, 'native frame sub 9 carried (gallery spread shape)');
  assert.equal(plan.verb, 5, 'sibling verb 5');
  assert.equal(plan.cellsPerPage, 12, 'mov fp,#0xc @0x517dc');
  assert.equal(plan.page, 2);
  assert.equal(planOf({ tab: 0, page: 99 }).page, 2, 'page clamps into pageCount (@0xab700 guard)');
  assert.throws(() => planOf({ page: 0 }), /@0xab750 clamp/);
  assert.equal(plan.cells[0].listIndex, 12, 'page 2 starts at list index (page-1)*12 @0x51844');
  assert.equal(plan.cells[0].comp, 16, 'mov r5,#0x10 @0x517f8');
  assert.equal(plan.cells[11].rect.y, 34 + 120, 'row 2 y = 34 + trunc(50*240/100)');
  assert.equal(plan.tabs.filter((t) => t.active).length, 1, 'one active tab (tab reset @0x51d50-@0x51d90)');
  assert.equal(plan.nav.length, 4, 'comps 4/5/6/7 with the self no-op');
  assert.deepEqual(plan.bankBytes, syntheticBank(), 'the bank is echoed for the audit, never mutated by the build');
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.cells[0]), 'plans are frozen values');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-named-chrome-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-named-chrome-faithful", async () => {
      const RoP4GameSession = __imp_0_RoP4GameSession;
/** GAME-PACK 4 (RoP4) named-only chrome faithful test:
 *  Keyword frame (12 pages), inventory frame chrome, item popup chrome,
 *  minimap frame, and seam key symmetry.
 *
 *  Proves against libroomofprey4.arm32 guest words with PC+8 applied to
 *  every jump table, cross-checked with:
 *  - src/render/rop4/notebook.js (keyword frame)
 *  - the inventory frame is the native Inventory frame (src/ui/rop4/frames/inventory.js, tests/rop4-parity-inventory.test.js)
 *  - src/render/rop4/itempopup.js (item popup)
 *  - src/render/rop4/ (minimap absence)
 *  - src/game/rop4/save4.js vs src/game/rop4/vm-rop4.js (seam key symmetry)
 *
 *  Pins defect-green documentation for open gaps with explicit "fix means" lines.
 *  Hard rule: no image is ever opened or viewed.
 */



const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const WORDS_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop4-named-chrome-faithful', 'words.json');

const bin = fs.readFileSync(BIN4);
const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

const wordsFixture = JSON.parse(fs.readFileSync(WORDS_PATH, 'utf8'));

/* =========================================================================
 * 1. KEYWORD FRAME CHROME
 * ========================================================================= */

test('rop4 keyword chrome: tab dispatch PC+8 jump table at 0xa59dc', () => {
  // Keyword::KW_TabInit @0xa59c0
  // sub r3, r1, #9 @0xa59c8 (= 0xe2413009)
  // cmp r3, #3 @0xa59d8 (= 0xe3530003)
  // addls pc, pc, r3, lsl #2 @0xa59dc (= 0x908ff103) -> table base 0xa59e4 = PC+8
  // fall-through @0xa59e0 is DEFAULT -> 0xa5a08
  assert.equal(guestW32(0x000a59d8), 0xe3530003, 'KW_TabInit cmp r3, #3');
  assert.equal(guestW32(0x000a59dc), 0x908ff103, 'KW_TabInit addls pc, pc, r3, lsl #2');
  assert.equal(guestBranchTarget(0x000a59e0), 0x000a5a08, 'default fall-through @0xa59e0 -> 0xa5a08');
  assert.equal(guestBranchTarget(0x000a59e4), 0x000a5b04, 'tab 9 slot @0xa59e4 -> 0xa5b04');
  assert.equal(guestBranchTarget(0x000a59e8), 0x000a5aec, 'tab 10 slot @0xa59e8 -> 0xa5aec');
  assert.equal(guestBranchTarget(0x000a59ec), 0x000a5ad4, 'tab 11 slot @0xa59ec -> 0xa5ad4');
  assert.equal(guestBranchTarget(0x000a59f0), 0x000a59f4, 'tab 12 slot @0xa59f0 -> 0xa59f4');
});

test('rop4 keyword chrome: page navigation arrows (comps 13/14) and more (comp 16)', () => {
  // KW_PageSet @0xa53a0:
  // comp 13 (04_c_box_nex, art 46) activated when curPage < maxPage (@0xa5484)
  // comp 14 (04_c_box_pre, art 47) activated when curPage > 1 (@0xa54a8)
  assert.equal(guestW32(0x000a5484), 0xe3a02001, 'comp 13 activate: mov r2, #1 @0xa5484');
  assert.equal(guestW32(0x000a54a8), 0xe3a02001, 'comp 14 activate: mov r2, #1 @0xa54a8');
});

test('rop4 keyword chrome: detail panel font colors and live-halves offsets', () => {
  // KW_DrawSelectKeyInfo @0xa6a20:
  // Text color 0x00645a4e @0xa6c50, outline color 0x00222222 @0xa6c54
  // Live halves read from graphics [r5+0x20] (W) and [r5+0x24] (H), asr #1
  // Number text: W/2 - 86 (0x56) @0xa6a74, H/2 + 91 (0x5b) @0xa6a78
  // Name text: W/2 - 69 (0x45) @0xa6a9c, H/2 + 90 (0x5a) @0xa6a94
  // Page/total text: W/2 + 114 (0x72) @0xa6ae0, H/2 + 90 (0x5a) @0xa6ae4, anchor 2 (right)
  assert.equal(guestW32(0x000a6c50), 0x00645a4e, 'keyword text color 0x00645a4e');
  assert.equal(guestW32(0x000a6c54), 0x00222222, 'keyword outline color 0x00222222');
  assert.equal(guestW32(0x000a6a74), 0xe2411056, 'number X: sub r1, r1, #0x56 (W/2 - 86)');
  assert.equal(guestW32(0x000a6a78), 0xe282205b, 'number Y: add r2, r2, #0x5b (H/2 + 91)');
  assert.equal(guestW32(0x000a6a9c), 0xe2411045, 'name X: sub r1, r1, #0x45 (W/2 - 69)');
  assert.equal(guestW32(0x000a6a94), 0xe282205a, 'name Y: add r2, r2, #0x5a (H/2 + 90)');
  assert.equal(guestW32(0x000a6ae0), 0xe2866072, 'page X: add r6, r6, #0x72 (W/2 + 114)');
  assert.equal(guestW32(0x000a6ae4), 0xe285505a, 'page Y: add r5, r5, #0x5a (H/2 + 90)');
  assert.equal(guestW32(0x000a6aec), 0xe3a0c002, 'page anchor: mov r12, #2 (right aligned)');
});

test('rop4 keyword chrome DEFECT: notebook.js models only pageControl and close', () => {
  // Port notebook.js buildKeywordFrame models only comp 16 and comp 29 in chrome.
  // It omits comps 13/14 (arrows), tabs 9..12, and the detail panel chrome.
  // fix means: notebook.js adds navigation arrows (comps 13/14) and tab buttons (comps 9..12) to chrome.
  const kf = buildKeywordFrame({
    fieldOf: () => 1,
    keywords: new Array(200).fill(null).map((_, id) => ({ id, subject: `K${id}`, dsc: `D${id}` })),
  });
  assert.deepEqual(Object.keys(kf.chrome).sort(), ['close', 'pageControl']);
  assert.equal(kf.chrome.pageControl.comp, 0x10);
  assert.equal(kf.chrome.close.comp, 0x1d);
  assert.equal(kf.chrome.arrows, undefined, 'defect: arrows omitted from port chrome');
  assert.equal(kf.chrome.tabs, undefined, 'defect: tabs omitted from port chrome');
});

/* =========================================================================
 * 2. INVENTORY FRAME CHROME
 * ========================================================================= */

test('rop4 inventory chrome: onReleasedComponent PC+8 jump table at 0xa3284', () => {
  // Inventory::onReleasedComponent @0xa31e4
  // sub r7, r7, #1 @0xa327c (= 0xe2477001)
  // cmp r7, #0x1a @0xa3280 (= 0xe357001a)
  // addls pc, pc, r7, lsl #2 @0xa3284 (= 0x908ff107) -> table base 0xa328c = PC+8
  // fall-through @0xa3288 is DEFAULT -> 0xa3220
  assert.equal(guestW32(0x000a327c), 0xe2477001, 'onReleasedComponent sub r7, r7, #1');
  assert.equal(guestW32(0x000a3280), 0xe357001a, 'onReleasedComponent cmp r7, #0x1a');
  assert.equal(guestW32(0x000a3284), 0x908ff107, 'onReleasedComponent addls pc, pc, r7, lsl #2');
  assert.equal(guestBranchTarget(0x000a3288), 0x000a3220, 'default fall-through @0xa3288 -> 0xa3220');
  // Comp 1 (3btn): slot @0xa328c -> 0xa3364
  assert.equal(guestBranchTarget(0x000a328c), 0x000a3364, 'comp 1 (3btn) slot @0xa328c -> 0xa3364');
  // Comp 2 (item cells): slot @0xa3290 -> 0xa3398
  assert.equal(guestBranchTarget(0x000a3290), 0x000a3398, 'comp 2 (cells) slot @0xa3290 -> 0xa3398');
  // Comp 14 (submenu close): slot @0xa32c0 -> 0xa3334 (calls SetCloseInvenMot @0xa1a4c)
  assert.equal(guestBranchTarget(0x000a32c0), 0x000a3334, 'comp 14 (close) slot @0xa32c0 -> 0xa3334');
  // Comp 26 (next): slot @0xa32f0 -> 0xa3354 (SelNextPrevButton 0)
  assert.equal(guestBranchTarget(0x000a32f0), 0x000a3354, 'comp 26 (next) slot @0xa32f0 -> 0xa3354');
  // Comp 27 (prev): slot @0xa32f4 -> 0xa3344 (SelNextPrevButton 1)
  assert.equal(guestBranchTarget(0x000a32f4), 0x000a3344, 'comp 27 (prev) slot @0xa32f4 -> 0xa3344');
});

test('rop4 inventory chrome: 3 verb buttons wired in SelectButton @0xa30f8', () => {
  // Button 0 (Disassemble): beq @0xa3144 -> BL SetDisassemble @0xa1178
  // Button 1 (Merge): beq @0xa3190 -> SetInvenState(7/2, 0, 0) @0xa26d4
  // Button 2 (Pass): beq @0xa317c -> SetInvenState(3, 0, 1) @0xa26d4
  // All sound 0x66a via SoundMgr::PlaySound @0xc9574
  assert.equal(guestBranchTarget(0x000a311c), 0x000a3144, 'btn 0 -> Disassemble arm @0xa3144');
  assert.equal(guestBranchTarget(0x000a310c), 0x000a3190, 'btn 1 -> Merge arm @0xa3190');
  assert.equal(guestBranchTarget(0x000a3114), 0x000a317c, 'btn 2 -> Pass arm @0xa317c');
});

test('rop4 popup chrome: kind dispatch PC+8 jump table at 0x95594', () => {
  // GameFrame::DrawCollectPopup @0x9544c
  // cmp r1, #3 @0x95590 (= 0xe3510003)
  // addls pc, pc, r1, lsl #2 @0x95594 (= 0x908ff101) -> table base 0x9559c = PC+8
  // fall-through @0x95598 is DEFAULT -> 0x95618
  assert.equal(guestW32(0x00095590), 0xe3510003, 'DrawCollectPopup cmp r1, #3');
  assert.equal(guestW32(0x00095594), 0x908ff101, 'DrawCollectPopup addls pc, pc, r1, lsl #2');
  assert.equal(guestBranchTarget(0x00095598), 0x00095618, 'default fall-through @0x95598 -> 0x95618');
  assert.equal(guestBranchTarget(0x0009559c), 0x000958f0, 'kind 0 (item) slot @0x9559c -> 0x958f0');
  assert.equal(guestBranchTarget(0x000955a0), 0x00095968, 'kind 1 (keyword) slot @0x955a0 -> 0x95968');
  assert.equal(guestBranchTarget(0x000955a4), 0x00095a3c, 'kind 2 (profile) slot @0x955a4 -> 0x95a3c');
  assert.equal(guestBranchTarget(0x000955a8), 0x000955ac, 'kind 3 (device) slot @0x955a8 -> 0x955ac');
  // Device box @0x95b14
  assert.equal(guestW32(0x00095b18), 0xe3a01004, 'device box loads image 4 @0x95b18');
});

test('rop4 popup chrome: icon position at (20, 55) and text at (90, 40/58)', () => {
  // Icon offset: +0x14 (20) @0x955fc, +0x37 (55) @0x955f8
  // Text 1: +0x5a (90) @0x956c4, +0x28 (40) @0x956c0
  // Text 2: +0x5a (90) @0x95774, +0x3a (58) @0x95760
  assert.equal(guestW32(0x000955fc), 0xe2811014, 'icon X: add r1, r1, #0x14 (20)');
  assert.equal(guestW32(0x000955f8), 0xe2833037, 'icon Y: add r3, r3, #0x37 (55)');
  assert.equal(guestW32(0x000956c4), 0xe281105a, 'text 1 X: add r1, r1, #0x5a (90)');
  assert.equal(guestW32(0x000956c0), 0xe2822028, 'text 1 Y: add r2, r2, #0x28 (40)');
  assert.equal(guestW32(0x00095774), 0xe285505a, 'text 2 X: add r5, r5, #0x5a (90)');
  assert.equal(guestW32(0x00095760), 0xe282203a, 'text 2 Y: add r2, r2, #0x3a (58)');
});

test('rop4 popup chrome DEFECT: itempopup.js uses invented host chrome bar', () => {
  // Port itempopup.js uses invented stroke-only host chrome rectangle (60, 196, 280, 24).
  // fix means: itempopup.js models native popup box art per kind k0..k3 @0x9559c and text at (90, 40/58).
  const laid = layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 1 });
  assert.deepEqual({ ...laid.dismiss.rect }, { ...ROP4_ITEMPOPUP_CHROME });
  assert.deepEqual({ ...ROP4_ITEMPOPUP_CHROME }, { x: 60, y: 196, w: 280, h: 24 });
  const desc = describeRoP4ItemPopupDraw(laid);
  assert.match(desc.geometry, /UNKNOWN/);
});

/* =========================================================================
 * 4. MINIMAP FRAME CHROME
 * ========================================================================= */

test('rop4 minimap chrome: PreRender background 0xff6e685c and PostRender layout', () => {
  // MiniMap::PreRender @0xb4640:
  // draws full-screen rect with color 0xff6e685c @0xb473c
  assert.equal(guestW32(0x000b473c), 0xff6e685c, 'minimap background color 0xff6e685c');
  // MiniMap::PostRender @0xb4368:
  // checks comp 8 action == 1 @0xb4374
  assert.equal(guestW32(0x000b4374), 0xe3a01008, 'comp 8 action check @0xb4374');
  // Font colors: 0x00222222 @0xb4634, 0x00cbc4ba @0xb4638
  assert.equal(guestW32(0x000b4634), 0x00222222, 'minimap font color 0x00222222');
  assert.equal(guestW32(0x000b4638), 0x00cbc4ba, 'minimap font outcolor 0x00cbc4ba');
  // Map title text: W/2 - 98 (0x62) @0xb4480, H/2 + 72 (0x48) @0xb44a0 -> (102, 192) at 400x240
  assert.equal(guestW32(0x000b4480), 0xe2433062, 'title X: sub r3, r3, #0x62 (W/2 - 98)');
  assert.equal(guestW32(0x000b44a0), 0xe28bb048, 'title Y: add r11, r11, #0x48 (H/2 + 72)');
  // Map desc text: W/2 - 98 (0x62) @0xb4518, H/2 + 89 (0x59) @0xb451c -> (102, 209) at 400x240
  assert.equal(guestW32(0x000b4518), 0xe24bb062, 'desc X: sub r11, r11, #0x62 (W/2 - 98)');
  assert.equal(guestW32(0x000b451c), 0xe2899059, 'desc Y: add r9, r9, #0x59 (H/2 + 89)');
  // Current room marker: frame 4 @0xb45f0, offset W/2 - 59 (0x3b), H/2 - 63 (0x3f) -> (141, 57)
  assert.equal(guestW32(0x000b45f0), 0xe3a04004, 'marker frame 4: mov r4, #4 @0xb45f0');
  assert.equal(guestW32(0x000b4608), 0xe242203b, 'marker X: sub r2, r2, #0x3b (W/2 - 59)');
  assert.equal(guestW32(0x000b460c), 0xe243303f, 'marker Y: sub r3, r3, #0x3f (H/2 - 63)');
});

// Pin MOVED FORWARD by the minimap build job (2,15): the pack-4 minimap
// renderer is now BUILT at src/render/rop4/minimap.js (400x240: clear
// 0xff000000, 0xff6e685c fill, map picture df2188_0..df2194_0 by Table 9,
// marker df2195_0 frame 4, three real-string text lines), proven by
// tests/rop4-minimap-wired.test.js. Move BACK means: deleting
// src/render/rop4/minimap.js re-creates the renderer-ABSENT state this test
// pinned at decode time; the app.js mount stays a reported DIFF.
test('rop4 minimap chrome MOVED (was DEFECT): pack 4 minimap renderer built in src/render/rop4/', () => {
  const files = fs.readdirSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render'));
  const minimapFiles = files.filter((f) => f.includes('minimap'));
  assert.deepEqual(minimapFiles, ['minimap.js'], 'minimap renderer built at src/render/rop4/minimap.js');
});

/* =========================================================================
 * 5. SEAM KEY SYMMETRY
 * ========================================================================= */

function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

test('rop4 seam key symmetry: save4.js and vm-rop4.js agree on all 28 saved lanes', () => {
  // ROP4_SAVED_LANES (save4.js) holds exactly the 25 persistent run lanes.
  // exportRoP4Checkpoint emits exactly those 25 lanes (+ version and kind
  // metadata). importRoP4Checkpoint validates and restores every one of them.
  // 20 pre-H1 + the four native-persisted lanes H1 closed (itemSlots,
  // heroChar, passCharBytes4, insTimerB4 — see .analysis/rop4/audit/H1-vm.md)
  // + the [p4-H10] kgame4 record (V2-D1, FS_SaveSGameData @0x8ef00).
  const session = new RoP4GameSession({
    maps: [synthMap(1)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(1);
  const cp = session.exportRoP4Checkpoint();
  const cpKeys = Object.keys(cp).filter((k) => k !== 'version' && k !== 'kind');
  assert.deepEqual([...ROP4_SAVED_LANES].sort(), [...cpKeys].sort(), 'save4 and vm-rop4 keys MATCH');
  // [rop4-parity-saves] +timeSwitches4 / +timelineSel4 (the FS_LoadDGameData survival map, tests/rop4-parity-saves-lanes.test.js)
  // [rop4-parity-ui] +eventCostume4: FS_SaveDGameData @0x8eb30 writes gd+8..0x2b at record +0x1559 and FS_LoadDGameData @0x8d90c
  // restores it (Unicorn: tests/rop4-parity-notebook-costume-save.test.js) - the 28th native-persisted lane.
  assert.equal(ROP4_SAVED_LANES.length, 28, 'exactly 28 persistent lanes');
  // Ensure excluded lanes are not present
  for (const excluded of ROP4_EXCLUDED_LANES) {
    assert.ok(!Object.hasOwn(cp, excluded), `${excluded} must be excluded from checkpoint`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-op44-op21.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-op44-op21", async () => {
      const RoP4GameSession = __imp_0_RoP4GameSession;
/** RoP4 op44 (ins-timer program) + op21 (double sprite load) — native reversal.
 *
 * - Jump-table check (by hand from the guest, `EventMgr::onFunction @0x8add8`:
 *   `cmp r6,#0x78 @0x8ae08` + `addls pc,pc,r6,lsl #2 @0x8ae0c`, live base
 *   PC+8 = 0x8ae14, out-of-range DEFAULT in the addls+4 slot @0x8ae10 ->
 *   0x8b000): slot op44 @0x8aec4 holds 0xea0001b2 -> 0x8b594; slot op21
 *   @0x8ae68 holds 0xea0000bb -> 0x8b15c; op0 @0x8ae14 -> 0x8b5d8 and
 *   op120 @0x8aff4 -> 0x8b770 bracket the table. Widths are read from
 *   opcode.js, not re-derived (op44 = 3 via SetParam1 0x2c arm @0x8872c;
 *   op21 = 8 via SetEffectImage slot 3 @0x87a84).
 * - op44 = `EventMgr::SetParam1 @0x88708` 0x2c arm @0x88768 (case @0x8b594):
 *   value = s16 LE token0..1, show = (u8(token2) == 1). value <= 0 tails the
 *   ins-timer stop `@0x92044` (durSs := -1, expiryEvt := 0xff); value > 0
 *   runs `@0x92964` (accMs := value*1000, runFlag := 1, durSs := -1,
 *   expiryEvt := 0, show byte stored). Case epilogue `mov r5,#1 @0x8b5a4`
 *   CONTINUE — no park on any of the four contracts. Read back by cond 12
 *   (timerRemain @0x8bde0, acc-hi): STATE in insTimer4. Corpus 93 sites.
 * - op21 = SetEffectImage @0x87a0c slot 3 @0x87a84 (case @0x8b15c): two
 *   `LoadEvtSpr @0x81100` calls + `[ev+#0x788] := 1`, return 1 -> DEFAULT
 *   @0x8b000 skip-flag yield. No StopSkip on the path; no park; no
 *   resemblance to RoP2's op21 park-and-dispatch (same number, unrelated
 *   opcode). The +0x788 write is op20's pinned sweep (sole VM-executed
 *   reader in the zero-caller @0x86760): EFFECT. Corpus 18 sites.
 */


/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex, condHex = '00') {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 op44/op21: widths read from opcode.js, cases from the jump table', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[44], 3); // SetParam1 0x2c arm mov r1,#3 @0x8872c
  assert.equal(FUNCTION_WIDTHS_ROP4[21], 8); // SetEffectImage slot 3 mov r1,#8 @0x87a84
  assert.equal(ROP4_FUNCTION_ROUTES[44].addr, 0x8b594);
  assert.equal(ROP4_FUNCTION_ROUTES[21].addr, 0x8b15c);
  assert.equal(ROP4_FUNCTION_ROUTES[44].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[21].route, 'run');
  // Table geometry: 0x8ae14 + op*4 lands on the asserted case.
  assert.equal(0x8ae14 + 44 * 4, 0x8aec4);
  assert.equal(0x8ae14 + 21 * 4, 0x8ae68);
});

test('rop4 op44: value > 0 programs the ins-timer bank and continues', () => {
  // Wall sites: scene 103 F0 `44(30,0,1)`, scene 33 F0 `44(60,0,1)`.
  for (const [hex, value, show] of [['2c1e0001', 30, true], ['2c3c0001', 60, true], ['2cb40000', 180, false]]) {
    const session = freshSession([synthMap(920, hex)]);
    assert.equal(session.loadMap(920).wait, null); // mov r5,#1 CONTINUE
    const t = session.game.insTimer4;
    assert.equal(t.accMs, value * 1000);
    assert.equal(t.runFlag, 1);
    assert.equal(t.durSs, -1); // @0x92044 init inside @0x92964; op46 re-programs
    // [rop4-parity-saves] TimerOff @0x92044 stores evt := 0xff (`mvn r2,#0; strb @0x9206c`) and
    // TimerOn @0x92964 never rewrites it: Unicorn vector 'arm-paused-then-run' records evt 255.
    assert.equal(t.expiryEvt, 0xff);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'timerProgram'),
      {
        type: 'timerProgram', mapId: 920, opcode: 44, operands: [value & 0xff, (value >> 8) & 0xff, show ? 1 : 0],
        value, show, accMs: value * 1000, via: 'op44program',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op44: value 0 takes the live stop arm and continues', () => {
  // 47 corpus sites run `44(0,0,*)` — the ble @0x8888c arm is live.
  const session = freshSession([synthMap(921, '2c000000')]);
  session.game.insTimer4.accMs = 60000;
  session.game.insTimer4.runFlag = 1;
  assert.equal(session.loadMap(921).wait, null);
  const t = session.game.insTimer4;
  assert.equal(t.durSs, -1); // @0x92044 stop pattern
  assert.equal(t.expiryEvt, 0xff);
  // [rop4-parity-saves] the stop arm is `b TimerOff @0x888a0`; TimerOff runs TimerInit @0x9147c
  // (`strd 0,0,[gd+0x18a0]` @0x91498) so the limit is ZEROED (the old pin "leaves acc alone" was non-native).
  assert.equal(t.accMs, 0);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'timerStop'),
    {
      type: 'timerStop', mapId: 921, opcode: 44, operands: [0, 0, 0],
      value: 0, via: 'op44stop',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 op21: double sprite load records the effect and yields one frame', () => {
  // System 456 F0 wall site `21(31,0,0,8,30,0,1,8)`.
  const session = freshSession([synthMap(922, '151f0000081e000108')]);
  assert.equal(session.loadMap(922).wait, 'yield'); // DEFAULT @0x8b000, not skipping
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectImage'),
    {
      type: 'effectImage', mapId: 922, opcode: 21,
      operands: [31, 0, 0, 8, 30, 0, 1, 8],
      slot: 31, a: 0, b: 0, slot2: 30, a2: 0, b2: 1,
      via: 'SetEffectImage21',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 op21: skipping collapses the DEFAULT to continue (no StopSkip on path)', () => {
  const map = synthMap(923, '11'); // F0: inert op17, drains idle on entry
  map.functions.chunks.push({ id: 1, hex: '151f0000081e000108' }); // F1: op21
  const session = freshSession([map]);
  assert.equal(session.loadMap(923).wait, null);
  session.setSkipEvent(true);
  session.funcQueue.push({ id: 1, pc: 0, instructions: session.decodeFunction(map, 1) });
  assert.equal(session.tick().wait, null); // DEFAULT @0x8b000 yields the skip flag
  assert.ok(session.effects.some((e) => e.type === 'effectImage' && e.opcode === 21));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-options-screen-built.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-options-screen-built", async () => {
/** RoP4 options screen BUILT — the (2,27) `15_OPTION` paint + tap proofs.
 *
 *  Proves the screen the options job built over the byte adapter:
 *  - PAINT at two display sizes: every toggle-row position is DERIVED from the
 *    blob scene-15 cells (record df1882_0) at the LIVE halves, and the popup
 *    anchor is the live formula (W/2-101, H/2+52) => (99,172) at 400x240 and
 *    (299,292) at 800x480. A baked device value cannot satisfy BOTH sizes.
 *  - TAPS: each toggle runs the native wrap gates — {0..4} (level/slider,
 *    @0xbf0b4/@0xbf400-@0xbf408) and invert-over-{0,1} (@0xbf3d8/@0xbf45c) —
 *    per tests/fixtures/rop4-options-gauges-hud-faithful/words.json, and
 *    every row routes to its FS_Option_Setting @0x8cc94 selector arm.
 *  - The LEVEL row (selector 0) changes the byte and NOTHING else: the arm is
 *    the proven table DEFAULT (dead natively — no audio reader exists for
 *    FS+0x12); the port fires no preview, no volume, no vibrate for it.
 *  - A blank canvas scores 0 (paint with no rasters / all checks off).
 *  - Fail-closed by NAME: the LCD row (SelectPop confirm @0xbf4b4, arm words
 *    unpinned) and the slider page's zero-area touch rects.
 *  - The mount: title row 2 lands 'screen' (the named placeholder is gone),
 *    app.js routes rec.frame===27 to showOptionsScreen, persistence rides the
 *    boot.js byte adapter / profile lane, and the in-game menu's options entry
 *    stays the named titleflow/controls lines with no app mount.
 *
 *  No image is opened (hard rule); no device-derived value is baked.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const DEFAULTS = [...ROP4_OPTION_DEFAULTS];

/* ---------------- 1. paint at two display sizes (live halves) ---------------- */

test('paint plan derives every row position from the blob cells at the LIVE halves (never a baked pair)', () => {
  const a = buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: DEFAULTS });
  const b = buildRoP4OptionsPlan({ displayW: 800, displayH: 480, bytes: DEFAULTS });
  assert.equal(a.format, 'roomofprey4-options-plan-v1');
  assert.equal(a.frame.uiScene, '15_OPTION', 'the screen names its uiScene in the render layer');
  assert.equal(a.frame.compTotal, 30, '30 components in the frame UI list');
  for (const comp of a.components) {
    const other = b.components.find((c) => c.key === comp.key);
    assert.equal(other.base.x - comp.base.x, 200, `${comp.label}: x shifts with trunc(50*W/100) — 400->200 vs 800->400 (baking breaks here)`);
    assert.equal(other.base.y - comp.base.y, 120, `${comp.label}: y shifts with trunc(50*H/100)`);
  }
  const byKey = Object.fromEntries(a.components.map((c) => [c.key, c]));
  // spot values re-derived from the blob cells (record df1882_0 scene 15):
  assert.deepEqual({ x: byKey.checkBgm.base.x, y: byKey.checkBgm.base.y }, { x: 267, y: 70 }, 'check01_sound_bg (67,-50)+pct at 400x240');
  assert.deepEqual({ x: byKey.checkBgm.cells[0].x, y: byKey.checkBgm.cells[0].y, w: byKey.checkBgm.cells[0].w }, { x: 265, y: 71, w: 18 }, 'state cell (-2,1,18,18) @0x355f');
  assert.deepEqual({ x: byKey.levelPoint.base.x, y: byKey.levelPoint.base.y }, { x: 149, y: 133 }, 'sound_point (-51,13)');
  assert.deepEqual({ x: byKey.sliderPoint.base.x, y: byKey.sliderPoint.base.y }, { x: 149, y: 86 }, 'speed_point (-51,-34)');
  assert.equal(byKey.soundRow.blob, 7, 'touch comp 8 is the UI-list row opt_01_sound (blob index 7)');
  assert.equal(byKey.soundRow.container, 'df1928_0', 'art 110 resolves through the UI-auto wire to the STAGED container (no staging needed)');
  assert.equal(byKey.levelPoint.container, 'df1928_0', 'art 111 (def 2056, table slot 42) lands on the same staged container');
  assert.equal(byKey.back.container, 'df1910_0', 'back art 50 -> df1910_0 (staged)');
  assert.equal(byKey.close.container, 'df1886_0', 'close art 2 -> df1886_0 (staged)');
  // the sound row's first four state cells are the tap zones (frames 0..3):
  assert.deepEqual(byKey.soundRow.cells.slice(0, 4).map((c) => [c.x, c.y, c.w, c.h, c.action]), [
    [103 + 159, 39 + 29, 24, 21, 'bgm'],
    [103 + 159, 39 + 52, 24, 21, 'sfx'],
    [103 + 6, 39 + 89, 57, 21, 'level-down'],
    [103 + 149, 39 + 88, 54, 22, 'level-up'],
  ], 'tap zones come from the blob state cells at the live base (103,39 = -97,-81 + pct)');
  assert.throws(() => buildRoP4OptionsPlan({ displayW: 0, displayH: 240, bytes: DEFAULTS }), /never bake a device value/);
  assert.throws(() => buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: [1, 2, 3] }), /11-byte option row/);
  const src = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'options.js'), 'utf8');
  assert.equal(/\b(400|240)\b/.test(src), false, 'no device size literal anywhere in the paint module');
});

test('popup/footer text anchor is the LIVE formula: (99,172) at 400x240, (299,292) at 800x480', () => {
  assert.deepEqual({ ...rop4OptionsPopupAnchor(400, 240), via: undefined }, { x: 99, y: 172, via: undefined });
  assert.deepEqual({ ...rop4OptionsPopupAnchor(800, 480), via: undefined }, { x: 299, y: 292, via: undefined });
  const a = buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: DEFAULTS });
  const b = buildRoP4OptionsPlan({ displayW: 800, displayH: 480, bytes: DEFAULTS });
  assert.deepEqual(a.popup.anchor, rop4OptionsPopupAnchor(400, 240), 'the plan carries the live anchor (graphics+0x20/+0x24 @0xbf8a0/@0xbf8bc)');
  assert.deepEqual(b.popup.anchor, rop4OptionsPopupAnchor(800, 480), 'the SAME module at a second size proves nothing is baked (move back = a literal (99,172) and the 800x480 assert dies)');
  assert.deepEqual(ROP4_OPTIONS_POPUP.textIds, [0x9f, 0xaa], 'sound-page footer ids (strh @0xbea00/@0xbea08 -> Option+0x8c/+0x8e)');
  assert.equal(rop4OptionsComponentPos(ROP4_OPTIONS_CELLS.soundRow, 400, 240).x, 103);
  assert.throws(() => rop4OptionsPopupAnchor(undefined, 240), /live display size/);
});

/* ---------------- 2. taps wrap the FS bytes per the words ---------------- */

test('toggles invert over {0,1} (rsbs/movlo @0xbf3d8, compare-swap @0xbf45c); selectors 1/2/3 name the preview-1682 / vibrate-500 arms', () => {
  assert.deepEqual(roP4OptionInvert(0), 1);
  assert.deepEqual(roP4OptionInvert(1), 0);
  assert.equal(roP4OptionInvert(7), 0, 'the native compare-swap sends ANY nonzero to 0');
  for (const [action, byte] of [['bgm', 1], ['sfx', 2], ['vibrate', 3], ['speed0', 4], ['speed1', 5], ['speed2', 6], ['toggle-flag', 10]]) {
    const off = [...DEFAULTS]; off[byte] = 0;
    const one = applyRoP4OptionAction(action, off);
    assert.equal(one.bytes[byte], 1, `${action}: 0 -> 1`);
    assert.equal(one.bytes.filter((v, i) => i !== byte).join(), off.filter((v, i) => i !== byte).join(), `${action}: only byte ${byte} moves`);
    const two = applyRoP4OptionAction(action, one.bytes);
    assert.equal(two.bytes[byte], 0, `${action}: 1 -> 0 (double flip identity)`);
  }
  // arms: BGM/SFX fire preview 1682 only on 0->1; vibrate 500 ms on 0->1.
  const offBgm = [...DEFAULTS]; offBgm[1] = 0;
  assert.deepEqual(applyRoP4OptionAction('bgm', offBgm).fired?.sfx, 1682, 'preview SFX 1682 (@0x8cd90: mov #0x690 @0x8cd94 + add #2 @0x8cd98) iff 0->1');
  assert.equal(applyRoP4OptionAction('bgm', DEFAULTS).fired, null, 'turning BGM OFF fires nothing');
  const offVib = [...DEFAULTS]; offVib[3] = 0;
  assert.deepEqual(applyRoP4OptionAction('vibrate', offVib).fired?.ms, 500, 'SoundMgr::Vibrate 500 ms (@0x8cd44 mov r1,#0x1f4, tail b @0x8cd58)');
  assert.equal(applyRoP4OptionAction('speed0', DEFAULTS).fired, null, 'selectors 4..6 hit the default-return arms = SILENT');
  // comp/frame form (onReleasedComponent @0xbee4c release pairs):
  assert.equal(roP4OptionsCompTap(8, 0, offBgm).action, 'bgm');
  assert.equal(roP4OptionsCompTap(8, 1, offBgm).action, 'sfx');
  assert.equal(roP4OptionsCompTap(11, 2, DEFAULTS).action, 'speed2');
  assert.equal(roP4OptionsCompTap(12, 0, offVib).action, 'vibrate');
  assert.equal(roP4OptionsCompTap(9, 9, DEFAULTS), null, 'an unknown (comp,frame) pair is null — never a guessed row');
});

test('{0..4} wraps ride level AND slider: up at 4 -> 0 (@0xbf0b4), down at 0 -> 4 (@0xbf400/@0xbf408); 5 is unreachable', () => {
  assert.deepEqual([roP4OptionWrapUp(0), roP4OptionWrapUp(3), roP4OptionWrapUp(4)], [1, 4, 0]);
  assert.deepEqual([roP4OptionWrapDown(0), roP4OptionWrapDown(1), roP4OptionWrapDown(4)], [4, 0, 3]);
  for (const [up, down, byte] of [['level-up', 'level-down', 0], ['slider-up', 'slider-down', 8]]) {
    let r = [...DEFAULTS]; // both live cells default to 2 (FS_OptSetFirstValue)
    const seq = [];
    for (let k = 0; k < 5; k += 1) { r = applyRoP4OptionAction(up, r).bytes; seq.push(r[byte]); }
    assert.deepEqual(seq, [3, 4, 0, 1, 2], `${up}: five taps cycle {0..4} with no sixth stop`);
    for (let k = 0; k < 5; k += 1) r = applyRoP4OptionAction(down, r).bytes;
    assert.equal(r[byte], DEFAULTS[byte], `${down}: five taps return to the start (wrap both ways)`);
  }
  // A FOREIGN stored 5 (possible only via a foreign profile envelope) follows
  // the native gate: cmp #0x3000000 @0xbf0b4 is gt at 5 -> 0 (the wrap never
  // walks through 5). What the port refuses is a WRITE of 5 (titleflow
  // setRoP4OptionByte range gate, pinned by rop4-options-gauges-hud-faithful).
  assert.equal(roP4OptionWrapUp(5), 0, 'up at a foreign 5 takes the native gt->0 arm (@0xbf0bc), never a sixth stop');
  assert.throws(() => setRoP4OptionByte([...DEFAULTS], 0, 5), /outside native range 0\.\.4/, 'no writer can store 5');
});

/* ---------------- 3. the level row (selector 0) is DEAD natively ---------------- */

test('selector 0: the level tap changes byte 0 and NOTHING else — arm = FS_Option_Setting table DEFAULT (silent)', () => {
  const res = applyRoP4OptionAction('level-up', DEFAULTS);
  assert.equal(res.value, 3);
  assert.equal(res.bytes[0], 3);
  assert.deepEqual(res.bytes.slice(1), DEFAULTS.slice(1), 'no other byte moves (no volume is written anywhere either — the adapter has none)');
  assert.equal(res.arm.kind, 'dead', 'the port keeps the proven dead arm: selector 0 misses the 8-case table (@0x8ccd8 -> @0x8cd0c return)');
  assert.equal(res.fired, null, 'nothing fires: SM_SetBgmVolume/SM_SetEffectVolume read FS+0x13/+0x14 only (sole-caller scan @0xc94f0/@0xc9478)');
  assert.match(res.arm.via, /@0x8cd0c/);
  assert.match(res.arm.note, /never heard/i, 'the arm note names the binary-wide reader proof (painted + persisted, never heard)');
  assert.equal(ROP4_OPTIONS_ARMS[0].live, null, 'selector 0 keeps the titleflow live:null spelling (pinned by rop4-options-gauges-hud-faithful)');
  assert.equal(ROP4_OPTIONS_ARMS[8].arm.kind, 'maxfps', 'selector 8 names SDKConfig::setMaxFPS @0x6215c (the only bool=1-boot-live selector) with the fps table unpinned -> value unapplied');
  assert.match(ROP4_OPTIONS_ARMS[8].arm.arm, /@0x6215c/);
});

/* ---------------- 4. blank canvas scores 0 ---------------- */

test('paint: a blank canvas scores 0 (no rasters supplied, checks off at byte 0), raster size is enforced', () => {
  const target = { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) };
  const plan = buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: DEFAULTS });
  const receipt = paintRoP4Options(plan, target, {});
  assert.equal(receipt.painted, 0, 'a blank canvas scores 0');
  assert.equal(receipt.drawn, 0);
  assert.ok(receipt.skipped.every((s) => typeof s.reason === 'string' && s.reason.length > 0), 'every skip names its reason (no silent absence)');
  assert.equal(target.data.some((v) => v !== 0), false, 'the canvas stays blank');
  const dark = buildRoP4OptionsPlan({ displayW: 400, displayH: 240, bytes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  assert.equal(paintRoP4Options(dark, { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) }, {}).painted, 0);
  const cell = plan.components.find((c) => c.key === 'checkBgm');
  const bad = { w: 3, h: 3, rgba: new Uint8ClampedArray(36) };
  assert.throws(() => paintRoP4Options(plan, target, { checkBgm: bad }), /blob cell says 18x18/, 'a wrong-size raster is a caller bug (blob dims win)');
  const ok = { w: cell.cells[0].w, h: cell.cells[0].h, rgba: new Uint8ClampedArray(18 * 18 * 4).fill(255) };
  const hit = paintRoP4Options(plan, { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) }, { checkBgm: ok });
  assert.equal(hit.painted, 18 * 18, 'a supplied raster blits its cell exactly (alpha 255; black stays OPAQUE — only the 0xF81F key skips)');
});

/* ---------------- 5. fail closed by name ---------------- */

test('LCD row + slider-page rects fail CLOSED by name (a labelled fallback is not a decode)', () => {
  assert.throws(() => applyRoP4OptionAction('lcd', DEFAULTS), /SelectPop confirm @0xbf4b4/, 'the LCD tap refuses: its arm words are not in the fixture');
  assert.match(ROP4_OPTIONS_FAIL_CLOSED.lcdRow, /@0xbf4b4/);
  assert.match(ROP4_OPTIONS_FAIL_CLOSED.sliderRects, /UNKNOWN-option-slider-rects/);
  assert.match(ROP4_OPTIONS_FAIL_CLOSED.childSelect, /UNKNOWN-ui-child-select/, 'which staged child a cell shows stays state-driven — the painter takes caller rasters, never invents a child');
  assert.equal(ROP4_OPTIONS_TAPS['lcd:0'].byte, 7);
});

/* ---------------- 6. back -> caller frame + commit ---------------- */

test('back commits OptionDataSave @0xbe70c and pops to the CALLER frame (close arm @0xbf070 ChangeFrame(3,2))', () => {
  const t = roP4OptionsBack(DEFAULTS, { caller: 'title-menu' });
  assert.match(t.commit.via, /@0xbe70c/);
  assert.deepEqual({ v: t.returnTo.verb, f: t.returnTo.frame, s: t.returnTo.sub }, { v: 3, f: 1, s: 0 }, 'title caller -> MenuFrame (1,0) via ReturnFrame @0x4a138');
  assert.equal(t.sfx, 0x656);
  const g = roP4OptionsBack(DEFAULTS, { caller: 'ingame-menu' });
  assert.equal(g.returnTo.screen, 'GameFrame', 'in-game caller pops back to GameFrame (the (2,27) push came from SelectSystemMenu @0x97204)');
  assert.deepEqual(g.bytes, DEFAULTS, 'back never mutates the row');
});

/* ---------------- 7. the mount + pins moved forward ---------------- */

test('mount: title row 2 lands on the native Option frame (and rows 1/4 are built frames)', () => {
  assert.equal(ROP4_TITLE_ROW_TARGETS[2].landing, 'screen', 'row 2 -> the built options screen (native frame (2,27))');
  assert.match(ROP4_TITLE_ROW_TARGETS[2].builtIn, /src\/packs\/rop4\/ui\/frames\/option\.js/);
  assert.equal(ROP4_TITLE_ROW_TARGETS[2].absentInPort, undefined, 'the ABSENT sentence is gone');
  for (const index of [1, 4]) {
    assert.equal(ROP4_TITLE_ROW_TARGETS[index].landing, 'screen', `row ${index} now maps to its ported native frame`);
    assert.equal(ROP4_TITLE_ROW_TARGETS[index].absentInPort, undefined);
  }
  const app = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
  // The title row 2 -> Option (2,27) and the screen itself are the ported native frames now (frames/menu.js SelectMenu @0xac150,
  // frames/option.js replayed by tests/rop4-parity-ui-option.test.js); the page persists the 11-byte record the frame saves
  // (FS_SaveOptionData request) through the boot.js byte adapter / profile lane.
  assert.match(app, /optionsWrite: \(bytes\) => rop4OptionsWrite\(bytes\)/, 'FS_SaveOptionData requests persist through rop4OptionsWrite');
  assert.match(app, /rop4Boot\.setOptions\(rop4OptionsBytes\)[\s\S]*?rop4Boot\.saveOptionsProfile\(rop4StorageOf\(\)\)/, 'persistence rides the boot.js byte adapter (getOptions/setOptions/saveOptionsProfile) when a scene boot is live');
  assert.match(app, /saveRoP4Profile\(storage, \{ endings, options: \[\.\.\.rop4OptionsBytes\] \}\)/, 'at the title the row persists through the profile lane (FS_SaveOptionData @0x8e398 counterpart)');
  // In-game options entry: the audit H3 blocker `state4-system-menu-
  // unmounted-menu-uncloseable` MOUNTED the state-4 system menu; its Options
  // row now calls the built screen in-game (ChangeFrame(2,27) @0x97204) —
  // the expectation moved with the fix (the caller spelling was ready).
  assert.deepEqual([ROP4_SYSTEM_MENU[1].frame, ROP4_SYSTEM_MENU[1].sub, ROP4_SYSTEM_MENU[1].addr], [2, 27, '0x97204'], 'titleflow.js:266 names the in-game entry');
  assert.equal(SELECT_SYSTEM_MENU_ROP4[1].changeFrame.join(), [2, 27].join(), 'controls.js:281 mirrors the @0x971fc arm');
  const hud = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'ui', 'frames', 'gamehud.js'), 'utf8');
  assert.match(hud, /case 1: \/\/ Option\n\s*h\.changeFrame\(2, 0x1b\);/, 'the system-menu Options row pushes the native Option frame in-game (CallFrame(2,27) @0x97204, frames/gamehud.js)');
});

test('pins moved forward: the ABSENT defect block became a BUILT pin, and the census row is NAMED', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'options.js')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'ui', 'options.js')), true);
  const faithful = fs.readFileSync(path.join(ROOT, 'tests', "unit/rop4/rop4-domain-p5.test.js"), 'utf8');
  assert.match(faithful, /options screen BUILT/, 'the defect test now pins the built screen (move back means: the ABSENT pin returns together with the orphaned screen)');
  assert.equal(/src', 'render', 'rop4', 'options\.js'\)\)\s*===\s*false|'options\.js'\)\), false\)/.test(faithful), false, 'no ABSENT existence pin survives');
  const census = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-surface-census', 'surfaces.json'), 'utf8'));
  const row = census.surfaces.find((r) => r.id === 'options-sound-screen');
  // UNCOMPARED -> NAMED when the screen was built; NAMED -> COMPARED once the Option frame itself (frame 27, scene 15) was replayed frame by
  // frame against the shipped frame under Unicorn (tests/rop4-parity-ui-option.test.js)
  assert.equal(row.status, 'COMPARED', 'the census row moved UNCOMPARED -> NAMED -> COMPARED');
  assert.ok(row.tests.includes("tests/unit/rop4/rop4-native-parity-p2.test.js"), 'the row names the frame-by-frame replay');
  assert.ok(row.tests.length > 0 && row.tests.every((t) => fs.existsSync(path.join(ROOT, t))), 'the row names this unit');
});

test('the fresh row == the native defaults and the row->selector table is the 11-byte FS view', () => {
  assert.deepEqual(ROP4_OPTIONS_FRESH, [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], 'FS_OptSetFirstValue @0x8e44c');
  assert.equal(ROP4_OPTIONS_ARMS.length, 11);
  assert.deepEqual(ROP4_OPTIONS_ARMS.map((a) => a.selector), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(ROP4_OPTIONS_ARMS.map((a) => a.fs), ROP4_OPTION_BYTES.map((b) => b.fs), 'selector byte == FS+0x12+i view (titleflow ROP4_OPTION_BYTES)');
  assert.equal(ROP4_OPTIONS_ROWS.length, 8, 'the eight toggle components of the task-header set (8/11/12/14/19/20/0x16/0x1b)');
  assert.deepEqual(ROP4_OPTIONS_ROWS.map((r) => r.comp), [8, 11, 12, 14, 19, 20, 0x16, 0x1b]);
  assert.match(ROP4_OPTIONS_NATIVE.settler, /@0x8cc94/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-page-contact.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-page-contact", async () => {
/** Contact frame 24: expectations read from the v6 guest, not the phase-1 shell. */

const fetchJson = async p => JSON.parse(fs.readFileSync(new URL(`../public/${p}`, __TESTS_URL), 'utf8'));
function memoryStorage() {
  const entries = new Map();
  return { entries, getItem: k => entries.get(k) ?? null, setItem: (k, v) => entries.set(k, String(v)), removeItem: k => entries.delete(k) };
}
function fixture(slide = 0) {
  const storage = memoryStorage(), urls = [], loaded = [], freed = [];
  const offlineService = createRoP4OfflineService({ storage });
  const pages = createPageHooks({ fetchJson, content: {}, storage, openUrl: (url, kind) => urls.push([url, kind]) });
  const host = makeHost({ factories: { 24: createContact }, services: { pages, offlineService } });
  const load = host.loadTextChunk, free = host.freeTextChunk;
  host.loadTextChunk = id => { loaded.push(id); return load(id); };
  host.freeTextChunk = id => { freed.push(id); return free(id); };
  host.options[10] = slide;
  host.cVar.gfxReady = true; host.cVar.op = 0;
  host.opChange(0);
  const parent = host.frame;
  host.opCall(24);
  host.takeRequests();
  return { host, page: host.frame, parent, storage, offlineService, pages, urls, loaded, freed };
}
const body = ops => ops.filter(o => o.op === 'text' || CONTACT_CONTAINERS.includes(o.rec));
function tap(host, x, y, rx = x, ry = y) {
  host.pointer('press', x, y); host.step();
  host.pointer('release', rx, ry); return host.step();
}

test('Init 0x580cc prepares chunk3, original art, panel10/chains and the shipped close control', () => {
  const { host, page, loaded } = fixture();
  assert.ok(page instanceof Contact);
  assert.equal(host.cGVar.contact, page);
  assert.deepEqual(CONTACT_CONTAINERS, ['df2129_0', 'df2130_0']);
  assert.deepEqual(loaded, [3]);
  assert.equal(page.UI_GetSceneIndex(), 21);
  assert.equal(page.UI_GetComponentAction(1), 10);
  assert.deepEqual([1, 2, 3, 14].map(i => page.UI_GetComponentActivated(i)), [1, 1, 0, 1]);
  assert.equal(page.pressed, 0);
  assert.equal(page.popupState, -1); assert.equal(page.popupType, 0);
  assert.equal(page.termsPressed, false); assert.equal(page.privacyPressed, false);
});

test('PreRender 0x57fe4 clears the full LCD then blends only native320x240 with mode3', () => {
  const { host, page } = fixture();
  host.gfx.reset(); page.preRender(host.gfx);
  assert.deepEqual(host.gfx.ops, [
    { op: 'fill', x: 0, y: 0, w: 400, h: 240, rgb: 0 },
    { op: 'fillBlend', x: 0, y: 0, w: 320, h: 240, mode: 3, argb: 0xff6e685c },
  ]);
});

test('PostRender 0x57d2c has native text encoding, positions, colours, and privacy/terms/footer draw order', () => {
  const { host } = fixture();
  const ops = body(host.step());
  assert.equal(ops.length, 6);
  assert.deepEqual(ops[0], { op: 'text', x: 200, y: 35, w: 400, id: null, enc: 65, hex: '762e312e302e39', args: [0, 0, 7, 1, 0x222222, 0xcbc4ba, 1, 0, 0] });
  for (const [at, id, y] of [[1, 0x65, 50], [2, 0x66, 115]]) {
    const str = host.strings.get(id);
    assert.deepEqual(ops[at], { op: 'text', x: 200, y, w: 220, id, enc: str.enc, hex: str.hex, args: [0, 0, str.n, 1, 0x260b00, 0x645a4e, 0, 0, 0] });
    assert.equal(str.enc, 0, 'SDKString wide text is not converted through ASCII cstr');
  }
  assert.deepEqual(ops.slice(3).map(o => [o.rec, o.child, o.x, o.y, o.w, o.h, o.anchor]), [
    ['df2130_0', 0, 225, 177, 87, 37, 9], ['df2130_0', 1, 96, 177, 88, 36, 9], ['df2129_0', 0, 200, 220, 217, 11, 18],
  ]);
  assert.match(Buffer.from(ops[1].hex, 'hex').toString('utf16le'), /TEL 02-3018-8870;www\.eamobile\.co\.kr;support@eamobile\.co\.kr/);
});

test('PostRender suppresses the whole body during panel13/14, then reveals it on the sprite-end draw', () => {
  const { host, page } = fixture(1);
  assert.equal(page.UI_GetComponentAction(1), 13);
  for (let n = 1; n <= 4; n += 1) {
    assert.deepEqual(body(host.step()), [], `native entry draw${n} still has no body`);
    assert.equal(page.UI_GetComponentAction(1), 13);
  }
  host.step(); // original Unicorn draw5 invokes 0x57888 before PostRender
  assert.equal(page.UI_GetComponentAction(1), 10);
  assert.equal(body(host.gfx.ops).length, 6);
  assert.equal(page.UI_GetComponentActivated(14), 1);
  page.onReleasedComponent(14);
  assert.equal(page.UI_GetComponentAction(1), 14);
  host.takeRequests();
  for (let n = 1; n <= 3; n += 1) {
    assert.deepEqual(body(host.step()), [], `native exit draw${n} has no body`);
    assert.equal(host.frame, page, 'ChangeFrame is applied on the next update');
    assert.deepEqual(host.takeRequests().filter(r => r[0] === 'ChangeFrame'), n === 3 ? [['ChangeFrame', 3, 0]] : []);
  }
  host.step(); assert.equal(host.frame.id, 0);
});

test('TermsTouchCheck 0x57978 and PrivacyTouchCheck 0x579dc keep every asymmetric edge on 320/400 LCDs', () => {
  const { host, page } = fixture();
  for (const w of [320, 400]) {
    host.screen.w = w;
    const cx = w >> 1, cy = host.screen.h >> 1;
    for (const [x, y, want] of [[-104, 58, false], [-103, 58, true], [-17, 92, true], [-16, 58, false], [-50, 57, false], [-50, 93, false]]) {
      assert.equal(page.termsTouchCheck(cx + x, cy + y), want, `terms ${w}:${x},${y}`);
    }
    for (const [x, y, want] of [[25, 58, false], [26, 58, true], [111, 93, true], [112, 58, false], [50, 57, false], [50, 94, false]]) {
      assert.equal(page.privacyTouchCheck(cx + x, cy + y), want, `privacy ${w}:${x},${y}`);
    }
  }
});

for (const [kind, x, flag, expected] of [
  ['terms', 110, 'termsPressed', 'https://tos.ea.com/legalapp/WEBTERMS/US/ko/PC/'],
  ['privacy', 250, 'privacyPressed', 'https://tos.ea.com/legalapp/WEBPRIVACY/US/ko/PC/'],
]) {
  test(`${kind} press/release invokes the real shared browser hook once and clears its flag`, async () => {
    const { host, page, pages, urls } = fixture();
    await pages.ready();
    host.pointer('press', x, 190); host.step();
    assert.equal(page[flag], true); assert.deepEqual(urls, []);
    host.pointer('release', x, 190); host.step(); host.step();
    assert.equal(page[flag], false);
    assert.deepEqual(urls, [[expected, kind]]);
    assert.equal(ROP4_CONTACT_LINKS[kind], expected);
    assert.equal(host.cVar.press.x, -1); assert.equal(host.cVar.release.x, -1);
    assert.ok(!host.takeRequests().some(r => r[0].startsWith('Network_')));
  });
}

test('Touch_Proc retains native press-coordinate release semantics and ignores a release without a press', () => {
  const { host, urls } = fixture();
  tap(host, 110, 190, 250, 190); // native 0x57b08 / 0x57ba8 read +0x3c/+0x40, not release coordinates
  assert.deepEqual(urls, [[ROP4_CONTACT_LINKS.terms, 'terms']]);
  host.pointer('release', 250, 190); host.step();
  assert.equal(urls.length, 1);
});

test('drag cancels both legal press flags and retained coordinates, including a drag back before release', () => {
  for (const [x, flag] of [[110, 'termsPressed'], [250, 'privacyPressed']]) {
    const { host, page, urls } = fixture();
    host.pointer('press', x, 190); host.step();
    assert.equal(page[flag], true);
    host.pointer('drag', 20, 20); host.pointer('drag', 20, 20); host.step();
    assert.equal(page[flag], false); assert.equal(host.cVar.press.x, -1);
    host.pointer('drag', x, 190); host.step();
    host.pointer('release', x, 190); host.step();
    assert.deepEqual(urls, []);
  }
});

test('ChangeGammaPal 0x9c5d0 darkens original opaque RGB565 pixels by51 with the native following-draw delay', () => {
  const { host, page } = fixture();
  const painter = createOpPainter({ assets: host.images });
  const rgba = new Uint8ClampedArray(400 * 240 * 4);
  const src = prepareImage(host.images.childData('df2130_0', 0));
  const pixels = ops => { painter.paint(rgba, ops); return Uint16Array.from(painter.fb.data); };
  const original = pixels(host.step());
  host.pointer('press', 250, 190);
  assert.deepEqual(pixels(host.step()), original, 'gamma is changed after the first pressed draw');
  assert.equal(page.linkGamma[0], 6);
  const dark = pixels(host.step());
  let changed = 0;
  for (let y = 0; y < src.h; y += 1) for (let x = 0; x < src.w; x += 1) {
    const at = y * src.w + x, out = (177 + y) * 400 + 225 + x;
    if (!src.opaque[at]) { assert.equal(dark[out], original[out]); continue; }
    const p = src.words[at];
    const r = Math.max(0, ((p & 0xf800) >> 8) - 51);
    const g = Math.max(0, ((p & 0x7e0) >> 3) - 51);
    const b = Math.max(0, ((p & 31) << 3) - 51);
    assert.equal(dark[out], ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3));
    if (dark[out] !== original[out]) changed += 1;
  }
  assert.ok(changed > 100);
  host.pointer('release', 250, 190);
  assert.deepEqual(pixels(host.step()), dark, 'gamma restore also follows the release draw');
  assert.deepEqual(pixels(host.step()), original);
});

test('native dormant call popup keeps text105/mode0, selection dismissal and browser-safe platform no-op', () => {
  const { host, page } = fixture();
  page.setPopupState(0, 7); // native unused second argument does not arm popupType
  assert.equal(page.popupType, 0);
  assert.deepEqual([page.popup.x, page.popup.y, page.popup.c, page.popup.d, page.popup.msg.id, page.popup.mode], [200, 120, 0, -30, 0x69, 0]);
  let calls = 0;
  const connect = page.callConnect.bind(page);
  page.callConnect = () => { calls += 1; return connect(); };
  page.popupType = 1; page.selectPop(1);
  assert.equal(page.popupType, 0); assert.equal(calls, 0);
  page.popupType = 1; page.selectPop(0);
  assert.equal(page.popupType, 0); assert.equal(calls, 1);
  assert.equal(page.callConnect(), -1);
  page.setPopupState(1, 1); page.popupType = 1; page.selectPop(0);
  assert.equal(calls, 2); assert.equal(page.popupType, 1);
  host.gfx.reset(); page.drawPopup(host.gfx);
  assert.ok(host.gfx.ops.some(o => o.op === 'text' && o.id === 0x69));
  assert.ok(!host.takeRequests().some(r => r[0].startsWith('Network_')));
});

for (const slide of [0, 1]) for (const component of [14]) {
  test(`component${component} returns to the same parent with option10=${slide} and no ExternalFrame`, () => {
    const { host, page, parent, freed } = fixture(slide);
    for (let n = 0; n < 80 && page.UI_GetComponentAction(1) !== 10; n += 1) host.step();
    assert.equal(page.UI_GetComponentActivated(3), 0, 'Contact Init @0x580cc leaves component 3 inactive');
    host.takeRequests();
    page.onPressedComponent(component);
    assert.equal(page.pressed, component); assert.equal(page.UI_GetComponentAction(component), 1);
    page.onDraggedComponent();
    assert.equal(page.UI_GetComponentAction(component), 0);
    assert.equal(page.pressed, component, '0x577dc preserves the remembered component');
    page.onReleasedComponent(component);
    assert.equal(page.pressed, -1);
    if (slide) {
      assert.equal(page.UI_GetComponentAction(1), 14);
      assert.deepEqual([3, 14].map(i => page.UI_GetComponentActivated(i)), [0, 0]);
      assert.ok(!host.requests.some(r => r[0] === 'ChangeFrame'));
    }
    for (let n = 0; n < 80 && host.frame === page; n += 1) host.step();
    assert.equal(host.frame, parent); assert.equal(parent.prev, null);
    const requests = host.takeRequests();
    assert.deepEqual(requests.filter(r => r[0] === 'ChangeFrame'), [['ChangeFrame', 3, 0]]);
    assert.ok(requests.some(r => JSON.stringify(r) === JSON.stringify(['PlaySound', 0x652, 1, 0])));
    assert.ok(!requests.some(r => r[0] === 'ExternalFrame'));
    assert.deepEqual(freed, [3]); assert.equal(host.cGVar.contact, null); assert.equal(page.popup, null);
  });
}

test('inactive component 3 keeps its native handler without a reachable control', () => {
  const { host, page } = fixture(0);
  assert.equal(page.UI_GetComponentActivated(3), 0);
  page.onReleasedComponent(3);
  assert.deepEqual(host.takeRequests().filter(r => r[0] === 'ChangeFrame'), [['ChangeFrame', 3, 0]]);
});

test('real frontend/network/offline service opens Contact locally and leaves Cash, ranks and versions untouched', async () => {
  const storage = memoryStorage(), urls = [];
  saveRoP4Cash(storage, [3, 2, 1]);
  const offlineService = createRoP4OfflineService({ storage });
  offlineService.records.record('mini', { round: 4, timeMs: 1234 });
  offlineService.versions.save(1, new Array(36).fill(7));
  const before = Object.fromEntries(storage.entries);
  const pages = createPageHooks({ fetchJson, storage, openUrl: (url, kind) => urls.push([url, kind]) });
  const fe = await createFrontEnd({ fetchJson, services: { pages, offlineService, storage } });
  assert.equal(fe.host.network.offline, offlineService);
  assert.equal(fe.host.pages, fe.host.services.pages);
  fe.host.options[10] = 0; fe.start(0);
  const parent = fe.frame;
  fe.host.changeFrame(2, 24); fe.tick();
  assert.ok(fe.frame instanceof Contact); assert.equal(fe.frame.prev, parent);
  assert.equal(body(fe.ops).length, 6);
  fe.pointer('press', 110, 190); fe.tick(); fe.pointer('release', 110, 190); fe.tick();
  assert.deepEqual(urls, [[ROP4_CONTACT_LINKS.terms, 'terms']]);
  fe.frame.callConnect(); fe.frame.process();
  fe.frame.onReleasedComponent(14); fe.tick();
  assert.equal(fe.frame, parent);
  const requests = fe.takeRequests();
  assert.ok(!requests.some(r => r[0].startsWith('Network_') || r[0] === 'ExternalFrame'));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(Object.fromEntries(storage.entries), before);
  assert.deepEqual(loadRoP4Cash(storage), [3, 2, 1]);
  const reload = createRoP4OfflineService({ storage });
  assert.deepEqual(reload.records.read('mini'), [{ round: 4, timeMs: 1234 }]);
  assert.deepEqual(reload.versions.read(1), new Array(36).fill(7));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-plate-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-plate-host", async () => {
/** P4-C10 on the live page (startRoP4 on the DOM stub): a new game walks the opening one native frame at a time and paints the scene 163
 *  caption plate where the original draws it (B-S08 design).
 *
 *  Unicorn (the shipped opening of a fresh install, no input): op77(0) in f12 draws string 0 at (180, 115) for one frame, op77(1) in f13
 *  draws string 1 (61 bytes) at (180, 107) every frame to f97 while ops 97 / 16(60) / 97 run, op76 in f98 closes it; the first dialogue
 *  (op66) comes later. The page paints one frame per walk step (up to four native frames per step on a slow host), so the counts are
 *  lower bounds; the order and the places are exact.
 */

globalThis.ImageData = class {
  constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
};
const { bootHost, settle, waitFor } = await import("../../helpers/rop4-host-stub.js");
const { RoP4GameSession } = await import("../../../src/packs/rop4/core/vm.js");
const env = await bootHost({});
const { canvas } = env;

function dispatchKey(type, k) {
  const ev = {
    type, key: k, code: k === '#' ? 'Digit3' : k, repeat: false, target: null,
    stopped: false, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  for (const fn of [...(env.docListeners.get(type) ?? [])]) {
    if (ev.stopped) break;
    fn(ev);
  }
  return ev;
}

test('a new game walks the opening frame by frame and paints the op77 plate as the original: string 0 then string 1, closed by op76, before the first line', async () => {
  const paints = []; // [wait, plate] per painted frame
  const plays = [];
  const sfxExecPlaysBefore = [];
  const StubAudio = globalThis.Audio;
  globalThis.Audio = class extends StubAudio {
    constructor(url) { super(url); this.auditUrl = url; }
    play() { plays.push({ phase: canvas.dataset.rop4Phase, src: this.auditUrl ?? this.src ?? null }); return Promise.resolve(); }
  };
  const origExecute = RoP4GameSession.prototype.execute;
  RoP4GameSession.prototype.execute = function (event, ins) {
    if (ins.opcode === 109 && this.mapId === 163) {
      sfxExecPlaysBefore.push({ operand: ins.operands[0], playsBefore: plays.map((p) => p.src) });
    }
    return origExecute.call(this, event, ins);
  };
  let wrapped = false;
  const wrap = () => {
    const b = env.boot();
    if (!b || wrapped) return;
    wrapped = true;
    const paint = b.paintSceneFrame;
    b.paintSceneFrame = async (args) => {
      const r = await paint(args);
      const p = r?.plate ?? null;
      paints.push([b.session.wait, p === null ? null : `${p.textId}:${p.placement.x},${p.placement.y}:${p.start}..${p.end}`]);
      return r;
    };
  };
  const timer = setInterval(wrap, 1);
  try {
    const entering = env.enterGame({ mode: 'new', slot: 1 });
    await waitFor(() => env.boot()?.session?.plate4?.textId === 1 && env.boot()?.session?.wait === 'delay', 'the opening plate is visible', 20000);
    assert.equal(canvas.dataset.rop4Phase, 'funnel', 'the timed opening is still running in funnel phase');
    const okDown = dispatchKey('keydown', 'Enter');
    await settle(20);
    assert.equal(okDown.defaultPrevented, true);
    assert.equal(canvas.dataset.rop4SoftkeyTap, 'key:Enter:mask0x10:plate:press-ignored');
    assert.equal(env.boot().session.plate4?.textId, 1, 'an OK press leaves the plate up');
    const okUp = dispatchKey('keyup', 'Enter');
    await settle(20);
    assert.equal(okUp.defaultPrevented, true);
    assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:plate:ok-ignored');
    assert.equal(env.boot().session.plate4?.textId, 1, 'an OK release is swallowed by the plate (@0x858dc)');
    assert.equal(env.boot().session.wait, 'delay', 'the op16 delay keeps running');
    await entering;
  } finally {
    clearInterval(timer);
    RoP4GameSession.prototype.execute = origExecute;
    globalThis.Audio = StubAudio;
  }
  assert.equal(canvas.dataset.rop4Phase, 'game');
  assert.equal(canvas.dataset.rop4Scene, '163');
  assert.equal(env.boot().session.wait, 'dialogue', 'the room phase opens at the first line (op66)');
  const seq = [];
  for (const [, plate] of paints) if (seq.length === 0 || seq[seq.length - 1] !== plate) seq.push(plate);
  const want = seq.includes('0:180,115:0..12') ? [null, '0:180,115:0..12', '1:180,107:0..61', null] : [null, '1:180,107:0..61', null];
  assert.deepEqual(seq, want, 'no plate, string 0 (one frame), string 1, then none to the first line');
  const shown = paints.filter(([, plate]) => plate === '1:180,107:0..61');
  assert.ok(shown.length >= 21, `string 1 is painted over its 85 frames (${shown.length} paints)`);
  assert.ok(shown.every(([wait]) => ['yield', 'tone', 'delay'].includes(wait)), 'while ops 77 / 97 / 16 / 97 hold the frame clock');
  const fx = env.boot().session.effects.filter((e) => e.type === 'plate' && e.mapId === 163).map((e) => [e.opcode, e.textId, e.up]);
  assert.deepEqual(fx, [[77, 0, true], [77, 1, true], [76, null, false]]);
  // [A-02] Each of the four scene-163 opening op109 cues (32 -> e75a818a.ogg, 7 -> e758f1ac.ogg, 16 -> e75979cc.ogg, 20 -> e7598ad0.ogg)
  // reaches Audio.play during the timed opening (phase 'funnel') before the next cue executes, never queued until wait=dialogue.
  assert.deepEqual(sfxExecPlaysBefore.map((x) => x.operand), [32, 7, 16, 20]);
  assert.ok(sfxExecPlaysBefore[1].playsBefore.includes('/assets4/audio/e75a818a.ogg'), 'op109(32) played before op109(7) executed');
  assert.ok(sfxExecPlaysBefore[2].playsBefore.includes('/assets4/audio/e758f1ac.ogg'), 'op109(7) played before op109(16) executed');
  assert.ok(sfxExecPlaysBefore[3].playsBefore.includes('/assets4/audio/e75979cc.ogg'), 'op109(16) played before op109(20) executed');
  const openingSfx = plays.filter((p) => p.phase === 'funnel').map((p) => p.src);
  for (const wantSrc of ['/assets4/audio/e75a818a.ogg', '/assets4/audio/e758f1ac.ogg', '/assets4/audio/e75979cc.ogg', '/assets4/audio/e7598ad0.ogg']) {
    assert.ok(openingSfx.includes(wantSrc), `${wantSrc} played during the timed opening before the room phase`);
  }
});

test('the skip key (# / 0x40000) during the timed new-game opening releases the op16 delay and closes the plate (@0x86310 -> MovieSkip)', async () => {
  const shell = globalThis.document.getElementById('rop4-shell');
  await shell._rop4Front.show(0);
  delete canvas.dataset.rop4Phase;
  shell._rop4Boot = null;
  const entering = env.enterGame({ mode: 'new', slot: 1 });
  await waitFor(() => env.boot()?.session?.plate4?.textId === 1 && env.boot()?.session?.wait === 'delay', 'the opening plate is visible again', 20000);
  const s = env.boot().session;
  assert.equal(canvas.dataset.rop4Phase, 'funnel');
  const skipUp = dispatchKey('keyup', '#');
  await settle(40);
  assert.equal(skipUp.defaultPrevented, true, 'the skip release is handled during the timed opening');
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:#:skip:0x40000:skip:released-delay');
  assert.equal(s.plate4, null, 'the skip pulse released op16 and ran op97 + op76, closing the plate');
  await entering;
  assert.equal(canvas.dataset.rop4Phase, 'game');
  assert.equal(env.boot().session.wait, 'dialogue');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-plate-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-plate-paint", async () => {
/** P4-C10: the op77 caption plate on the text machine and on the frame (B-S08 design).
 *
 *  Ground truth: the shipped game under unicorn (tools/rop-audit/rop4_game_oracle.py: GameImpl::update + SDKCanvas::paint per frame at
 *  33 ms), the opening of a fresh install with no input (scene 0 -> 48 -> 163; scene 163 F0). EventMgr cells after the frame and the
 *  frame's EFont::DrawSDKString call (x, y, width, [start, ., end, mode, fore, back, sb, fp, b3]):
 *    f12  op77(0): +0x328 1, +0x32a 0, mode 2, maxLines 5, wrap 284, size 12, cur 12, plen 12, full 1, lines 1
 *         text (180, 115, 284, [0, 0, 12, 1, 0xffffff, 0, 0, 0, 1])
 *    f13  op77(1): +0x32a 1, size 61, cur 61, plen 61, lines 2: text (180, 107, 284, [0, 0, 61, 1, ...]), the same every frame to f97
 *    f98  op76: +0x328 0, +0x32a -1, maxLines 2, size 0, cur 0, start 0, lines 0, full 0 (plen 61 and mode 2 stay): no text
 *  In every frame the text is drawn BEFORE op97's palette tone (fillA 0, 0, 360, 240): the plate fades with the tone. A tap or an OK
 *  release inside the window reaches KeyPressedInTextBox, which the flag makes swallow it (@0x858dc): the cells do not change.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const bankOf = (id) => scenario.byScene.get(id) ?? scenario.bySystem.get(id);
const bytesOf = (bankId, id) => {
  const b = Uint8Array.from(Buffer.from(bankOf(bankId).strings.entries.find((e) => e.id === id).hex, 'hex'));
  return b[b.length - 1] === 0 ? b.subarray(0, b.length - 1) : b;
};
const viewOf = (bankId) => { const d = rop4BgDims(bankOf(bankId).header.bg); return sceneView(400, 240, d.w, d.h); };
const cells = (st) => ({
  f328: st.f328, id: st.id, mode: st.mode, maxLines: st.maxLines, wrap: st.wrap, size: st.size, cur: st.cur, plen: st.plen,
  full: st.full, lines: st.lines, start: st.start,
});

test('openPlate is the op77 case: the cells of the shipped opening (unicorn f12 / f13)', () => {
  const view = viewOf(163);
  assert.deepEqual([view.viewX, view.viewW], [18, 324], 'Scene::InitVar: the 324-wide room centred in the 360-wide frame');
  const st = createTextBox();
  initTextBox(st);
  openPlate(st, { bytes: bytesOf(163, 0), id: 0, view });
  assert.deepEqual(cells(st), { f328: 1, id: 0, mode: 2, maxLines: 5, wrap: 284, size: 12, cur: 12, plen: 12, full: 1, lines: 1, start: 0 });
  openPlate(st, { bytes: bytesOf(163, 1), id: 1, view });
  assert.deepEqual(cells(st), { f328: 1, id: 1, mode: 2, maxLines: 5, wrap: 284, size: 61, cur: 61, plen: 61, full: 1, lines: 2, start: 0 });
  assert.deepEqual(st.events, [], 'the first glyph is short of the page end: no SetTextNextBut(2) (@0x849c8)');
});

test('the plate swallows an OK release (KeyPressedInTextBox @0x858dc); closePlate is op76 (unicorn f98)', () => {
  const st = createTextBox();
  initTextBox(st);
  openPlate(st, { bytes: bytesOf(163, 1), id: 1, view: viewOf(163) });
  const before = cells(st);
  assert.equal(keyPressedInTextBox(st), 'wait');
  assert.deepEqual(cells(st), before, 'the tap / OK release of unicorn f31 changes nothing');
  closePlate(st);
  assert.deepEqual(cells(st), { f328: 0, id: -1, mode: 2, maxLines: 2, wrap: 284, size: 0, cur: 0, plen: 61, full: 0, lines: 0, start: 0 });
});

test('a string the bank does not hold leaves no box and no string, so the page walk does nothing (SetTextBox @0x8060c / @0x80614, SetCurLineLength @0x848e0)', () => {
  const st = createTextBox();
  initTextBox(st);
  openPlate(st, { bytes: bytesOf(163, 1), id: 1, view: viewOf(163) });
  openPlate(st, { bytes: null, id: 12, view: viewOf(163) });
  assert.deepEqual([st.id, st.bytes, st.f328, st.maxLines, st.cur, st.plen], [-1, null, 1, 5, 61, 61]);
});

test('every shipped plate fits one page of its scene: no tap can page it', () => {
  // [bank, string, wrap = viewW - 0x28, size, lines]
  const sites = [[47, 12, 284, 13, 1], [47, 13, 284, 18, 1], [163, 0, 284, 12, 1], [163, 1, 284, 61, 2], [348, 10, 320, 30, 2]];
  for (const [bank, id, wrap, size, lines] of sites) {
    const st = createTextBox();
    initTextBox(st);
    openPlate(st, { bytes: bytesOf(bank, id), id, view: viewOf(bank) });
    assert.deepEqual([st.wrap, st.size, st.plen, st.cur, st.lines], [wrap, size, size, size, lines], `bank ${bank} string ${id}`);
    assert.equal(keyPressedInTextBox(st), 'wait', `bank ${bank} string ${id}: the last page swallows the OK`);
  }
});

test('dialoguepaint: maxLinesForOp(0x4d) is 5 and openDialogueBox(op 0x4d) is the plate', () => {
  assert.equal(maxLinesForOp(0x4d), 5);
  const { st } = openDialogueBox({ bytes: bytesOf(163, 1), op: 0x4d, mode: 2, map: { w: 324, h: 240 } });
  assert.deepEqual(cells(st), { f328: 1, id: 0, mode: 2, maxLines: 5, wrap: 284, size: 61, cur: 61, plen: 61, full: 1, lines: 2, start: 0 });
});

test('boot paints the plate where EventMgr::PostRender draws it (unicorn: DrawSDKString(180, 107, 284, 0..61, centred)), under the palette tone, never under the skip flag', async () => {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const log = [];
    const fakeCtx = {
      get globalAlpha() { return 1; },
      set globalAlpha(_) {},
      set fillStyle(_) {},
      set strokeStyle(_) {},
      fillRect: (x, y, w, h) => { if (w === 1 && h === 1) log.push(['px', x, y]); },
      strokeRect: () => {},
      fillText: () => {},
      putImageData: () => { log.push(['put']); },
      getImageData: (x, y, w, h) => { log.push(['get']); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    };
    const canvas = { width: 0, height: 0, getContext: () => fakeCtx };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    const s = boot.session;
    assert.equal(boot.currentSceneId, 163);
    assert.equal(s.plate4, null, 'the opening raised its plate and op76 closed it');
    let report = await boot.paintSceneFrame({});
    assert.equal(report.plate, null, 'no plate up: none drawn');
    const hexOf = (id) => s.mapsById.get(163).strings.entries.find((e) => e.id === id).hex;
    s.plate4 = { textId: 1, hex: hexOf(1), mapId: 163 };
    log.length = 0;
    report = await boot.paintSceneFrame({});
    assert.equal(report.plate.painted, true);
    assert.deepEqual(report.plate.placement, { x: 180, y: 107, w: 284, i4: 1, flag: 0 });
    assert.deepEqual([report.plate.start, report.plate.end, report.plate.wrap, report.plate.maxLines], [0, 61, 284, 5]);
    assert.deepEqual(report.plate.lineYs, [107, 123]);
    assert.equal(report.plate.bar, null, 'no black bar');
    const px = log.filter((e) => e[0] === 'px');
    assert.ok(report.plate.glyphs > 0 && px.length > 0, 'the MX glyphs are painted');
    assert.ok(px.every(([, x, y]) => x >= 18 && x < 342 && y >= 107 && y < 107 + 2 * 16), 'inside the room view, on the two lines');
    // string 0: one line
    s.plate4 = { textId: 0, hex: hexOf(0), mapId: 163 };
    report = await boot.paintSceneFrame({});
    assert.deepEqual([report.plate.placement.y, report.plate.end, report.plate.lineYs], [115, 12, [115]]);
    // the palette tone is read back and drawn over the plate (PostRender @0x8a55c after DrawText @0x8a688)
    s.game.evtFx4.w8(EVTFX4.P_ON, 1);
    log.length = 0;
    report = await boot.paintSceneFrame({});
    s.game.evtFx4.w8(EVTFX4.P_ON, 0);
    const lastPx = log.map((e) => e[0]).lastIndexOf('px');
    const firstGet = log.map((e) => e[0]).indexOf('get');
    assert.ok(lastPx >= 0 && firstGet > lastPx, 'the tone pass reads the frame back after the plate glyphs');
    // the skip flag: PostRender draws nothing (@0x8a488-0x8a490)
    s.skipping = true;
    report = await boot.paintSceneFrame({});
    assert.equal(report.plate, null);
    s.skipping = false;
    s.plate4 = null;
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-profile-costume-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-profile-costume-faithful", async () => {
/** Pack-4 PROFILE frame (2,5) / (5,4) ProfileBase and COSTUME frame (2,17) CostumePageList faithfulness:
 *  frame ids, ctors, UI scenes, character selectors, profile unlock bit readers (profileBytes4 at gd+0x2ce),
 *  costume unlock reader (gd+0x1802) and equip write (gd+0x2c -> cos_c satellite file, 36 bytes),
 *  readers of equipped costumes (room route sprites, face sprites, mission 6),
 *  live halves layout (DEVICE-DERIVED), touch dispatch jump tables (PC+8 applied),
 *  and port comparison with loud disagreements.
 *
 *  Native authority: .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 *  UI scene blob authority: df1882_0 (.analysis/rop4/analysis/records/0980-e7806031.bin).
 *  READ-ONLY audit; no git commit. Never view images.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const SCENEBIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-profile-costume-faithful', 'profile-costume.json'), 'utf8'));

const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ---------------- 0. Fixture & Native Word Pins ---------------- */

test('profile-costume fixture: every native word matches the binary byte-for-byte', () => {
  for (const [va, word] of Object.entries(FIX.wordTable)) {
    assert.equal(u32(parseInt(va, 16)).toString(16).padStart(8, '0'), word, `word @${va}`);
  }
});

test('PC+8: all four dispatches use addls+8 as table base and addls+4 as DEFAULT', () => {
  for (const spec of FIX.jumpTables) {
    assert.equal(u32(spec.addls) >>> 8, 0x908ff1, `addls pc,pc,rX,lsl#2 @${spec.addlsHex}`);
    assert.equal(spec.base, spec.addls + 8, `base = addls+8 @${spec.addlsHex} (PC+8 applied)`);
    assert.equal(branchTarget(spec.addls + 4), spec.def, `DEFAULT slot (+4) @${spec.addlsHex} -> @${spec.defHex}`);
  }
});

/* ---------------- 1. Profile (2,5) / (5,4) ProfileBase: Locate & Identity ---------------- */

test('profile locate: CreateFrame @0x97f88 sub-index 5 builds ProfileBase @0xc4874 with UI scene 5 (5_COLLEC_PRO02)', () => {
  // CreateFrame jump table at 0x97fac, base 0x97fb4. Sub-index 5 is slot 0x97fc8.
  assert.equal(branchTarget(0x97fc8), 0x98668, 'sub-index 5 arm @0x97fc8 -> @0x98668');
  assert.equal(u32(0x98670), 0xe3a000a8, 'mov r0, #0xa8 @0x98670 (alloc 168 bytes for ProfileBase)');
  assert.equal(branchTarget(0x98674), 0x61514, 'bl malloc/new @0x98674');
  assert.equal(branchTarget(0x9867c), 0xc4874, 'bl ProfileBase ctor @0x9867c');

  // Scene setup table at 0x98090, base 0x98098. Sub-index 5 is slot 0x980ac.
  assert.equal(branchTarget(0x980ac), 0x9829c, 'scene setup arm 5 @0x980ac -> @0x9829c');
  assert.equal(u32(0x9829c), 0xe1a00004, 'mov r0, r4 @0x9829c');
  assert.equal(u32(0x982a0), 0xe3a01005, 'mov r1, #5 @0x982a0 (UI scene 5)');
  assert.equal(branchTarget(0x982a8), 0x4a2d0, 'bl UI_CreateUIScene(frame, 5, 0) @0x982a8');

  assert.equal(ROP4_FRAME_CLASSES[5].cls, 'ProfileBase');
  assert.equal(ROP4_FRAME_CLASSES[5].ctor, '0xc4874');
  assert.equal(ROP4_FRAME_CLASSES[5].uiScene, '5_COLLEC_PRO02');
});

test('profile routing: CharMenu comp 9/12 gates via GetCountEnableProfile @0x908f0 to (2,5) or locked popup; sibling nav uses (5,4)', () => {
  // CharMenu comp 9/12 profile arm
  assert.equal(branchTarget(0x50904), 0x908f0, 'bl GameData::GetCountEnableProfile @0x50904');
  // If count != 0 -> ChangeFrame(2, 5) ProfileBase
  assert.equal(u32(0x4fd0c), 0xe3a00002, 'mov r0, #2 @0x4fd0c (verb 2 push)');
  assert.equal(u32(0x4fd10), 0xe3a01005, 'mov r1, #5 @0x4fd10 (sub 5 ProfileBase)');
  // If count == 0 -> CM_PopupState(1) @0x4fd80 locked popup
  assert.equal(u32(0x4fd80), 0xe92d40f0, 'push {r4, r5, r6, r7, lr} @0x4fd80 (CM_PopupState body)');

  // Sibling nav from Mission comp 4 -> ChangeFrame(5, 4) (CharMenu hub as profile collection root)
  assert.equal(u32(0x51fdc), 0xe3a00005, 'mov r0, #5 @0x51fdc (verb 5 sibling)');
  assert.equal(u32(0x51fe0), 0xe3a01004, 'mov r1, #4 @0x51fe0 (sub 4 CharMenu hub)');
});

/* ---------------- 2. ProfileBase UI Scene 5 & Readers ---------------- */

test('profile scene: 5_COLLEC_PRO02 has 26 comps at byte offset 4258..5040 (size 782)', () => {
  const s = FIX.scenes.profile;
  assert.equal(s.name, '5_COLLEC_PRO02');
  assert.equal(s.compCount, 26);
  assert.equal(s.startOffset, 4258);
  assert.equal(s.endOffset, 5040);
  assert.equal(s.byteSize, 782);

  // Validate scene name from binary blob
  const nlen = SCENEBIN.readUInt8(s.startOffset);
  const name = SCENEBIN.subarray(s.startOffset + 1, s.startOffset + 1 + nlen).toString('latin1').replace(/\0/g, '');
  assert.equal(name, '5_COLLEC_PRO02');
  const compCount = SCENEBIN.readUInt8(s.startOffset + 1 + nlen + 1);
  assert.equal(compCount, 26);
});

test('profile character selector: ProfileBase::Init reads CharMenu charIdx via CM_GetCharIndex @0x4fb40 and loads art', () => {
  // Reads CharMenu pointer from GameImpl offset 0xd8
  assert.equal(u32(0xc4524), 0xe59500d8, 'ldr r0, [r5, #0xd8] @0xc4524 (CharMenu pointer)');
  assert.equal(branchTarget(0xc4528), 0x4fb40, 'bl CharMenu::CM_GetCharIndex @0xc4528');
  assert.equal(branchTarget(0xc4538), 0xc3894, 'bl ProfileBase::PF_SetCharIndex @0xc4538');
  assert.equal(branchTarget(0xc4540), 0xc4088, 'bl ProfileBase::PF_LoadCharProfileImg @0xc4540');

  // LoadCharProfileImg loads:
  // 1) df(0x85a + charIdx)_0 (df2138..df2146) portrait/name band -> [this, #0x80]
  assert.equal(u32(0xc40d0), 0xe2800e85, 'add r0, r0, #0x850 @0xc40d0');
  assert.equal(u32(0xc40d4), 0xe280000a, 'add r0, r0, #0xa @0xc40d4 (0x85a = 2138)');
  assert.equal(branchTarget(0xc40d8), 0x9ead8, 'bl GrpMgr::LoadGbm @0xc40d8');
  // 2) df(0x863 + charIdx)_0 (df2147..df2155) full profile image -> [this, #0x84]
  assert.equal(u32(0xc40f0), 0xe2800e86, 'add r0, r0, #0x860 @0xc40f0');
  assert.equal(u32(0xc40f4), 0xe2800003, 'add r0, r0, #3 @0xc40f4 (0x863 = 2147)');
  assert.equal(branchTarget(0xc40f8), 0x9ead8, 'bl GrpMgr::LoadGbm @0xc40f8');

  // Counts enabled profile items: GameData::GetCountEnableProfile @0x908f0
  assert.equal(branchTarget(0xc456c), 0x908f0, 'bl GameData::GetCountEnableProfile @0xc456c');
  assert.equal(u32(0xc457c), 0xe5c4007d, 'strb r0, [r4, #0x7d] @0xc457c (stores enabled count)');
});

test('profile unlock reader: GameData::GetSwitchProfile @0x908d0 reads 2-bit MSB switches at gd+0x2ce', () => {
  // gd + 0x2ce: add r1, r0, #0x2cc; add r1, r1, #2
  assert.equal(u32(0x908d4), 0xe2801fb3, 'add r1, r0, #0x2cc @0x908d4');
  assert.equal(u32(0x908dc), 0xe2811002, 'add r1, r1, #2 @0x908dc (gd + 0x2ce)');
  assert.equal(branchTarget(0x908e0), 0x8fe70, 'bl GameData::Get2BitSwitch @0x908e0');

  // SetSwitchProfile guard <= 0x59 (89)
  assert.equal(u32(0x90984), 0xe3510059, 'cmp r1, #0x59 @0x90984 (guard 89)');
  assert.equal(branchTarget(0x909a0), 0x8fea8, 'b GameData::Set2BitSwitch @0x909a0');

  // Loop of 10 items per character in GetCountEnableProfile @0x908f0
  assert.equal(u32(0x908f0), 0xe3a0300a, 'mov r3, #0xa @0x908f0 (10 items per character)');
});

test('profile text & render: CSVData tables 4 and 9; live W/2 and H/2 DEVICE-DERIVED anchors in PostRender', () => {
  // CSVData loading in Init: LoadCsvData(4) df1586_0 (CharListData) and LoadCsvData(9) df1591_0 (Room)
  assert.equal(branchTarget(0xc4794), 0x4f8bc, 'bl CSVData::LoadCsvData(4) @0xc4794');
  assert.equal(branchTarget(0xc47a0), 0x4f8bc, 'bl CSVData::LoadCsvData(9) @0xc47a0');

  // PreRender fills live W x H with black opaque 0xff000000
  assert.equal(u32(0xc3854), 0xe3a014ff, 'mov r1, #0xff000000 @0xc3854 (opaque black)');
  assert.equal(u32(0xc3860), 0xe5942024, 'ldr r2, [r4, #0x24] @0xc3860 (live H)');
  assert.equal(u32(0xc3864), 0xe5943020, 'ldr r3, [r4, #0x20] @0xc3864 (live W)');

  // PostRender live halves: W/2 + 55, H/2 + 20 and H/2 + 40
  assert.equal(u32(0xc435c), 0xe1a010c1, 'asr r1, r1, #1 @0xc435c (W/2 live)');
  assert.equal(u32(0xc4360), 0xe1a020c2, 'asr r2, r2, #1 @0xc4360 (H/2 live)');
  assert.equal(u32(0xc436c), 0xe2811037, 'add r1, r1, #0x37 @0xc436c (W/2 + 55)');
  assert.equal(u32(0xc4364), 0xe2822014, 'add r2, r2, #0x14 @0xc4364 (H/2 + 20)');
  assert.equal(u32(0xc43a0), 0xe2811037, 'add r1, r1, #0x37 @0xc43a0 (W/2 + 55)');
  assert.equal(u32(0xc43a4), 0xe2822028, 'add r2, r2, #0x28 @0xc43a4 (H/2 + 40)');

  // PF_DrawCharProfileImg anchors: comp 9 (04_c_profilepic) and comp 8 (04_c_profile)
  assert.equal(u32(0xc3fac), 0xe3a01009, 'mov r1, #9 @0xc3fac (comp 9 04_c_profilepic)');
  assert.equal(u32(0xc3ff8), 0xe3a01008, 'mov r1, #8 @0xc3ff8 (comp 8 04_c_profile)');
});

test('profile touch: onReleasedComponent @0xc3b98 routes comps 5/6/7 to siblings, 11..20 to item select, 21 to detail (2,6), 22 to back (3,4), 23 to close (4,2)', () => {
  // Jump table base 0xc3bc8
  assert.equal(u32(0xc3bb8), 0xe2413005, 'sub r3, r1, #5 @0xc3bb8');
  assert.equal(u32(0xc3bbc), 0xe3530012, 'cmp r3, #0x12 @0xc3bbc (comps 5..23)');
  assert.equal(u32(0xc3bc0), 0x908ff103, 'addls pc, pc, r3, lsl #2 @0xc3bc0 (table base 0xc3bc8)');

  // comp 5 -> ChangeFrame(5,7) Keyword
  assert.equal(branchTarget(0xc3bc8), 0xc3c24, 'comp 5 slot @0xc3bc8 -> @0xc3c24');
  assert.equal(u32(0xc3c24), 0xe3a00005, 'mov r0, #5 @0xc3c24');
  assert.equal(u32(0xc3c28), 0xe3a01007, 'mov r1, #7 @0xc3c28');

  // comp 6 -> ChangeFrame(5,8) ColEnd
  assert.equal(branchTarget(0xc3bcc), 0xc3c40, 'comp 6 slot @0xc3bcc -> @0xc3c40');
  assert.equal(u32(0xc3c40), 0xe3a00005, 'mov r0, #5 @0xc3c40');
  assert.equal(u32(0xc3c44), 0xe3a01008, 'mov r1, #8 @0xc3c44');

  // comp 7 -> ChangeFrame(5,9) Mission
  assert.equal(branchTarget(0xc3bd0), 0xc3c50, 'comp 7 slot @0xc3bd0 -> @0xc3c50');
  assert.equal(u32(0xc3c50), 0xe3a00005, 'mov r0, #5 @0xc3c50');
  assert.equal(u32(0xc3c54), 0xe3a01009, 'mov r1, #9 @0xc3c54');

  // comps 11..20 -> item selection @0xc3c60
  for (let c = 11; c <= 20; c++) {
    const slot = 0xc3bc8 + (c - 5) * 4;
    assert.equal(branchTarget(slot), 0xc3c60, `comp ${c} slot @${hx(slot)} -> @0xc3c60`);
  }

  // comp 21 -> detail toggle button: checks GetSwitchProfile; if unlocked -> ChangeFrame(2,6) CollectDetail
  assert.equal(branchTarget(0xc3c08), 0xc3de0, 'comp 21 slot @0xc3c08 -> @0xc3de0');
  assert.equal(branchTarget(0xc3e08), 0x908d0, 'bl GameData::GetSwitchProfile @0xc3e08');
  assert.equal(u32(0xc3e1c), 0xe3a00002, 'mov r0, #2 @0xc3e1c');
  assert.equal(u32(0xc3e20), 0xe3a01006, 'mov r1, #6 @0xc3e20 (ChangeFrame(2,6))');

  // comp 22 -> back button: ChangeFrame(3,4) (verb 3 return to CharMenu hub)
  assert.equal(branchTarget(0xc3c0c), 0xc3e30, 'comp 22 slot @0xc3c0c -> @0xc3e30');
  assert.equal(u32(0xc3e30), 0xe3a01004, 'mov r1, #4 @0xc3e30 (sub 4 CharMenu hub)');
  assert.equal(u32(0xc3e34), 0xe3a00003, 'mov r0, #3 @0xc3e34 (verb 3)');

  // comp 23 -> close button: ChangeFrame(4,2) (verb 4 TopState to GameFrame/MenuFrame)
  assert.equal(branchTarget(0xc3c10), 0xc3e54, 'comp 23 slot @0xc3c10 -> @0xc3e54');
  assert.equal(u32(0xc3e54), 0xe3a01002, 'mov r1, #2 @0xc3e54 (sub 2)');
  assert.equal(u32(0xc3e58), 0xe3a00004, 'mov r0, #4 @0xc3e58 (verb 4 TopState)');
});

/* ---------------- 3. Costume (2,17) CostumePageList: Locate & Identity ---------------- */

test('costume locate: CreateFrame @0x97f88 sub-index 17 builds CostumePageList @0x5e100 with UI scene 18 (18_COSTUME02)', () => {
  // CreateFrame jump table sub-index 17 is slot 0x97ff8 -> 0x984bc
  assert.equal(branchTarget(0x97ff8), 0x984bc, 'sub-index 17 arm @0x97ff8 -> @0x984bc');
  assert.equal(u32(0x984c0), 0xe3a00e75, 'mov r0, #0x750 @0x984c0');
  assert.equal(u32(0x984c8), 0xe280000c, 'add r0, r0, #0xc @0x984c8 (alloc 1884 bytes for CostumePageList)');
  assert.equal(branchTarget(0x984cc), 0x61514, 'bl malloc/new @0x984cc');
  assert.equal(branchTarget(0x984d4), 0x5e100, 'bl CostumePageList ctor @0x984d4');

  // Sub-index 16 builds CostumePageBase (ctor @0x59208, alloc 1000 bytes)
  assert.equal(branchTarget(0x97ff4), 0x984ec, 'sub-index 16 arm @0x97ff4 -> @0x984ec');
  assert.equal(u32(0x984f4), 0xe3a00ffa, 'mov r0, #0x3e8 @0x984f4 (alloc 1000 bytes for CostumePageBase)');
  assert.equal(branchTarget(0x98500), 0x59208, 'bl CostumePageBase ctor @0x98500');

  // Scene setup table at 0x98090: sub-index 17 uses scene 18 (18_COSTUME02), sub-index 16 uses scene 17 (17_COSTUME01)
  assert.equal(branchTarget(0x980dc), 0x981d4, 'scene setup arm 17 @0x980dc -> @0x981d4');
  assert.equal(u32(0x981d4), 0xe1a00004, 'mov r0, r4 @0x981d4');
  assert.equal(u32(0x981d8), 0xe3a01012, 'mov r1, #0x12 @0x981d8 (UI scene 18 18_COSTUME02)');
  assert.equal(branchTarget(0x980d8), 0x981e8, 'scene setup arm 16 @0x980d8 -> @0x981e8');
  assert.equal(u32(0x981e8), 0xe1a00004, 'mov r0, r4 @0x981e8');
  assert.equal(u32(0x981ec), 0xe3a01011, 'mov r1, #0x11 @0x981ec (UI scene 17 17_COSTUME01)');
});

test('costume scene: 18_COSTUME02 has 41 comps at byte offset 15937..16915 (size 978)', () => {
  const s = FIX.scenes.costumeList;
  assert.equal(s.name, '18_COSTUME02');
  assert.equal(s.compCount, 41);
  assert.equal(s.startOffset, 15937);
  assert.equal(s.endOffset, 16915);
  assert.equal(s.byteSize, 978);

  const nlen = SCENEBIN.readUInt8(s.startOffset);
  const name = SCENEBIN.subarray(s.startOffset + 1, s.startOffset + 1 + nlen).toString('latin1').replace(/\0/g, '');
  assert.equal(name, '18_COSTUME02');
  const compCount = SCENEBIN.readUInt8(s.startOffset + 1 + nlen + 1);
  assert.equal(compCount, 41);
});

/* ---------------- 4. Costume Equip Write & Readers ---------------- */

test('costume equip write: CPL_ChangeCostume @0x5d190 writes parts 0..3 via SetUserCostume @0x91020 to gd+0x2c (36 bytes); sets Mission 6', () => {
  // Sets user costume for parts 0, 1, 2, 3
  assert.equal(branchTarget(0x5d1e8), 0x91020, 'bl GameData::SetUserCostume part 0 @0x5d1e8');
  assert.equal(branchTarget(0x5d214), 0x91020, 'bl GameData::SetUserCostume part 1 @0x5d214');
  assert.equal(branchTarget(0x5d240), 0x91020, 'bl GameData::SetUserCostume part 2 @0x5d240');
  assert.equal(branchTarget(0x5d28c), 0x91020, 'bl GameData::SetUserCostume part 3 @0x5d28c');

  // SetUserCostume address: gd + 0x2c + charIndex * 4 + partIndex
  assert.equal(u32(0x91020), 0xe0801101, 'add r1, r0, r1, lsl #2 @0x91020 (charIndex * 4)');
  assert.equal(u32(0x91024), 0xe0812002, 'add r2, r1, r2 @0x91024 (+ partIndex)');
  assert.equal(u32(0x91028), 0xe5c2302c, 'strb r3, [r2, #0x2c] @0x91028 (store to gd+0x2c)');

  // Sets Mission 6 complete upon costume change!
  assert.equal(u32(0x5d2c4), 0xe3a01006, 'mov r1, #6 @0x5d2c4 (mission id 6)');
  assert.equal(u32(0x5d2c8), 0xe3a02001, 'mov r2, #1 @0x5d2c8 (mission switch = 1)');
  assert.equal(branchTarget(0x5d2d4), 0x92a48, 'bl GameData::SetMissionSwitch @0x5d2d4');
});

test('costume persistence: 36 bytes at gd+0x2c persisted to cos_c satellite file via FS_SaveCostumeData @0x8e0c0 (NOT in ROP4_SAVED_LANES)', () => {
  // FS_InitCostumeData zeroes 9 words = 36 bytes (gd+0x2c..0x4f)
  assert.equal(u32(0x8ce88), 0xe59f3038, 'ldr r3, [pc, #0x38] @0x8ce88');
  assert.equal(u32(0x8cea0), 0xe583204c, 'str r2, [r3, #0x4c] @0x8cea0 (last word zeroed)');

  // FS_LoadCostumeData loads 0x24 (36) bytes into gd+0x2c from cos_c
  assert.equal(u32(0x8d43c), 0xe3a02024, 'mov r2, #0x24 @0x8d43c (36 bytes load)');
  assert.equal(branchTarget(0x8d460), 0x3ed00, 'bl MX::desDecrypt @0x8d460');

  // FS_SaveCostumeData saves 0x24 (36) bytes from gd+0x2c to cos_c
  assert.equal(u32(0x8e0f0), 0xe3a05024, 'mov r5, #0x24 @0x8e0f0 (36 bytes save)');
  assert.equal(branchTarget(0x8e118), 0x3edb8, 'bl MX::desEncrypt @0x8e118');

  // ROP4_SAVED_LANES does NOT carry costume bytes (cos_c is a separate satellite file, like ot)
  assert.ok(!ROP4_SAVED_LANES.includes('costumeBytes4'), 'costumeBytes4 is NOT in checkpoint saved lanes (separate cos_c satellite)');
  assert.ok(!ROP4_SAVED_LANES.includes('cos_c'), 'cos_c is satellite file, not checkpoint lane');
});

test('costume unlock reader: GameData::GetHaveCostume @0x9136c reads 1-bit switches at gd+0x1802 (30 bits per char)', () => {
  // bitIndex = charIdx * 30 + setIdx * 6 + partIdx
  assert.equal(u32(0x9136c), 0xe3a0c006, 'mov ip, #6 @0x9136c (6 bits per set)');
  assert.equal(u32(0x91374), 0xe3a0201e, 'mov r2, #0x1e @0x91374 (30 bits per character)');
  // bank address: gd + 0x1802
  assert.equal(u32(0x9137c), 0xe2801b06, 'add r1, r0, #0x1800 @0x9137c');
  assert.equal(u32(0x91380), 0xe2811002, 'add r1, r1, #2 @0x91380 (gd + 0x1802)');
  assert.equal(branchTarget(0x91384), 0x8fefc, 'b GameData::GetBitSwitch @0x91384');
});

test('costume readers in-game: GameData::GetCostume @0x9110c alters room route sprites, face sprites, and hub sprites (charMirrorBytes4 UNTOUCHED)', () => {
  // GetCostume reads GetUserCostume @0x91030
  assert.equal(branchTarget(0x9115c), 0x91030, 'bl GameData::GetUserCostume @0x9115c');

  // EventMgr::LoadRouteChr @0x82b2c calls GetCostume for all 4 parts -> changes in-game room character sprites!
  assert.equal(branchTarget(0x82b2c), 0x9110c, 'bl GameData::GetCostume @0x82b2c in LoadRouteChr');
  assert.equal(branchTarget(0x82b48), 0xc978c, 'bl SpriteMgr::SP_GetCharSprIdx @0x82b48 in LoadRouteChr');

  // EventMgr::LoadFace @0x82e6c calls GetCostume for all 4 parts -> changes in-game face/bust sprites!
  assert.equal(branchTarget(0x82e6c), 0x9110c, 'bl GameData::GetCostume @0x82e6c in LoadFace');
  assert.equal(branchTarget(0x82e88), 0xc978c, 'bl SpriteMgr::SP_GetCharSprIdx @0x82e88 in LoadFace');

  // CharMenu::LoadCharSpr @0x502f8 calls GetCostume -> changes hub character sprite!
  assert.equal(branchTarget(0x502f8), 0x9110c, 'bl GameData::GetCostume @0x502f8 in LoadCharSpr');

  // charMirrorBytes4 is at gd+0x50 (2-bit MSB-first bank) and is UNTOUCHED by costume equip (gd+0x2c)
  assert.ok(ROP4_SAVED_LANES.includes('charMirrorBytes4'), 'charMirrorBytes4 is in checkpoint lanes (at gd+0x50, separate from costume gd+0x2c)');
});

test('costume touch: onReleasedComponent @0x5d508 routes comp 3 to back (3,16), 7..12 to set select, 32 to equip (changed), 34 to close (4,2)', () => {
  // Jump table base 0x5d530
  assert.equal(u32(0x5d510), 0xe2413003, 'sub r3, r1, #3 @0x5d510');
  assert.equal(u32(0x5d524), 0xe353001f, 'cmp r3, #0x1f @0x5d524 (comps 3..34)');
  assert.equal(u32(0x5d528), 0x908ff103, 'addls pc, pc, r3, lsl #2 @0x5d528 (table base 0x5d530)');

  // comp 3 (04_c_back) -> ChangeFrame(3, 16) to CostumePageBase, SFX 0x652
  assert.equal(branchTarget(0x5d530), 0x5d5b0, 'comp 3 slot @0x5d530 -> @0x5d5b0');
  assert.equal(u32(0x5d5b0), 0xe3a01010, 'mov r1, #0x10 @0x5d5b0 (sub 16 CostumePageBase)');
  assert.equal(u32(0x5d5b4), 0xe3a00003, 'mov r0, #3 @0x5d5b4 (verb 3 return)');
  assert.equal(u32(0x5d5d8), 0xe2811002, 'add r1, r1, #2 @0x5d5d8 (SFX 0x652)');

  // comps 7..11 (set01..05) -> Menu::SetCurSel @0x5d680
  for (let c = 7; c <= 11; c++) {
    const slot = 0x5d530 + (c - 3) * 4;
    assert.equal(branchTarget(slot), 0x5d680, `comp ${c} slot @${hx(slot)} -> @0x5d680`);
  }

  // comp 32 (changed / EQUIP) -> calls CPL_ChangeCostume @0x5d190, SFX 0x652
  assert.equal(branchTarget(0x5d5a4), 0x5d898, 'comp 32 slot @0x5d5a4 -> @0x5d898');
  assert.equal(branchTarget(0x5d898), 0x5d190, 'bl CostumePageList::CPL_ChangeCostume @0x5d898');
  assert.equal(u32(0x5d8b4), 0xe2811002, 'add r1, r1, #2 @0x5d8b4 (SFX 0x652)');

  // comp 34 (00_c_close) -> ChangeFrame(4, 2) (verb 4 TopState to GameFrame/MenuFrame), SFX 0x652
  assert.equal(branchTarget(0x5d5ac), 0x5d628, 'comp 34 slot @0x5d5ac -> @0x5d628');
  assert.equal(u32(0x5d63c), 0xe3a00004, 'mov r0, #4 @0x5d63c (verb 4 TopState)');
  assert.equal(u32(0x5d640), 0xe3a01002, 'mov r1, #2 @0x5d640 (sub 2)');
  assert.equal(u32(0x5d664), 0xe2811002, 'add r1, r1, #2 @0x5d664 (SFX 0x652)');
});

/* ---------------- 5. Port Disagreements & Defects (GREEN with "fix means") ---------------- */

test('port disagreements: (2,17) CostumePageList and (2,5) ProfileBase are NATIVE frames of the frame host (no placeholder landing)', () => {
  // CharMenu::onReleasedComponent comp 8 -> ClosePage -> ChangeFrame(2, 0x11) @0x4fd64 (CostumePageList @0x5e100, scene 18_COSTUME02) and
  // comps 9 / 12 -> ChangeFrame(2, 5) @0x506bc (ProfileBase @0xc4874) lead to the ported frames (src/ui/rop4/frames/{costume,profilebase}.js, replayed
  // against the shipped classes under Unicorn by tests/rop4-parity-notebook-{costume,profile}.test.js, mounted by src/ui/rop4/frontmount.js):
  // the old landing='placeholder' / 'mount = reported DIFF' pins described a port state the binary does not have.
  const costumeLanding = ROP4_CHARHUB_LANDINGS_ROP4['2,17'];
  assert.equal(costumeLanding.landing, 'native-frame');
  assert.equal(costumeLanding.nativeFrame, 'CostumePageList', 'frame 17 is CostumePageList @0x5e100 scene 18_COSTUME02 (CostumePageBase @0x59208 is sub 16)');
  assert.equal(costumeLanding.absentInPort, undefined);
  const profileLanding = ROP4_CHARHUB_LANDINGS_ROP4['2,5'];
  assert.equal(profileLanding.landing, 'native-frame');
  assert.equal(profileLanding.nativeFrame, 'ProfileBase');
  assert.equal(profileLanding.absentInPort, undefined);

  // DISAGREE 3: What a player sees tapping each hub button today:
  // - Profile: with default profileReader()=>0, player sees CM_PopupState(1) locked popup; with >0, sees placeholder
  assert.equal(ROP4_CHARHUB_LOCKED_POPUP_ROP4.popup, 'charhub-profile-locked');
  assert.match(ROP4_CHARHUB_LOCKED_POPUP_ROP4.arm, /CM_PopupState\(1\) @0x4fd80/);
  // - Costume: the hub lands on the native CostumePageList frame (asserted above)

  // DISAGREE 4: Persistence seam: cos_c (36 bytes at gd+0x2c) is completely unmodelled in save4.js
  assert.ok(!ROP4_SAVED_LANES.includes('costumeBytes4'),
    'DISAGREE: costume satellite cos_c (36 bytes at gd+0x2c) unmodelled in save4.js (fix means: add costume satellite load/save or lane)');
});

/* ---------------- 6. Phone-Case Blindness ---------------- */

test('phone-case blindness: headless cases test menu entries but never enter CharMenu or exercise Profile/Costume', () => {
  const mobileCases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-mobile.mjs'), 'utf8');

  // BLINDNESS 1: rop4MobileMenu verifies '컬렉션' exists in menu controls, but immediately taps '시작'
  // (the case now lists the whole native MenuFrame zone order, which still contains 컬렉션 right after 시작)
  assert.ok(mobileCases.includes("const NATIVE_MENU = ['시작', '컬렉션', '옵션',"), 'case checks menu contains 컬렉션');
  assert.ok(mobileCases.includes("await tapShellButton(ctx, '시작', 'mobile-menu-start-entry');"), 'case immediately taps 시작, never 컬렉션');

  // BLINDNESS 2: Zero headless cases tap comp 9/12 (Profile) or comp 8 (Costume)
  assert.ok(!mobileCases.includes("'charhub-profile'"), 'no headless test taps profile in charhub');
  assert.ok(!mobileCases.includes("'charhub-costume'"), 'no headless test taps costume in charhub');

  // BLINDNESS 3: Neither ProfileBase nor CostumePageList is ever exercised by headless suite
  assert.ok(!mobileCases.includes('CostumePageList'), 'CostumePageList never exercised headlessly');
  assert.ok(!mobileCases.includes('ProfileBase'), 'ProfileBase never exercised headlessly');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-qte-wired.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-qte-wired", async () => {
/**
 * RoP4 QTE presentation — wired over the existing headless model.
 *
 * Covers: staged def-2180 bytes + manifest extra (+ the 36-range census
 * intact), the def census (96 actions, relImages [0], SEQ table exact,
 * maxSeq pins), the win/lose card records 0x55/0x56 (children, extents,
 * extras), entry-0-only + sub range + the measured scale-identity scope,
 * the anchor at 400x240 and 800x480 from live disp words, phases + the four
 * layer ops per model state (all kinds), shake states/ranges/determinism,
 * fail-closed arms, paint (blank 0, live + card counts, independent recount,
 * L4 buffer-exact, the ONE host hook), input (decoder, acceptance, taps,
 * window, one-shot, timeout), and the headless driver path unchanged.
 * Ground: .analysis/rop4/spec-content/qte-build.md §1 (native decode).
 */

const DISP_400 = { origX: 0, origY: 0, scaleX: 400, scaleY: 240 };
const DISP_800 = { origX: 0, origY: 0, scaleX: 800, scaleY: 480 };
const qs = (over = {}) => ({
  xPct: 30, yPct: 40, kind: 0, aux: 1, winEvt: 1, loseEvt: 2, flag: false, active: true, ...over,
});

async function loadAssets() {
  const Q = await import("../../../src/packs/rop4/legacy-v1/render/qte.js");
  const { parseRoP4SpriteDef } = await import("../../../src/packs/rop4/render/spritedef.js");
  const defDoc = JSON.parse(readFileSync('public/assets4/defs/df2180_0.json', 'utf8'));
  const def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(defDoc.payloadB64, 'base64')));
  const pixels = JSON.parse(readFileSync('public/assets4/images/df2174_0.json', 'utf8'));
  return { Q, def, pixels };
}

// mock 2d ctx over a plain Uint8ClampedArray with call counters: this static
// test never touches a real canvas, so the getImageData below is fixture data.
function makeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const calls = { get: 0, put: 0 };
  return {
    calls,
    data,
    getImageData: (x, y, ww, hh) => {
      calls.get += 1;
      assert.equal(x, 0);
      assert.equal(y, 0);
      assert.equal(ww, w);
      assert.equal(hh, h);
      return { data: data.slice(), width: ww, height: hh };
    },
    putImageData: (img) => {
      calls.put += 1;
      data.set(img.data);
    },
  };
}

/** Independent recount of the disciplined predicate (alpha > 127 AND r+g+b > 30). */
function recountPainted(rgba, count) {
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    if (rgba[i * 4 + 3] > 127 && (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) > 30) n += 1;
  }
  return n;
}

test('rop4 qte-wired: staged def 2180 bytes + manifest extra, 36-range intact', () => {
  const manifest = JSON.parse(readFileSync('.analysis/rop4/assets/manifest.json', 'utf8'));
  const rec = manifest.records.find((r) => r.name === 'df2180_0');
  assert.equal(rec.size, 74898, 'analysis record size');
  assert.equal(rec.sha256, '0d36df93b84b2c22966a178d617b6e49cc86741451ba3e161e20131f6541c7f1');
  const doc = JSON.parse(readFileSync('public/assets4/defs/df2180_0.json', 'utf8'));
  const raw = Buffer.from(doc.payloadB64, 'base64');
  assert.equal(raw.length, 74898, 'staged raw bytes');
  assert.equal(createHash('sha256').update(raw).digest('hex'), rec.sha256, 'staged bytes == record bytes');
  assert.deepEqual(doc.record, { index: 1312, hash: 'e956d4c9', size: 74898, sha256: rec.sha256 });
  const staged = JSON.parse(readFileSync('public/assets4/defs/manifest.json', 'utf8'));
  assert.equal(staged.count, 36, 'range census count unmoved');
  assert.equal(staged.totalRawBytes, 107809, 'range census bytes unmoved');
  assert.equal(staged.exactEof, '36/36', 'range census exact-EOF unmoved');
  assert.equal(staged.records.length, 36, 'range census records unmoved');
  assert.deepEqual(staged.extra.ids, [2180], 'extra ids');
  assert.equal(staged.extra.count, 1, 'extra count');
  assert.equal(staged.extra.totalRawBytes, 74898, 'extra bytes');
  assert.equal(staged.extra.exactEof, '1/1', 'extra exact-EOF');
  assert.equal(staged.extra.records[0].actionCount, 96, 'extra actionCount');
  const img = JSON.parse(readFileSync('public/assets4/images/df2174_0.json', 'utf8'));
  assert.equal(img.children.length, 33, 'container df2174_0 children (pre-staged, untouched)');
});

test('rop4 qte-wired: def 2180 census + SEQ table exact + maxSeq pins', async () => {
  const { Q, def } = await loadAssets();
  assert.equal(def.actionCount, 96, '96 actions cover 0x55/0x56');
  assert.deepEqual([...def.relImages], [0], 'relImages [0] -> container 2174 (n=1 merger)');
  assert.equal(def.exactEof, true, 'exact-EOF');
  assert.equal(Q.ROP4_QTE_SEQ_COUNTS.length, 96, 'SEQ table length');
  for (let a = 0; a < 96; a += 1) {
    assert.equal(Q.ROP4_QTE_SEQ_COUNTS[a], def.actions[a].subs[0].seqs.length, `SEQ[${a}] == staged sub-0 count`);
  }
  const max = (a) => Q.ROP4_QTE_SEQ_COUNTS[a] - 1;
  assert.deepEqual(
    [max(0), max(0x12), max(0x13), max(0x45), max(0x55), max(0x56)],
    [4, 16, 19, 34, 14, 12],
    'timing maxSeq (windup 5, attack 17/20, synchro 35, cards 15/13)',
  );
  assert.deepEqual(
    [max(0x57), max(0x58), max(0x59), max(0x5a), max(0x5b), max(0x14), max(0x44), max(0x5c), max(0x5f)],
    [4, 31, 3, 34, 2, 37, 34, 0, 0],
    'prompt/gauge/plate maxSeq',
  );
  assert.deepEqual(
    [max(0x02), max(0x0b), max(0x18), max(0x25), max(0x36), max(0x43), max(0x46), max(0x53)],
    [4, 4, 15, 15, 2, 2, 34, 34],
    'keypad-prompt maxSeq (native-dead arms, decoded)',
  );
  assert.equal(Q.ROP4_QTE_WINDUP_TICKS, 15, 'windup 5x3');
  assert.equal(Q.ROP4_QTE_SYNCHRO_TICKS, 34, 'synchro 34 flat');
  assert.equal(Q.qteTimeoutTick(0, 1), 89, 'tap timeout 15+37*2');
  assert.equal(Q.qteTimeoutTick(0, 0), 52, 'tap timeout aux 0: 15+37');
  assert.equal(Q.qteTimeoutTick(3, 9), 34, 'synchro timeout ignores aux');
  assert.equal(Q.qteKindGroup(7), 3, 'kind group');
  assert.throws(() => Q.qteKindGroup(8), /0\.\.7/, 'kind gate (jump cmp #7 @0xc507c)');
});

test('rop4 qte-wired: cards 0x55/0x56 are def-2180 actions (children, extents, extras)', async () => {
  const { Q, def } = await loadAssets();
  assert.deepEqual({ ...Q.ROP4_QTE_CARD }, { win: 0x55, lose: 0x56 }, 'card actions ([+0x5e] := 0x55/0x56 @0xc4ec8/cc)');
  const win = def.actions[0x55].subs[0].seqs[0].frames.filter((f) => !f.blank);
  assert.deepEqual(
    win.map((f) => [f.sub, f.extentX, f.extentY]),
    [[3, -17, 0], [3, 16, 0], [5, -14, 1], [5, 14, 1]],
    'win entry face: subs + s16 extents (@0xd2818 @0xca02c/3c)',
  );
  assert.deepEqual(
    win.map((f) => [...f.extra]),
    [[100, 100, 0, 80, 16], [100, 100, 0, 80, 17], [100, 100, 0, 100, 16], [100, 100, 0, 100, 17]],
    'win entry face extras carried verbatim (scale 100/100 — shown exactly)',
  );
  const lose = def.actions[0x56].subs[0].seqs[0].frames.filter((f) => !f.blank);
  assert.deepEqual(
    lose.map((f) => [f.sub, f.extentX, f.extentY]),
    [[3, -17, 0], [3, 16, 0], [4, -14, 0], [4, 13, 0]],
    'lose entry face: subs + extents',
  );
  assert.ok(lose.every((f) => f.extra[0] === 100 && f.extra[1] === 100), 'lose entry face scale-100');
  assert.deepEqual([def.actions[0x55].subs[0].seqs.length, def.actions[0x56].subs[0].seqs.length], [15, 13]);
});

test('rop4 qte-wired: entry-0-only + sub range + scale-identity scope (measured)', async () => {
  const { def } = await loadAssets();
  let total = 0;
  let blank = 0;
  let childViolations = 0;
  let maxSub = -1;
  for (const a of def.actions) {
    for (const s of a.subs) {
      for (const q of s.seqs) {
        for (const f of q.frames) {
          total += 1;
          if (f.blank) {
            blank += 1;
            continue;
          }
          if (f.child !== 0) childViolations += 1;
          if (f.sub > maxSub) maxSub = f.sub;
        }
      }
    }
  }
  assert.equal(total, 7022, 'def frame census');
  assert.equal(blank, 788, '0x7f blanks (skipped @0xc9ffc)');
  assert.equal(childViolations, 0, 'every frame entry 0 (actionByte & 0x1f @0xca00c)');
  assert.equal(maxSub, 32, 'max staged-child sub < 33 (@0x9ad80 gate never skips on real data)');
  // Scale-identity scope: [total non-blank, scale-100/100] per shown action
  // (sub 0). Non-identity frames paint unscaled-opaque (NAMED); move-back
  // means: a transform follow-up moves these pairs deliberately.
  const SCALE_IDENTITY = new Map([
    [0x00, [32, 24]], [0x01, [8, 8]], [0x12, [136, 136]], [0x13, [160, 160]],
    [0x14, [684, 684]], [0x15, [576, 576]], [0x16, [576, 576]], [0x17, [486, 486]],
    [0x35, [4, 2]], [0x44, [70, 70]], [0x45, [52, 22]], [0x54, [24, 2]],
    [0x55, [60, 24]], [0x56, [56, 28]], [0x57, [12, 8]], [0x58, [64, 64]],
    [0x59, [14, 4]], [0x5a, [86, 64]], [0x5b, [6, 6]],
    [0x5c, [1, 1]], [0x5d, [1, 1]], [0x5e, [1, 1]], [0x5f, [1, 1]],
  ]);
  for (const [a, [wantTotal, wantIdent]] of SCALE_IDENTITY) {
    let tot = 0;
    let ident = 0;
    for (const q of def.actions[a].subs[0].seqs) {
      for (const f of q.frames) {
        if (f.blank) continue;
        tot += 1;
        if (f.extra[0] === 100 && f.extra[1] === 100) ident += 1;
      }
    }
    assert.deepEqual([tot, ident], [wantTotal, wantIdent], `action 0x${a.toString(16)} scale scope`);
  }
});

test('rop4 qte-wired: anchor math at 400x240 and 800x480 (live words, never baked)', async () => {
  const { Q } = await loadAssets();
  const at = (x, y, disp) => Q.qteAnchor4({ x, y, ...disp });
  assert.deepEqual({ ...at(30, 40, DISP_400) }, { x: 120, y: 96 }, 'scene-53 gauntlet case at 400x240');
  assert.deepEqual({ ...at(30, 40, DISP_800) }, { x: 240, y: 192 }, 'same case at 800x480 (no baked dims)');
  assert.deepEqual(
    { ...at(30, 40, { origX: 10, origY: 20, scaleX: 400, scaleY: 240 }) },
    { x: 130, y: 116 },
    'nonzero origin adds (@0xc5614/18)',
  );
  assert.deepEqual({ ...at(-10, 40, DISP_400) }, { x: -40, y: 96 }, 'negative pct truncates toward zero');
  assert.deepEqual({ ...at(1, 1, DISP_400) }, { x: 4, y: 2 }, 'trunc, not round (399/400/100)');
  assert.deepEqual({ ...at(1, 1, { origX: 0, origY: 0, scaleX: 399, scaleY: 239 }) }, { x: 3, y: 2 });
  const a = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(), frame: 0 });
  const b = Q.buildRoP4QtePlan({ w: 800, h: 480, disp: DISP_800, qteState: qs(), frame: 0 });
  assert.deepEqual({ ...a.anchor }, { x: 120, y: 96 }, 'plan anchor 400x240');
  assert.deepEqual({ ...b.anchor }, { x: 240, y: 192 }, 'plan anchor 800x480');
  assert.notDeepEqual({ ...a.anchor }, { ...b.anchor }, 'same model, different live words');
  assert.deepEqual({ ...a.layers[0] }, { ...a.layers[0], x: 120, y: 96 }, 'layer base = anchor (no shake, kind 0)');
});

test('rop4 qte-wired: phases + four layers per model state (all kinds)', async () => {
  const { Q } = await loadAssets();
  const layers = (kind, aux, frame, over = {}) => {
    const p = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ kind, aux, ...over }), frame });
    return { phase: p.phase, verdict: p.verdict, card: p.card ? p.card.action : null, layers: p.layers.map((l) => (l.on ? `${l.action.toString(16)}/${l.seq}` : 'off')) };
  };
  // Tap kind 0, aux 1 (L = 2): windup [0,15), attack [15,89), timeout 89.
  assert.deepEqual(layers(0, 1, 0), { phase: 0, verdict: null, card: null, layers: ['0/0', 'off', '57/0', '5c/0'] });
  assert.deepEqual(layers(0, 1, 13).layers, ['0/0', 'off', '57/0', '5c/0'], 'windup wrap (raw 5 > 4 -> 0 @0xc9f9c)');
  assert.deepEqual(layers(0, 1, 15), { phase: 1, verdict: null, card: null, layers: ['12/0', 'off', '57/4', '5c/0'] });
  assert.deepEqual(layers(0, 1, 16).layers, ['12/1', 'off', '57/4', '5c/0'], 'tap L3 static max (SEQ[0x57]-1 @0xc4e70)');
  assert.deepEqual(layers(0, 1, 48).layers[0], '12/0', '0x12 last loop wraps (raw 17 > 16)');
  assert.deepEqual(layers(0, 1, 49).layers[0], '13/0', '0x12->0x13 flip at 17L (n=34)');
  assert.deepEqual(layers(0, 1, 88).layers[0], '13/0', '0x13 last loop wraps');
  assert.deepEqual(layers(0, 1, 89), { phase: 2, verdict: 'lose', card: 0x56, layers: ['56/0', 'off', 'off', 'off'] });
  // Synchro kind 7: no windup, 34-tick window, L = frame.
  assert.deepEqual(layers(7, 1, 5), { phase: 1, verdict: null, card: null, layers: ['45/5', '44/0', '5a/5', '5f/0'] });
  assert.deepEqual(layers(7, 1, 33).layers[0], '45/33', 'raw 33 < max 34 — no wrap in-window');
  assert.deepEqual(layers(7, 1, 34).verdict, 'lose', 'synchro timeout at 34 (@0xc546c)');
  assert.deepEqual(layers(3, 5, 0).layers, ['45/0', '44/0', '5a/0', '5f/0'], 'synchro starts in phase 1 (@0xc56f8)');
  // Mash kind 5, hold kind 2, tap kind 4 (L2 arms + gauge base).
  assert.deepEqual(layers(5, 1, 50).layers, ['13/1', '14/0', '59/3', '5d/0']);
  assert.deepEqual(layers(4, 1, 20).layers, ['12/3', 'off', '57/4', '5c/0'], 'tap kinds never show L2');
  assert.deepEqual(layers(1, 1, 10), { phase: 0, verdict: null, card: null, layers: ['0/4', '1/0', '57/4', '5d/0'] });
  assert.deepEqual(layers(2, 1, 20).layers, ['12/3', '14/0', '58/8', '5e/0']);
  assert.deepEqual(layers(6, 1, 89).verdict, 'lose', 'hold timeout 15+37L');
  // Verdict paths: flag -> win card, expired -> lose card (VM DIFF), combo never shows.
  const win = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ flag: true }), frame: 20 });
  assert.deepEqual({ ...win.card }, { action: 0x55, seq: 0, verdict: 'win', via: 'flag' });
  assert.deepEqual(win.layers.map((l) => (l.on ? l.action : -1)), [0x55, -1, -1, -1], 'ph2: L1 card, rest off');
  const lose = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ expired: true }), frame: 3 });
  assert.deepEqual({ ...lose.card }, { action: 0x56, seq: 0, verdict: 'lose', via: 'expired' });
  assert.equal(win.combo, null, 'combo needs pressCount (NAMED)');
  assert.equal(layers(0, 1, 16).card, null, 'no card while live');
  assert.throws(
    () => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ flag: true, expired: true }), frame: 0 }),
    /mutually exclusive/,
    'flag+expired contradicts [+0x6e] (one byte @0xc49d0)',
  );
});

test('rop4 qte-wired: shake states, ranges, determinism', async () => {
  const { Q } = await loadAssets();
  const shk = (kind, frame, over = {}) => {
    const p = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ kind, ...over }), frame });
    return p.shake;
  };
  for (const kind of [0, 1, 2, 3]) {
    for (const frame of [0, 5, 15, 16, 50, 88]) {
      assert.deepEqual({ ...shk(kind, frame) }, { x: 0, y: 0, lo: 0, hi: 0 }, `kind ${kind} F${frame}: never shakes`);
    }
  }
  assert.deepEqual({ ...shk(4, 10) }, { x: 0, y: 0, lo: 0, hi: 0 }, 'kind 4 windup: no shake (phase gate @0xc4aa0)');
  assert.deepEqual({ ...shk(6, 89) }, { x: 0, y: 0, lo: 0, hi: 0 }, 'phase 2: no shake');
  const s41 = shk(4, 20);
  assert.deepEqual([s41.lo, s41.hi], [-1, 1], '0x12 arm range (@0xc4cc8-@0xc4cd0)');
  assert.ok(s41.x >= -1 && s41.x <= 1 && s41.y >= -1 && s41.y <= 1, '0x12 values in range');
  const s52 = shk(5, 50);
  assert.deepEqual([s52.lo, s52.hi], [-4, 4], '0x13 arm range (@0xc4cd4-@0xc4ce4)');
  assert.ok(s52.x >= -4 && s52.x <= 4 && s52.y >= -4 && s52.y <= 4, '0x13 values in range');
  const s7 = shk(7, 5);
  assert.deepEqual([s7.lo, s7.hi], [-1, 1], 'kind 7 unconditional arm (@0xc4cc0)');
  assert.deepEqual({ ...shk(4, 20) }, { ...s41 }, 'deterministic per frame (labeled hash)');
  const seen = new Set();
  for (let f = 15; f < 89; f += 1) {
    const s = shk(5, f);
    assert.ok(s.x >= -4 && s.x <= 4 && s.y >= -4 && s.y <= 4, `F${f} in range`);
    seen.add(`${s.x},${s.y}`);
  }
  assert.ok(seen.size > 4, `hash varies over the sweep (${seen.size} distinct)`);
});

test('rop4 qte-wired: resolve frames + tap region (entry-0, sub select, inclusive AABB)', async () => {
  const { Q, def, pixels } = await loadAssets();
  const assets = { def, pixels };
  const plan = (over = {}, frame = 0) => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(over), frame });
  const region = (p) => Q.qteTapRegion(Q.resolveRoP4QteLayers(p, assets));
  const winup = Q.resolveRoP4QteLayers(plan({}, 0), assets);
  assert.deepEqual(
    winup.map((l) => [l.layer, l.action, l.seq, l.frames.length]),
    [[0, 0x00, 0, 0], [2, 0x57, 0, 0], [3, 0x5c, 0, 1]],
    'windup F0: only the kind plate has pixels (L1/L2 sequences all-blank @0xc9ffc)',
  );
  assert.deepEqual(
    winup[2].frames.map((f) => [f.sub, f.x, f.y, f.w, f.h]),
    [[25, 121, 147, 29, 10]],
    'plate frame = anchor + s16 extents (30*400/100, 40*240/100; @0xca02c/3c)',
  );
  const atk = Q.resolveRoP4QteLayers(plan({}, 20), assets);
  assert.deepEqual(atk.map((l) => [l.layer, l.action, l.frames.length]), [[0, 0x12, 8], [2, 0x57, 2], [3, 0x5c, 1]], 'attack F20: L1+L3+L4');
  assert.equal(atk.reduce((n, l) => n + l.skippedBlank, 0), 2, '0x7f blanks skipped (@0xc9ffc)');
  assert.ok(atk.every((l) => l.skippedOob === 0), 'maxSub 32 < 33 -> no OOB skip on real data');
  const r = region(plan({}, 20));
  assert.deepEqual({ ...r }, { x: 85, y: 61, w: 85, h: 96 }, 'region = inclusive union of resolved blits');
  assert.equal(Q.qteRegionContains(r, 85, 61), true, 'near edge inclusive');
  assert.equal(Q.qteRegionContains(r, 85 + r.w, 61 + r.h), true, 'FAR edge inclusive (@0x97e38-44/@0x97e64-70)');
  assert.equal(Q.qteRegionContains(r, 85 + r.w + 1, 61), false, 'one past the far edge excluded');
  assert.equal(Q.qteRegionContains(null, 0, 0), false, 'no region -> false');
  const cardRegion = region(plan({ flag: true }, 20));
  assert.deepEqual(
    { ...cardRegion },
    { x: 103, y: 96, w: 66, h: 67 },
    'win-card entry face resolves subs 3/5 (@0x55)',
  );
});

test('rop4 qte-wired: paint (blank 0, per-blit counts, independent recount, L4 buffer-exact)', async () => {
  const { Q, def, pixels } = await loadAssets();
  const assets = { def, pixels };
  const emptyPlan = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: null, frame: 0 });
  const blankCtx = makeCtx(400, 240);
  assert.deepEqual({ ...Q.paintRoP4Qte(blankCtx, emptyPlan, assets) }, { painted: 0, blits: 0, skippedBlank: 0, skippedOob: 0, via: 'no-qte' }, 'no object -> no draw');
  assert.deepEqual(blankCtx.calls, { get: 0, put: 0 }, 'empty plan never touches the ctx (native draw never called)');
  const paintedAt = (over, frame) => {
    const ctx = makeCtx(400, 240);
    const s = Q.paintRoP4Qte(ctx, Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(over), frame }), assets);
    return { s, ctx };
  };
  const windup = paintedAt({}, 0);
  assert.deepEqual(windup.s, { painted: 130, blits: 1, skippedBlank: 12, skippedOob: 0, via: 'windup' }, 'windup F0');
  assert.equal(windup.ctx.calls.get, 1, 'one getImageData');
  assert.equal(windup.ctx.calls.put, 1, 'one putImageData');
  assert.equal(recountPainted(windup.ctx.data, 400 * 240), 130, 'L4 buffer-exact (single blit, no overlap)');
  let minX = 400;
  let minY = 240;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < 240; y += 1) {
    for (let x = 0; x < 400; x += 1) {
      const o = (y * 400 + x) * 4;
      if (windup.ctx.data[o + 3] > 127 && (windup.ctx.data[o] + windup.ctx.data[o + 1] + windup.ctx.data[o + 2]) > 30) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  // [tick-fix] audit H9: the QTE plate pixels land in the CENTRED box (anchor - half cell, @0xca17c/@0x6835c/@0x68368; was the raw top-left [121,147,149,156])
  assert.deepEqual([minX, minY, maxX, maxY], [107, 142, 135, 151], 'plate pixels land in the centred box (no over-paint)');
  const atk = paintedAt({}, 20);
  assert.deepEqual(atk.s, { painted: 4918, blits: 11, skippedBlank: 2, skippedOob: 0, via: 'attack' }, 'attack F20: three layers');
  const atkRecount = recountPainted(atk.ctx.data, 400 * 240);
  assert.ok(atkRecount > 0 && atkRecount <= atk.s.painted, `independent recount ${atkRecount} <= per-blit painted ${atk.s.painted} (overlap aggregated)`);
  const syn = paintedAt({ kind: 7 }, 5);
  assert.deepEqual(syn.s, { painted: 2235, blits: 5, skippedBlank: 6, skippedOob: 0, via: 'synchro-window' }, 'synchro F5: L1 blank, L2/L3/L4 show');
  const win = paintedAt({ flag: true }, 20);
  assert.deepEqual(win.s, { painted: 1782, blits: 4, skippedBlank: 2, skippedOob: 0, via: 'flag' }, 'win card 0x55 entry face (4 frames)');
  const timeout = paintedAt({}, 300);
  assert.deepEqual(timeout.s, { painted: 1852, blits: 4, skippedBlank: 4, skippedOob: 0, via: 'timeout' }, 'timeout lose card 0x56');
  // ONE host hook: build + paint, same summary as paintRoP4Qte alone.
  const hook = Q.paintRoP4QtePostRender(makeCtx(400, 240), { w: 400, h: 240, disp: DISP_400, qteState: qs(), frame: 20 }, assets);
  assert.deepEqual({ ...hook.summary }, { ...atk.s }, 'paintRoP4QtePostRender == build + paint');
  assert.equal(hook.plan.via, 'attack', 'hook carries the plan');
  // Fail-closed: live QTE without live words / without assets.
  assert.throws(
    () => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: null, qteState: qs(), frame: 0 }),
    /live disp words required/,
    'no disp -> throw (never a baked anchor)',
  );
  assert.throws(
    () => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: { origX: 0, origY: 0, scaleX: 400 }, qteState: qs(), frame: 0 }),
    /scale Y/,
    'missing scaleY word -> throw',
  );
  assert.throws(() => Q.paintRoP4Qte(makeCtx(400, 240), Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(), frame: 20 }), { def, pixels: { children: [] } }), /33 children/, 'wrong container -> throw');
  assert.throws(() => Q.paintRoP4Qte({}, Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(), frame: 20 }), assets), /getImageData/, 'non-canvas ctx -> throw');
});

test('rop4 qte-wired: input (decoder, acceptance, taps, window, one-shot, timeout)', async () => {
  const { Q, def, pixels } = await loadAssets();
  const U = await import("../../../src/packs/rop4/legacy-v1/ui/qte.js");
  const { QteSession } = await import("../../../src/packs/rop4/core/minigames/host.js");
  const assets = { def, pixels };
  const plan = (over = {}, frame = 20) => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(over), frame });
  const resolved = (p) => Q.resolveRoP4QteLayers(p, assets);
  const mount = () => {
    const session = new QteSession();
    session.start({ xPct: 30, yPct: 40, kind: 0, aux: 1, winEvt: 27, loseEvt: 5 });
    return session;
  };
  const resolve = (s) => (bool) => { s.flag = bool; return s.finish(); };
  // UM_getKeyValue @0xd28cc + isPressRightKey @0xc49ec, exactly.
  assert.equal(U.qteKeyValue(0), 0, 'key <= 1 -> 0 (@0xd28cc-d4)');
  assert.equal(U.qteKeyValue(1), 0);
  assert.equal(U.qteKeyValue(128), 7, 'numerals are bitmasks 2^7..(@0xc4a54-74)');
  assert.equal(U.qteKeyValue(1024), 10);
  assert.equal(U.qteNumeralTarget(128), 0, 'decoder - 7 (target 0)');
  assert.equal(U.qteAcceptsKey({ targetKey: 0 }, 128), true, 'numeral target match');
  assert.equal(U.qteAcceptsKey({ targetKey: 0 }, 256), false, 'wrong numeral');
  assert.equal(U.qteAcceptsKey({ targetKey: 10 }, 8), true, 'UP -> 10 (@0xc4a14)');
  assert.equal(U.qteAcceptsKey({ targetKey: 11 }, 2), true, 'DOWN -> 11 (@0xc4a28)');
  assert.equal(U.qteAcceptsKey({ targetKey: 12 }, 4), true, 'LEFT -> 12 (@0xc4a34)');
  assert.equal(U.qteAcceptsKey({ targetKey: 13 }, 1), true, 'RIGHT -> 13 (@0xc4a40)');
  assert.equal(U.qteAcceptsKey({ targetKey: 10 }, 1), false, 'RIGHT is not UP');
  assert.equal(U.qteAcceptsKey({ targetKey: null }, 8), false, 'keypad without targetKey fails closed (VM DIFF)');
  assert.equal(U.qteAcceptsKey({ targetKey: 0 }, 0x10), true, 'touch 0x10 accepted unconditionally (@0xc4a00)');
  assert.equal(U.qteAcceptsKey({ targetKey: 0 }, 0x40000), false, '0x40000 ignored (@0xc5068)');
  assert.equal(U.qteTimedOut({ kind: 0, aux: 1, frame: 88 }), false, 'before timeout');
  assert.equal(U.qteTimedOut({ kind: 0, aux: 1, frame: 89 }), true, 'tap timeout 15+37*2 (@0xc5334-50)');
  assert.equal(U.qteTimedOut({ kind: 3, aux: 9, frame: 34 }), true, 'synchro timeout 34 ignores aux (@0xc546c)');
  // Tap acceptance through the region + window, routing into the ONE latch.
  const session = mount();
  const driver = Q.mountQteDriver(session, resolve(session));
  const atkPlan = plan();
  const atkResolved = resolved(atkPlan);
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(session), plan: atkPlan, resolved: atkResolved, x: 100, y: 100, driver }).accepted, true, 'tap in the drawn bounds accepted');
  assert.equal(session.flag, true, 'tap latched via the SAME model cell');
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(session), plan: atkPlan, resolved: atkResolved, x: 100, y: 100, driver }).reason, 'already-latched', 're-press refused (synchro one-shot analogue)');
  assert.deepEqual({ ...driver.commit() }.win, true, 'committed WIN from the tapped latch');
  assert.equal(session.dispatches[0].event, 27, 'win routes to da (@0xc49d8)');
  assert.throws(() => driver.commit(), /exactly once/, 'verdict commits once');
  // Outside region / wrong window / no driver never verdict.
  const s2 = mount();
  const d2 = Q.mountQteDriver(s2, resolve(s2));
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(s2), plan: atkPlan, resolved: atkResolved, x: 10, y: 10, driver: d2 }).reason, 'outside-region', 'outside the drawn bounds refused (@0x97e24)');
  assert.equal(s2.flag, false, 'no latch from a refused tap');
  const windupPlan = plan({}, 0);
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(s2), plan: windupPlan, resolved: resolved(windupPlan), x: 130, y: 150, driver: d2 }).reason, 'window-not-open', 'tap kind before phase 1 refused (@0xc50a8)');
  const closedPlan = plan({}, 300);
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(s2), plan: closedPlan, resolved: resolved(closedPlan), x: 100, y: 100, driver: d2 }).reason, 'window-closed', 'phase 2 refused');
  assert.equal(U.acceptRoP4QteTap({ qteState: { active: false, finish() {} }, plan: atkPlan, resolved: atkResolved, x: 100, y: 100, driver: d2 }).reason, 'no-qte', 'inactive model');
  // Key acceptance: only the banked targetKey verdicts; routes the same latch.
  const s3 = mount();
  const d3 = Q.mountQteDriver(s3, resolve(s3));
  assert.equal(U.acceptRoP4QteKey({ qteState: Q.describeQte(s3), plan: atkPlan, key: 8, targetKey: null, driver: d3 }).reason, 'no-target-key', 'keypad without targetKey fails closed');
  assert.equal(U.acceptRoP4QteKey({ qteState: Q.describeQte(s3), plan: atkPlan, key: 256, targetKey: 0, driver: d3 }).reason, 'wrong-key', 'wrong numeral');
  assert.equal(U.acceptRoP4QteKey({ qteState: Q.describeQte(s3), plan: atkPlan, key: 128, targetKey: 0, driver: d3 }).accepted, true, 'right numeral routes into the latch');
  assert.equal(s3.flag, true, 'key path latched the model');
  // Timeout path: expire + commit -> LOSE to db, no model mutation by the paint.
  const s4 = mount();
  const d4 = Q.mountQteDriver(s4, resolve(s4));
  assert.equal(s4.active, true);
  Q.paintRoP4Qte(makeCtx(400, 240), Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: Q.describeQte(s4), frame: 300 }), assets);
  assert.equal(s4.flag, false, 'the paint READS the model and never decides');
  assert.equal(U.qteTimedOut({ kind: s4.kind, aux: s4.aux, frame: 300 }), true);
  d4.expire();
  assert.equal(d4.commit().win, false, 'timeout commits LOSE');
  assert.equal(s4.dispatches[0].event, 5, 'lose routes to db (@0xc49dc)');
});

test('rop4 qte-wired: headless resolveQte path unchanged (one verdict, no double-finish)', async () => {
  const Q = await import("../../../src/packs/rop4/legacy-v1/render/qte.js");
  const { QteSession } = await import("../../../src/packs/rop4/core/minigames/host.js");
  const start = () => {
    const s = new QteSession();
    s.start({ xPct: 30, yPct: 40, kind: 0, aux: 1, winEvt: 27, loseEvt: 5 });
    return s;
  };
  // The presentation driver used by src/ui/rop4/qte.js commits the SAME cell
  // the headless resolveQte samples; finish() latches exactly once.
  const winSession = start();
  const winCtl = Q.mountQteDriver(winSession, (bool) => {
    winSession.flag = bool;
    return winSession.finish();
  });
  winCtl.tap();
  const winOut = winCtl.commit();
  assert.equal(winOut.win, true);
  assert.equal(winOut.out.event, 27, 'da on tap (@0xc49d8)');
  assert.equal(winSession.resolveCount, 1, 'finish latched once');
  assert.equal(winSession.active, false, 'FreeQTE drains the slot');
  assert.equal(winSession.finish(), null, 'second finish is a no-op (one-shot latch)');
  assert.equal(winSession.dispatches.length, 1);
  const loseSession = start();
  const loseCtl = Q.mountQteDriver(loseSession, (bool) => {
    loseSession.flag = bool;
    return loseSession.finish();
  });
  loseCtl.expire();
  const loseOut = loseCtl.commit();
  assert.equal(loseOut.win, false);
  assert.equal(loseOut.out.event, 5, 'db on timeout (@0xc49dc)');
  assert.equal(loseSession.resolveCount, 1);
  assert.deepEqual(
    [Q.describeQte(winSession).kind, Q.describeQte(winSession).xPct, Q.describeQte(winSession).yPct],
    [0, 30, 40],
    'describe() stays a live read (op38 operands untouched)',
  );
});

// P4-C07 (qte-002, B-S00 / B-S02 hand-offs): the VM side of the clock arms that meet a live QTE and of the verdict.
// Native (unicorn on the shipped banks, B-S03 design §1.5): the QTE leg's DrawTimer (sb = 0, EventMgr::PostRender @0x8a748)
// has no QTE sub-arm on the zero path, so TimerGameOver @0x921d8 turns the clock off and CheckAndDoEvent(-1, 3) queues event
// 3 behind the live latch-38 park (TickMovie case 38 @0x8715c holds while [ev+0xba] != 0); the verdict (EventMgr::Process:
// TimerPause(1) @0x8ad7c, FreeQTE @0x8ad84, CheckAndDoEvent @0x8ad98) appends da / db and releases the park: event 3 runs
// first (scene 151). Markers: event 3 = op36(3), da = op36(8), db = op36(9).
async function c07Session(id, chunk0, extra = {}) {
  const { RoP4GameSession } = await import("../../../src/packs/rop4/core/vm.js");
  const chunks = [];
  for (let i = 0; i < 12; i += 1) chunks.push({ id: i, hex: '11' });
  chunks[0] = { id: 0, hex: chunk0 };
  chunks[3] = { id: 3, hex: '2403' };
  chunks[8] = { id: 8, hex: '2408' };
  chunks[9] = { id: 9, hex: '2409' };
  for (const [k, v] of Object.entries(extra)) chunks[Number(k)] = { id: Number(k), hex: v };
  const session = new RoP4GameSession({
    maps: [{
      id, imageId: 0, doors: [], functions: { count: 12, chunks },
      conditions: { count: 12, chunks: Array.from({ length: 12 }, (_, i) => ({ id: i, hex: i.toString(16).padStart(2, '0') })) },
      strings: { count: 0, entries: [] },
    }],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
  session.loadMap(id);
  return session;
}
const QTE38 = '263c3204010809'; // op38: x 60, y 50, kind 4, aux 1, da 8, db 9
const qteMarkers = (fx) => fx.filter((e) => e.type === 'menuByte').map((e) => e.operands[0]);

test('rop4 qte-wired P4-C07 (qte-002): a zero expiry during a live QTE turns the clock off and queues event 3 behind the QTE; the verdict runs event 3, then db', async () => {
  const s = await c07Session(770, '2c3c0000' + QTE38); // op44(60 s, show 0) + op38
  assert.equal(s.wait, 'qte');
  s.tick(10000); // the QTE runs the chapter clock (QTE::proc's TimerPause(0) @0xc55ac)
  const mark = s.effects.length;
  s.tick(70000); // remaining 0: DrawTimer(sb = 0) @0x8a748 -> the zero arm -> TimerGameOver @0x921d8
  const t = s.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, s.timerShow4], [0, 0, 0], 'TimerOff @0x921e0');
  assert.deepEqual([s.wait, s.qte !== null], ['qte', true], 'the QTE object and its latch-38 park live on');
  assert.deepEqual(s.funcQueue.map((e) => [e.id, e.pc]), [[3, 0]], 'event 3 is queued, not run (@0x9fea0; hold @0x87168)');
  assert.deepEqual(qteMarkers(s.effects.slice(mark)), []);
  assert.equal(s.rop4PendingGoto, null);
  s.tick(70033);
  s.tick(70066);
  assert.deepEqual([s.wait, s.funcQueue.length], ['qte', 1], 'held while the prompt lives');
  const mark2 = s.effects.length;
  s.resolveQte(false); // the prompt timed out: db
  assert.deepEqual(s.effects.slice(mark2).filter((e) => e.type === 'qteVerdict').map((e) => [e.win, e.event]), [[false, 9]]);
  assert.deepEqual(qteMarkers(s.effects.slice(mark2)), [3, 9], 'unicorn scene 151: event 3 first, the db token behind it');
  assert.deepEqual([s.wait, s.funcQueue.length], [null, 0]);
});

test('rop4 qte-wired P4-C07: the verdict pauses the chapter clock (TimerPause(1) @0x8ad7c); committed in a frame\'s Process it holds that frame\'s resume', async () => {
  const s = await c07Session(771, '2c3c0000' + QTE38);
  s.tick(10000);
  s.tick(15000);
  const t = s.game.insTimer4;
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs], [0, 0, 10000]);
  s.tick(15000, { hostProcess: () => s.resolveQte(true) }); // da ends at once: the room is idle inside the verdict frame
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs, s.wait], [1, 5000, 10000, null], 'folded at 15000, not resumed by the closing gate');
  s.tick(15033); // the next frame's state-3 Process: AllTimerPause(0) @0x96850
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 15033, 5000]);
  assert.equal(s.timerRemain4(15066), 54967, 'the B-S02 run-D arithmetic: TimerPause @0x91cd8 is the routine FinishMiniGame calls');
});

test('rop4 qte-wired P4-C07: a verdict committed in the expiry frame\'s Process wins over that frame\'s DrawTimer; the idle room\'s zero arm follows', async () => {
  const s = await c07Session(772, '2c3c0000' + QTE38);
  s.tick(10000);
  const mark = s.effects.length;
  s.tick(70000, { hostProcess: () => s.resolveQte(false) });
  const fx = s.effects.slice(mark).filter((e) => ['qteVerdict', 'timerExpiry', 'menuByte'].includes(e.type));
  assert.deepEqual(fx.map((e) => [e.type, e.via ?? null, e.event ?? e.operands[0]]), [
    ['qteVerdict', null, 9],
    ['menuByte', 'op36', 9],
    ['timerExpiry', 'drawTimerHandoff', 3],
  ], 'EventMgr::Process @0x8ad98 dispatches db; db ends (state 3), so GameFrame::PostRender state 3 DrawTimer @0x9653c takes the zero arm');
  assert.deepEqual([s.rop4PendingGoto, s.wait], [3, 'yield'], 'the idle-room TimerGameOver keeps its deferred tail');
  const mark2 = s.effects.length;
  s.tick(70033);
  assert.deepEqual(qteMarkers(s.effects.slice(mark2)), [3]);
});

test('rop4 qte-wired P4-C07: a verdict chunk that parks gets CheckAndDoEvent\'s pass and the PreRender pass of the verdict frame (op16(3) reads 2)', async () => {
  const s = await c07Session(773, QTE38, { 9: '1003' + '2409' }); // db = op16(3) + op36(9)
  s.tick(1000, { hostProcess: () => s.resolveQte(false) });
  assert.deepEqual([s.wait, s.delayTicks], ['delay', 2], 'TickEvent @0x88ee4 runs db to op16(3); PreRender @0x8a958 counts it (@0x87104)');
  s.tick(1033);
  const mark = s.effects.length;
  s.tick(1066);
  assert.deepEqual(qteMarkers(s.effects.slice(mark)), [9], 'released two frames after the verdict frame');
});

test('rop4 qte-wired P4-C07: a verdict whose da / db the bank lacks only releases the park; event 3, queued by the clock, takes the frame\'s own pass (op16(3) reads 3)', async () => {
  // op44(60 s) + op38 whose db (20) has no condition chunk: Scripts::getToken @0x9fa74 -> null, DoEvent returns 0 and
  // CheckAndDoEvent returns at @0x88edc with no TickEvent (shipped: system bank 378 f11 db 17). Event 3 = op16(3) + op36(3).
  const s = await c07Session(774, '2c3c0000' + '263c3204010814', { 3: '1003' + '2403' });
  s.tick(10000);
  s.tick(70000); // the zero arm: TimerOff, event 3 queued behind the live QTE
  assert.deepEqual([s.wait, s.funcQueue.map((e) => [e.id, e.pc])], ['qte', [[3, 0]]]);
  s.tick(70033, { hostProcess: () => s.resolveQte(false) }); // the prompt timed out in this frame's Process: db 20 misses
  assert.deepEqual(s.effects.filter((e) => e.type === 'qteVerdict').map((e) => [e.win, e.event]), [[false, 20]]);
  assert.deepEqual([s.wait, s.delayTicks], ['delay', 3],
    'PreRender\'s TickEvent @0x8a958 releases latch 38 and runs event 3 to op16(3) in this frame; nothing counted it yet (2 = one pass early)');
  const mark = s.effects.length;
  s.tick(70066);
  s.tick(70099);
  assert.deepEqual(qteMarkers(s.effects.slice(mark)), []);
  s.tick(70132);
  assert.deepEqual(qteMarkers(s.effects.slice(mark)), [3], 'TickMovie case 16 @0x87104 releases three frames after the verdict frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
