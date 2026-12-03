// Consolidated unit suite (14 source files): tests/unit/rop1/rop1-vm-host-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { withFileDescriptor } from '../../../scripts/lib/node-resources.mjs';
import { choiceRequestFor, isChoiceSoftkeyPoint, isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../../../src/game/native-choice-host.js';
import { disassembleItem, disassemblyFor, INVENTORY_CAPACITY, isRoomIdle, resolveSceneLayout } from '../../../src/game/player-actions.js';
import { ROP1_PACK } from '../../../src/game/registry.js';
import { BRANCH_MARKER, CONDITION_CODE_MAX, CONDITION_WIDTHS, conditionWidth, createUnsupportedOpcodeError, decodeConditions, decodeFunctionChunk, decodeFunctions, FUNCTION_OPCODE_MAX, FUNCTION_WIDTHS, functionWidth, MAX_CONDITION_DEPTH, MAX_CONDITION_NODES, parseConditionChunk, parseScript, SCRIPT_CUMULATIVE_LIMIT, ScriptDecodeError, Token } from '../../../src/game/script.js';
import { getSwitchEvent, insertItem } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { createMiniGameController as __imp_2_createMiniGameController } from '../../../src/minigames/controller.js';
import { createMiniGame, createMiniGameController as __imp_0_createMiniGameController } from '../../../src/minigames/index.js';
import { lockArrowRects, lockHitFromPoint } from '../../../src/minigames/lock.js';
import { PUZZLE_CELL_X, PUZZLE_CELL_Y, PUZZLE_TILE, puzzleHitFromPoint } from '../../../src/minigames/puzzle.js';
import { MiniGameSession } from '../../../src/minigames/session.js';
import { SLATE_BASE_X, SLATE_BASE_Y, slateAbsolutePos } from '../../../src/minigames/slate.js';
import { STEAM_BASE_H, STEAM_BASE_W, STEAM_BASE_X, STEAM_BASE_Y, steamHitFromPoint } from '../../../src/minigames/steam.js';
import { mountMiniGame, paintOuterBands } from '../../../src/minigames/view.js';
import { WALL_HIT_BOTTOM, WALL_HIT_RIGHT, wallHitFromPoint } from '../../../src/minigames/wall.js';
import { getActivePatchPolicy, setActivePatchPolicy, STRICT_ORIGINAL_POLICY } from '../../../src/packs/rop1/core/patches/policy.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import { RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { computeCoreViewport, computeTargetScroll, copyNativeUseData, createEventVmCore, GameHaltError, normalizeCharacterData, normalizeImageDimensions, normalizeMaps, normalizeSpriteFrames, VM_CORE_VERSION } from '../../../src/platform/event-vm/vm-core.js';
import { BinaryReader } from '../../../src/platform/primitives/binary.js';
import { alphaForPhase, buildNativeChoicePlan, emphasizedForPhase } from '../../../src/render/native-choice.js';
import { paintTimerReadout, planHudForSnapshot, ROP1_HUD_DESCRIPTOR, TIMER_STRIP_DIMS } from '../../../src/render/native-hud.js';
import { overviewCommitValid, paintOverviewPreview } from '../../../src/render/native-menu-overview.js';
import { native565RasterCanvas } from '../../../src/render/native-presentation.js';
import { characterDetailPlan, characterListPlan, createRecordingAdapter, endingDetailPlan, helpPlan, keywordDetailPlan, keywordMenuPlan, optionsPlan, paintPlan, quitMenuPlan } from '../../../src/render/native-secondary-menu.js';
import { FLASHLIGHT_RADII, flashlightRadiusFor, Renderer, titleBannerPlan } from '../../../src/render/renderer.js';
import { overlayForSnapshot } from '../../../src/render/scene.js';
import { centerLineOffset, layoutText } from '../../../src/render/text.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { bgmAudio, bgmName, loadManifest } from '../../../src/resources/assets.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { getLinkedCount, getLinkedText, getTrtiText, TRTI_BANK } from '../../../src/resources/linked-text.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../../../src/ui/gesture-gate.js';
import { CHOICE_COLOR_SELECTED, CHOICE_COLOR_UNSELECTED, CHOICE_CURSOR_ANCHOR, CHOICE_CURSOR_CHILD, CHOICE_DEFAULT_H, CHOICE_DEFAULT_W, CHOICE_LINE_STEP, CHOICE_OPCODE_THREE, CHOICE_OPCODE_TWO, CHOICE_PHASE_ACTIVE, CHOICE_PHASE_CONFIRMED, CHOICE_ROW_GAP, CHOICE_ROW_PAD, CHOICE_TEXT_DX, CHOICE_TEXT_DY, CHOICE_TEXT_SELECTED, CHOICE_TEXT_UNSELECTED, CHOICE_TEXT_WIDTH_SUB, CHOICE_WIDE_B, choiceMenuWidth, computeChoiceLayout, createNativeChoice, hfChoiceLineCount, pointInRowInclusive, wrapChoiceLabel } from '../../../src/ui/native-choice.js';
import { createNativeCredits } from '../../../src/ui/native-credits.js';
import { createNativeMenu } from '../../../src/ui/native-menu.js';
import { isPhoneKeyEvent } from '../../../src/ui/native-phone-keys.js';
import { advanceOwner, arrowLines, buildCharacterRows, buildKeywordEnabledIds, characterDetailKey, characterDetailTouch, characterListKey, characterListTouch, characterRowZone, charRowOriginOf, createCharacterDetail, createCharacterList, createKeywordDetail, createMenuOwner, helpGeometryOf, helpTouch, isCancelTouch, isLiveFor, keywordTouch, openKeywordDetailEffect, quitRowOriginOf, quitTouch, restampState } from '../../../src/ui/native-secondary-menu.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../../../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { createMiniExitDom } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readReviewedNative } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { VM_CORE_FILE, vmHash, vmSourceFiles } from '../../fixtures/lib/vm-hash.mjs';
import { appSource as __imp_3_appSource, hostContext, hostFunctions, settle } from '../../helpers/s07-host.js';
import { miniHost } from '../../helpers/s21-mini-host.js';
import { parse as __imp_1_parse } from 'acorn';
import { parse as __imp_4_parse } from 'espree';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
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

// --- tests/event-vm-core.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("event-vm-core", async () => {
/**
 * Phase 2B Event VM Core & Direct Composition verification suite (E2 G2 / E4 S2 / E15 Wave 2).
 *
 * Verifies:
 * 1. `src/platform/event-vm/vm-core.js` is pure, pack-neutral, and browser-safe
 *    (0 Pack 1 constants/patches, 0 `render/`/`ui/`/`src/game/` imports, 0 browser globals, 0 `export *`).
 * 2. Pack 1 (`GameSession`), Pack 2 (`RoP2GameSession`), Pack 3 (`RoP3GameSession`),
 *    and Pack 4 (`RoP4GameSession`) compose `createEventVmCore()` directly with
 *    zero `extends GameSession` / `extends BaseGameSession` shims and zero Pack 2-4
 *    imports or references to `src/game/vm.js`.
 * 3. `createEventVmCore()` unit invariants in complete isolation (normalizers,
 *    condition enqueue-all + branch-table enqueue-wins, FIFO pump/postDrain,
 *    wait slots, skip drain, effect outbox, halt/throwIfBlocked, snapshot/serialize/
 *    validateWaitPayload/exportCheckpoint, and `{ initialize: false }` lazy rebind).
 * 4. Pack 1 `GameSession` `patchMode: 'patched' | 'strict-original'` and `onPatchFired`
 *    telemetry across condition AST overlays, choice labels, and inline behavioral patches.
 * 5. Permanent Pack-1 isolation in `vm-stamp.json` via `tests/fixtures/lib/vm-hash.mjs`
 *    and Tier-A Wave-2 dead-file deletions.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function walkJsFiles(relDir) {
  const out = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${ent.name}`;
      if (ent.isDirectory()) walk(rel);
      else if (ent.name.endsWith('.js')) out.push(rel);
    }
  };
  walk(relDir);
  return out.sort();
}

function createSyntheticHost(options = {}, hooks = {}) {
  const stateHelpers = {
    createGameState: ({ clearCount = 0 } = {}) => ({
      clearCount,
      triggerType: 255,
      edgeMap: [-1, -1, -1, -1],
      bgmId: 0,
      bgmEnabled: 0,
      selectedBgm: 255,
      doors: [],
      zones: [],
      objPos: Object.create(null),
      objShow: Object.create(null),
      spriteMotions: Object.create(null),
      npcSwitches: Object.create(null),
      bgImageId: null,
      mapInverted: false,
      bgInvertCount: 0,
      focus: null,
      focusMove: null,
      flashlight: false,
      covered: false,
      titleCounter: null,
      statusChanged: false,
      cursor: { x: 0, y: 0 },
      cursorType: 0,
      cursorVisible: true,
      cursorDefSpd: 5,
      cursorFastSpd: 9,
      useCursorIdx: -1,
      useData: [-1, -1, -1],
      itemSlots: [],
      eventBytes: [0, 0],
      underBytes: [0],
      charBytes: [0],
      questBytes: [0],
      keywordBytes: [0],
      minimapBytes: [0],
      screenAlpha: null,
      blind: null,
      cover: null,
      flash: null,
      shake: null,
      timer: { minutes: 0, running: false },
    }),
    snapshotState: (g) => JSON.parse(JSON.stringify(g)),
    edgeEventFor: (g, edge) => g.edgeMap[edge - 1] ?? -1,
    setUseItemSlot: (g, slot) => { g.useData[0] = g.itemSlots[slot] ?? -1; },
    setUseChar: (g, charId) => { g.useData[2] = charId; },
    initUseData: (g) => { g.useData = [-1, -1, -1]; },
    setSwitchQuest: (g, id, val) => { g.questBytes[id] = val; },
    stateVersion: 1,
    inventoryMaxSlots: 15,
  };
  const profileHelpers = {
    createProfile: (src) => ({ endings: src ? [...src.endings] : [0, 0, 0] }),
    exportProfile: (p) => ({ endings: [...p.endings] }),
    canStartNewCycle: (p) => ((p.endings[0] >> 1) & 1) === 1,
    getSwitchEnd: (p, id) => ((p.endings[id >> 3] ?? 0) >> (id & 7)) & 1,
  };

  const host = {
    executed: [],
    loadConditionChunk(map, bytes) {
      return map.parsedConditions?.[bytes[0]] ?? [];
    },
    decodeFunction(map, funcId) {
      return map.parsedFunctions?.[funcId] ?? [];
    },
    evaluateCondition(node) {
      if (node.code === 1) {
        host.effects.push({ type: 'sideEffect', tag: node.operands[0] });
        return true;
      }
      if (node.code === 2) return node.operands[0] === 1;
      return false;
    },
    execute(entry, ins) {
      host.executed.push(`${entry.id}:${ins.op}`);
      entry.pc += 1;
      if (ins.op === 'delay') {
        if (host.skipping) return 1;
        host.delayTicks = ins.ticks;
        host.wait = 'delay';
        return 0;
      }
      if (ins.op === 'dialogue') {
        if (host.skipping) return 1;
        host.dialogue = { rawText: host.mapString(ins.textId, { chunkId: entry.id, offset: 0 }), textId: ins.textId };
        host.wait = 'dialogue';
        return 0;
      }
      if (ins.op === 'popup') {
        host.skipping = false;
        host.popup = { type: 0, itemId: ins.itemId };
        host.wait = 'popup';
        return 0;
      }
      if (ins.op === 'select') {
        host.skipping = false;
        host.selectGen += 1;
        host.select = {
          id: `sel:${host.selectGen}`,
          gen: host.selectGen,
          bodyTextId: ins.bodyTextId,
          options: ins.options.map((o) => ({ ...o })),
          selected: 0,
          confirmed: false,
          confirmedIndex: null,
          questId: null,
        };
        host.dialogue = { rawText: 'choose', textId: ins.bodyTextId };
        host.wait = 'select';
        return 0;
      }
      if (ins.op === 'sprite') {
        host.effectSprite = { id: 0, seq: 0, frame: 0, counter: 0, mode: 0, frameCount: ins.frames };
        host.wait = 'animation';
        return 0;
      }
      if (ins.op === 'transition') {
        host.pendingMapId = ins.target;
        host.wait = 'yield';
        return 0;
      }
      if (ins.op === 'gameover') {
        host.pendingRequest = { type: 'gameover', id: 0 };
        host.wait = 'gameover';
        return 0;
      }
      return 1;
    },
  };

  const core = createEventVmCore(host, {
    label: 'SyntheticVm',
    defaultGamePack: { id: 99, opcodes: null },
    defaultImageDims: { w: 240, h: 206 },
    options: {
      mapsJson: options.mapsJson ?? { maps: [] },
      spritesJson: options.spritesJson ?? { sprites: [] },
      ...options,
    },
    state: stateHelpers,
    profile: profileHelpers,
    hooks,
  });
  Object.assign(host, core);
  host.resetTransient();
  return { host, core };
}

function stripJsComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

test('vm-core.js purity: 0 Pack 1 constants/patches, 0 game/render/ui imports, 0 browser globals, 0 export *', () => {
  const src = readText(VM_CORE_FILE);
  const code = stripJsComments(src);
  const imports = [...code.matchAll(/^\s*import\s+[\s\S]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ['../primitives/binary.js'], 'vm-core imports only pack-neutral binary primitive');
  assert.doesNotMatch(code, /ROP1-B\d+/, '0 Pack 1 patch markers in vm-core');
  assert.doesNotMatch(code, /NEW_GAME_MAP_ID|TIMER_EVENT_BIT|GAMEOVER_RETRY_MAP|SYNTHETIC_WRONG_ITEM|APPROVED_/, '0 Pack 1 constants in vm-core');
  assert.doesNotMatch(code, /\b(window|document|localStorage|sessionStorage|requestAnimationFrame|AudioContext)\b/, '0 browser globals in vm-core');
  assert.doesNotMatch(code, /from\s+['"]node:|Buffer\.from|\bprocess\./, '0 Node builtins in vm-core');
  assert.doesNotMatch(code, /export\s+\*\s+from/, '0 export * shims in vm-core');
  assert.doesNotMatch(code, /gamePack\.id\s*===/, '0 pack-id branching in vm-core');
  assert.equal(VM_CORE_VERSION, 1);
});

test('direct composition: Pack 1-4 VMs have zero GameSession/BaseGameSession inheritance and zero P2-4 vm.js references', () => {
  assert.equal(Object.getPrototypeOf(GameSession.prototype), Object.prototype);
  assert.equal(Object.getPrototypeOf(RoP2GameSession.prototype), Object.prototype);
  assert.equal(Object.getPrototypeOf(RoP3GameSession.prototype), Object.prototype);
  assert.equal(Object.getPrototypeOf(RoP4GameSession.prototype), Object.prototype);

  for (const rel of ['src/game/vm.js', 'src/packs/rop2/core/vm.js', 'src/packs/rop3/core/vm.js', 'src/packs/rop4/core/vm.js']) {
    const code = stripJsComments(readText(rel));
    assert.doesNotMatch(code, /\bclass\s+\w+\s+extends\s+(Base)?GameSession/, `${rel} uses direct composition, never extends GameSession`);
    assert.doesNotMatch(code, /export\s+\*\s+from/, `${rel} has zero export * shims`);
  }

  for (const rel of [...walkJsFiles('src/packs/rop2/core'), ...walkJsFiles('src/packs/rop3/core'), 'src/packs/rop4/core/vm.js']) {
    const src = readText(rel);
    assert.doesNotMatch(src, /game\/vm\.js/, `${rel} must not reference src/game/vm.js`);
    assert.doesNotMatch(src, /from\s+['"]\.\.\/vm\.js['"]/, `${rel} must not import ../vm.js`);
  }

  const p1Src = readText('src/game/vm.js');
  assert.doesNotMatch(p1Src, /_initTextBoxClock/, 'dead Pack 3 clock stub removed from src/game/vm.js');
  assert.doesNotMatch(p1Src, /gamePack\??\.id\s*===\s*[23]/, 'dead Pack 2/3 branching removed from src/game/vm.js');
  assert.doesNotMatch(p1Src, /'showTitle'|'itemPopup'/, 'dead Pack 4 wait types removed from src/game/vm.js');
});

test('vm-core normalizers and viewport helpers validate inputs strictly', () => {
  const m = normalizeMaps({ maps: [{ id: 1 }, { id: 2 }] });
  assert.equal(m.size, 2);
  assert.throws(() => normalizeMaps({ maps: [{ id: 1 }, { id: 1 }] }), /duplicate map id/);

  const sf = normalizeSpriteFrames({ sprites: [{ name: 's/A', parsed: { sequences: [{ frameCount: 3 }] } }] });
  assert.deepEqual(sf.get('s/A'), [3]);

  const dims = normalizeImageDimensions({ 1: { w: 300, h: 200 } }, { w: 240, h: 206 });
  assert.deepEqual(dims.get(0), { w: 240, h: 206 });
  assert.deepEqual(dims.get(1), { w: 300, h: 200 });

  assert.equal(normalizeCharacterData(null), null);
  assert.throws(() => normalizeCharacterData({}), /profileOfRow/);
  assert.deepEqual(copyNativeUseData([-1, 0, 127]), [-1, 0, 127]);
  assert.throws(() => copyNativeUseData([1, 2]), /3-tuple/);

  const vp = computeCoreViewport(400, 300, { x: 0, y: 52, w: 240, h: 206 });
  assert.deepEqual(vp.displayed, { w: 240, h: 206 });
  assert.deepEqual(vp.maxscroll, { x: 160, y: 94 });
  assert.deepEqual(computeTargetScroll(200, 150, vp), { x: 80, y: 47 });
});

test('vm-core condition evaluation, FIFO pump, wait slots, skip drain, checkpoint, and lazy rebind', () => {
  const map0 = {
    id: 0,
    imageId: 0,
    doors: [{ x: 10, y: 20, eventId: 1, resourceIndex: 0 }],
    conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }, { id: 2, hex: '02' }] },
    parsedConditions: {
      0: [
        {
          kind: 'branch',
          branches: [
            // Side-effect-only branch (no func queued) does NOT win.
            [{ kind: 'cond', code: 1, operands: [7] }, { kind: 'cond', code: 2, operands: [0] }],
            // Enqueues f0 then hits false — enqueue-based win still stops table and keeps f0.
            [{ kind: 'func', id: 0, offset: 0 }, { kind: 'cond', code: 2, operands: [0] }],
            [{ kind: 'func', id: 99, offset: 0 }],
          ],
        },
      ],
      1: [{ kind: 'func', id: 1, offset: 0 }],
      2: [{ kind: 'func', id: 2, offset: 0 }],
    },
    parsedFunctions: {
      0: [
        { op: 'delay', ticks: 2 },
        { op: 'dialogue', textId: 10 },
        { op: 'select', bodyTextId: 10, options: [{ labelTextId: 10, questId: 0 }] },
        { op: 'sprite', frames: 2 },
      ],
      1: [{ op: 'popup', itemId: 5 }, { op: 'transition', target: 1 }],
      2: [{ op: 'delay', ticks: 5 }, { op: 'dialogue', textId: 10 }, { op: 'gameover' }],
    },
    strings: { entries: [{ id: 10, text: 'hello' }] },
  };
  const map1 = {
    id: 1,
    imageId: 0,
    doors: [],
    conditions: { chunks: [{ id: 0, hex: '00' }] },
    parsedConditions: { 0: [] },
    parsedFunctions: {},
    strings: { entries: [] },
  };

  const { host } = createSyntheticHost({ mapsJson: { maps: [map0, map1] } });
  host.loadMap(0);
  assert.equal(host.wait, 'delay');
  assert.equal(host.delayTicks, 2);
  assert.deepEqual(host.executed, ['0:delay']);
  assert.ok(host.drainEffects().some((e) => e.type === 'sideEffect' && e.tag === 7), 'side-effect branch survived');

  // cutDelay + tick advances into dialogue
  host.cutDelay();
  host.tick();
  assert.equal(host.wait, 'dialogue');
  assert.equal(host.dialogue.rawText, 'hello');

  // advanceDialogue -> select -> two-phase confirm/resume -> animation
  host.advanceDialogue();
  assert.equal(host.wait, 'select');
  const selId = host.select.id;
  host.beginSelectConfirm(0, selId);
  assert.equal(host.game.questBytes[0], 1);
  host.finishSelectResume(selId);
  assert.equal(host.wait, 'animation');

  // Two render acks + tick release finished sprite back to idle
  host.didRender();
  host.didRender();
  host.tick();
  assert.equal(host.wait, null);
  assert.equal(host.isBusy(), false);

  // Checkpoint export works at idle
  const cp = host.exportCheckpoint({ timerRemainingMs: 1200 });
  assert.equal(cp.mapId, 0);
  assert.equal(cp.timerRemainingMs, 1200);

  // Dispatch chunk 2 -> skip drain stops at terminal gameover and clears skipping
  assert.equal(host.dispatchEvent(1, 2), true);
  assert.equal(host.wait, 'delay');
  host.setSkipEvent(true);
  host.tick();
  assert.equal(host.wait, 'gameover');
  assert.equal(host.isSkipping(), false);

  // Return to menu + dispatch popup + deferred map transition
  host.returnToMenu(0);
  assert.equal(host.mapId, null);
  host.loadMap(0);
  host.setSkipEvent(true);
  host.tick(); // skips delay + dialogue, stops at select
  assert.equal(host.wait, 'select');
  host.setSkipEvent(false);
  host.respondSelect(0);
  host.didRender();
  host.didRender();
  host.tick();
  assert.equal(host.wait, null);
  assert.equal(host.dispatchEvent(1, 1), true);
  assert.equal(host.wait, 'popup');
  host.dismissPopup();
  assert.equal(host.wait, 'yield');
  host.tick();
  assert.equal(host.mapId, 1);
  assert.equal(host.wait, null);

  // validateWaitPayload honors pack-specific extra waits
  const saved = host.serialize();
  assert.doesNotThrow(() => host.validateWaitPayload({ ...saved, wait: 'customWait' }, ['customWait']));
  assert.throws(() => host.validateWaitPayload({ ...saved, wait: 'customWait' }), /unsupported wait/);

  // GameHaltError fail-closed
  assert.throws(() => host.halt({ message: 'synthetic halt', chunkId: 3 }), GameHaltError);
  assert.equal(host.wait, 'blocked');
  assert.throws(() => host.throwIfBlocked(), GameHaltError);
});

test('Pack 1 GameSession supports patchMode strict-original vs patched with patchFired telemetry', () => {
  const mapsJson = JSON.parse(readText('public/assets/maps.json'));
  const spritesJson = JSON.parse(readText('public/assets/sprites.json'));
  const map32 = mapsJson.maps.find((m) => m.id === 32);
  const chunk7 = map32.conditions.chunks.find((c) => c.id === 7);
  const bytes7 = Uint8Array.from(Buffer.from(chunk7.hex, 'hex'));

  // 1. Condition AST patch (ROP1-B167)
  const firedPatched = [];
  const pPatched = new GameSession({
    mapsJson,
    spritesJson,
    patchMode: 'patched',
    onPatchFired: (ev) => firedPatched.push(ev),
  });
  const nodesPatched = pPatched.loadConditionChunk(map32, bytes7, 7);
  const tablePatched = nodesPatched.find((n) => n.kind === 'branch');
  const m32Sub3Patched = tablePatched.branches.find((b) => b.some((n) => n.kind === 'func' && n.id === 37));
  assert.equal(m32Sub3Patched.length, 5, 'patched mode adds COND 11(18,19,20) to fn 37 branch');
  assert.ok(firedPatched.some((e) => e.id === 'ROP1-B167' && e.site === 'script.condition'));

  const firedStrict = [];
  const pStrict = new GameSession({
    mapsJson,
    spritesJson,
    patchMode: 'strict-original',
    onPatchFired: (ev) => firedStrict.push(ev),
  });
  const nodesStrict = pStrict.loadConditionChunk(map32, bytes7, 7);
  const tableStrict = nodesStrict.find((n) => n.kind === 'branch');
  const m32Sub3Strict = tableStrict.branches.find((b) => b.some((n) => n.kind === 'func' && n.id === 37));
  assert.equal(m32Sub3Strict.length, 4, 'strict-original keeps shipped 4-node fn 37 branch');
  assert.equal(firedStrict.length, 0, 'strict-original emits 0 patchFired events');

  // 2. Choice label overlay (ROP1-B319, map 24 textId 26)
  pPatched.mapId = 24;
  pStrict.mapId = 24;
  assert.equal(pPatched.servedChoiceLabel(26, { chunkId: 0, offset: 0 }), '범인은 셋 중에');
  assert.ok(firedPatched.some((e) => e.id === 'ROP1-B319' && e.site === 'script.choiceLabel'));
  assert.equal(pStrict.servedChoiceLabel(26, { chunkId: 0, offset: 0 }), '범인은 셋중에');
  assert.equal(firedStrict.length, 0);

  // 3. Inline function patch (ROP1-B144, map 12 chunk 19 op 0)
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  const fn19Patched = pPatched.decodeFunction(map12, 19);
  const fn19Strict = pStrict.decodeFunction(map12, 19);
  assert.deepEqual(Array.from(fn19Patched[0].operands), [6, 8]);
  assert.ok(firedPatched.some((e) => e.id === 'ROP1-B144' && e.site === 'vm.loadFunctionChunk'));
  assert.deepEqual(Array.from(fn19Strict[0].operands), [85, 66]);
  assert.equal(firedStrict.length, 0);

  // 4. Inline behavioral patch (ROP1-B162 fade skip)
  const synthFadeMap = {
    id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f0005' }] },
    strings: { entries: [] },
  };
  const fadeFired = [];
  const fPatched = new GameSession({
    mapsJson: { maps: [synthFadeMap] },
    spritesJson: { sprites: [] },
    patchMode: 'patched',
    onPatchFired: (ev) => fadeFired.push(ev),
  });
  fPatched.loadMap(900);
  fPatched.setSkipEvent(true);
  fPatched.tick();
  assert.equal(fPatched.alpha, 255);
  assert.ok(fadeFired.some((e) => e.id === 'ROP1-B162'));

  const fStrict = new GameSession({
    mapsJson: { maps: [synthFadeMap] },
    spritesJson: { sprites: [] },
    patchMode: 'strict-original',
  });
  fStrict.loadMap(900);
  fStrict.setSkipEvent(true);
  fStrict.tick();
  assert.equal(fStrict.alpha, 13, 'strict-original takes one paced native fade step per skip tick');
  assert.equal(fStrict.wait, 'fade');

  // 5. Global active policy fallback works when session policy is omitted
  const prevPolicy = getActivePatchPolicy();
  try {
    setActivePatchPolicy(STRICT_ORIGINAL_POLICY);
    const dynamicSession = new GameSession({ mapsJson, spritesJson });
    dynamicSession.mapId = 24;
    assert.equal(dynamicSession.servedChoiceLabel(26, { chunkId: 0, offset: 0 }), '범인은 셋중에');
  } finally {
    setActivePatchPolicy(prevPolicy);
  }
});

test('vm-stamp.json permanently isolates Pack 2 & Pack 3 from src/game/vm.js and drops Wave-2 deleted shims', () => {
  for (const [pack, stampPath] of [
    ['rop2', 'tests/fixtures/rop2-routes/vm-stamp.json'],
    ['rop3', 'tests/fixtures/rop3-routes/vm-stamp.json'],
  ]) {
    const stamp = JSON.parse(readText(stampPath));
    assert.ok(stamp.files.includes(VM_CORE_FILE), `${stampPath} hashes ${VM_CORE_FILE}`);
    assert.ok(!stamp.files.includes('src/game/vm.js'), `${stampPath} must not hash Pack 1 src/game/vm.js`);
    assert.deepEqual(stamp.files, vmSourceFiles(pack), `${stampPath} file list matches vm-hash.mjs`);
    assert.equal(stamp.hash, vmHash(pack), `${stampPath} hash matches live sources`);
  }

  for (const deleted of [
    'src/game/rop3/minigames/grasp.js',
    'src/game/rop3/minigames/press.js',
    'src/game/rop3/minigames/puzzle.js',
    'src/game/rop3/minigames/release.js',
    'src/game/rop3/minigames/timer.js',
    'tests/fixtures/rop2-routes/vm-hash.mjs',
    'tests/fixtures/rop3-routes/vm-hash.mjs',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, deleted)), false, `${deleted} must stay deleted`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/eventmgr-key-table.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("eventmgr-key-table", async () => {
/** PKG-C EventMgr key table: '#' skip mapping, ArrowDown routing inputs,
 * minimap idle gate.
 *
 * Native basis: EventMgr_KeyPressed 0x378fc (0x379ac..0x379c4 '#' sets
 * _bSkipEvent; 0x379a4..0x379a8 -2 like OK; 0x379d0..0x379fc OK/-2 zeroes
 * _scriptDelay; 0x37914..0x37920 ignore-everything while skipping),
 * GameFrame_KeyProcess 0x3d784 table 0x3d8b4 -> 0x3da00 ('*' minimap,
 * GameFrame owner only), MiniMap_KeyPressed 0x566d4 (close always).
 * Tests drive the REAL exported app.js seams (no source-string checks).
 */

const stubCanvas = () => ({
  width: 240, height: 400, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {},
  addEventListener() {}, querySelector: () => null,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

async function importApp() {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
    activeElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot; helpers need no boot
  globalThis.localStorage = memoryStorage();
  return import("../../../src/app.js?__m=1");
}

const keyEvent = (key, code, extra = {}) => ({
  key, code, ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  target: null, activeElement: null, ...extra,
});
const idleSnap = () => ({ error: null, wait: null, queue: [], skipping: false, popup: null, select: null });
const eventSnap = (wait, extra = {}) => ({
  error: null, wait, queue: [{ id: 1, pc: 0, length: 1 }], skipping: false, popup: null, select: null, ...extra,
});

test("R06 keyActionFor maps '#' (never Digit3) to skip", async () => {
  const app = await importApp();
  // Shift+3 reports key '#' on code Digit3: native EventMgr skip key.
  assert.deepEqual(app.keyActionFor(keyEvent('#', 'Digit3')), { action: 'skip', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('#', 'Numpad3')), { action: 'skip', allowRepeat: false });
  // Plain Digit3 without shift stays item-cycle (never Digit3 confusion).
  assert.deepEqual(app.keyActionFor(keyEvent('3', 'Digit3')), { action: 'cycle-item', allowRepeat: false });
  // '*' minimap mapping is unchanged.
  assert.deepEqual(app.keyActionFor(keyEvent('*', 'Digit8')), { action: 'minimap', allowRepeat: false });
});

test('R06 skip entry predicate: non-select, non-popup event waits only', async () => {
  const app = await importApp();
  assert.equal(app.skipEntryAllows(eventSnap('dialogue')), true);
  assert.equal(app.skipEntryAllows(eventSnap('delay')), true);
  assert.equal(app.skipEntryAllows(eventSnap('animation')), true);
  assert.equal(app.skipEntryAllows(eventSnap('fade')), true);
  assert.equal(app.skipEntryAllows(eventSnap('camera')), true);
  assert.equal(app.skipEntryAllows(eventSnap('title')), true);
  // Select/popup keep their own routes; terminal waits never skip.
  assert.equal(app.skipEntryAllows(eventSnap('select', { select: { id: 1 } })), false);
  assert.equal(app.skipEntryAllows(eventSnap('popup', { popup: { type: 2 } })), false);
  assert.equal(app.skipEntryAllows(eventSnap('minigame')), false);
  assert.equal(app.skipEntryAllows(eventSnap('gameover')), false);
  assert.equal(app.skipEntryAllows(eventSnap('credits')), false);
  // Room idle never skips; held skip never re-enters; errors never enter.
  assert.equal(app.skipEntryAllows(idleSnap()), false);
  assert.equal(app.skipEntryAllows(eventSnap('dialogue', { skipping: true })), false);
  assert.equal(app.skipEntryAllows({ error: new Error('halt'), wait: 'dialogue', queue: [] }), false);
  assert.equal(app.skipEntryAllows(null), false);
});

test('R33 ArrowDown stays mapped to down (Digit2/Numpad2 down, Digit8/Numpad8 up)', async () => {
  const app = await importApp();
  assert.deepEqual(app.keyActionFor(keyEvent('ArrowDown', 'ArrowDown')), { action: 'down', allowRepeat: true });
  assert.deepEqual(app.keyActionFor(keyEvent('ArrowUp', 'ArrowUp')), { action: 'up', allowRepeat: true });
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Browser digit '2' maps to down; digit '8' maps to up.
  assert.deepEqual(app.keyActionFor(keyEvent('2', 'Digit2')), { action: 'down', allowRepeat: true });
  assert.deepEqual(app.keyActionFor(keyEvent('2', 'Numpad2')), { action: 'down', allowRepeat: true });
  assert.deepEqual(app.keyActionFor(keyEvent('8', 'Digit8')), { action: 'up', allowRepeat: true });
  assert.deepEqual(app.keyActionFor(keyEvent('8', 'Numpad8')), { action: 'up', allowRepeat: true });
});

test('R34 minimap toggle decision: open needs room idle, close always allowed', async () => {
  const app = await importApp();
  // Ordinary room-idle context opens through the shared entry.
  assert.equal(app.minimapToggleDecision({ inGame: true, idle: true }), true);
  // Dialogue and other event waits stay unopenable (GameFrame-only '*':
  // EventMgr_KeyPressed never matches 0x2a), matching the idle-gated
  // touch *MAP path.
  assert.equal(app.minimapToggleDecision({ inGame: true, idle: false }), false);
  assert.equal(app.minimapToggleDecision({ inGame: true }), false);
  // Close stays always allowed, even over modals (MiniMap_KeyPressed 0x566d4).
  assert.equal(app.minimapToggleDecision({ inGame: true, minimapOpen: true, idle: false }), true);
  assert.equal(
    app.minimapToggleDecision({ inGame: true, minimapOpen: true, transferOpen: true, selecting: true }),
    true,
  );
  // Non-game/minigame never open; chooser/choice selection still block.
  assert.equal(app.minimapToggleDecision({ inGame: false, idle: true }), false);
  assert.equal(app.minimapToggleDecision({ inGame: true, hasMg: true, idle: true }), false);
  assert.equal(app.minimapToggleDecision({ inGame: true, idle: true, transferOpen: true }), false);
  assert.equal(app.minimapToggleDecision({ inGame: true, idle: true, selecting: true }), false);
});

test('skip context: selecting/transfer owners never see the skip action', async () => {
  const app = await importApp();
  assert.equal(app.keyContextAllows('skip', { selecting: true }), false);
  assert.equal(app.keyContextAllows('skip', { transferOpen: true }), false);
  assert.equal(app.keyContextAllows('skip', {}), true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/game-script.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("game-script", async () => {
/** Bounded native script decoder tests (decoder only, no execution semantics). */

const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const ops = (list) => list.map((i) => Array.from(i.operands));

test('opcode width tables are exact and complete', () => {
  assert.equal(FUNCTION_WIDTHS.length, 60);
  assert.equal(CONDITION_WIDTHS.length, 16);
  assert.deepEqual(Array.from(FUNCTION_WIDTHS), [
    2, 4, 4, 5, 0, 1, 4, 4, 0, 0,
    1, 2, 1, 3, 1, 2, 0, 2, 1, 1,
    1, 2, 1, 1, 3, 1, 1, 0, 0, 0,
    2, 6, 1, 3, 1, 3, 2, 2, 1, 1,
    0, 1, 0, 0, 5, 2, 1, 2, 1, 1,
    7, 5, 1, 2, 1, 2, 2, 2, 2, 2,
  ]);
  assert.deepEqual(Array.from(CONDITION_WIDTHS), [2, 2, 3, 7, 2, 2, 1, 1, 1, 1, 2, 3, 3, 1, 1, 0]);
  assert.equal(functionWidth(0, {}), 2);
  assert.equal(functionWidth(59, {}), 2);
  assert.equal(conditionWidth(0, {}), 2);
  assert.equal(conditionWidth(15, {}), 0);
  assert.throws(() => functionWidth(60, {}), (e) => e instanceof ScriptDecodeError && e.code === 'UNSUPPORTED_OPCODE');
  assert.throws(() => functionWidth(-1, {}), (e) => e instanceof ScriptDecodeError && e.code === 'UNSUPPORTED_OPCODE');
  assert.throws(() => conditionWidth(16, {}), (e) => e instanceof ScriptDecodeError && e.code === 'UNSUPPORTED_OPCODE');
  assert.ok(createUnsupportedOpcodeError({ kind: 'function' }) instanceof ScriptDecodeError);
  assert.ok(new ScriptDecodeError() instanceof RangeError);
});

test('Token is a bounds-checked unsigned byte cursor', () => {
  const token = new Token(Uint8Array.of(0xff, 0x80, 0x00), 'probe');
  assert.equal(token.current, 0);
  assert.equal(token.end, 3);
  assert.equal(token.isEnd(), false);
  assert.equal(token.getByte(), 255);
  assert.equal(token.getUint8(), 128);
  assert.deepEqual(Array.from(token.get(1)), [0]);
  assert.equal(token.isEnd(), true);
  assert.equal(token.getPos(), 3);
  assert.throws(() => token.getByte(), RangeError);
  assert.throws(() => token.get(1), RangeError);

  token.setOffset(1, 2);
  assert.equal(token.current, 1);
  assert.equal(token.end, 2);
  assert.equal(token.remaining, 1);
  token.setStartOffset(0);
  assert.equal(token.current, 0);
  assert.equal(token.end, 2);
  assert.throws(() => token.setOffset(2, 1), RangeError);
  assert.throws(() => token.setOffset(0, 99), RangeError);
  assert.throws(() => token.setOffset(-1, 1), RangeError);
  assert.throws(() => token.setStartOffset(99), RangeError);
  assert.throws(() => new Token([1, 2, 3]), TypeError);
});

test('parseScript splits u8/u16le tables with cumulative int16 limit', () => {
  const reader = new BinaryReader(Uint8Array.of(0x02, 0x03, 0x01, 0xaa, 0xbb, 0xcc, 0xdd));
  const parsed = parseScript(reader, 1, 'Cond');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.offset, 0);
  assert.equal(parsed.dataOffset, 3);
  assert.equal(parsed.length, 4);
  assert.equal(parsed.consumed, 7);
  assert.deepEqual(parsed.chunks.map((c) => [c.id, c.position, c.length]), [[0, 0, 3], [1, 3, 1]]);
  assert.deepEqual(Array.from(parsed.chunks[0].bytes), [0xaa, 0xbb, 0xcc]);

  const wide = new BinaryReader(Uint8Array.of(0x01, 0x03, 0x00, 0x0e, 0x05, 0x0f));
  const wideParsed = parseScript(wide, 2, 'Func');
  assert.equal(wideParsed.count, 1);
  assert.equal(wideParsed.chunks[0].length, 3);
  assert.equal(wideParsed.consumed, 6);

  assert.deepEqual(parseScript(new BinaryReader(Uint8Array.of(0x00)), 1).chunks, []);
  assert.throws(() => parseScript(new BinaryReader(Uint8Array.of(0x00)), 3), /lengthWidth/);
  assert.throws(() => parseScript({}, 1), TypeError);
  assert.throws(() => parseScript(new BinaryReader(Uint8Array.of(0x02, 0x05)), 1), RangeError);
  assert.throws(() => parseScript(new BinaryReader(Uint8Array.of(0x01, 0x05, 0xaa)), 1), RangeError);

  const over = new BinaryReader(Uint8Array.of(0x02, 0x00, 0x4e, 0xe0, 0x32));
  assert.throws(() => parseScript(over, 2), /32767/);
  assert.equal(SCRIPT_CUMULATIVE_LIMIT, 32767);

  const edge = new Uint8Array(3 + 32767);
  edge[0] = 0x01;
  edge[1] = 0xff;
  edge[2] = 0x7f;
  const edgeParsed = parseScript(new BinaryReader(edge), 2);
  assert.equal(edgeParsed.length, 32767);
  assert.equal(edgeParsed.consumed, 3 + 32767);
});

test('parseScript works on buffer subarrays and copies payloads', () => {
  const backing = Uint8Array.of(0x99, 0x99, 0x01, 0x02, 0x0a, 0x0b);
  const view = backing.subarray(2);
  const parsed = parseScript(new BinaryReader(view), 1);
  assert.equal(parsed.chunks.length, 1);
  assert.deepEqual(Array.from(parsed.chunks[0].bytes), [0x0a, 0x0b]);
  backing[4] = 0xff;
  assert.deepEqual(Array.from(parsed.chunks[0].bytes), [0x0a, 0x0b]);
});

test('map105 opening example decodes to the verified shape', () => {
  const { nodes, consumed } = decodeConditions(
    hex('ff020604f701fd070100fd070101'), 2, { mapId: 105, chunkId: 0 },
  );
  assert.equal(consumed, 14);
  assert.equal(nodes.length, 1);
  const [branch] = nodes;
  assert.equal(branch.kind, 'branch');
  assert.equal(branch.byteOffset, 0);
  assert.equal(branch.branchCount, 2);
  assert.deepEqual(branch.lengths, [6, 4]);
  assert.deepEqual(branch.byteLengths, [6, 4]);
  const kinds = (list) => list.map((n) => n.kind);
  assert.deepEqual(kinds(branch.branches[0]), ['cond', 'cond', 'func']);
  assert.deepEqual(kinds(branch.branches[1]), ['cond', 'func']);
  const [c7, c1, f0] = branch.branches[0];
  assert.equal(c7.code, 7);
  assert.deepEqual(Array.from(c7.operands), [1]);
  assert.equal(c1.code, 1);
  assert.deepEqual(Array.from(c1.operands), [7, 1]);
  assert.equal(f0.id, 0);
  const [c1b, f1] = branch.branches[1];
  assert.equal(c1b.code, 1);
  assert.equal(f1.id, 1);

  const decoded = decodeFunctions(hex('2e010e050f01010e05110903256e17'), { mapId: 105, chunkId: 1 });
  assert.equal(decoded.consumed, 15);
  assert.deepEqual(decoded.instructions.map((i) => i.opcode), [46, 14, 15, 14, 17, 37]);
  assert.deepEqual(ops(decoded.instructions), [[1], [5], [1, 1], [5], [9, 3], [110, 23]]);
  assert.deepEqual(decoded.instructions.map((i) => i.byteOffset), [0, 2, 4, 7, 9, 12]);
});

test('empty streams are valid and report exact consumption', () => {
  assert.deepEqual(decodeFunctions(new Uint8Array(0)).instructions, []);
  assert.equal(decodeFunctions(new Uint8Array(0)).consumed, 0);
  assert.deepEqual(decodeConditions(new Uint8Array(0), 2).nodes, []);
  assert.equal(decodeConditions(new Uint8Array(0), 2).consumed, 0);
  assert.deepEqual(decodeFunctionChunk(new Uint8Array(0)), []);
  assert.deepEqual(parseConditionChunk(new Uint8Array(0), 0), []);
});

test('truncated streams throw contextual ScriptDecodeError', () => {
  assert.throws(() => decodeFunctions(hex('2e'), { mapId: 7, chunkId: 3 }), ScriptDecodeError);
  assert.throws(() => decodeFunctions(hex('2e')), RangeError);
  const error = (() => {
    try {
      decodeConditions(hex('fe'), 5, { mapId: 7, chunkId: 3 });
    } catch (err) {
      return err;
    }
    throw new Error('unreachable');
  })();
  assert.ok(error instanceof ScriptDecodeError);
  assert.ok(error instanceof RangeError);
  assert.equal(error.mapId, 7);
  assert.equal(error.chunkId, 3);
  assert.ok(error.cause instanceof RangeError);
  assert.throws(() => decodeConditions(hex('ff'), 2), ScriptDecodeError);
  assert.throws(() => decodeConditions(hex('ff01'), 2), ScriptDecodeError);
  assert.throws(() => decodeConditions(hex('ff01050001'), 2), ScriptDecodeError);
});

test('unknown opcodes decode as 0-operand instructions taking 0x389b8 tail', () => {
  // Pin moved 2026-09-20: move-back-means native EventMgr_onFunctions 0x388b8 cmp r0,#0x3b; addls; b 0x389b8
  const decoded = decodeFunctions(hex('1c3c'), { mapId: 9, chunkId: 9 });
  assert.equal(decoded.instructions.length, 2);
  assert.equal(decoded.instructions[0].opcode, 0x1c);
  assert.equal(decoded.instructions[1].opcode, 0x3c);
  assert.deepEqual(Array.from(decoded.instructions[1].operands), []);
  const chunk = decodeFunctionChunk(hex('ff'));
  assert.equal(chunk.length, 1);
  assert.equal(chunk[0].opcode, 0xff);
  assert.deepEqual(Array.from(chunk[0].operands), []);
});

test('function references allow equality to functionCount (native ble 0x39130)', () => {
  // Pin moved 2026-09-20: move-back-means native EventMgr_doInterpreteEvent 0x39108 cmp sl, r3; 0x39110 ble 0x39130
  assert.equal(decodeConditions(hex('02'), 2, { mapId: 1, chunkId: 1 }).nodes[0].kind, 'func');
  assert.equal(decodeConditions(hex('02'), 2, { mapId: 1, chunkId: 1 }).nodes[0].id, 2);
  const cond5 = decodeConditions(hex('05'), 2);
  assert.equal(cond5.nodes[0].kind, 'cond');
  assert.equal(cond5.nodes[0].code, 249);
  assert.deepEqual(decodeConditions(hex('0001'), 2).nodes.map((n) => n.id), [0, 1]);
});

test('functionCount is a native u8 and dispatch keeps native priority', () => {
  assert.throws(() => decodeConditions(new Uint8Array(0), 256), /functionCount/);
  assert.throws(() => decodeConditions(new Uint8Array(0), -1), /functionCount/);
  assert.throws(() => decodeConditions(new Uint8Array(0), 1.5), /functionCount/);
  assert.deepEqual(decodeConditions(new Uint8Array(0), 255).nodes, []);
  // Threshold regression: raw 239 with functionCount 250 is a valid function
  // reference (239 <= 250), not condition 15; equality 250 is also valid (native ble 0x39130).
  const ref = decodeConditions(hex('ef'), 250, { mapId: 4, chunkId: 4 });
  assert.equal(ref.nodes.length, 1);
  assert.equal(ref.nodes[0].kind, 'func');
  assert.equal(ref.nodes[0].id, 239);
  // Pin moved 2026-09-20: move-back-means native EventMgr_doInterpreteEvent 0x39108 cmp sl, r3; 0x39110 ble 0x39130
  const eqRef = decodeConditions(hex('fa'), 250);
  assert.equal(eqRef.nodes[0].kind, 'func');
  assert.equal(eqRef.nodes[0].id, 250);
  // Above the bound, 253 still decodes as condition 1; 255 still branches.
  const cond = decodeConditions(hex('fd0701'), 250);
  assert.equal(cond.nodes[0].code, 1);
  assert.deepEqual(Array.from(cond.nodes[0].operands), [7, 1]);
  const branch = decodeConditions(hex('ff010100'), 250);
  assert.equal(branch.nodes[0].kind, 'branch');
});

test('branch child offsets and errors stay root-chunk relative', () => {
  // FF 01 01 00: marker@0, count@1, length@2, payload [00] starts at byte 3.
  const { nodes } = decodeConditions(hex('ff010100'), 2);
  assert.equal(nodes[0].byteOffset, 0);
  assert.equal(nodes[0].branches[0][0].kind, 'func');
  assert.equal(nodes[0].branches[0][0].byteOffset, 3);
  // Nested: outer payload holds an inner branch; inner refs sit at bytes 6,7.
  const nested = decodeConditions(hex('ff0105ff01020001'), 2);
  const outer = nested.nodes[0];
  assert.equal(outer.byteOffset, 0);
  const inner = outer.branches[0][0];
  assert.equal(inner.kind, 'branch');
  assert.equal(inner.byteOffset, 3);
  assert.deepEqual(inner.branches[0].map((n) => n.byteOffset), [6, 7]);
  // Errors inside branches report root-relative offsets, not substream ones.
  // Pin moved 2026-09-20: move-back-means branch payload length overflow triggers ScriptDecodeError
  const error = (() => {
    try {
      decodeConditions(hex('ff010500'), 250, { mapId: 8, chunkId: 8 });
    } catch (err) {
      return err;
    }
    throw new Error('unreachable');
  })();
  assert.ok(error instanceof ScriptDecodeError);
  assert.equal(error.byteOffset, 3);
});

test('decoders never touch Node Buffer (browser-safe)', () => {
  const funcBytes = Uint8Array.of(0x2e, 0x01, 0x0e, 0x05);
  const condBytes = Uint8Array.of(
    0xff, 0x02, 0x06, 0x04, 0xf7, 0x01, 0xfd, 0x07,
    0x01, 0x00, 0xfd, 0x07, 0x01, 0x01,
  );
  const realBuffer = globalThis.Buffer;
  globalThis.Buffer = undefined;
  try {
    assert.equal(typeof Buffer, 'undefined');
    const decoded = decodeFunctions(funcBytes, { mapId: 105, chunkId: 1 });
    assert.deepEqual(decoded.instructions.map((i) => i.opcode), [46, 14]);
    const { nodes } = decodeConditions(condBytes, 2, { mapId: 105, chunkId: 0 });
    assert.equal(nodes[0].kind, 'branch');
    assert.deepEqual(nodes[0].lengths, [6, 4]);
    const parsed = parseScript(new BinaryReader(Uint8Array.of(0x01, 0x02, 0xaa, 0xbb)), 1);
    assert.equal(parsed.chunks.length, 1);
    // Diagnostic hex paths also avoid Buffer, on success and on failure.
    // Pin moved 2026-09-20: move-back-means native EventMgr_onFunctions 0x388b8 unknown opcodes decode as 0-operand
    const bad = decodeFunctions(Uint8Array.of(0x3c), { mapId: 9, chunkId: 9 });
    assert.equal(bad.instructions[0].opcode, 0x3c);
  } finally {
    globalThis.Buffer = realBuffer;
  }
  assert.ok(typeof Buffer === 'function');
});

test('branch nesting depth and total nodes are capped', () => {
  const nested = (depth) => {
    let inner = Uint8Array.of(0x00);
    for (let level = 0; level < depth; level++) {
      const outer = new Uint8Array(3 + inner.length);
      outer[0] = BRANCH_MARKER;
      outer[1] = 0x01;
      outer[2] = inner.length;
      outer.set(inner, 3);
      inner = outer;
    }
    return inner;
  };
  assert.equal(decodeConditions(nested(5), 1).consumed, 16);
  assert.throws(() => decodeConditions(nested(MAX_CONDITION_DEPTH + 8), 1), /depth/);
  assert.throws(
    () => decodeConditions(new Uint8Array(MAX_CONDITION_NODES + 2000).fill(0x00), 1),
    /node count/,
  );
});

test('decoders work on subarrays and never mutate input', () => {
  const backing = Uint8Array.of(0x09, 0x09, 0x2e, 0x07, 0x09);
  const view = backing.subarray(2, 4);
  const decoded = decodeFunctions(view, { mapId: 1, chunkId: 1 });
  assert.equal(decoded.instructions.length, 1);
  assert.equal(decoded.instructions[0].opcode, 46);
  backing[3] = 0x00;
  assert.deepEqual(Array.from(decoded.instructions[0].operands), [7]);
  assert.deepEqual(Array.from(view), [0x2e, 0x00]);

  const condBacking = Uint8Array.of(0x77, 0xfd, 0x07, 0x01, 0x77);
  const condView = condBacking.subarray(1, 4);
  const { nodes } = decodeConditions(condView, 2);
  assert.equal(nodes[0].code, 1);
  condBacking[2] = 0x00;
  assert.deepEqual(Array.from(nodes[0].operands), [7, 1]);
});

test('full native corpus decodes to exact EOF with verified counts', async (t) => {
  const root = fileURLToPath(new URL('..', __TESTS_URL));
  const primary = fileURLToPath(new URL('../public/assets/maps.json', __TESTS_URL));
  void root;
  const fallback = fileURLToPath(new URL('../.analysis/script-audit/maps.json', __TESTS_URL));
  const corpusFile = [primary, fallback].find((path) => fs.existsSync(path));
  if (!corpusFile) {
    t.skip('maps.json corpus not present in public/assets or .analysis/script-audit');
    return;
  }
  const { maps } = JSON.parse(fs.readFileSync(corpusFile, 'utf8'));
  let functionChunks = 0;
  let instructions = 0;
  let conditionChunks = 0;
  let functionRefs = 0;
  for (const map of maps) {
    const functionCount = map.functions.chunks.length;
    let position = 0;
    for (const chunk of map.functions.chunks) {
      assert.equal(chunk.position, position, `map ${map.id} function chunk ${chunk.id} position`);
      assert.equal(Buffer.from(chunk.hex, 'hex').length, chunk.length);
      position += chunk.length;
      functionChunks += 1;
      const decoded = decodeFunctions(hex(chunk.hex), { mapId: map.id, chunkId: chunk.id });
      assert.equal(decoded.consumed, chunk.length);
      instructions += decoded.instructions.length;
    }
    assert.equal(position, map.functions.length);
    position = 0;
    for (const chunk of map.conditions.chunks) {
      assert.equal(chunk.position, position, `map ${map.id} condition chunk ${chunk.id} position`);
      assert.equal(Buffer.from(chunk.hex, 'hex').length, chunk.length);
      position += chunk.length;
      conditionChunks += 1;
      const { nodes, consumed } = decodeConditions(hex(chunk.hex), functionCount, {
        mapId: map.id, chunkId: chunk.id,
      });
      assert.equal(consumed, chunk.length);
      const walk = (list) => {
        for (const node of list) {
          if (node.kind === 'func') {
            assert.ok(node.id < functionCount);
            functionRefs += 1;
          } else if (node.kind === 'branch') {
            node.branches.forEach(walk);
          }
        }
      };
      walk(nodes);
    }
    assert.equal(position, map.conditions.length);
  }
  assert.equal(functionChunks, 1017);
  assert.equal(instructions, 9540);
  assert.equal(conditionChunks, 564);
  assert.equal(functionRefs, 1351);
  assert.ok(FUNCTION_OPCODE_MAX === 59 && CONDITION_CODE_MAX === 15);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-audio-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-audio-faithful", async () => {
/** Pack-1 audio fidelity vs the NATIVE (libroomofprey1.arm32) — native bytes only.
 *
 * VERDICT: pack-1 audio IS faithful. Zero live disagreements: every native
 * word below is пластин, and the port maps ids the same way the native does.
 * ONE comment-only disagreement, and it is NOT a live defect:
 * `src/resources/assets.js:154` says title BGM is `snd/_S_BG_01.ogg` while
 * the native title AND menu paths both load clip 8 (`mov r0,#8` @0x5dd90 and
 * @0x51f24, pinned below) and every port title path plays `bgm:8`
 * (titleTrackKeyForView + 5 ensureTrack('bgm:8') call sites). Behaviour
 * agrees with the native; only the comment names the wrong track. A player
 * hears the right title music today. DO NOT "fix" behaviour here: the fix,
 * if wanted, is one word in a comment.
 *
 * What this file pins that NO committed test pins (read rop13-audio-parity
 * + audio-audit first — the census 20 = 9 + 11, the 328 op52 sites 0..10,
 * the header histogram, and the underscore namespace split are THEIRS and
 * are not re-asserted here):
 * - NEW: the native format-string BYTES with addresses (0x6e918 BGM,
 *   0x6e8f0 SFX), each occurring exactly once, with zero bare
 *   `snd/S_BG_` occurrences (the leading underscore is confirmed, and no
 *   collision spelling exists anywhere in the binary).
 * - NEW: the native id BOUNDS as words — `cmp r5,#8` @0x5c930 (id in r5,
 *   9 BGM, exact, no slack) and `cmp r8,#0xb` @0x5c83c (11-entry SFX
 *   table, stride-4 fill loop back to 0x5c7d8). Neither bound is smaller
 *   than any referenced id (cond-1 max 8, op52 max 10 per the committed
 *   tallies), so nothing a script can request falls off the served set.
 * - NEW: pack-1's OWN loop semantics, read here — every SM_PlayBg caller
 *   (10 refs) passes r0=1 (title @0x5e124, menu @0x51f2c, notify @0x3d74c,
 *   room-load @0x39810, credits-region @0x3e258, all pinned with branch
 *   targets); all six effect-play entries carry r1=0 (op52 path @0x38880,
 *   four more @0x3652c/0x381f4/0x52f14/0x538bc setups, menu row @0x5b34c).
 *   BGM loops, SFX never loops — same VALUES as packs 2/3, but each word
 *   was read from pack 1's binary, never ported from a sibling.
 * - NEW: the clip selects as words — title 8, menu 8, credits-region 7
 *   (BGM 7 IS reachable natively, so the port's credits `bgm:7` is correct
 *   even though 7 is never a scene default).
 * - NEW: the cond-1 corpus tally (38 sites over 564 condition chunks, ids
 *   0..8 with BGM 7 scripted 7x, enabled always 1) plus the native
 *   enabled==0 -> 255 words (`cmp r3,#0` @0x38d9c, `moveq r2,#0xff`
 *   @0x38da8 — the port's `selected = enabled !== 0 ? bgmId : 255` shape).
 * - NEW: pack-1 served-file existence + OggS heads (audio-audit covers
 *   packs 2/3/4 only) and port-side wiring text pins (processEffects stop
 *   / credits bgm:7, menu preview sfx 4, vm cond-1 255 shape).
 *
 * Refused (would be guessing): the LoadBGMSound r3 pool-byte meaning, the
 * @0x5b314 menu-preview r1 value, SFX voice args inside 0x62b5c, absolute
 * volumes. See FIX.refused. No image is ever opened: bytes, addresses,
 * ids and counts only.
 *
 * Owns: this file + tests/fixtures/rop1-audio-faithful/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey1.arm32, public/assets/
 * manifest.json + maps.json, src/game/script.js, src/game/registry.js,
 * src/resources/assets.js, src/app.js + src/game/vm.js (as TEXT only —
 * both are DOM-bound and must never be imported here).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-audio-faithful', 'audio.json'), 'utf8'));
const MANIFEST_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'manifest.json'), 'utf8'));
const MAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const VM_SRC = fs.readFileSync(path.join(ROOT, 'src', 'game', 'vm.js'), 'utf8');
const OGGS = Buffer.from([0x4f, 0x67, 0x67, 0x53]); // 'OggS' tripwire, never a decode

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `p1 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}
function checkTargets(targets, label) {
  for (const [from, want] of Object.entries(targets)) {
    assert.equal(branchTarget(parseInt(from, 16)), parseInt(want, 16), `p1 ${from} -> ${want} [${label}]`);
  }
}
function countBytes(needle) {
  let n = 0;
  let at = BIN.indexOf(needle, 0);
  while (at !== -1) { n += 1; at = BIN.indexOf(needle, at + 1); }
  return n;
}

/* ---------------- format strings: bytes, addresses, underscore proof ---------------- */

test('rop1 audio faithful: native namespaces with addresses, underscore confirmed', () => {
  const bgm = Buffer.from(FIX.formatStrings.bgm.bytes, 'ascii');
  const sfx = Buffer.from(FIX.formatStrings.sfx.bytes, 'ascii');
  const bgmAddr = parseInt(FIX.formatStrings.bgm.addr, 16);
  const sfxAddr = parseInt(FIX.formatStrings.sfx.addr, 16);
  assert.ok(BIN.subarray(bgmAddr, bgmAddr + bgm.length).equals(bgm), 'BGM format bytes at 0x6e918');
  assert.ok(BIN.subarray(sfxAddr, sfxAddr + sfx.length).equals(sfx), 'SFX format bytes at 0x6e8f0');
  assert.equal(countBytes(bgm), FIX.formatStrings.occurrencesEach, 'BGM format occurs exactly once');
  assert.equal(countBytes(sfx), FIX.formatStrings.occurrencesEach, 'SFX format occurs exactly once');
  assert.equal(countBytes(Buffer.from('snd/S_BG_', 'ascii')), FIX.formatStrings.bareSndSBGCount,
    'no bare (underscore-less) S_BG_ spelling exists anywhere in the binary');
  // The registry grammar the port resolves through keeps the underscore.
  assert.equal(ROP1_PACK.audio.bgmPrefix, 'snd/_S_BG_');
  assert.equal(ROP1_PACK.audio.sfxPrefix, 'snd/_S_EFF_');
  assert.equal(ROP1_PACK.audio.pad, 2);
  assert.equal(ROP1_PACK.audio.extension, '.ogg');
});

/* ---------------- dispatch: op52 + cond-1 slots ---------------- */

test('rop1 audio faithful: op52 and cond-1 dispatch slots (native table words)', () => {
  checkWords(FIX.dispatch.sites, 'dispatch');
  checkTargets(FIX.dispatch.targets, 'dispatch');
  // op52 slot lives in the 60-case function table, cond-1 in the 16-case table.
  assert.equal((0x38994 - 0x388c4) / 4, 52, 'op52 slot index (table base @0x388c4)');
  assert.equal((0x38ce4 - 0x38ce0) / 4, 1, 'cond-1 slot index (table base @0x38ce0)');
});

/* ---------------- BGM bound: cmp r5,#8 ---------------- */

test('rop1 audio faithful: native BGM bound 0..8 agrees with the 9 served tracks', () => {
  checkWords(FIX.bgmBound.sites, 'bgmBound');
  checkTargets(FIX.bgmBound.targets, 'bgmBound');
  checkTargets(FIX.loadEntry.targets, 'loadEntry');
  // A bound SMALLER than a referenced id would be a defect (silence where
  // the script has music); the corpus max is 8 == the bound. A LARGER bound
  // would be slack, not a defect — but there is none: the bound is exact.
});

/* ---------------- SFX capacity: cmp r8,#11 ---------------- */

test('rop1 audio faithful: native SFX capacity 11 agrees with the 11 served tracks', () => {
  checkWords(FIX.sfxTable.sites, 'sfxTable');
  checkTargets(FIX.sfxTable.targets, 'sfxTable');
  checkWords(FIX.funnel.sites, 'funnel');
  checkTargets(FIX.funnel.targets, 'funnel');
});

/* ---------------- loop semantics, read from pack 1 ---------------- */

test('rop1 audio faithful: BGM always loops (r0=1 at every play site); SFX never loops (r1=0)', () => {
  checkWords(FIX.loop1Plays.sites, 'loop1');
  checkTargets(FIX.loop1Plays.targets, 'loop1');
  // mov+bl adjacency: the 1 is the loop flag into SM_PlayBg, not a track id.
  for (const { mov, bl } of FIX.loop1Plays.pairs) {
    assert.equal(parseInt(bl, 16) - parseInt(mov, 16), 4, `${mov}/${bl} adjacent`);
  }
  checkWords(FIX.sfxNoLoopEntries.sites, 'sfxNoLoop');
  checkWords(FIX.menuPreview.sites, 'menuPreview');
  checkTargets(FIX.menuPreview.targets, 'menuPreview');
});

/* ---------------- clip selects: title 8, menu 8, credits-region 7 ---------------- */

test('rop1 audio faithful: title/menu load clip 8; the credits region loads clip 7', () => {
  checkWords(FIX.titleClips.sites, 'titleClips');
  checkTargets(FIX.titleClips.targets, 'titleClips');
  checkWords(FIX.creditsClip7.sites, 'creditsClip7');
  checkTargets(FIX.creditsClip7.targets, 'creditsClip7');
});

/* ---------------- cond-1 gate words ---------------- */

test('rop1 audio faithful: cond-1 disabled path writes 255 (port selectedBgm shape)', () => {
  checkWords(FIX.cond1gate.sites, 'cond1gate');
  assert.ok(VM_SRC.includes('enabled !== 0 ? bgmId : 255'), 'vm cond-1 keeps the native 255-silence shape');
});

/* ---------------- corpus cond-1: the BGM-7 question, measured ---------------- */

test('rop1 audio faithful: corpus cond-1 covers 0..8 (BGM 7 scripted, never a header default)', () => {
  let chunks = 0;
  let sites = 0;
  const hist = {};
  const enabled = {};
  for (const mp of MAPS.maps) {
    for (const ch of mp.conditions.chunks) {
      chunks += 1;
      const bytes = Buffer.from(ch.hex, 'hex');
      const nodes = parseConditionChunk(bytes, mp.functions.chunks.length, { mapId: mp.id, chunkId: ch.id });
      const walk = (ns) => {
        for (const nd of ns) {
          if (nd.kind === 'cond' && nd.code === 1) {
            sites += 1;
            const id = nd.operands[0];
            const en = nd.operands[1];
            hist[id] = (hist[id] || 0) + 1;
            enabled[en] = (enabled[en] || 0) + 1;
          }
          if (Array.isArray(nd.branches)) for (const br of nd.branches) walk(br);
        }
      };
      walk(nodes);
    }
  }
  assert.equal(chunks, 564, 'condition chunks walked');
  assert.equal(sites, FIX.corpus.cond1.sites, '38 cond-1 sites');
  assert.deepEqual(hist, Object.fromEntries(
    Object.entries(FIX.corpus.cond1.hist).map(([k, v]) => [Number(k), v])));
  assert.deepEqual(enabled, { 1: 38 }, 'every scripted cond-1 is enabled (no scripted silence)');
  for (const id of Object.keys(hist).map(Number)) {
    assert.ok(id >= 0 && id <= 8, `cond-1 id ${id} within the native cmp r5,#8 bound`);
  }
  // BGM 7: scripted 7x via cond-1 AND loaded by the credits region, yet no
  // map header defaults to it — the recorded "never a default" claim holds
  // for headers while 7 stays reachable. (Full header histogram is the
  // rop13 parity file's pin; this test answers only the BGM-7 question.)
  assert.equal(hist[7], 7, 'BGM 7 scripted seven times via cond-1');
  const headerIds = MAPS.maps.map((m) => m.musicId);
  assert.equal(MAPS.mapCount, 71);
  assert.ok(!headerIds.includes(7), 'no scene header defaults to BGM 7');
  for (const id of headerIds) assert.ok(id >= 0 && id <= 8, `header musicId ${id} within bound`);
});

/* ---------------- port resolution: native ids land on served files ---------------- */

test('rop1 audio faithful: port resolves the native clip ids to served Ogg files', () => {
  const manifest = loadManifest(MANIFEST_JSON, { base: '/' });
  // Every id the native paths above can name: title/menu 8, credits 7,
  // cond-1 0..8, op52 0..10, menu preview 4.
  for (let id = 0; id <= 8; id += 1) {
    assert.equal(bgmName(id, ROP1_PACK.audio), `snd/_S_BG_${String(id).padStart(2, '0')}.ogg`);
    const entry = bgmAudio(manifest, id, ROP1_PACK.audio);
    assert.ok(entry, `BGM ${id} resolves to a served asset`);
  }
  for (let id = 0; id <= 10; id += 1) {
    const name = `${ROP1_PACK.audio.sfxPrefix}${String(id).padStart(2, '0')}${ROP1_PACK.audio.extension}`;
    const entry = manifest.audioByName.get(name);
    assert.ok(entry, `SFX ${id} resolves to a served asset (${name})`);
  }
  assert.ok(manifest.audioByName.get('snd/_S_EFF_04.ogg'), 'menu preview id 4 served');
  // Served files exist on disk with the manifest size and an OggS head
  // (pack-1 leg of the audio-audit, which covers packs 2/3/4 only).
  assert.equal(manifest.audioByName.size, 20, '20 served pack-1 tracks');
  for (const entry of manifest.audioByName.values()) {
    const p = path.join(ROOT, 'public', entry.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(p), `served file missing: ${entry.name}`);
    const st = fs.statSync(p);
    assert.equal(st.size, entry.size, `${entry.name}: disk size != manifest size`);
    const head = Buffer.alloc(4);
    withFileDescriptor(p, 'r', (fd) => {
      fs.readSync(fd, head, 0, 4, 0);
    });
    assert.ok(head.equals(OGGS), `${entry.name}: served head is not OggS`);
  }
});

/* ---------------- port wiring (source text, never imported) ---------------- */

test('rop1 audio faithful: port wiring maps ids the way the native does', () => {
  // cond-1 (bgmId, enabled): enabled==0 stops instead of starting.
  assert.ok(APP_SRC.includes("effect.enabled === 0 ? 'stop'"), 'processEffects: cond-1 disabled -> stop');
  // Credits select BGM 7, matching the native clip-7 load in the 0x3e0xx region.
  assert.ok(APP_SRC.includes("ensureTrack('bgm:7'"), 'processEffects credits -> bgm:7');
  // Menu preview plays effect 4, matching SM_PlayMenu mov r0,#4 @0x5c6b8.
  assert.ok(APP_SRC.includes('sfxEntry(4)'), 'menu preview resolves SFX id 4');
  // Title views play clip 8, matching mov r0,#8 @0x5dd90 / @0x51f24 —
  // and NOT clip 1 (the assets.js:154 comment names 01; behaviour is 8).
  const titleKeys = [...APP_SRC.matchAll(/return '(bgm:\d+)'/g)].map((m) => m[1]);
  assert.ok(titleKeys.includes('bgm:8'), 'title views resolve bgm:8');
  assert.ok(!titleKeys.includes('bgm:1'), 'no title path resolves bgm:1');
  // SFX lifecycle never loops (native r1=0 on every effect-play entry).
  assert.ok(!/playSfx[\s\S]{0,2000}?\.loop\s*=\s*true/.test(APP_SRC), 'no SFX loop flag anywhere near playSfx');
});

/* ---------------- honesty: fixture pins no value it did not read ---------------- */

test('rop1 audio faithful: fixture pins no value it did not read', () => {
  assert.ok(FIX.refused.length >= 4, 'refused list present');
  assert.ok(FIX.formatStrings.bgm.bytes.includes('%02d'), 'format strings kept as formats, not id lists');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-audit-followup.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-audit-followup", async () => {
      const createMiniGameController = __imp_0_createMiniGameController;
/**
 * Pack 1 audit follow-up: cross-job handoff hunks + the eight confirmed
 * findings no batch owned. One test per applied hunk / fixed id.
 *
 * Proof style: functional state/pixel assertions where the surface is a
 * pure/VM seam, and exact source-word assertions where the surface is the
 * host wiring (the same shape the sibling audit suites use).
 */


// ---- Minimal DOM stub so importing src/app.js parks boot silently. ----
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? stubCanvas() : stubElement()),
  querySelector: () => null,
  activeElement: null,
  hidden: false,
  fullscreenElement: null,
  exitFullscreen: () => Promise.resolve(),
  documentElement: { dataset: {}, requestFullscreen: () => Promise.resolve() },
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
  addEventListener() {},
  removeEventListener() {},
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {}); // park boot silently

const app = await import("../../../src/app.js?__m=4");

const ROOT = new URL('..', __TESTS_URL);
const appSrc = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const viewSrc = fs.readFileSync(new URL('../src/minigames/view.js', __TESTS_URL), 'utf8');
const inputSrc = fs.readFileSync(new URL('../src/minigames/input.js', __TESTS_URL), 'utf8');
// .analysis/ is gitignored scratch evidence; absent on a clean checkout.
let keypadRec = null;
try { keypadRec = fs.readFileSync(new URL('../.analysis/rop1/keypad-2-8-direction-fix.md', __TESTS_URL), 'utf8'); } catch (error) {
  if (error?.code !== 'ENOENT') throw error;
}
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
}

/* ================= Part A: J4 render-surface handoff hunks ================= */

test('J4 hunk A: placed sprites use original initial-Y order, not moved Y or definition order', () => {
  assert.ok(appSrc.includes('const ordered = layout.spriteDrawOrder ?? layout.sprites;'),
    'mapSpriteDraws uses the resolver-owned native initial draw order');
  assert.ok(!appSrc.includes('.sort((a, b) => a.y - b.y'),
    'current moved Y is never used to re-sort original nodes');
  const map4 = mapsJson.maps.find((m) => m.id === 4);
  const layout = resolveSceneLayout(map4, { objPos: { '5:2': { x: 222, y: 1 } },
    objShow: {}, spriteMotions: {}, doors: [], zones: [] });
  assert.deepEqual(layout.sprites.map((s) => s.resourceId), [16, 19, 17, 15, 14, 13, 18]);
  assert.deepEqual(layout.spriteDrawOrder.map((s) => s.resourceId), [18, 13, 15, 19, 17, 14, 16],
    'loadResource/addNodes signed-Y order: resource17 must paint after resource15');
  assert.equal(layout.spriteDrawOrder.find((s) => s.index === 2).y, 1, 'current moved coordinate remains intact');
});

test('Approved ROP1-B234 (S18-V03): flashlight radius uses the native 60/59/58/59 ping-pong and survives the counter wrap', () => {
  assert.ok(appSrc.includes("flashlightRadiusFor(GAME_PACK.id === 1 && typeof flashlightPhase === 'number' ? flashlightPhase : gameFrame)"),
    'renderer helper supplies the period-4 radius from the wrap-surviving phase');
  assert.ok(appSrc.includes('let flashlightPhase = 0;'), 'the light phase exists next to the native byte counter');
  assert.ok(!appSrc.includes('radius: 58 + (gameFrame % 3)'), 'old modulo-3 cycle removed');
  assert.equal(flashlightRadiusFor(0), 60);
  assert.equal(flashlightRadiusFor(1), 59);
  assert.equal(flashlightRadiusFor(2), 58);
  assert.equal(flashlightRadiusFor(3), 59);
});

test('J4 hunk C: opcode 54 no longer announces the ending title', () => {
  assert.ok(!appSrc.includes('notify(endingStatusText(catalogs, effect))'),
    'native GameOver_Render 0x3e180 / EndData_getTitle 0x4a82c draw no ending name at unlock');
  // The pure text helper stays exported for the gallery/readers.
  assert.equal(typeof app.endingStatusText, 'function');
});

test('J4 hunk D: title controller is built at state entry (not after drawTitle)', () => {
  const start = appSrc.indexOf('function handoffSplashToTitle');
  assert.ok(start > 0);
  const body = appSrc.slice(start, appSrc.indexOf('\n}', start));
  const buildAt = body.indexOf('buildTitleMenu();');
  const drawAt = body.indexOf('drawTitle(token).then');
  assert.ok(buildAt > 0 && drawAt > 0, 'both call sites present');
  assert.ok(buildAt < drawAt, 'buildTitleMenu precedes drawTitle in the handoff');
});

test('J4 hunk E: room banner carries floor + p/RMFL badge', () => {
  assert.equal(app.roomFloorForMap(0), 5);
  assert.equal(app.roomFloorForMap(6), 5);
  assert.equal(app.roomFloorForMap(7), 4);
  assert.equal(app.roomFloorForMap(33), 1);
  assert.equal(app.roomFloorForMap(34), 0, 'getFloor -> 0 / RMFL0 for 34..99');
  assert.equal(app.roomFloorForMap(70), 0);
  assert.equal(app.roomFloorForMap(100), null, 'maps >99 keep the previous badge');
  assert.ok(appSrc.includes('p/RMFL${floor}'), 'producer resolves the RMFL art');
  assert.ok(appSrc.includes('badgeImage'), 'producer supplies the decoded-art descriptor');
});

/* ================= Part A: J1 host input ================= */

test('J1 hunk: movePlayer/touchMoveTo are gated while cursorVisible is false', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);
  const before = session.snapshot().cursor.y;
  session.movePlayer(0, 1);
  const moved = session.snapshot().cursor.y;
  assert.equal(moved, before + 5, 'ordinary move works');
  session.game.cursorVisible = false;
  const gate = session.movePlayer(0, 1);
  assert.equal(gate.snapshot.cursor.y, moved, 'movePlayer refuses while hidden');
  const touch = session.touchMoveTo(session.game.cursor.x, session.game.cursor.y + 40);
  assert.deepEqual(touch, { moved: false }, 'touchMoveTo refuses while hidden');
});

test('J1 hunk: the minigame view routes keydown/keyup through the controller', () => {
  assert.ok(viewSrc.includes('ctl.routeKeyEvent(event)'), 'keydown routing wired');
  assert.ok(viewSrc.includes('ctl.routeKeyUp(event)'), 'keyup release wired');
});

/* ================= Part A: J2 host audio/timer ================= */

test('J2 hunk: minigame timer paints the decoded i/_IMG_TN strip, not the font', () => {
  assert.ok(viewSrc.includes('assets?.timerStrip'), 'view consumes the decoded strip seam');
  assert.ok(!viewSrc.includes("assets.strip ?? 'i/_IMG_TN'"), 'URL-string arg removed');
  const drawn = [];
  const ctx = {
    drawImage(...args) { drawn.push(args); },
    fillText() { throw new Error('font fallback must not run with a decoded strip'); },
  };
  const strip = { width: TIMER_STRIP_DIMS.w, height: TIMER_STRIP_DIMS.h };
  paintTimerReadout(ctx, strip, 61010);
  assert.equal(drawn.length, 8, 'eight sliced digit sprites');
});

/* ================= Part A: J3 gas game-over seam ================= */

test('J3 seam: a timeout inside a mounted minigame reaches GameOver kind 0', () => {
  // Pack side: the controller produces a timeout result (timeoutGameOver 0).
  const mgSession = createMiniGame(1);
  let t = 0;
  let exited = null;
  const ctl = createMiniGameController(mgSession, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
    onExit: (result) => { exited = result; },
  });
  ctl.confirm(); // dismiss instructions -> active play
  assert.equal(mgSession.snapshot().popup, -1);
  ctl.timeout();
  assert.equal(exited?.outcome, 'timeout');
  assert.equal(exited?.timeoutGameOver, 0);
  ctl.destroy();

  // Core side: resolveMinigame(timeout) raises GameOver kind 0 and bit 110.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);
  session.wait = 'minigame';
  session.pendingRequest = { type: 'minigame', id: 1 };
  const snap = session.resolveMinigame({ id: 1, outcome: 'timeout' });
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(snap.pendingRequest, { type: 'gameover', id: 0 });

  // Host side: the committed app consumes the controller timeout and calls
  // the core resolver.
  // The host never polls the controller clock: expiry is consumed only from a
  // completed drawTimer(1) paint receipt (6facaf80), then routed as a typed timeout.
  assert.ok(!appSrc.includes('mg.controller.timeout()'), 'no host clock poll invents a timeout');
  assert.ok(/function checkMiniRoomExpiry\(\) \{\s*return mg\?\.timerPaintOwner \? consumeMiniTimerPaint\(mg\.timerPaintOwner\) : false;/.test(appSrc),
    'checkMiniRoomExpiry consumes the timeout paint receipt');
  assert.ok(appSrc.includes("onMiniExit({ id: owner.id, outcome: 'timeout' }, owner)"),
    'the consumed receipt exits as a typed timeout');
  assert.ok(appSrc.includes('session.resolveMinigame({ id: result.id, outcome: result.outcome })'),
    'onMiniExit hands the typed result to the core');
  void t;
});

/* ================= Part B: map-effects persistent cover ================= */

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0 } = {}) {
  return {
    id, imageId, doors: [], sprites: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}
const synthSession = (maps) => new GameSession({
  mapsJson: { maps },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
});
function ticksWhile(session, kind, limit = 500) {
  let n = 0;
  while (session.snapshot().wait === kind) {
    if (n++ > limit) throw new Error(`${kind} stall`);
    session.tick();
  }
  return n;
}

// Pin moved 2026-09-21 (live report: "4층에서 3층으로 가는 구멍" went black for
// good on the deployed aaa4b87). The flag persists WITHIN a map, but every map
// load clears it: loadResource @0x50948 `strb r5,[r2,#0x4c]` zeroes camera+0x4c
// together with +0x42/+0x43/+0x47/+0x4b/+0x4d. 28 shipped transitions do a
// cover-out and then 25(N) into a map that never runs a cover-in (쪽방 4층
// chunk 7 = 45(110,0) 25(15) into 쪽방 3층 is the reported one). Moving this
// back to "persistent cover survives the map change" re-creates that black
// screen on every one of them once the cover-out is skipped.
test('map-effects cover-persistent-covered-flag: skip cover-out sets it, cover-in or a map load clears it', () => {
  // A: op28 title wait, then op45 coverOut (packed 105, speed byte 1).
  const A = synthMap({ id: 900, funcs: ['', '1c2d6901'] });
  const B = synthMap({ id: 901, funcs: ['', ''] }); // map change, no effects
  const C = synthMap({ id: 902, funcs: ['', '2d0502'] }); // op45 coverIn (packed 5)
  const D = synthMap({ id: 903, funcs: ['', '2d6901'] }); // non-skip coverOut
  // E: skipped coverOut then coverIn in the SAME chunk - the in-map clear.
  const E = synthMap({ id: 904, funcs: ['', '1c2d69012d0502'] });
  const s = synthSession([A, B, C, D, E]);

  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'title');
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().status, 'done', 'skip drained the title + coverOut');
  assert.equal(s.snapshot().covered, true, 'Approved ROP1-B346 (S04-V01): skipped coverOut applies the Map_SetEffCoverOut 0x4e90c OUT arm');

  s.loadMap(901);
  assert.equal(s.snapshot().covered, false, 'loadResource 0x50948 zeroes camera+0x4c on every map load');

  s.loadMap(904);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
  assert.equal(s.snapshot().covered, false, 'Map_SetEffCoverIn 0x4e85c clears camera+0x4c inside the map');

  s.loadMap(902);
  assert.equal(s.snapshot().mapEffect.kind, 'coverIn', 'the reveal wipe runs');
  ticksWhile(s, 'mapEffect');
  assert.equal(s.snapshot().covered, false);

  // The non-skip setter leaves the flag alone, but procCamera completion
  // 0x50edc sets it before the following Render (not only under skip).
  s.loadMap(903);
  assert.equal(s.snapshot().covered, false);
  ticksWhile(s, 'mapEffect');
  assert.equal(s.snapshot().covered, true, 'procCamera 0x50edc latches +0x4c on normal CoverOut completion');
});

test('the reported 4F -> 3F hole: skipped 45(110,0) then 25(15) lands in a visible room', () => {
  // 쪽방 4층 chunk 7 carries 45(110,0) 25(15); 쪽방 3층's entry chunks run no
  // cover-in (op 41/45 with an inward code) at all.
  const hole = synthMap({ id: 14, funcs: ['', '1c2d6e00190f'] }); // title wait, coverOut(110,0), 25(15)
  const below = synthMap({ id: 15, funcs: ['', ''] });
  const s = synthSession([hole, below]);
  s.loadMap(14);
  assert.equal(s.snapshot().wait, 'title');
  s.setSkipEvent(true);
  s.tick();
  // Commit f273fda09e: opcode 25 under skip stops at yield before loader reservation
  const step1 = s.snapshot();
  assert.equal(step1.mapId, 14, 'first tick under skip stops at opcode 25 yield');
  assert.equal(step1.wait, 'yield');
  assert.equal(step1.covered, true, 'Approved ROP1-B346 (S04-V01): skipped coverOut applies the Map_SetEffCoverOut 0x4e90c OUT arm');
  assert.equal(step1.pendingMapId, 15);
  assert.equal(step1.skipping, true);
  s.tick();
  // EventMgr retirement installs loader7 without loading or painting.
  // The original map0/map8/map50 owner traces keep the old room through
  // that Render; only the following LoadFrame_Process clears its cover.
  const retired = s.snapshot();
  assert.equal(retired.mapId, 14, 'retirement still belongs to the old 4F room');
  assert.equal(retired.wait, 'loader');
  assert.equal(retired.covered, true, 'Approved ROP1-B346: the outgoing room stays covered through loader reservation');
  assert.deepEqual(retired.pendingLoader, {
    kind: 7, reason: 'event-map', originMapId: 14, targetMapId: 15,
  });
  assert.equal(retired.skipping, false, 'event retirement clears skip, not the pending loader');
  s.tick();
  const snap = s.snapshot();
  assert.equal(snap.mapId, 15, 'the next loader Process enters the 3F room');
  assert.equal(snap.pendingLoader, null);
  assert.equal(snap.wait, null, 'the destination C0 is idle');
  assert.equal(snap.covered, false, 'the map load cleared camera+0x4c - the 3F room is drawn');
  assert.equal(snap.mapEffect, null);
  assert.equal(snap.alpha, -1, 'no screen overlay either');
});

test('map-effects cover-persistent-covered-flag: blind mode 1 sets, mode 0 clears', () => {
  const E = synthMap({ id: 900, funcs: ['', '1c2969'] }); // op28 then blind mode 1 (packed 105)
  const F = synthMap({ id: 901, funcs: ['', '290a'] }); // blind mode 0 (packed 10)
  const s = synthSession([E, F]);
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().covered, true, 'Approved ROP1-B346 (S04-V01): skipped blind-out applies the Map_setBlind 0x4e784 OUT arm');
  s.loadMap(901);
  assert.equal(s.snapshot().covered, false, 'Map_setBlind mode 0 0x4e7cc clears it unconditionally');
});

test('map-effects cover-persistent-covered-flag: the renderer skips the map while covered', () => {
  // The VM publishes the flag and the host forwards it into the map state.
  assert.ok(appSrc.includes('covered: snap.covered === true'),
    'the scene map state carries the persistent cover');
  const rendererSrc = fs.readFileSync(new URL('../src/render/renderer.js', __TESTS_URL), 'utf8');
  assert.ok(rendererSrc.includes('if (options.covered === true) return;'),
    'paintMap leaves the black clear while covered (drawMap 0x4f7a8)');
});

/* ================= Part B: items-inventory full bag ================= */

test('items-inventory disasm-fullbag-acquisition-count: one frame per declared output', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  const disItem = catalogs.groups['0'].rows.findIndex((row) => row.disAsmIdx >= 0);
  assert.ok(disItem >= 0);
  const present = disassemblyFor(catalogs, disItem).outputs.filter((v) => v !== -1);
  assert.ok(present.length >= 2, 'this recipe declares at least two outputs');
  while (session.game.itemSlots.filter((s) => s !== null).length < INVENTORY_CAPACITY) {
    insertItem(session.game, 0);
  }
  session.game.itemSlots[0] = disItem;
  // Approved ROP1-B30 (S11-02, commit c76022307c): disassembly is refused when capacity is insufficient, preserving source
  assert.throws(() => disassembleItem(session, catalogs, 0), /inventory full/);
  assert.equal(session.game.itemSlots[0], disItem, 'source item is preserved');
});

/* ================= Part B: room-draw blind duration ================= */

test('room-draw blind-duration-fixed-20: blind finishes at type+1, owner resumes next tick', () => {
  const s = synthSession([synthMap({ id: 900, funcs: ['', '2904'] })]); // op41(4) mode 0
  s.loadMap(900);
  assert.equal(s.snapshot().mapEffect.type, 4);
  assert.equal(s.snapshot().mapEffect.total, 4, 'counter = type, never fixed 20');
  for (let i = 0; i < 5; i++) s.tick();
  assert.equal(s.snapshot().mapEffect, null, 'type + 1 terminates effect painting');
  assert.equal(s.snapshot().wait, 'mapEffect', 'owner still waits on the terminating tick');
  assert.equal(ticksWhile(s, 'mapEffect'), 1, 'the next owner tick resumes the script');
});

/* ================= Part B: choice-select ================= */

test('choice-select empty-label-line-count: a zero-length label is 0 lines', () => {
  assert.equal(hfChoiceLineCount('', 162), 0);
  assert.deepEqual(wrapChoiceLabel('', 162), []);
  const owner = createNativeChoice({ id: 'e', opcode: 51, labels: ['', 'B'], W: 240, H: 400 });
  const row = owner.snapshot().rows[0];
  assert.equal(row.lineCount, 0);
  assert.equal(row.h, 5, 'rowH = 15*0+5');
});

test('choice-select escape-bytes-not-zero-width: &/|/{/}/$/\\ are zero-width', () => {
  assert.equal(hfChoiceLineCount('a&b', 162), 1);
  assert.equal(hfChoiceLineCount('a&b', 14), 1, 'escape never triggers a wrap');
  assert.deepEqual(wrapChoiceLabel('a&b', 162), ['ab'], 'escape byte not drawn');
  assert.deepEqual(wrapChoiceLabel('a;b', 162), ['a', 'b'], "';' still newlines");
  for (const esc of ['&', '|', '{', '}', '$', '\\']) {
    assert.deepEqual(wrapChoiceLabel(`a${esc}b`, 162), ['ab'], `${esc} is zero-width`);
  }
});

test('choice-select extra-numeric-key-aliases: raw ints 5/7/9 are not native codes', () => {
  const c = createNativeChoice({ id: 'k', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  assert.equal(c.handleKey(5).effect, 'none', 'raw 5 no longer OK');
  assert.equal(c.handleKey(7).effect, 'none', 'raw 7 no longer notebook');
  assert.equal(c.handleKey(9).effect, 'none', 'raw 9 no longer keyword');
  assert.equal(c.handleKey(53).effect, 'confirm', "ASCII '5' still OK");
});

test('choice-select dom-row-layer-extra-input: transparent layer is inspect-only', () => {
  const start = appSrc.indexOf('function syncNativeChoiceLayer');
  assert.ok(start > 0);
  const body = appSrc.slice(start, appSrc.indexOf('\n}', start));
  assert.ok(body.includes('if (!INSPECT)'), 'the focus/Tab/Enter path is gated to ?inspect=1');
});

/* ================= Part B: keypad 2/8 doc wording ================= */

test('keypad-2-8-inverted: docs no longer assert the native-faithful port mapping', () => {
  assert.ok(inputSrc.includes('host convention'), 'input.js header documents the host flip');
  assert.ok(inputSrc.includes('01479f0'), 'input.js header cites the decision commit');
});

test('keypad-2-8-inverted: the local analysis record is marked stale', { skip: keypadRec === null && '.analysis record absent (gitignored)' }, () => {
  assert.ok(keypadRec.includes('STALE'), 'the record is marked stale');
  assert.ok(keypadRec.includes("'2' = DOWN") || keypadRec.includes('2 = DOWN'),
    'the record states the host convention');
  void ROOT;
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-audit-J2-host-audio-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-audit-J2-host-audio-timer", async () => {
      const parse = __imp_1_parse;
/**
 * Proof suite: Pack-1 Host Audio, Clocks, and Lifecycle (Job J2).
 *
 * Audited IDs:
 *  1. minigame-gas-clock-never-resumes (MiniGame_Render 0x55084 TimerPause(0) on popup==-1)
 *  2. minigame-gas-gameover-unreachable (completed mini timer paint owns expiry)
 *  3. minigame-phantom-zero-countdown (drawTimer 0x3d27c limit==0 suppression)
 *  4. volume-level-granularity (OptionMenu_SetValue row 0 maps 0..5 by volumeLevel / 5)
 *  5. sfx-retrigger-dropped (PlayLoadedEffect 0x5c64c tail-calls MC_mdaPlay unconditionally)
 *  6. options-close-restores-bgm (OptionMenu in-game exit 0x5b33c does not reload BGM)
 *  7. menu-bgm-no-restart-on-return (MenuFrame_SetElementFunc 0x51ee4 reloads clip 8 on install)
 *  8. host-pause-button-freezes-gas-timer (GameFrame_Process 0x3dd68 auto-unpauses; no pause button)
 *  9. blur-pauses-clocks-but-not-the-frame-loop (MainFrame_HideNotify 0x4e294 unsets timer)
 * 10. no-30ms-tick-floor-after-stall (MyTimer_setTimerAfterPaint 0x567dc 30ms floor)
 * 11. tick-dropped-while-paint-in-flight (paintOwner.busy checked before nextTickAnchor)
 * 12. script-bgm-applies-immediately (EventMgr_onConditions cond-1 0x38d7c only writes _bgmIdx)
 */

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');

function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}

const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });

function findFunctionNode(name) {
  let found = null;
  walk(ast, (node) => {
    if (found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    if (node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'FunctionDeclaration' && node.declaration.id?.name === name) {
      found = node.declaration;
    }
  });
  return found;
}

test('1. minigame-gas-clock-never-resumes: resumeTimer checks mg.miniPaused', () => {
  const resumeTimerNode = findFunctionNode('resumeTimer');
  assert.ok(resumeTimerNode, 'resumeTimer function exists');
  const code = appSource.slice(resumeTimerNode.start - 400, resumeTimerNode.end);
  assert.ok(code.includes('mgOpen: Boolean(mg && mg.miniPaused !== false)'), 'mgOpen checks miniPaused state, not just mg presence');
  assert.ok(code.includes('// [audit-J2]'), 'carries audit-J2 tag');
});

test('2. minigame-gas-gameover-unreachable: checkMiniRoomExpiry runs in frameLoop during mg', () => {
  const frameLoopNode = findFunctionNode('frameLoop');
  assert.ok(frameLoopNode, 'frameLoop function exists');
  const code = appSource.slice(frameLoopNode.start, frameLoopNode.end);
  assert.ok(code.includes('checkMiniRoomExpiry()'), 'checkMiniRoomExpiry is called in frameLoop when mg is mounted');
});

test('3. minigame-phantom-zero-countdown: only an armed timer is drawable, including paused zero', () => {
  // GameFrame_drawTimer 0x3d240: 0x3d288-0x3d294 gates on a nonzero
  // limit; 0x3d268-0x3d278 (paused) / 0x3d650-0x3d684 (running) retains
  // the signed remainder. Digit drawing precedes expiry at 0x3d60c.
  const clock = findFunctionNode('timerRemainingMs');
  let callback;
  walk(findFunctionNode('mountMinigame'), node => {
    if (node.type === 'Property' && node.key?.name === 'timerRemainingMs') callback = node.value;
  });
  assert.ok(clock); assert.ok(callback);
  const ctx = { GAME_PACK: { id: 1 }, Date: { now: () => 100000 }, timerPaintOwner: {} };
  vm.runInNewContext(`${appSource.slice(clock.start, clock.end)}
    this.readPaint = ${appSource.slice(callback.start, callback.end)};
    this.readClock = timerRemainingMs;`, ctx);
  const cases = [
    [{ minutes: 0, running: false, remainingMs: 0 }, null],
    [{ minutes: 1, running: false, remainingMs: 60000 }, 60000],
    [{ minutes: 1, running: false, remainingMs: 0 }, 0],
    [{ minutes: 1, running: false, remainingMs: 0, paintRemainingMs: -1000 }, -1000],
    [{ minutes: 1, running: true, endsAt: 159990 }, 59990],
    [{ minutes: 1, running: true, endsAt: 100000 }, 0],
    [{ minutes: 1, running: true, endsAt: 99000 }, -1000],
  ];
  for (const [timer, expected] of cases) {
    ctx.timerRun = timer;
    assert.equal(ctx.readPaint(), expected, JSON.stringify(timer));
    assert.equal(ctx.timerPaintOwner.timer, timer, 'receipt owner tracks the actual timer occurrence');
  }
  assert.equal(ctx.readClock(), 0, 'non-painter consumers still receive clamped remaining time');
  for (const id of [2, 3, 4, 5, 6]) {
    ctx.GAME_PACK = { id };
    assert.equal(ctx.readPaint(), 0, `pack ${id} keeps its clamped painter value`);
  }
});

test('4. volume-level-granularity: levels 0..5 scale by volumeLevel / 5', () => {
  // OptionMenu_SetValue 0x5afb0 multiplies by 20 and SetEffectVolume 0x5c4c4
  // multiplies again. Approved ROP1-B23 (S08-13): the port uses one linear step.
  const audioOwnerNode = findFunctionNode('createAudioOwner');
  assert.ok(audioOwnerNode, 'createAudioOwner function exists');
  const code = appSource.slice(audioOwnerNode.start, audioOwnerNode.end);
  assert.ok(
    code.includes('const level = volumeLevel / 5'),
    'createAudioOwner maps volumeLevel 0..5 to 0, 0.2, 0.4, 0.6, 0.8, 1',
  );
  assert.ok(
    !code.includes('volumeLevel === 0 ? 0 : 1'),
    'the GainNode is born at the same linear level, not saturated at 1',
  );
});

test('5. sfx-retrigger-dropped: playSfx retriggers existing live audio element', () => {
  // playSfx delegates to startSfx (native SoundPool prepare/start split); the keyed retrigger lives there.
  assert.ok(findFunctionNode('playSfx'), 'playSfx function exists');
  assert.ok(appSource.slice(findFunctionNode('playSfx').start, findFunctionNode('playSfx').end).includes('startSfx(src)'),
    'playSfx starts the effect through startSfx');
  const startSfxNode = findFunctionNode('startSfx');
  assert.ok(startSfxNode, 'startSfx function exists');
  const code = appSource.slice(startSfxNode.start, startSfxNode.end);
  assert.ok(code.includes("existing.currentTime = 0;"), 'resets currentTime to 0');
  assert.ok(code.includes("existing.play();"), 'calls play() on existing element');
  assert.ok(code.includes("return 'retriggered';"), "returns 'retriggered' status");
});

test('6. options-close-restores-bgm: secondaryOptionsCommit only unpauses BGM on title', () => {
  const commitNode = findFunctionNode('secondaryOptionsCommit');
  assert.ok(commitNode, 'secondaryOptionsCommit function exists');
  const code = appSource.slice(commitNode.start, commitNode.end);
  assert.ok(
    code.includes("if (phase === 'nogame' && bgmEnabled === true && !muted && !titleMusicServiced) unlockAudio();"),
    'unlockAudio only runs on phase === nogame when not already serviced',
  );
  assert.ok(!code.includes("if (phase === 'ingame' && bgmEnabled === true && !muted) unlockAudio();"), 'ingame close does not reload BGM');

  const ctx = {
    GAME_PACK: { id: 1 },
    secondary: { kind: 'options', phase: 'nogame', leaf: { values: [5, 0, 0, 3, 0], endings: [0, 0, 0] }, returnTo: { type: 'title-main' } },
    commitOptionsTransaction: () => ({ ok: true }),
    closeSecondary: () => {},
    unlocked: 0,
    unlockAudio: () => { ctx.unlocked++; },
    syncChrome: () => {},
    requestTitlePaint: () => {},
    requestMenuPaint: () => {},
    notify: () => {},
    screen: 'title',
    request: 1,
    bgmEnabled: true,
    muted: false,
    lastPanelSig: null,
  };
  vm.createContext(ctx);
  const fnDecl = appSource.slice(commitNode.start, commitNode.end);
  vm.runInContext(`${fnDecl}\nthis.secondaryOptionsCommit = secondaryOptionsCommit;`, ctx);

  // Behavioral check: title-only restart when titleMusicServiced is false
  ctx.unlocked = 0;
  ctx.secondaryOptionsCommit('cancel-commit', false);
  assert.equal(ctx.unlocked, 1, 'unlockAudio called on title return when not pre-serviced');

  // Behavioral check: no duplicate pre-serviced restart when titleMusicServiced is true
  ctx.secondary = { kind: 'options', phase: 'nogame', leaf: { values: [5, 0, 0, 3, 0], endings: [0, 0, 0] }, returnTo: { type: 'title-main' } };
  ctx.unlocked = 0;
  ctx.secondaryOptionsCommit('cancel-commit', true);
  assert.equal(ctx.unlocked, 0, 'unlockAudio not called when titleMusicServiced is true');

  // Behavioral check: in-game close does not reload BGM
  ctx.secondary = { kind: 'options', phase: 'ingame', leaf: { values: [5, 0, 0, 3, 0], endings: [0, 0, 0] }, returnTo: { type: 'overview' } };
  ctx.unlocked = 0;
  ctx.secondaryOptionsCommit('cancel-commit', false);
  assert.equal(ctx.unlocked, 0, 'unlockAudio not called for in-game options close');
});

test('7. menu-bgm-no-restart-on-return: a live BG08 survives MenuFrame return; a stopped clip still reloads', () => {
  // MenuFrame_SetElementFunc 0x51f24..0x51f30 always reloads clip 8.
  // Approved ROP1-B94 (S16-01): pack 1 skips that reload while clip 8 is playing.
  const syncNode = findFunctionNode('syncTitleDestinationMusic');
  assert.ok(syncNode, 'syncTitleDestinationMusic function exists');
  const players = [];
  const ctx = {
    GAME_PACK: { id: 1 }, screen: 'title', request: 7, titleMenu: { state: { view: 'main' } },
    muted: false, bgmEnabled: true, playingBgmKey: 'bgm:8', bgmPlayOk: true,
    gate: { isCurrent: token => token === 7 }, manifest: {}, bgmAudio: () => ({ src: 'bgm8.ogg' }),
    notify() {},
  };
  vm.createContext(ctx);
  vm.runInContext(`${appSource.slice(findFunctionNode('createAudioGuard').start, findFunctionNode('createAudioGuard').end)}
    ${appSource.slice(findFunctionNode('isAutoplayBlockError').start, findFunctionNode('isAutoplayBlockError').end)}
    ${appSource.slice(findFunctionNode('releaseAudioElement').start, findFunctionNode('releaseAudioElement').end)}
    ${appSource.slice(findFunctionNode('mediaErrorOf').start, findFunctionNode('mediaErrorOf').end)}
    ${appSource.slice(findFunctionNode('createAudioOwner').start, findFunctionNode('createAudioOwner').end)}
    ${appSource.slice(findFunctionNode('ensureTrack').start, findFunctionNode('ensureTrack').end)}
    ${appSource.slice(findFunctionNode('titleTrackKeyForView').start, findFunctionNode('titleTrackKeyForView').end)}
    ${appSource.slice(syncNode.start, syncNode.end)}
    this.syncTitleDestinationMusic = syncTitleDestinationMusic;
    this.ensureTrack = ensureTrack;
    this.createAudioOwner = createAudioOwner;`, ctx);
  ctx.audioOwner = ctx.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  ctx.ensureTrack('bgm:8', 7);
  players[0].currentTime = 12;
  ctx.syncTitleDestinationMusic('help', 'main');
  assert.equal(players.length, 1, 'a live clip 8 is not reloaded');
  assert.equal(players[0].currentTime, 12);
  assert.equal(players[0].src, 'bgm8.ogg');
  ctx.audioOwner.stopBgm();
  ctx.syncTitleDestinationMusic('help', 'main');
  assert.equal(players.length, 2, 'a stopped clip 8 is still loaded and played from the start');
  assert.equal(players[1].currentTime, 0);
  ctx.GAME_PACK = { id: 2 };
  ctx.audioOwner = ctx.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  const before = players.length;
  ctx.ensureTrack('bgm:8', 7);
  players.at(-1).currentTime = 9;
  ctx.syncTitleDestinationMusic('help', 'main');
  assert.equal(players.length, before + 2, 'packs 2-6 still reload clip 8 on return');
  assert.equal(players.at(-1).currentTime, 0);
});

test('8. host-pause-button-freezes-gas-timer: pack 1 has no host pause button', () => {
  let pauseIf = null;
  let pauseBtnHandler = null;
  walk(ast, (node) => {
    if (pauseIf) return;
    if (node.type !== 'IfStatement' || node.test?.name !== 'pauseBtn') return;
    const text = appSource.slice(node.start, node.end);
    if (text.includes('pauseBtn.remove()') || text.includes("addEventListener('click'")) pauseIf = node;
  });
  assert.ok(pauseIf, 'pauseBtn shell gate found');
  const block = appSource.slice(pauseIf.start, pauseIf.end);
  // Owner 2026-10-29: pack 1 removes the control. Activity hide/show remains.
  assert.ok(block.includes('GAME_PACK.id === 1'), 'pack 1 is excluded from the host pause control');
  assert.ok(block.includes('pauseBtn.remove()'), 'pack 1 detaches the shell button');
  walk(pauseIf, (child) => {
    if (pauseBtnHandler) return;
    if (child.type === 'CallExpression' && child.callee?.property?.name === 'addEventListener'
      && child.arguments?.[0]?.value === 'click') pauseBtnHandler = child.arguments[1];
  });
  assert.ok(pauseBtnHandler, 'packs 2-6 keep one pause click listener');
  const handlerCode = appSource.slice(pauseBtnHandler.start, pauseBtnHandler.end);
  assert.ok(!handlerCode.includes('onAppHidden('), 'the remaining callback is not a pack-1 HideNotify');
  assert.ok(!handlerCode.includes('onAppVisible('), 'the remaining callback is not a pack-1 ShowNotify');

  const tickTimerNode = findFunctionNode('tickTimer');
  assert.ok(tickTimerNode, 'tickTimer function exists');
  const tickCode = appSource.slice(tickTimerNode.start, tickTimerNode.end);
  assert.ok(!tickCode.includes('paused ||'), 'tickTimer does not bail out on paused');

  const frameLoopNode = findFunctionNode('frameLoop');
  const frameCode = appSource.slice(frameLoopNode.start, frameLoopNode.end);
  assert.ok(frameCode.includes('if (paused) tickTimer(request);'), 'frameLoop ticks gas timer while paused');
});

test('9. blur-pauses-clocks-but-not-the-frame-loop: appHidden pauses timer and freezes frameLoop', () => {
  const onAppHiddenNode = findFunctionNode('onAppHidden');
  assert.ok(onAppHiddenNode, 'onAppHidden function exists');
  const hideCode = appSource.slice(onAppHiddenNode.start, onAppHiddenNode.end);
  assert.ok(hideCode.includes('appHidden = true;'), 'sets appHidden = true');
  assert.ok(hideCode.includes('pauseTimerForAppHide();'), 'calls pauseTimerForAppHide()');

  const onAppVisibleNode = findFunctionNode('onAppVisible');
  assert.ok(onAppVisibleNode, 'onAppVisible function exists');
  const visCode = appSource.slice(onAppVisibleNode.start, onAppVisibleNode.end);
  assert.ok(visCode.includes('appHidden = false;'), 'sets appHidden = false');
  assert.ok(visCode.includes('lastTick = 0;'), 'resets lastTick');
  assert.ok(visCode.includes('lastPlaytimeTick = 0;'), 'resets lastPlaytimeTick');
  assert.ok(visCode.includes("if (GAME_PACK.id === 1 || screen === 'game') resumeTimerAfterAppShow();"), 'resumes timer if in game or pack 1');

  const frameLoopNode = findFunctionNode('frameLoop');
  const frameCode = appSource.slice(frameLoopNode.start, frameLoopNode.end);
  assert.ok(frameCode.includes('appHidden') && frameCode.includes('lastPlaytimeTick = now;'), 'frameLoop early-returns when appHidden is true');

  assert.ok(appSource.includes("document.addEventListener('visibilitychange'"), 'registers visibilitychange listener');
  assert.ok(appSource.includes("window.addEventListener('blur'"), 'registers blur listener');
  assert.ok(appSource.includes("window.addEventListener('focus'"), 'registers focus listener');
});

test('10. no-30ms-tick-floor-after-stall: nextTickAnchor enforces 30ms floor', () => {
  const anchorNode = findFunctionNode('nextTickAnchor');
  assert.ok(anchorNode, 'nextTickAnchor function exists');
  const code = appSource.slice(anchorNode.start, anchorNode.end);
  assert.ok(code.includes('Math.max(lastTick + period, now + 30 - period)'), 'clamps stall debt to now + 30 - period');

  const sandbox = {};
  vm.runInNewContext(`${code}; this.nextTickAnchor = nextTickAnchor;`, sandbox);
  const anchor = sandbox.nextTickAnchor;
  assert.equal(anchor(0, 2000, 55), 1975, '2000ms stall on 55ms period clamps to 1975 (25ms debt -> 30ms delay)');
  assert.equal(anchor(100, 5000, 50), 4980, '5000ms stall on 50ms period clamps to 4980 (20ms debt -> 30ms delay)');
  assert.equal(anchor(0, 66.67, 55), 55, 'normal due tick advances exactly one period');
});

test('11. ordinary room tick: paintOwner.busy check precedes its nextTickAnchor', () => {
  const frameLoopNode = findFunctionNode('frameLoop');
  assert.ok(frameLoopNode, 'frameLoop function exists');
  const code = appSource.slice(frameLoopNode.start, frameLoopNode.end);
  const busyIdx = code.indexOf('if (paintOwner.busy() || halt || !session) return;');
  // Earlier modal branches own separate cadence; compare the ordinary room
  // anchor after this exact room guard, not the first quicksave anchor.
  const anchorIdx = code.lastIndexOf('lastTick = nextTickAnchor(lastTick, now, gameTickMs);');
  assert.ok(busyIdx !== -1, 'paintOwner.busy check found');
  assert.ok(anchorIdx !== -1, 'nextTickAnchor call found');
  assert.ok(busyIdx < anchorIdx, 'paintOwner.busy check must happen BEFORE nextTickAnchor to prevent dropping ticks');
});

test('12. script-bgm-applies-immediately: script BGM stashed until mapEnter', () => {
  const processEffectsNode = findFunctionNode('processEffects');
  assert.ok(processEffectsNode, 'processEffects function exists');
  const code = appSource.slice(processEffectsNode.start, processEffectsNode.end);
  assert.ok(
    code.includes("pendingScriptBgm = effect.enabled === 0 ? 'stop' : `bgm:${effect.bgmId}`;"),
    'case bgm stashes pendingScriptBgm',
  );
  assert.ok(
    code.includes('if (pendingScriptBgm !== null) {'),
    'case mapEnter applies pendingScriptBgm',
  );
});

async function miniResultTimerBoundary(t, id, { armed = true } = {}) {
  // Unit component fixture, not a whole-story route: real VM opcode22/19,
  // real mounted view/controller keys, and exact app clock/exit/callback bodies.
  // Canvas readback/writeback are explicit doubles, not pixel proof.
  const env = createMiniExitDom(fileURLToPath(new URL('..', __TESTS_URL)));
  let view = null, closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    try { view?.destroy(); } finally { env.restore(); }
  };
  t.after(close);
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [],
      conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' },
        { id: 1, hex: `${armed ? '1601' : ''}13${id.toString(16).padStart(2, '0')}` }] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.loadMap(900); session.inspect(1);
  for (let n = 0; n < 10 && session.wait !== 'minigame'; n += 1) session.tick();
  assert.equal(session.wait, 'minigame');
  let now = 100000;
  const noop = () => {};
  const canvas = env.dom.document.createElement('canvas'); canvas.width = 240; canvas.height = 400;
  const strip = env.dom.document.createElement('canvas'); strip.width = 107; strip.height = 11;
  const copies = [], put = canvas.getContext('2d').putImageData.bind(canvas.getContext('2d'));
  canvas.getContext('2d').putImageData = (pixels, x, y) => { put(pixels, x, y); copies.push(pixels); };
  const ctx = { session, mg: null, request: 1, paused: false, lastPanelSig: null, screen: 'game', halt: false,
    gate: { isCurrent: token => token === 1 }, canvas,
    renderer: { ctx: canvas.getContext('2d'), invalidate: noop, present: noop },
    native565RasterCanvas, GAME_PACK: session.gamePack, minigameTimerStrip: () => strip,
    timerExpired: false, timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    Date: { now: () => now }, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, secondary: null,
    quickSaveOwnsInput: () => false, syncChrome: noop, consumeEntryEffects: noop,
    paintOwner: { busy: () => false }, renderGame: noop,
    pauseWithBoundary: error => { throw error; },
    destroyMinigame: () => { ctx.mg?.view.destroy(); ctx.mg = null; },
  };
  const names = ['timerRemainingMs', 'startTimer', 'stopTimer', 'pauseTimer',
    'shouldResumeTimer', 'resumeTimer', 'checkMiniRoomExpiry', 'onMiniExit',
    'miniExitDeliveryIsCurrent', 'retainMiniExitSurface',
    'miniTimerPaintIsCurrent', 'retainMiniTimerSurface', 'consumeMiniTimerPaint', 'handleMiniTimerPaint'];
  const source = names.map(name => { const node = findFunctionNode(name);
    assert.ok(node, name); return appSource.slice(node.start, node.end); }).join('\n');
  const callbacks = new Map();
  walk(findFunctionNode('mountMinigame'), node => {
    if (node.type === 'Property' && ['onTimerPause', 'onTimerPaint', 'timerRemainingMs'].includes(node.key?.name))
      callbacks.set(node.key.name, node.value);
  });
  assert.equal(callbacks.size, 3);
  vm.createContext(ctx);
  vm.runInContext(`${source}\n${[...callbacks].map(([name, node]) =>
    `this.${name}Callback = ${appSource.slice(node.start, node.end)};`).join('\n')}`, ctx);
  if (armed) ctx.startTimer(1, 1);
  ctx.pauseTimer(); // Actual instruction mount freezes a positive timer.
  const mini = new MiniGameSession({ id });
  const owner = ctx.timerPaintOwner = { sessionRef: session, token: 1, miniSession: mini, id,
    timer: ctx.timerRun, mounted: false, pending: null, consumed: false, failed: false };
  view = mountMiniGame(new env.support.El('div'), { session: mini, now: () => now,
    scheduler: { requestFrame: () => 1, cancelFrame: noop },
    assets: { timerStrip: () => strip }, timerRemainingMs: ctx.timerRemainingMsCallback,
    onTimerPaint: ctx.onTimerPaintCallback, onTimerPause: ctx.onTimerPauseCallback,
    onExit: result => ctx.onMiniExit(result),
  });
  const ctl = view.controller;
  ctx.mg = { id, session: mini, view, controller: ctl, miniPaused: true, timerPaintOwner: owner };
  owner.mounted = true; ctx.consumeMiniTimerPaint(owner);
  await new Promise(resolve => setImmediate(resolve)); // Finish this mounted view's timer-painter import.
  return { ctx, session, mini, ctl, copies, close, elapse: ms => { now += ms; } };
}

for (const id of [4, 5, 6]) for (const outcome of ['success', 'failure']) {
  for (const remaining of [0, -1, 1]) {
    test(`armed result timer boundary ID${id} ${outcome} remaining${remaining}: painted expiry precedes result ACK`, async t => {
      const h = await miniResultTimerBoundary(t, id);
      h.ctl.confirm();
      assert.equal(h.ctx.timerRun.running, true);
      if (outcome === 'success') {
        const answers = { 4: [9, 3, 1], 5: [4, 8, 6], 6: [4, 1, 5] };
        for (let column = 0; column < 3; column += 1) {
          for (let n = 0; n < answers[id][column]; n += 1)
            h.ctl.routeKeyEvent({ key: '8', code: 'Digit8' });
          if (column < 2) h.ctl.routeKeyEvent({ key: '6', code: 'Digit6' });
        }
      }
      h.elapse(60000 - remaining); h.ctx.checkMiniRoomExpiry();
      assert.equal(h.session.wait, 'minigame'); assert.equal(h.copies.length, 0);
      h.ctl.confirm(); // The real view paints the result and emits the timer receipt.
      assert.equal(h.mini.popup, outcome === 'success' ? 2 : 3);
      if (remaining <= 0) {
        assert.equal(h.session.wait, 'gameover');
        assert.equal(h.session.pendingRequest.id, 0);
        assert.equal(getSwitchEvent(h.session.game, 110), 1);
        assert.equal(getSwitchEvent(h.session.game, id === 4 ? 108 : 109), 0);
        assert.equal(h.ctx.mg, null); assert.equal(h.ctl.destroyed, true);
        assert.equal(h.copies.length, 1); assert.equal(h.copies[0].data.length, 240 * 400 * 4);
        assert.throws(() => h.ctl.confirm(), /destroyed/);
      } else {
        assert.equal(h.copies.length, 0);
        assert.equal(h.session.wait, 'minigame');
        assert.equal(h.ctx.timerRun.running, false);
        assert.equal(h.ctx.timerRun.remainingMs, 1);
        h.elapse(2000); h.ctx.checkMiniRoomExpiry();
        assert.equal(h.session.wait, 'minigame');
        assert.equal(getSwitchEvent(h.session.game, 110), 0);
        h.ctl.confirm(); assert.notEqual(h.session.wait, 'gameover');
        assert.equal(h.copies.length, 1, 'ACK retains the actual mounted mini surface before room loading');
        assert.equal(h.ctx.mg, null);
      }
    });
  }
}

test('never-started zero timer and positive instruction dwell never cause a phantom mini timeout', async t => {
  for (const armed of [false, true]) {
    const h = await miniResultTimerBoundary(t, 6, { armed });
    h.elapse(120000); h.ctx.checkMiniRoomExpiry(); h.ctl.sync();
    assert.equal(h.mini.popup, 0); assert.equal(h.session.wait, 'minigame');
    assert.equal(getSwitchEvent(h.session.game, 110), 0);
    assert.equal(h.ctx.timerRun.remainingMs, armed ? 60000 : 0);
    assert.equal(h.ctx.timerRemainingMsCallback(), armed ? 60000 : null); assert.equal(h.copies.length, 0);
    if (!armed) {
      h.ctl.confirm(); h.ctl.confirm();
      assert.equal(h.mini.popup, 3); assert.equal(h.session.wait, 'minigame');
      h.ctx.checkMiniRoomExpiry(); assert.equal(getSwitchEvent(h.session.game, 110), 0);
    }
    h.close();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-audit-J4-render-surfaces.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-audit-J4-render-surfaces", async () => {
/**
 * Comprehensive verification tests for Job J4: Render surfaces, menus, minigame geometry
 * Audit IDs confirmed and fixed from .analysis/rop1/FULL-AUDIT-2026-09-20.md
 */



// 1. centered-line-overflow-1px-clamp
test('J4: centered-line-overflow-1px-clamp: centerLineOffset centers overflowing lines without clamp', () => {
  // Line width (110) > box width (100) -> centered negative offset (100 - 110) >> 1 = -5
  const offset = centerLineOffset(110, 100);
  assert.equal(offset, -5);
});

// 2. trailing-semicolon-extra-line-and-page
test('J4: trailing-semicolon-extra-line-and-page: layoutText does not add extra line on trailing newline', () => {
  const font = {
    advanceForChar: () => 7,
    extentForChar: () => 6,
    charWidth: 7,
    lineHeight: 12,
  };
  const laidNoTrail = layoutText('첫째줄;둘째줄', { font, width: 100 });
  const laidWithTrail = layoutText('첫째줄;둘째줄;', { font, width: 100 });
  assert.equal(laidWithTrail.pages.length, laidNoTrail.pages.length);
  assert.equal(laidWithTrail.pages[0].lines.length, 2);
});

// 3. slate-centering-off-by-one
test('J4: slate-centering-off-by-one: slateAbsolutePos centers touch on layer', () => {
  const touchX = 100;
  const touchY = 170;
  const layerW = 63;
  const layerH = 63;
  const pos = slateAbsolutePos({ touchX, touchY, layerW, layerH, limit: { x: 200, y: 200 } });
  // touchX: 100 - 60 - floor(63/2) = 40 - 31 = 9
  // touchY: 170 - 127 - floor(63/2) = 43 - 31 = 12
  assert.equal(pos.x, Math.floor(touchX - SLATE_BASE_X) - Math.floor(layerW / 2));
  assert.equal(pos.y, Math.floor(touchY - SLATE_BASE_Y) - Math.floor(layerH / 2));
});

// 4. touch-bounds-exclude-native-edge
test('J4: touch-bounds-exclude-native-edge: inclusive right/bottom edge in minigames', () => {
  // Approved ROP1-B131 (S14-02): ID0/ID1 picture gates reject the inclusive corner (180, 273). MiniGame_checkTouchRegion 0x52cbc..0x52cf4 accepts it.
  const wallHit = wallHitFromPoint(WALL_HIT_RIGHT, WALL_HIT_BOTTOM);
  assert.equal(wallHit, null);

  const steamHit = steamHitFromPoint(STEAM_BASE_X + STEAM_BASE_W, STEAM_BASE_Y + STEAM_BASE_H);
  assert.equal(steamHit, null);

  // Approved ROP1-B179 (S14-F01): the drawn tile grid's last column spans
  // 133..158 (the APK's inclusive baseX+100 edge reaches its shadow band).
  const puzzleRightEdge = puzzleHitFromPoint(
    PUZZLE_CELL_X + 3 * PUZZLE_TILE - 1, PUZZLE_CELL_Y + 3 * PUZZLE_TILE - 1);
  assert.deepEqual(puzzleRightEdge, { kind: 'cell', cell: 8 });
  const puzzleRightOuter = puzzleHitFromPoint(
    PUZZLE_CELL_X + 3 * PUZZLE_TILE, PUZZLE_CELL_Y + 3 * PUZZLE_TILE - 1);
  assert.equal(puzzleRightOuter, null);
  const puzzleBottomEdge = puzzleHitFromPoint(
    PUZZLE_CELL_X + 3 * PUZZLE_TILE - 1, PUZZLE_CELL_Y + 3 * PUZZLE_TILE);
  assert.equal(puzzleBottomEdge, null);
  const puzzleOuterCorner = puzzleHitFromPoint(
    PUZZLE_CELL_X + 3 * PUZZLE_TILE, PUZZLE_CELL_Y + 3 * PUZZLE_TILE);
  assert.equal(puzzleOuterCorner, null);

  // Approved ROP1-B131 (S14-02): lock touch bounds use strict upper bounds (x < r.x + r.w, y < r.y + r.h), rejecting inclusive right/bottom edges.
  const arrows = lockArrowRects(0);
  const lockHit = lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y + arrows.up.h, 0);
  assert.equal(lockHit, null);
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y, 0), null);
  assert.equal(lockHitFromPoint(arrows.down.x + arrows.down.w, arrows.down.y + arrows.down.h, 0), null);
});

test('J4: lock touch bounds exclude native edge under Approved ROP1-B131', () => {
  const arrows = lockArrowRects(0);
  // Approved ROP1-B131 (S14-02): lock touch bounds use strict upper bounds
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y + arrows.up.h, 0), null);
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y, 0), null);
  assert.equal(lockHitFromPoint(arrows.down.x + arrows.down.w, arrows.down.y + arrows.down.h, 0), null);
});

test('J4: lock touch bounds include last interior pixels under Approved ROP1-B131', () => {
  const arrows = lockArrowRects(0);
  // Last interior pixel positives one pixel inside each boundary:
  // (111, 181) overlaps digit 0 column; checked before arrows -> { kind: 'digit', index: 0 }
  assert.deepEqual(lockHitFromPoint(arrows.up.x + arrows.up.w - 1, arrows.up.y + arrows.up.h - 1, 0),
    { kind: 'digit', index: 0 });
  // (111, 167) is the top-right interior pixel of up arrow -> { kind: 'up', index: 0, dir: 'up' }
  assert.deepEqual(lockHitFromPoint(arrows.up.x + arrows.up.w - 1, arrows.up.y, 0),
    { kind: 'up', index: 0, dir: 'up' });
  // (111, 217) is the bottom-right interior pixel of down arrow -> { kind: 'down', index: 0, dir: 'down' }
  assert.deepEqual(lockHitFromPoint(arrows.down.x + arrows.down.w - 1, arrows.down.y + arrows.down.h - 1, 0),
    { kind: 'down', index: 0, dir: 'down' });
});

// 5. minigame-outer-missing-deco-rules
test('J4: minigame-outer-missing-deco-rules: paintOuterBands draws deco ticks and rules when ui provided', () => {
  const calls = [];
  const fakeCtx = {
    fillStyle: '',
    fillRect(...args) { calls.push(['fillRect', ...args]); },
    drawImage(...args) { calls.push(['drawImage', ...args]); },
  };
  const fakeUi = [
    null, // 0
    null, // 1
    null, // 2
    { width: 3, height: 3 }, // 3: deco tick
    { width: 200, height: 2 }, // 4: rule
  ];
  paintOuterBands(fakeCtx, fakeUi);
  // 16 deco ticks at y28 (16) and y363 (16) = 32 deco draws
  // 2 rule bars at y41 and y349 = 2 rule draws
  const drawImages = calls.filter((c) => c[0] === 'drawImage');
  assert.equal(drawImages.length, 34);
});

// 6. rmfl-floor-badge-missing
test('J4: rmfl-floor-badge-missing: titleBannerPlan includes floor badge icon', () => {
  const planNoFloor = titleBannerPlan(10, 240, 296, null);
  assert.equal(planNoFloor.decor.icon, undefined);

  const planFloor2 = titleBannerPlan(10, 240, 296, 2);
  assert.deepEqual(planFloor2.decor.icon, {
    art: 'p/RMFL2',
    child: 0,
    x: 120,
    y: planFloor2.bandY + 2,
    anchor: 0x21,
  });
});

// 7. flashlight-radius-cycle
test('J4: flashlight-radius-cycle: flashlightRadiusFor produces 60->59->58->59 period 4 ping-pong', () => {
  assert.deepEqual(FLASHLIGHT_RADII, [60, 59, 58, 59]);
  assert.equal(flashlightRadiusFor(0), 60);
  assert.equal(flashlightRadiusFor(1), 59);
  assert.equal(flashlightRadiusFor(2), 58);
  assert.equal(flashlightRadiusFor(3), 59);
  assert.equal(flashlightRadiusFor(4), 60);
  assert.equal(flashlightRadiusFor(7), 59);
});

// 8. trti-bank-not-shipped
test('J4: trti-bank-not-shipped: TRTI_BANK has 9 Korean entries and is queryable', () => {
  assert.equal(TRTI_BANK.length, 9);
  assert.equal(TRTI_BANK[0], '게임문의');
  assert.equal(TRTI_BANK[1], '일렉트로닉아츠');
  assert.equal(TRTI_BANK[6], '버전:V.1.0.0');
  assert.equal(getTrtiText(0), '게임문의');
  assert.equal(getLinkedText(null, 'rti', 0), '게임문의');
  assert.equal(getLinkedCount(null, 'rti'), 9);
  assert.throws(() => getTrtiText(9), RangeError);
});

// 9. keyword-id-space-81-vs-80
test('J4: keyword-id-space-81-vs-80: 81 keyword state entries supported', () => {
  const states81 = new Array(81).fill(0);
  states81[80] = 2; // acquired keyword 80
  const fakeCatalogs = {
    format: 'roomofprey-catalogs-v1',
    schemaVersion: 1,
    rtgm: {},
    groups: {
      '6': {
        rows: new Array(81).fill(null).map((_, i) => ({ id: i, category: 0, subject: `Subj${i}`, dsc: `Dsc${i}` })),
      },
    },
  };
  const enabled = buildKeywordEnabledIds(states81, 0, fakeCatalogs);
  assert.ok(enabled.includes(80));

  const effect = openKeywordDetailEffect({ kind: 'keyword-menu' }, 80, 0, { keywordStates: states81 });
  assert.equal(effect.id, 80);

  const detail = createKeywordDetail({
    id: 80,
    keywordState: 2,
    catalogs: fakeCatalogs,
  });
  assert.equal(detail.id, 80);
});

// 10. cancel-band-pinned-in-every-leaf-but-options & quit-and-char-row-origin-baked
test('J4: cancel-band-pinned and row origin display-derived', () => {
  // Test on non-400 height (e.g. 480)
  const customW = 240;
  const customH = 480;
  assert.equal(quitRowOriginOf(customH).y, (480 >> 1) - 80); // 160 vs 120
  assert.equal(charRowOriginOf(customH).y, (480 >> 1) - 80);

  // Cancel touch zone
  assert.equal(isCancelTouch(customW - 10, customH - 10, customW, customH), true);
  assert.equal(isCancelTouch(customW - 10, 390, customW, customH), false);

  // Plans accept (w, h) and position cancel at (w, h)
  const fakeState = {
    kind: 'char-list',
    rows: [{ listIndex: 0, row: 0, state: 1, name: 'A', skill: 'B', sex: 0, selected: false, zone: { x: 68, y: 120, w: 92, h: 11 } }],
    selectedIndex: 0,
    page: 0,
    pageCount: 1,
  };
  const plan = characterListPlan(fakeState, customW, customH);
  const cancelOp = plan.ops.find((op) => op.op === 'image' && op.child === 9);
  assert.equal(cancelOp.x, customW);
  assert.equal(cancelOp.y, customH);

  // Approved ROP1-B215 (S05-T08): CharMenu_drawBg 0x2f754..0x2f760 takes
  // rowY from the display half-height minus 80 (_lcdG+0x50 = h>>1,
  // DM_Initialize 0x34c30), so the row target moves with the row text.
  // Pack 1 adds its -4 union delta at every height; packs 2-6 keep the
  // native row they had at the base for every height.
  for (const [packId, rowY, w, h] of [[1, 156, 103, 20], [2, 160, 92, 11]]) {
    const custom = characterListPlan(fakeState, customW, customH, { packId });
    const zone = custom.ops.find((op) => op.op === 'touch-zone' && op.row !== undefined);
    assert.deepEqual([zone.x, zone.y, zone.w, zone.h], [68, rowY, w, h], `pack ${packId} row at h480`);
    const text = custom.ops.find((op) => op.op === 'text');
    assert.equal(text.y, 160, `pack ${packId} row text at h480 stays display-derived`);
  }
  assert.equal(characterListTouch(fakeState, 100, 156, { packId: 1, lcdH: customH }).effect?.type,
    'open-character-detail', 'pack 1 h480 row target confirms at its display-derived y');
  assert.equal(characterListTouch(fakeState, 100, 155, { packId: 1, lcdH: customH }).effect, null,
    'pack 1 h480 one row above the target stays inert');
  assert.equal(characterListTouch(fakeState, 100, 160, { packId: 2, lcdH: customH }).effect?.type,
    'open-character-detail', 'pack 2 h480 target keeps the base (h>>1)-80 origin');
  assert.equal(characterListTouch(fakeState, 100, 159, { packId: 2, lcdH: customH }).effect, null,
    'pack 2 h480 one row above the base target stays inert');
  // 240x400 keeps the approved Pack-1 union and the native other-pack row.
  assert.equal(characterListPlan(fakeState, 240, 400, { packId: 1 })
    .ops.find((op) => op.op === 'touch-zone' && op.row !== undefined).y, 116);
  assert.equal(characterListPlan(fakeState, 240, 400, { packId: 2 })
    .ops.find((op) => op.op === 'touch-zone' && op.row !== undefined).y, 120);
});

// 11. help-geometry-baked-240x400
test('J4: help-geometry-baked-240x400: helpGeometryOf derives positions from lcd dimensions', () => {
  const geo240x400 = helpGeometryOf('nogame', 240, 400);
  assert.equal(geo240x400.title.x, 120);
  assert.equal(geo240x400.title.y, 149);

  const geoCustom = helpGeometryOf('nogame', 320, 480);
  assert.equal(geoCustom.title.x, 160);
  assert.equal(geoCustom.title.y, (480 >> 1) - 51);
});

// 12. options-marker-painted-before-the-value
test('J4: options-marker-painted-before-the-value: marker op pushed after value op', () => {
  const state = {
    kind: 'options-menu',
    phase: 'ingame',
    selectedRow: 0,
    values: [0, 0, 0, 0, 0],
  };
  const rtcmTexts = [
    '사운드', '배경음', '효과음', '속도', '진동', '텍스트',
    'ON', 'OFF', '기본', '단어', '미확인 엔딩',
    '1', '2', '3', '4', '5',
  ];
  const plan = optionsPlan(state, rtcmTexts);
  const lrIndex = plan.ops.findIndex((op) => op.op === 'lr-select');
  const markerIndex = plan.ops.findIndex((op) => op.op === 'image' && op.child === 3);
  assert.ok(lrIndex !== -1);
  assert.ok(markerIndex !== -1);
  // Marker must be painted AFTER lr-select
  assert.ok(markerIndex > lrIndex, 'marker op must be pushed after lr-select op');
});

// 13. credits-phase0-exit-costs-one-idle-frame
test('J4: credits-phase0-exit-costs-one-idle-frame: no idle drew:false frame on phase0 completion', () => {
  const fakeLinked = {
    format: 'roomofprey-linked-text-v1',
    schemaVersion: 1,
    banks: {
      credits: {
        entries: [
          { id: 0, text: 'A;B;C' },
          { id: 1, text: 'THE END' },
        ],
      },
    },
  };
  const c = createNativeCredits({
    linked: fakeLinked,
  });
  let idleSteps = 0;
  let totalSteps = 0;
  while (c.state.phase === 0 && totalSteps < 20000) {
    const r = c.step();
    totalSteps += 1;
    if (r.drew === false) idleSteps += 1;
  }
  assert.equal(idleSteps, 0, 'zero drew:false idle frames while advancing phase0 to phase1');
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 400);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-b121-mini-hide-gas.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-b121-mini-hide-gas", async () => {
      const createMiniGameController = __imp_2_createMiniGameController;
      const appSource = __imp_3_appSource;
// Approved ROP1-B121 (S21-V02, round 10): hiding the app during the active
// phase (popup -1) of a Pack-1 minigame pauses an armed gas timer and resumes
// it on Show so hidden wall-clock time is not charged.
//
// Native ground truth (libroomofprey1.arm32):
// - MiniGame_LoadMiniGame (0x538d4) calls GameFrame_TimerPause(1) (0x538e0)
//   and LoadFrame_OnMsgOpen(8) (0x53900 -> 0x4d548).
// - MiniGame_SetPop (0x53860) calls GameFrame_TimerPause(1) at 0x53894 for
//   popup != -1 ({0, 2, 3}); popup == -1 (0x538b4) writes 0xff to [mini+0xc]
//   without unpausing.
// - MiniGame_Render (0x54d88, tail 0x5505c..0x55098) checks [mini+0xc] == 0xff
//   (-1) and GameFrame_getTimerPause() (0x3d0bc) != 0, calls
//   GameFrame_TimerPause(0) (0x55094 -> 0x3d0cc), and tail-calls
//   GameFrame_drawTimer(1) (0x55038 -> 0x3d240).
// - MiniGame_HideNotify (0x53b50) calls only SM_StopSound (0x53b58 -> 0x5c648)
//   and clears IDs 4..6 lock direction (0x53b6c..0x53b88), omitting
//   GameFrame_TimerPause(1); MiniGame_ShowNotify (0x53b08) calls SM_PlayBg(1)
//   for IDs 1/3/4/5/6 (0x53b1c..0x53b44) and returns early for IDs 0/2
//   (0x53b3c), omitting GameFrame_TimerPause(0).
// - GameFrame_TimerPause (0x3d0cc) banks elapsed [G+0x18] on pause; while
//   unpaused, GameFrame_drawTimer (0x3d240) computes bank + (now - anchor), so
//   the APK charges wall-clock time spent hidden during popup -1 and can expire
//   the timer on the first resumed drawTimer(1). GameFrame_ReleaseRes (0x3d224)
//   disarms only on return to title (LoadFrame_Process 0x4d758..0x4d760), so
//   the armed timer spans maps 17..21 (ID0 wall, ID1 dryer, ID2 puzzle).
// - Approved ROP1-B121 extends ROP1-B108 to active-phase minigames using
//   GameFrame_HideNotify (0x3d768: SM_StopSound 0x3d76c -> PlaytimePause(1)
//   0x3d774 -> TimerPause(1) 0x3d780) and GameFrame_ShowNotify (0x3d748:
//   SM_PlayBg(1) 0x3d750 -> PlaytimePause(0) 0x3d758 -> TimerPause(0) 0x3d764)
//   while keeping popup phases, LoadFrame MainFrame_Null (S21-01), EventMgr
//   (ROP1-B108), and packs 2..6 unchanged.


const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });
const imageDimensions = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { w: 275, h: 206 }]));

const HOST_FNS = [
  'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'createAudioGuard', 'createAudioOwner', 'ensureTrack',
  'queueNativeBgmPrepare', 'nativeFrameLoadOwner', 'pack1MinigameTrackKey',
  'hostKeyDeliveryAllowed', 'pack1InputLive', 'bindPackHostInput',
  'isEditableKeyTarget', 'keyActionFor',
  'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  'onAppHidden', 'onAppVisible', 'frameLoop', 'processEffects',
  'miniTimerPaintIsCurrent', 'retainMiniTimerSurface', 'consumeMiniTimerPaint',
  'handleMiniTimerPaint', 'checkMiniRoomExpiry',
];

function extractLifecycleBlock(occurrence) {
  const marker = "document.addEventListener('visibilitychange'";
  let searchFrom = 0;
  let at = -1;
  for (let n = 0; n < occurrence; n += 1) {
    at = appSource.indexOf(marker, searchFrom);
    assert.ok(at > 0, `lifecycle marker #${n + 1} present in src/app.js`);
    searchFrom = at + marker.length;
  }
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  assert.ok(start >= 0 && start < at, `lifecycle guard #${occurrence} present`);
  const open = appSource.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < appSource.length; i += 1) {
    const ch = appSource[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return appSource.slice(start, i + 1);
    }
  }
  throw new Error(`lifecycle block #${occurrence} unbalanced`);
}

class SyntheticKeyEvent extends Event {
  constructor(type, init = {}) {
    super(type, {
      bubbles: init.bubbles ?? true,
      cancelable: init.cancelable ?? true,
      composed: init.composed ?? true,
    });
    this.key = init.key ?? '';
    this.code = init.code ?? this.key;
    this.repeat = init.repeat ?? false;
    this.location = init.location ?? 0;
    this.ctrlKey = init.ctrlKey ?? false;
    this.altKey = init.altKey ?? false;
    this.metaKey = init.metaKey ?? false;
    this.shiftKey = init.shiftKey ?? false;
    this.isComposing = init.isComposing ?? false;
  }
}

function pumpVmToIdleOrBoundary(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 400) {
    if (session.wait === 'minigame' || session.wait === 'loader') break;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') {
      session.beginSelectConfirm(0);
      session.finishSelectResume();
    } else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  return session.wait;
}

function makeShippedGasArmedSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(17);
  pumpVmToIdleOrBoundary(session);
  session.drainEffects();
  // Shipped map 17 progression: inspect 5, 5, 2, 2 sets switch 73; talking to
  // character 25 on event 12 executes chunk 27 (grants hammer 29 + op22(5) 5m gas).
  for (const ev of [5, 5, 2, 2]) {
    session.inspect(ev);
    pumpVmToIdleOrBoundary(session);
    session.drainEffects();
  }
  session.selectUseChar(25, 1);
  session.inspect(12);
  pumpVmToIdleOrBoundary(session);
  const talkEffects = session.drainEffects();
  return { session, talkEffects };
}

async function createShippedMiniHarness(t, id, session, { packId = 1, initialMinutes = 5 } = {}) {
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  t.after(() => {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
  });

  const h = await miniHost(t, id);
  const { c } = h;
  const doc = globalThis.document;
  doc.defaultView = { KeyboardEvent: SyntheticKeyEvent, Event };

  let clock = 1000;
  const orderLog = [];
  const clockSamples = [];
  const pendingPlays = [];
  const exits = [];
  const strip = { width: 107, height: 11 };

  const hostCanvas = doc.createElement('canvas');
  hostCanvas.width = 240;
  hostCanvas.height = 400;

  const baseAssets = c.minigameAssets();
  const fullAssets = {
    ...baseAssets,
    timerStripReady: true,
    timerStrip: () => strip,
    paintTimerReadout: () => {},
  };

  const gesture = createGestureGate();
  const frame = packId === 1
    ? createBusyFrame({ ready: () => c.screen !== 'loading' && !c.halt })
    : undefined;

  Object.assign(c, {
    GAME_PACK: { id: packId, audio: null },
    manifest,
    bgmAudio,
    isPhoneKeyEvent,
    installHostGestureBoundary,
    observeHostLayout,
    minigameAssets: () => fullAssets,
    minigameTimerStrip: () => strip,
    canvas: hostCanvas,
    renderer: {
      ctx: hostCanvas.getContext('2d'),
      invalidate() {},
      present() {},
    },
    screen: 'game',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    paused: false,
    halt: null,
    appHidden: false,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: false,
    pack1Gesture: gesture,
    pack1FrameDelivery: frame,
    pack1HostBoundary: null,
    rankingOverlay: null,
    terminalCredits: null,
    titleMenu: null,
    secondary: null,
    charSelOwnsPoint: () => false,
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:3',
    shouldSkipVisibleBlurForFocusLoss: () => false,
    menuPaintIdentity: { seq: 0 },
    eventLogicalPoint: e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false },
    quickSaveState: null,
    processNativeTitleReturn: () => false,
    isRoomIdle: snap => snap?.wait === null,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    lastTick: 1000,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    TITLE_CADENCE_MS: 50,
    timerExpired: false,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    Date: {
      now: () => {
        clockSamples.push(['Date.now', clock]);
        orderLog.push(['clock', clock]);
        return clock;
      },
    },
    performance: {
      now: () => {
        clockSamples.push(['perf.now', clock]);
        orderLog.push(['playtimeClock', clock]);
        return clock;
      },
    },
    gameTouchClock: () => {
      clockSamples.push(['touchClock', clock]);
      orderLog.push(['schedClock', clock]);
      return clock;
    },
    requestAnimationFrame() {},
    finishEntryBgm() {},
    playEffectSound() {},
    notify() {},
    syncPlacedBank() {},
    trackKeyFor: () => null,
    syncChrome() {},
    reportError: err => { throw err; },
    onMiniExit: (result) => {
      exits.push({ ...result, at: clock });
      c.mg?.view?.destroy();
      c.mg = null;
      session.resolveMinigame({ id: result.id, outcome: result.outcome });
    },
    INSPECT: false,
    window: globalThis.window,
  });

  vm.runInContext(hostFunctions(HOST_FNS), c);

  const rawAudioOwner = c.createAudioOwner({
    nativeSoundPool: packId === 1,
    noticeSeqOf: () => 0,
    notify() {},
    createPlayer(src) {
      return {
        src,
        currentTime: 0,
        paused: true,
        loop: false,
        volume: 1,
        play() {
          this.paused = false;
          orderLog.push(['audioPlay', clock]);
          return new Promise((resolve, reject) => {
            pendingPlays.push({ src, resolve, reject });
          });
        },
        pause() {
          this.paused = true;
        },
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });
  const origPauseBgm = rawAudioOwner.pauseBgm.bind(rawAudioOwner);
  rawAudioOwner.pauseBgm = (...args) => {
    orderLog.push(['audioPause', clock]);
    return origPauseBgm(...args);
  };
  c.audioOwner = rawAudioOwner;

  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };

  if (packId === 1) {
    installBusyFrameInput({
      owner: doc,
      frame,
      isGuestKey: () => true,
      pointerTarget: () => c.mg?.view?.currentCanvas?.() ?? h.container,
      gesture,
    });
    c.pack1HostBoundary = c.bindPackHostInput(
      gesture,
      () => c.pack1InputLive(),
      e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
      entry => c.mg?.controller?.deliverTouchUp(entry.id),
    );
  }

  // Install both production visibilitychange listeners from src/app.js (R17 + J2).
  vm.runInContext(extractLifecycleBlock(1), c);
  vm.runInContext(extractLifecycleBlock(2), c);

  if (initialMinutes > 0) {
    c.startTimer(initialMinutes, c.request);
  }
  // MiniGame_LoadMiniGame (0x538e0) pauses gas on entry before LoadFrame(8).
  c.pauseTimer({ preserveKeys: true });

  const loading = c.mountMinigame(id);
  await h.release();
  await loading;
  await settle();
  if (c.mg?.timerPaintOwner) c.mg.timerPaintOwner.presented = true;

  return {
    c,
    doc,
    frame,
    orderLog,
    clockSamples,
    pendingPlays,
    exits,
    get miniSession() { return c.mg?.session; },
    get controller() { return c.mg?.controller; },
    setNow(ms) { clock = ms; },
    pump(ms) {
      clock = ms;
      c.frameLoop(ms);
    },
    visibility(hidden) {
      doc.hidden = hidden;
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    keyDown(key, code = key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keydown', { key, code }));
    },
    keyUp(key, code = key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keyup', { key, code }));
    },
  };
}

test('Approved ROP1-B121 (S21-V02): shipped Map 17 Wall minigame (ID 0) pauses armed gas across Hide/Show, preserves audio-playtime-gas order, and does not expire on resumed drawTimer(1)', async t => {
  const { session } = makeShippedGasArmedSession();
  assert.deepEqual(session.snapshot().inventory, [29], 'hammer item 29 granted on Map 17');
  assert.equal(session.game.timer.running, true, 'gas timer armed in VM');

  // Enter shipped Wall minigame (f7 @ op19(0)) using hammer 29 on object 2.
  session.setCursorPos(10, 150);
  session.selectUseSlot(0);
  session.setCursorType(1);
  assert.equal(session.inspect(2), true);
  pumpVmToIdleOrBoundary(session);
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader?.kind, 8);
  assert.equal(session.pendingLoader?.miniId, 0);

  // Advance LoadFrame_Process (0x4d6d4, loader 8) to hand off to MiniGame ID 0.
  session.tick();
  session.drainEffects();
  assert.equal(session.wait, 'minigame');
  assert.deepEqual(session.pendingRequest, { type: 'minigame', id: 0 });

  const h = await createShippedMiniHarness(t, 0, session, { initialMinutes: 5 });
  assert.equal(h.miniSession.snapshot().popup, 0, 'starts in instruction popup 0');
  assert.equal(h.c.mg.miniPaused, true);
  assert.equal(h.c.timerRun.running, false, 'paused during popup 0 (MiniGame_SetPop 0x53894)');

  // Dismiss instruction popup (0 -> -1); MiniGame_Render tail (0x55094) unpauses gas.
  h.keyDown('Enter');
  h.pump(1060);
  h.keyUp('Enter');
  assert.equal(h.miniSession.snapshot().popup, -1, 'active phase popup -1');
  assert.equal(h.c.mg.miniPaused, false, 'MiniGame_Render tail cleared miniPaused');
  assert.equal(h.c.timerRun.running, true, 'MiniGame_Render 0x55094 resumed gas timer');
  assert.equal(h.c.timerRun.endsAt, 301060);

  // Spend 1000 ms in visible active play, then background the app at t=2060.
  h.orderLog.length = 0;
  h.setNow(2060);
  h.visibility(true);

  assert.equal(h.controller.active, false);
  assert.equal(h.c.mg.miniPaused, false, 'app hide does not mark active minigame as popup-paused');
  assert.equal(h.c.timerRun.running, false, 'Approved ROP1-B121: active minigame Hide pauses armed gas');
  assert.equal(h.c.timerRemainingMs(), 299000, 'only the 1000 ms visible play was banked');
  assert.equal(h.c.retainedNativePlaytimePaused, true);

  // GameFrame_HideNotify (0x3d768) order: audio pause (0x3d76c) -> PlaytimePause(1) (0x3d774) -> TimerPause(1) (0x3d780).
  const audioPauseIdx = h.orderLog.findIndex(e => e[0] === 'audioPause');
  const playtimePauseIdx = h.orderLog.findIndex(e => e[0] === 'playtimeClock');
  const gasPauseIdx = h.orderLog.findIndex(e => e[0] === 'schedClock');
  assert.ok(audioPauseIdx >= 0 && playtimePauseIdx > audioPauseIdx && gasPauseIdx > playtimePauseIdx,
    `Hide strictly orders audioPause -> playtime -> gas (${JSON.stringify(h.orderLog)})`);

  // Stay hidden for 310,000 ms (> 5-minute gas limit). Zero hidden ms may be charged.
  h.setNow(312060);
  assert.equal(h.c.timerRemainingMs(), 299000, '0 ms consumed while app is hidden during active minigame');

  // Foreground the app at t=312060 and run onDrawFrame Show retry.
  h.orderLog.length = 0;
  h.clockSamples.length = 0;
  h.visibility(false);
  h.frame.retry();

  assert.equal(h.controller.active, true, 'ID 0 activates on Show');
  assert.equal(h.c.retainedNativePlaytimePaused, false, 'PlaytimePause(0) ran on Show');
  assert.equal(h.c.timerRun.running, true, 'Approved ROP1-B121: Show immediately resumes active minigame gas');
  assert.equal(h.c.timerRun.endsAt, 312060 + 299000, 'gas deadline re-anchored at Show with 299,000 ms left');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 312090, 'MyTimer_setTimer 0x4e264 schedules now + 30');
  // Approved ROP1-B122 (S18-02, round 11): the gas TimerPause/Resume samples
  // the monotonic host clock, so Show takes PlaytimePause(0) perf.now, gas
  // TimerPause(0) touchClock and MyTimer_setTimer touchClock samples.
  assert.deepEqual(h.clockSamples, [
    ['perf.now', 312060],
    ['touchClock', 312060],
    ['touchClock', 312060],
  ], 'Show takes exactly 3 clock samples in PlaytimePause(0) -> TimerPause(0) -> MyTimer_setTimer order');

  // Run the resumed +30ms MiniGame_Render -> GameFrame_drawTimer(1) (0x3d240).
  h.pump(312060);
  h.pump(312091);
  assert.deepEqual(h.exits, [], 'resumed MiniGame_Render drawTimer(1) does NOT expire the gas timer');
  assert.equal(session.wait, 'minigame');
  assert.equal(getSwitchEvent(session.game, 110), 0);
  assert.equal(h.c.timerRemainingMs(), 298969);

  // Non-vacuous check: advancing visible active time past endsAt DOES expire on MiniGame_Render drawTimer(1).
  h.pump(312060 + 299000 + 10);
  assert.equal(h.exits.length, 1, 'visible active expiration still fires timeout through handleMiniTimerPaint');
  assert.equal(h.exits[0].outcome, 'timeout');
  assert.equal(getSwitchEvent(session.game, 110), 1, 'shipped timeout sets gas-expiry switch 110 and enters chunk 11');
});

test('Approved ROP1-B121 (S21-V02): shipped Dryer (ID 1, async BGM3 Show prepare) and shipped Map 20 Puzzle (ID 2) preserve armed gas across Hide/Show', async t => {
  // 1) ID 1 Dryer (Map 19): MiniGame_ShowNotify 0x53b1c..0x53b44 -> SM_PlayBg(1) holds finishShow on BGM3 prepare.
  {
    const { session } = makeShippedGasArmedSession();
    session.loadMap(19);
    pumpVmToIdleOrBoundary(session);
    session.drainEffects();
    session.wait = 'minigame';
    session.pendingRequest = { type: 'minigame', id: 1 };

    const h = await createShippedMiniHarness(t, 1, session, { initialMinutes: 5 });
    // MiniGame_LoadRes 0x56438 starts clip 3 (bgm:3) on ID 1 mount.
    if (h.pendingPlays.length > 0) {
      h.pendingPlays.shift().resolve();
      await settle();
    } else {
      h.c.ensureTrack('bgm:3', h.c.request, {});
      h.pendingPlays.shift().resolve();
      await settle();
    }
    assert.equal(h.c.audioOwner.snapshot().ok, true, 'Dryer BGM3 playing before Hide');

    // Dismiss popup 0 -> -1 and run first active MiniGame_Render (0x55094).
    h.keyDown('Enter');
    h.pump(1060);
    h.keyUp('Enter');
    assert.equal(h.miniSession.snapshot().popup, -1);
    assert.equal(h.c.timerRun.running, true);

    h.setNow(2060);
    h.visibility(true);
    assert.equal(h.c.timerRun.running, false, 'Dryer Hide pauses armed gas');
    assert.equal(h.c.timerRemainingMs(), 299000);

    // 320,000 ms hidden, then Show starts BGM3 resume prepare (held 240 ms until 322300).
    h.setNow(322060);
    h.visibility(false);
    h.pump(322060);
    assert.equal(h.pendingPlays.length, 1, 'Dryer ShowNotify waits on BGM3 play()');
    assert.equal(h.c.timerRun.running, false, 'gas stays paused while Show BGM3 prepare holds finishShow');
    assert.equal(h.c.timerRemainingMs(), 299000);

    h.setNow(322300);
    h.pendingPlays.shift().resolve();
    await settle();

    assert.equal(h.c.timerRun.running, true, 'Dryer gas resumes once Show BGM3 prepare settles');
    assert.equal(h.c.timerRun.endsAt, 322300 + 299000);
    h.pump(322331);
    assert.deepEqual(h.exits, [], 'Dryer resumed Render does not expire gas');
  }

  // 2) ID 2 Puzzle (Map 20): entered via shipped Map 20 inspect(6) -> f18 op19(2) with persistent Map 17 gas timer.
  {
    const { session } = makeShippedGasArmedSession();
    session.loadMap(20);
    pumpVmToIdleOrBoundary(session);
    session.drainEffects();
    assert.equal(session.game.timer.running, true, 'armed gas persists into Map 20 (GameFrame_ReleaseRes 0x3d224 only on title)');

    session.setCursorPos(120, 40);
    session.clearUseData();
    session.setCursorType(0);
    assert.equal(session.inspect(6), true, 'Map 20 object 6 triggers f18 op19(2)');
    pumpVmToIdleOrBoundary(session);
    assert.equal(session.wait, 'loader');
    assert.equal(session.pendingLoader?.kind, 8);
    assert.equal(session.pendingLoader?.miniId, 2);

    session.tick();
    session.drainEffects();
    assert.equal(session.wait, 'minigame');
    assert.deepEqual(session.pendingRequest, { type: 'minigame', id: 2 });

    const h = await createShippedMiniHarness(t, 2, session, { initialMinutes: 5 });
    h.keyDown('Enter');
    h.pump(1060);
    h.keyUp('Enter');
    assert.equal(h.miniSession.snapshot().popup, -1);
    assert.equal(h.c.timerRun.running, true);

    h.setNow(2060);
    h.visibility(true);
    assert.equal(h.c.timerRun.running, false, 'Puzzle Hide pauses armed gas');
    assert.equal(h.c.timerRemainingMs(), 299000);

    h.setNow(315060);
    h.visibility(false);
    h.pump(315060);
    assert.equal(h.c.timerRun.running, true, 'Puzzle Show synchronously resumes armed gas');
    assert.equal(h.c.timerRun.endsAt, 315060 + 299000);

    h.pump(315091);
    assert.deepEqual(h.exits, [], 'Puzzle resumed Render does not expire gas');
    assert.equal(h.c.timerRemainingMs(), 298969);
  }
});

test('Approved ROP1-B121 (S21-V02): direct pauseTimerForAppHide/resumeTimerAfterAppShow with Pack-1 minigame controller preserves active gas, keeps popup phases paused, and leaves LoadFrame S21-01 and Packs 2..6 unchanged', () => {
  // 1) Direct Pack-1 ID0 controller (gas-mini-port shape: controller as mg or { id, controller }).
  for (const wrapController of [false, true]) {
    let now = 1000;
    const miniSession = new MiniGameSession({ id: 0 });
    miniSession.dispatch({ type: 'confirm' }); // popup 0 -> -1
    assert.equal(miniSession.snapshot().popup, -1);
    const ctl = createMiniGameController(miniSession, {
      nativeKeyRender: true,
      autoStart: false,
      now: () => now,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    try {
      const c = hostContext([
        'startTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
        'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
      ], {
        GAME_PACK: { id: 1 },
        screen: 'game',
        request: 1,
        paused: false,
        halt: null,
        secondary: null,
        mg: wrapController ? { id: 0, controller: ctl, session: miniSession } : ctl,
        session: { gamePack: { id: 1 }, wait: 'minigame', snapshot: () => ({ wait: 'minigame', mapId: 17 }) },
        pendingAppTimerResume: null,
        pendingRoomTimerResume: null,
        pendingCheckpointPlaytimeResume: null,
        pendingNativeMenuOpen: null,
        pendingNativeQuickSave: null,
        retainedNativePlaytimePaused: false,
        retainedNativePlaytimeAnchor: 1000,
        lastPlaytimeTick: 1000,
        playtimeMs: 0,
        lastTick: 1000,
        gameTickMs: 55,
        timerExpired: false,
        timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
        Date: { now: () => now },
        performance: { now: () => now },
        gameTouchClock: () => now,
        frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, epoch: 0, busy: false } }),
        nativeMenu: { isOpen: () => false },
        minimapController: { isOpen: () => false },
        quickSaveOwnsInput: () => false,
        isRoomIdle: () => false,
      });

      c.startTimer(5, 1); // 300,000 ms anchored at t=1000
      now = 2000;
      c.pauseTimerForAppHide();
      assert.equal(c.timerRun.running, false, `wrap=${wrapController}: Hide pauses active minigame gas`);
      assert.equal(c.timerRemainingMs(), 299000);

      now = 7000;
      c.resumeTimerAfterAppShow();
      assert.equal(c.timerRun.running, true, `wrap=${wrapController}: Show resumes active minigame gas`);
      assert.equal(c.timerRemainingMs(), 299000, `wrap=${wrapController}: 5000 ms hidden not charged`);
      assert.equal(c.timerRun.endsAt, 306000);
    } finally {
      ctl.destroy();
    }
  }

  // 2) Minigame popup phases (popup 0 instructions, 2 success, 3 failure): gas paused by MiniGame_SetPop (0x53894) stays paused across Hide/Show.
  for (const popup of [0, 2, 3]) {
    let now = 1000;
    const fakeMiniSession = { popup, snapshot: () => ({ id: 0, popup }) };
    const c = hostContext([
      'startTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
      'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    ], {
      GAME_PACK: { id: 1 },
      screen: 'game',
      request: 1,
      paused: false,
      halt: null,
      secondary: null,
      mg: {
        id: 0,
        miniPaused: true,
        session: fakeMiniSession,
        controller: { nativeAppTimer: true, destroyed: false, finished: false, ready: true, session: fakeMiniSession },
      },
      session: { gamePack: { id: 1 }, wait: 'minigame', snapshot: () => ({ wait: 'minigame', mapId: 17 }) },
      pendingAppTimerResume: null,
      pendingRoomTimerResume: null,
      pendingCheckpointPlaytimeResume: null,
      pendingNativeMenuOpen: null,
      pendingNativeQuickSave: null,
      retainedNativePlaytimePaused: false,
      retainedNativePlaytimeAnchor: 1000,
      lastPlaytimeTick: 1000,
      playtimeMs: 0,
      lastTick: 1000,
      gameTickMs: 55,
      timerExpired: false,
      timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
      Date: { now: () => now },
      performance: { now: () => now },
      gameTouchClock: () => now,
      frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, epoch: 0, busy: false } }),
      nativeMenu: { isOpen: () => false },
      minimapController: { isOpen: () => false },
      quickSaveOwnsInput: () => false,
      isRoomIdle: () => false,
    });

    c.startTimer(5, 1);
    now = 2000;
    c.pauseTimer(); // MiniGame_SetPop (0x53894)
    const pausedTimer = c.timerRun;
    now = 3000;
    c.pauseTimerForAppHide();
    assert.equal(c.pendingAppTimerResume.pausedGas, false, `popup ${popup}: Hide does not claim gas ownership`);
    now = 15000;
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun, pausedTimer, `popup ${popup}: paused timer identity untouched`);
    assert.equal(c.timerRun.running, false, `popup ${popup}: stays paused after Show`);
    assert.equal(c.timerRemainingMs(), 299000);
  }

  // 3) LoadFrame MainFrame_Null (round-9 S21-01: kind 8 minigame loader & kind 7 exit loader) keeps a running timer running.
  for (const kind of [7, 8]) {
    let now = 1000;
    const loader = { kind, reason: kind === 8 ? 'event-minigame' : 'minigame-return', originMapId: 17, miniId: 0 };
    const c = hostContext([
      'startTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
      'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    ], {
      GAME_PACK: { id: 1 },
      screen: 'game',
      request: 1,
      paused: false,
      halt: null,
      secondary: null,
      mg: null,
      session: {
        gamePack: { id: 1 },
        wait: 'loader',
        pendingLoader: loader,
        snapshot: () => ({ wait: 'loader', pendingLoader: loader, mapId: 17 }),
      },
      pendingAppTimerResume: null,
      pendingRoomTimerResume: null,
      pendingCheckpointPlaytimeResume: null,
      pendingNativeMenuOpen: null,
      pendingNativeQuickSave: null,
      retainedNativePlaytimePaused: false,
      retainedNativePlaytimeAnchor: 1000,
      lastPlaytimeTick: 1000,
      playtimeMs: 0,
      lastTick: 1000,
      gameTickMs: 55,
      timerExpired: false,
      timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
      Date: { now: () => now },
      performance: { now: () => now },
      gameTouchClock: () => now,
      frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, epoch: 0, busy: false } }),
      nativeMenu: { isOpen: () => false },
      minimapController: { isOpen: () => false },
      quickSaveOwnsInput: () => false,
      isRoomIdle: () => false,
    });

    c.startTimer(5, 1);
    now = 3000;
    c.pauseTimerForAppHide();
    assert.equal(c.timerRun.running, true, `LoadFrame kind ${kind}: Null Hide keeps running gas running`);
    now = 8000;
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun.running, true);
    assert.equal(c.timerRun.endsAt, 301000, `LoadFrame kind ${kind}: anchor unchanged`);
  }

  // 4) Packs 2..6 keep their existing pauseTimer()/resumeTimer() behaviour unchanged.
  for (const packId of [2, 3, 4, 5, 6]) {
    let now = 1000;
    const c = hostContext([
      'startTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
      'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    ], {
      GAME_PACK: { id: packId },
      screen: 'game',
      request: 1,
      paused: false,
      halt: null,
      secondary: null,
      mg: { id: 0, miniPaused: false },
      session: { gamePack: { id: packId }, wait: 'minigame', snapshot: () => ({ wait: 'minigame', mapId: 17 }) },
      pendingAppTimerResume: null,
      pendingRoomTimerResume: null,
      pendingCheckpointPlaytimeResume: null,
      pendingNativeMenuOpen: null,
      pendingNativeQuickSave: null,
      timerExpired: false,
      timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
      Date: { now: () => now },
      nativeMenu: { isOpen: () => false },
      minimapController: { isOpen: () => false },
      quickSaveOwnsInput: () => false,
    });

    c.startTimer(5, 1);
    now = 3000;
    c.pauseTimerForAppHide();
    assert.equal(c.timerRun.running, false, `pack ${packId}: pauseTimer() runs`);
    now = 9000;
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun.running, true, `pack ${packId}: resumeTimer() runs`);
    assert.equal(c.timerRun.endsAt, 9000 + 298000);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-character-list-render-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-character-list-render-input", async () => {
// Production Actor helpers, model and paint plan with explicit recording doubles.
// These ordering regressions do not claim game bootstrap or pixel parity.

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const hostSource = extractHostFunctions(source, ['secondaryTouchAt', 'secondaryKey',
  'secondaryKeyCode', 'secondaryRenderPoint', 'commitSecondaryRenderPoint',
  'closeSecondaryDetail', 'runSecondaryEffect', 'openCharacterDetail',
  'buildSecondaryPlan', 'commitMenuComposition', 'stampMenuPaintIdentity',
  'requestMenuPaint', 'charSelRenderPoint', 'charSelOwnsPoint']).source;
const noop = () => {};

function make() {
  const c = vm.createContext({}), owner = createMenuOwner('actor-unit');
  const states = new Array(25).fill(0); states[0] = 1; states[2] = 1;
  const rows = buildCharacterRows(states, catalogs);
  const leaf = createCharacterList({ rows, owner });
  const target = { kind: 'char', phase: 'ingame', owner, leaf, detail: null, renderPoint: null };
  const menu = createNativeMenu(); menu.open(1);
  const presented = [], notices = [];
  Object.assign(c, { secondary: target, nativeMenu: menu, catalogs, request: 1,
    session: { gamePack: { id: 1 } },
    GAME_PACK: { id: 1 }, lastPanelSig: null, menuRepaintWanted: null,
    menuAcquireQueue: [], menuAcquireGen: 0, menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    pendingCharSelPoint: null,
    nativeMenuLayer: null, gate: { isCurrent: token => token === c.request },
    nativeTitleReturnOwnsInput: () => false, syncChrome: noop, notify: message => notices.push(message),
    portraitChildCount: () => 8, itemMenuRenderPoint: () => null, paintNativeMenu: noop,
    secondaryCanvasAdapter: () => c.adapter, assertSecondaryArtReady: noop,
    createMenuOwner, advanceOwner, restampState, isLiveFor, characterListKey,
    characterListTouch, createCharacterDetail, characterDetailKey, characterDetailTouch,
    characterListPlan, characterDetailPlan, paintPlan,
    adapter: createRecordingAdapter(),
    renderer: { present: () => presented.push({ detail: target.detail, point: target.renderPoint,
      drawn: c.adapter.calls.length }) },
  });
  vm.runInContext(hostSource, c);
  const plan = () => {
    const live = menu.snapshot();
    return { epoch: live.epoch, rev: live.rev, tab: live.tab, acquireGen: 0,
      acquireHead: null, acquire: null, secondary: target, notice: null,
      ops: null, assets: {}, texts: {},
      secondaryPre: { status: 'ready', live: owner, groups: {} } };
  };
  const touchRow = index => {
    const zone = characterRowZone(index);
    c.secondaryTouchAt(zone.x + 1, zone.y + 1);
  };
  return { c, target, owner, presented, notices, plan, touchRow };
}

test('queued list point survives keyboard detail Render, then list reinstallation clears it', () => {
  const h = make();
  h.touchRow(1); // A different row queued before keyboard OK.
  const point = h.target.renderPoint;
  assert.ok(point);
  assert.equal(h.target.leaf.selectedIndex, 0);
  assert.equal(h.target.detail, null);
  h.c.secondaryKey('confirm');
  assert.equal(h.target.detail.kind, 'char-detail');
  assert.equal(h.target.detail.row, 0, 'keyboard OK uses current selection before the pending list touch');
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.c.secondaryRenderPoint(), null, 'CharInfo Render cannot consume the old CharMenu point');
  assert.equal(h.c.buildSecondaryPlan().kind, 'char-detail');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.renderPoint, point, 'successfully painting detail still preserves that list point');
  assert.equal(h.target.leaf.selectedIndex, 0);
  h.c.closeSecondaryDetail();
  assert.equal(h.target.detail, null);
  assert.equal(h.target.renderPoint, null, 'return to list installs a fresh PointXY slot');
  assert.equal(h.target.leaf.selectedIndex, 0);
  assert.equal(h.c.secondaryRenderPoint(), null);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.detail, null, 'old point cannot reopen detail on the next list Render');
  assert.equal(h.target.leaf.selectedIndex, 0, 'old different-row point cannot move selection either');
});

test('same-row point opens detail once only after the actual list composition presents', () => {
  const h = make(); h.touchRow(0);
  const point = h.target.renderPoint;
  const receipt = h.c.secondaryRenderPoint();
  assert.equal(receipt.result.effect.type, 'open-character-detail');
  assert.equal(h.target.detail, null, 'input and preflight have no detail effect');
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.c.buildSecondaryPlan(receipt).kind, 'char-list');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.presented.length, 1);
  assert.equal(h.presented[0].detail, null, 'old list is presented before installing the detail owner');
  assert.equal(h.presented[0].point, point);
  assert.ok(h.presented[0].drawn > 0, 'real paintPlan reached the recording adapter before present');
  assert.equal(h.target.renderPoint, null);
  assert.equal(h.target.detail.kind, 'char-detail');
  assert.equal(h.target.detail.row, 0);
  const detail = h.target.detail, revision = h.owner.revision;
  h.c.commitSecondaryRenderPoint(receipt);
  assert.equal(h.target.detail, detail, 'replayed receipt cannot reopen the detail');
  assert.equal(h.owner.revision, revision);
});

test('failed list painting preserves point/effect until a successful present', () => {
  const h = make(); h.touchRow(0);
  const point = h.target.renderPoint, revision = h.owner.revision;
  h.c.adapter = createRecordingAdapter({ hasArt: () => false });
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'failed');
  assert.equal(h.presented.length, 0);
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.target.detail, null);
  assert.equal(h.owner.revision, revision);
  assert.equal(h.c.menuPaintIdentity.seq, 0);
  assert.ok(h.notices[0].includes('missing art'));
  h.c.adapter = createRecordingAdapter();
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.presented.length, 1);
  assert.equal(h.target.renderPoint, null);
  assert.equal(h.target.detail.kind, 'char-detail');
  assert.equal(h.owner.revision, revision + 1, 'only the successfully presented receipt applies the effect');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-character-overview-lines.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-character-overview-lines", async () => {
      const parse = __imp_4_parse;
const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
function body(name) {
  const node = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
  assert.ok(node, name);
  return source.slice(...node.range);
}

// Independent native spans: CharMenu_drawBg -> drawScrollBar(175,117,...,88).
// Saved normal map19 row15834/579545ms differs only at 24 arrow endpoints.
const characterSpans = [
  [114,177,177],[115,177,177],[116,176,178],[117,176,178],
  [118,175,179],[119,175,179],[120,175,179],
  [216,175,179],[217,175,179],[218,175,179],[219,176,178],
  [220,176,178],[221,177,177],[222,177,177],
];
const keywordSpans = [
  [119,87,89],[119,157,159],[120,85,89],[120,157,161],
  [121,83,89],[121,157,163],[122,85,89],[122,157,161],
  [123,87,89],[123,157,159],
];
function arrowPreview(tab) {
  const color = tab === 1 ? { r: 75, g: 75, b: 75 } : { r: 100, g: 100, b: 100 };
  const pens = tab === 1 ? [[1,177,114],[2,177,220]] : [[3,83,121],[4,161,121]];
  return { kind: tab === 1 ? 'char-overview' : 'keyword-overview',
    ops: pens.map(args => ({ op: 'lines', segments: arrowLines(...args), color })) };
}

for (const pack of [1, 2]) for (const tab of [1, 2]) {
  test(`actual notebook commit: Pack${pack} tab${tab} preserves exact scoped arrow raster`, () => {
    const env = createSoftwareCanvas(process.cwd());
    try {
      const ctx = env.createCanvas(240, 400).getContext('2d');
      ctx.fillStyle = 'rgb(230,230,230)'; ctx.fillRect(0, 0, 240, 400);
      const live = { open: true, epoch: 7, rev: 4, tab }, calls = [];
      const c = {
        GAME_PACK: { id: pack }, renderer: { ctx, present() {} }, gate: { isCurrent: token => token === 8 },
        nativeTitleReturnOwnsInput: () => false, nativeMenu: { snapshot: () => live },
        menuAcquireGen: 3, menuAcquireQueue: [], secondary: null, pendingItemMenuPoint: null,
        pendingCharSelPoint: null,
        menuPaintIdentity: { epoch: 7, rev: 3, seq: 1 },
        paintNativeMenu() {}, overviewCommitValid, paintOverviewPreview, stampMenuPaintIdentity() {},
        notify(error) { throw Error(error); },
      };
      vm.createContext(c);
      vm.runInContext(body('secondaryCanvasAdapter') + '\n' + body('commitMenuComposition')
        + '\n' + body('commitSecondaryRenderPoint') + '\n' + body('itemMenuRenderPoint')
        + '\n' + body('charSelRenderPoint') + '\n' + body('charSelOwnsPoint'), c);
      const actualAdapter = c.secondaryCanvasAdapter;
      c.secondaryCanvasAdapter = (groups, options) => {
        calls.push(options); return actualAdapter(groups, options);
      };
      const prepared = { ...live, acquireGen: 3, acquireHead: null, secondary: null,
        overview: { groups: {}, preview: arrowPreview(tab) } };
      assert.equal(c.commitMenuComposition(prepared, 8), 'painted');
      const spans = tab === 1 ? characterSpans : keywordSpans;
      const covered = new Set(spans.flatMap(([y, x0, x1]) =>
        Array.from({ length: x1 - x0 + 1 }, (_, i) => y * 240 + x0 + i)));
      assert.equal(covered.size, 46);
      const pixels = ctx.getImageData(0, 0, 240, 400).data;
      let different = 0;
      for (let p = 0; p < 96000; p++) {
        const word = ((pixels[4*p] >> 3) << 11) | ((pixels[4*p+1] >> 2) << 5) | (pixels[4*p+2] >> 3);
        const expected = covered.has(p) ? (tab === 1 ? 19017 : 25388) : 59196;
        if (word !== expected) different++;
        assert.equal(pixels[4*p+3], 255);
      }
      assert.equal(different, pack === 1 ? 0 : 24, 'Pack1 includes tips/endpoints; Pack2 keeps its legacy Canvas pens');
      assert.equal(calls.length, 1); assert.equal(calls[0].nativeInclusiveLines, pack === 1);
      assert.equal(c.menuPaintIdentity.seq, 2);
      const beforeStale = Buffer.from(pixels); live.rev++;
      assert.equal(c.commitMenuComposition(prepared, 8), 'stale');
      assert.equal(calls.length, 1); assert.equal(c.menuPaintIdentity.seq, 2);
      assert.deepEqual(Buffer.from(ctx.getImageData(0, 0, 240, 400).data), beforeStale);
    } finally { env.restore(); }
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-choice-input-render-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-choice-input-render-boundary", async () => {
// Regression for the saved normal second-cycle rows 24352 and 24355..24365:
// native KeyPressed(-2)/KeyPressed(53) only update selection/phase/quest/latch;
// app input must not repaint and consume an extra phase before the next RAF.
// These are extracted actual app input functions with a render-call spy and
// the real VM/controller. They are not an APK run or full-frame parity proof.
// ELF: EventMgr_KeyPressed 0x378fc, phase8 store 0x37984, quest 0x37988,
// proceed latch 0x37990 -> 0x35450; drawSelect decrements only at 0x35bf0.
// Saved Choice51 point(120,186) then Down: PointPressed stores the point,
// KeyPressed changes selection, then Render consumes touch before tickEvent.
// Normal close: isSelectPopup phase>0 (0x35554..0x35560), tickMovie op50/51
// 0x37d44, then tickEvent 0x3960c -> opcode20; next Render 0x3959c enters F29.

const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const inputNames = [
  'choiceOwnerLive', 'choiceSelectRow', 'choiceConfirmRow', 'handleChoiceKey', 'choiceTapRow',
  'queueNativeChoicePoint', 'queueNativeChoiceRow', 'consumeNativeChoicePoint',
];
const actual = extractHostFunctions(source, [...inputNames, 'commitNativeMenuOpen']);
const pointerStart = '// Native blocking choice owns canvas taps.';
const pointerEnd = '// Native bottom softkeys (GameFrame_checkTouchPoint 0x3c700):';
assert.equal(source.split(pointerStart).length, 2, 'one actual canvas choice branch');
assert.equal(source.split(pointerEnd).length, 2, 'one actual canvas choice branch end');
const pointerBranch = source.slice(source.indexOf(pointerStart), source.indexOf(pointerEnd));
assert.match(pointerBranch, /handleChoicePointer\(logical\)/);
const hpStart = source.indexOf('function handleChoicePhase9Tap(ctrl, point) {');
const hpEnd = source.indexOf("  if (screen === 'title') {", hpStart);
assert.ok(hpStart >= 0 && hpEnd > hpStart, 'handleChoicePhase9Tap + handleChoicePointer exist in src/app.js');
const choicePointerFn = source.slice(hpStart, hpEnd);
assert.match(choicePointerFn, /choiceOwner\.controller\.handleTap\(point\.x, point\.y\)/);
assert.match(choicePointerFn, /queueNativeChoicePoint\(point\.x, point\.y\)/);

function make(pack = 1, opcode = 51) {
  const command = opcode === 50 ? [50, 7, 8, 9, 10, 3, 4, 5] : [51, 7, 8, 9, 3, 4];
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
      strings: { entries: [[7, 'Choose'], [8, 'First'], [9, 'Second'], [10, 'Third']]
        .map(([id, text]) => ({ id, text })) },
    }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.loadMap(900);
  assert.equal(session.wait, 'select');
  session.gamePack = { ...session.gamePack, id: pack };
  const controller = createNativeChoice(choiceRequestFor(session.snapshot()));
  const renders = [], openedMenus = [];
  const c = {
    session, screen: 'game', halt: null, paused: false, mg: null, INSPECT: false,
    request: 11, pendingActions: [], lastPanelSig: null, paintBusy: false,
    choiceOwner: { session, id: session.select.id, controller, pendingPoint: null },
    menuOpen: false,
    nativeMenu: { isOpen: () => c.menuOpen,
      open: (tab, options) => { c.menuOpen = true; openedMenus.push([tab, options]); },
      syncExternal() {} },
    minimapController: { isOpen: () => false },
    paintOwner: { busy: () => c.paintBusy }, pointInRowInclusive, isChoiceSoftkeyPoint,
    runAction: (_label, thunk) => thunk(c.request),
    renderGame: token => renders.push({ token, phase: controller.snapshot().phase }),
    syncChrome() {}, buildInspector() {}, unlockAudio() {},
    openNativeMenu: (...args) => openedMenus.push(args),
    timerRun: { running: false }, pauseTimer() {}, resetOverviewPresentation() {},
    gameTouchClock: () => 100, armedCombineSlot: null, transferDraft: null,
  };
  vm.createContext(c);
  vm.runInContext(`${actual.source}\n${choicePointerFn}\nfunction actualCanvasChoice(logical) {\n${pointerBranch}\nreturn 'unhandled';\n}`, c);
  session.drainEffects();
  return { c, session, controller, renders, openedMenus,
    tap(index) {
      const row = controller.snapshot().rows[index];
      c.actualCanvasChoice({ x: row.x + 3, y: row.y + 3 });
    },
  };
}

test('ROP1 actual up/down changes selection but never invokes renderGame from keydown', () => {
  for (const opcode of [50, 51]) {
    const h = make(1, opcode);
    assert.equal(h.c.handleChoiceKey('down'), true);
    assert.equal(h.session.select.selected, 1);
    assert.equal(h.controller.snapshot().phase, 9);
    assert.equal(h.renders.length, 0, 'row24352 must retain the previous complete framebuffer');
    assert.equal(h.c.handleChoiceKey('up'), true);
    assert.equal(h.session.select.selected, 0);
    assert.equal(h.renders.length, 0);
    assert.equal(h.c.choiceOwner.textboxProceed, undefined);
    assert.deepEqual(h.session.drainEffects(), []);
  }
});

test('ROP1 actual confirm commits once but retains phase8 until a scheduled paint', () => {
  for (const opcode of [50, 51]) {
    const h = make(1, opcode), body = h.session.dialogue;
    assert.equal(h.c.handleChoiceKey('confirm'), true);
    assert.equal(h.session.select.confirmed, true);
    assert.equal(h.controller.snapshot().phase, 8);
    assert.equal(h.c.choiceOwner.textboxProceed.textbox, body);
    assert.equal(h.renders.length, 0, 'row24355 must not spend the first phase8 paint');
    assert.equal(h.c.handleChoiceKey('confirm'), true);
    assert.equal(h.c.handleChoiceKey('down'), true);
    assert.equal(h.renders.length, 0);
    assert.equal(h.session.drainEffects().filter(e => e.type === 'selectResult').length, 1);
  }
});

test('ROP1 actual row selection and selected-row confirmation also remain non-painting', () => {
  const h = make(), id = h.session.select.id;
  h.c.choiceSelectRow(1, id);
  assert.equal(h.session.select.selected, 1);
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.renders.length, 0);
  h.c.choiceSelectRow(1, id);
  assert.equal(h.session.select.confirmedIndex, 1);
  assert.equal(h.controller.snapshot().phase, 8);
  assert.equal(h.renders.length, 0);
});

test('ROP1 actual canvas selection branch does not repaint before the next render', () => {
  const h = make();
  h.tap(1);
  assert.equal(h.session.select.selected, 0, 'input stores touch without selecting');
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.controller.snapshot().phase, 9);
  assert.equal(h.renders.length, 0);
  assert.ok(h.c.choiceOwner.pendingPoint, 'the extracted pointer branch really ran');
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.selected, 1);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
  assert.equal(h.renders.length, 0, 'touch service does not add an input paint');
});

test('ROP1 actual canvas selected-row confirmation uses the same single non-painting confirm', () => {
  const h = make();
  h.tap(0);
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.controller.snapshot().phase, 9);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.confirmedIndex, 0);
  assert.equal(h.controller.snapshot().phase, 8);
  assert.equal(h.renders.length, 0);
  h.tap(0);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.c.choiceOwner.pendingPoint, null, 'phase8 drops a later touch');
  assert.equal(h.session.drainEffects().filter(e => e.type === 'selectResult').length, 1);
});

test('actual canvas gap stays inert and choice softkey installs the reference menu at Render', () => {
  const h = make();
  h.c.actualCanvasChoice({ x: 0, y: 0 });
  h.c.consumeNativeChoicePoint();
  assert.equal(h.renders.length, 0);
  assert.equal(h.session.select.selected, 0);
  assert.equal(h.session.select.confirmed, false);
  h.c.actualCanvasChoice({ x: 210, y: 390 });
  assert.equal(h.openedMenus.length, 0, 'softkey shares the point latch until Render');
  h.c.consumeNativeChoicePoint();
  // S10-01: GMenuFrame_SetElementFunc 0x3af28 installs GMenuFrame_Render for
  // the next tick inside EventMgr_Render 0x39688; gameStep commits the menu
  // state after this tick's retiring choice paint (host tick test pins it).
  assert.equal(h.openedMenus.length, 0, 'the install commits after the Render paint');
  assert.equal(h.c.choiceOwner.pendingMenuOpen?.tab, 1);
  assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true);
  assert.equal(h.renders.length, 0);
});

test('ROP1 point(120,186) then Down confirms row1 before the actual gameStep VM tick', async () => {
  const root = resolve(__TESTS_DIR, '..');
  const modules = await loadDialogueChoiceModules(root);
  const host = extractHostFunctions(source, [...new Set([...HOST_NAMES, ...inputNames])]);
  const h = makeDialogueChoiceHost(host, modules, { opcode: 51, command: [51, 7, 8, 9, 29, 30],
    strings: [{ id: 7, text: '}...반격을!!&' }, { id: 8, text: '팔꿈치로 공격한다' },
      { id: 9, text: '무기로 공격한다' }] });
  const c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintOwner: { busy: () => false },
    pointInRowInclusive, runAction: (_label, action) => action(1) });
  h.paint();
  const owner = c.choiceOwner, body = h.session.dialogue;
  assert.equal(pointInRowInclusive(120, 186, owner.controller.snapshot().rows[1]), true);
  let commits = 0;
  const confirm = h.session.beginSelectConfirm.bind(h.session);
  h.session.beginSelectConfirm = (...args) => { commits++; return confirm(...args); };
  const beforeTick = [];
  const tick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => {
    beforeTick.push({ selected: h.session.select.selected, confirmed: h.session.select.confirmed,
      index: h.session.select.confirmedIndex, phase: owner.controller.snapshot().phase,
      proceed: owner.textboxProceed?.textbox === body });
    return tick(...args);
  };
  c.queueNativeChoicePoint(120, 186);
  assert.equal(h.session.select.selected, 0);
  assert.equal(c.handleChoiceKey('down'), true);
  assert.equal(h.session.select.selected, 1);
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.paints.length, 1, 'point and Down retain the prior complete paint');
  h.step();
  assert.deepEqual(beforeTick, [{ selected: 1, confirmed: true, index: 1, phase: 8, proceed: true }]);
  assert.equal(owner.pendingPoint, null);
  assert.equal(commits, 1);
  assert.equal(h.paints.length, 2, 'only the ordinary gameStep paint runs');
  c.consumeNativeChoicePoint();
  assert.equal(commits, 1, 'the stored touch is single use');
});

// Approved ROP1-B20 (S06-07): queueNativeChoicePoint keeps pending X>=0.
// A negative stored X is still replaceable.
test('Approved ROP1-B20 (S06-07): pending X=0 is kept and a negative point is still replaced', () => {
  const h = make();
  h.c.actualCanvasChoice({ x: 0, y: 0 });
  h.c.actualCanvasChoice({ x: 120, y: 186 });
  h.tap(0);
  h.c.queueNativeChoicePoint(NaN, 186);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 0);
  assert.equal(h.c.choiceOwner.pendingPoint.y, 0);
  assert.equal(h.session.select.selected, 0);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.selected, 0, 'the locked X=0 point is not the later row');
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
  assert.equal(h.renders.length, 0);
  h.c.choiceOwner.pendingPoint = { x: -1, y: 0 };
  h.c.queueNativeChoicePoint(120, 186);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 120);
  assert.equal(h.c.choiceOwner.pendingPoint.y, 186);
});

test('ROP1 queued DOM row uses the same delayed touch and rejects a stale mounted id', () => {
  const h = make(), id = h.session.select.id;
  h.c.queueNativeChoiceRow(1, 'stale-id');
  assert.equal(h.c.choiceOwner.pendingPoint, null);
  h.c.queueNativeChoiceRow(1, id);
  assert.equal(h.session.select.selected, 0);
  assert.equal(h.c.handleChoiceKey('down'), true);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.confirmedIndex, 1);
  assert.equal(h.controller.snapshot().phase, 8);
  assert.equal(h.renders.length, 0);
});

// Native rule (S22-01):
// - MainActivity$GameSurface.onTouchEvent (DEX code_item 0x3c878) pc 0x4c emits action 19 (DOWN)
//   and pc 0x85/0x91 calls touchX/touchY (0x3c4f8 / 0x3c548) before queueTouch at pc 0xa4.
// - onHandleEvent (0x56964) -> MainFrame_PointPress (0x4d980) -> MainFrame_setTouchPoint (0x4df0c)
//   stores the actual projected point immediately without substituting row centers.
// - EventMgr_checkTouchSelect (0x35670) evaluates the stored point at EventMgr_Render (0x39744)
//   using MainFrame_isPointInZone (0x4db3c).
// - Port: mountNativeChoiceLayer delivers physical DOWN coordinates (e.g. 120, 175) to queueNativeChoicePoint,
//   not row center on click; leading boundary miss (120, 175) keeps row 0 selected while (120, 176) selects row 1.
test('S22-01: immediate choice-row DOWN delivers actual projected point; leading boundary y175 misses row 1 while y176 selects', () => {
  const h = make();
  const id = h.session.select.id;
  // Row 1 box is (32, 176, 176, 20).
  // A projected touch at (120, 175) lands just above row 1.
  h.c.queueNativeChoicePoint(120, 175);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 120);
  assert.equal(h.c.choiceOwner.pendingPoint.y, 175);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.selected, 0, 'y175 misses row 1 and does not change selection');
  assert.equal(h.controller.snapshot().selection, 0);
  assert.equal(h.c.choiceOwner.pendingPoint, null);

  // An admitted DOWN at the inclusive top edge (120, 176) hits row 1 and selects it.
  h.c.queueNativeChoicePoint(120, 176);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 120);
  assert.equal(h.c.choiceOwner.pendingPoint.y, 176);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.selected, 1, 'y176 hits row 1 and updates selection');
  assert.equal(h.controller.snapshot().selection, 1);
  assert.equal(h.controller.snapshot().phase, 9, 'selection does not pre-confirm');

  // Detail-0 click (keyboard/accessibility) preserves row activation semantic via queueNativeChoiceRow
  h.c.queueNativeChoiceRow(1, id);
  assert.equal(h.c.choiceOwner.pendingPoint.x, 120, 'row center substitution is preserved for detail-0');
  assert.equal(h.c.choiceOwner.pendingPoint.y, 186);
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.confirmedIndex, 1, 'selected row confirms');
  assert.equal(h.controller.snapshot().phase, 8);
});

test('ROP1 actual menu commit clears pending row touch before reference-menu return', () => {
  const h = make();
  h.tap(0);
  assert.ok(h.c.choiceOwner.pendingPoint);
  assert.equal(h.c.commitNativeMenuOpen(1, true, false), true);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
  assert.equal(h.openedMenus.length, 1);
  assert.equal(h.openedMenus[0][1].choiceRef, true);
  h.c.menuOpen = false;
  h.c.consumeNativeChoicePoint();
  assert.equal(h.session.select.confirmed, false, 'return cannot replay the old selected-row touch');
  assert.equal(h.controller.snapshot().phase, 9);
  assert.equal(h.renders.length, 0);
});

test('ROP1 queued touch cannot mutate a stale owner, replaced session or closed choice', () => {
  for (const stale of ['session', 'id', 'replaced-session', 'replaced-owner', 'detached', 'closed']) {
    const h = make(), owner = h.c.choiceOwner;
    h.tap(0);
    if (stale === 'session') owner.session = {};
    else if (stale === 'id') owner.id = 'stale-id';
    else if (stale === 'replaced-session') h.c.session = make().session;
    else if (stale === 'replaced-owner') h.c.choiceOwner = { ...owner, pendingPoint: null };
    else if (stale === 'detached') owner.controller.teardown();
    else {
      owner.controller.handleKey('Enter');
      for (let phase = 8; phase >= 0; phase--) owner.controller.onPaintSuccess();
    }
    h.c.consumeNativeChoicePoint();
    assert.equal(h.session.select.confirmed, false, stale);
    assert.equal(h.c.session.select.confirmed, false, `${stale} current session`);
    assert.deepEqual(h.session.drainEffects(), [], stale);
    assert.equal(h.renders.length, 0, stale);
  }
});

test('ROP1 busy paint retains touch until service and temporary owners drop it without acting', () => {
  const busy = make();
  busy.tap(0);
  busy.c.paintBusy = true;
  busy.c.consumeNativeChoicePoint();
  assert.ok(busy.c.choiceOwner.pendingPoint);
  assert.equal(busy.session.select.confirmed, false);
  busy.c.paintBusy = false;
  busy.c.consumeNativeChoicePoint();
  assert.equal(busy.session.select.confirmedIndex, 0);
  assert.equal(busy.renders.length, 0);
  for (const temporary of ['menu', 'pause', 'mini', 'minimap']) {
    const h = make();
    h.tap(0);
    if (temporary === 'menu') h.c.menuOpen = true;
    else if (temporary === 'pause') h.c.paused = true;
    else if (temporary === 'mini') h.c.mg = {};
    else h.c.minimapController.isOpen = () => true;
    h.c.consumeNativeChoicePoint();
    assert.equal(h.c.choiceOwner.pendingPoint, null, temporary);
    assert.equal(h.session.select.confirmed, false, temporary);
    assert.equal(h.renders.length, 0, temporary);
  }
});

test('other-pack shared-host canaries retain their existing immediate redraw', () => {
  for (const pack of [2, 3, 4]) {
    const key = make(pack);
    key.c.handleChoiceKey('down');
    assert.equal(key.renders.length, 1, `pack${pack} key selection redraw`);
    key.c.handleChoiceKey('confirm');
    assert.equal(key.renders.length, 2, `pack${pack} confirm redraw`);
    const row = make(pack);
    row.c.choiceSelectRow(1, row.session.select.id);
    assert.equal(row.renders.length, 1, `pack${pack} row selection redraw`);
    const pointer = make(pack);
    pointer.tap(1);
    assert.equal(pointer.renders.length, 1, `pack${pack} canvas selection redraw`);
    pointer.tap(1);
    assert.equal(pointer.renders.length, 2, `pack${pack} canvas confirmation redraw`);
  }
});

test('queued ROP1 confirmation retains same-owner validation without repainting', () => {
  const h = make();
  h.c.paintBusy = true;
  h.c.choiceConfirmRow(0, h.session.select.id);
  assert.equal(h.c.pendingActions.length, 1);
  assert.equal(h.session.select.confirmed, false);
  h.c.paintBusy = false;
  h.c.pendingActions.shift().thunk();
  assert.equal(h.session.select.confirmed, true);
  assert.equal(h.renders.length, 0);
  const stale = make();
  stale.c.paintBusy = true;
  stale.c.choiceConfirmRow(0, stale.session.select.id);
  stale.c.choiceOwner = { ...stale.c.choiceOwner };
  stale.c.paintBusy = false;
  stale.c.pendingActions.shift().thunk();
  assert.equal(stale.session.select.confirmed, false);
  assert.equal(stale.renders.length, 0);
});

test('pinned APK text-frame softkey is MENU only while the select phase is positive', () => {
  const n = readReviewedNative(readFileSync(new URL('../.analysis/rop4/native/libroomofprey1.arm32', __TESTS_URL)));
  const word = address => n.read(address, 4).readUInt32LE();
  const branch = address => {
    const w = word(address);
    assert.equal((w >>> 25) & 7, 5);
    return address + 8 + ((w << 8) >> 8) * 4;
  };
  assert.equal(branch(0x36f14), 0x35534, 'drawTextFrame queries isSelectPopup, not opcode/wait alone');
  assert.equal(word(0x35544), 0xe1d231dc, 'signed popup type');
  assert.equal(word(0x35548), 0xe3530003, 'select type3');
  assert.equal(word(0x35554), 0xe1d201de, 'signed phase byte');
  assert.equal(word(0x35558), 0xe3500000, 'compare phase with zero');
  assert.equal(word(0x3555c), 0xd3a00000, 'phase<=0 returns false');
  assert.equal(word(0x35560), 0xc3a00001, 'phase>0 returns true');
  assert.equal(word(0x36f18), 0xe3500000, 'test predicate result');
  assert.equal(word(0x36f1c) >>> 28, 0, 'false branch is EQ');
  assert.equal(branch(0x36f1c), 0x36f7c);
  assert.equal(branch(0x36f2c), 0x3cac4, 'positive phase -> MENU right backing');
  assert.equal(branch(0x36f7c), 0x3c9b4, 'phase0 -> original SKIP raster');
});

async function makeCloseHud(pack = 1, opcode = 51) {
  const root = resolve(__TESTS_DIR, '..');
  const modules = await loadDialogueChoiceModules(root);
  const host = extractHostFunctions(source, [...new Set([...HOST_NAMES, ...inputNames])]);
  const h = makeDialogueChoiceHost(host, modules, { opcode, text: 'Still visible&' });
  h.session.gamePack = { ...h.session.gamePack, id: pack };
  Object.assign(h.ctx, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
  h.paint();
  const owner = h.ctx.choiceOwner;
  owner.controller.handleKey('Enter');
  h.session.beginSelectConfirm(0, owner.id);
  const scene = () => h.ctx.buildSceneState(h.session.snapshot());
  const toZero = () => {
    for (let phase = 8; phase >= 1; phase--) {
      assert.equal(owner.controller.snapshot().phase, phase);
      assert.equal(scene().hud.textRight, 'menu', `phase${phase} keeps MENU`);
      owner.controller.onPaintSuccess(); // explicit component receipt, not APK/frame execution
    }
    assert.equal(owner.controller.snapshot().phase, 0);
  };
  return { ...h, owner, scene, toZero };
}

test('actual ROP1 close-frame scene switches MENU to SKIP before VM select retirement', async () => {
  for (const opcode of [50, 51]) {
    const h = await makeCloseHud(1, opcode);
    h.toZero();
    const before = JSON.stringify(h.session.snapshot());
    const scene = h.scene();
    assert.equal(scene.hud.textRight, 'skip', 'row24365 phase0 uses isSelectPopup=false');
    assert.notEqual(scene.text, null, 'the retained framed body still paints');
    assert.equal(JSON.stringify(h.session.snapshot()), before, 'HUD planning must not retire or rewrite the VM');
    assert.equal(h.session.wait, 'select');
  }
});

test('close-frame HUD keeps retired/centered body labels absent', async () => {
  const h = await makeCloseHud();
  h.toZero();
  const snap = h.session.snapshot();
  for (const mode of [2, 3]) {
    const scene = h.ctx.buildSceneState({ ...snap, dialogue: { ...snap.dialogue, mode } });
    assert.equal(scene.hud?.textRight ?? null, null, `mode${mode} never gains SKIP`);
  }
  h.ctx.pagesCache.textbox = h.session.dialogue;
  h.ctx.pagesCache.nativeTextboxRetired = true;
  const retired = h.scene();
  assert.equal(retired.hud?.textRight ?? null, null);
  assert.equal(retired.text, null);
});

test('phase0 HUD override is exclusive to the matching ROP1 owner', async () => {
  for (const pack of [2, 3]) {
    const h = await makeCloseHud(pack);
    h.toZero();
    assert.equal(h.scene().hud.textRight, 'menu', `pack${pack} existing shared-host behavior`);
  }
  for (const stale of ['session', 'id', 'detached', 'closed']) {
    const h = await makeCloseHud();
    h.toZero();
    if (stale === 'session') h.ctx.choiceOwner.session = {};
    else if (stale === 'id') h.ctx.choiceOwner.id = 'stale-id';
    else if (stale === 'detached') h.owner.controller.teardown();
    else h.owner.controller.onPaintSuccess();
    assert.equal(h.scene().hud.textRight, 'menu', 'a stale owner cannot override the live HUD');
  }
});

function loadChoiceResumeDue() {
  const picked = extractHostFunctions(source, ['choiceResumeDue']);
  const c = {};
  vm.createContext(c);
  vm.runInContext(picked.source, c);
  assert.equal(typeof c.choiceResumeDue, 'function');
  return c.choiceResumeDue;
}

test('ROP1 paint receipts never resume; other packs retain their close receipt', () => {
  // EventMgr_Render 0x396a8 ticks BEFORE drawSelect 0x39720. At the
  // phase1 paint tickMovie 0x37d44 still waits; 0x35bf4 stores phase0
  // afterwards. Only the following scheduled event tick may resume.
  const due = loadChoiceResumeDue();
  const id = 'c1';
  assert.equal(due({ effect: 'close', id, phase: 0 }, 0, id, 1), false);
  assert.equal(due({ effect: 'close', id, phase: 0 }, 0, id, 2), true);
  assert.equal(due({ effect: 'painted', id, phase: 0 }, 1, id, 1), false);
  assert.equal(due({ effect: 'painted', id, phase: 0 }, 1, id, 2), false);
  assert.equal(due({ effect: 'painted', id, phase: 1 }, 2, id, 1), false);
  assert.equal(due({ effect: 'painted', id, phase: 9 }, 9, id, 1), false);
  assert.equal(due({ effect: 'detached', id, phase: 1 }, 1, id, 1), false);
  assert.equal(due({ effect: 'none', id, phase: 0 }, 0, id, 1), false);
  assert.equal(due(null, 1, id, 1), false);
  assert.equal(due({ effect: 'close', id: 'other', phase: 0 }, 0, id, 1), false);
  // Wiring: the paint path consults the helper for the post-paint resume.
  assert.ok(source.includes('choiceResumeDue(tick, phase, owner.id'));
});

test('ROP1 eighth confirmation paint retains the choice for the next event tick', () => {
  const h = make(1, 51), id = h.session.select.id;
  const due = loadChoiceResumeDue();
  assert.equal(h.c.handleChoiceKey('confirm'), true);
  assert.equal(h.controller.snapshot().phase, 8);
  let lastTick = null;
  for (let phase = 8; phase >= 1; phase--) {
    assert.equal(h.controller.snapshot().phase, phase);
    const plan = buildNativeChoicePlan(h.controller.snapshot());
    assert.equal(plan.close ?? false, false, `phase-${phase} still paints rows`);
    assert.ok(plan.rows.length > 0);
    lastTick = h.controller.onPaintSuccess();
    assert.equal(lastTick.effect, 'painted');
    assert.equal(
      due(lastTick, phase, id, 1),
      false,
      `phase-${phase} paint cannot execute the continuation`,
    );
    assert.equal(h.session.wait, 'select', `still selecting after phase-${phase} paint`);
  }
  // The VM still owns this choice between frames8 and9. Explicitly invoke
  // the next tick's VM seam here; the complete scheduled host/render path
  // is exercised in rop1-s10-choice-continuation.test.js.
  assert.equal(h.controller.snapshot().phase, 0);
  assert.equal(lastTick.drawn, 1);
  assert.equal(h.session.select.id, id);
  h.session.finishSelectResume(id);
  const fresh = h.session.snapshot();
  assert.notEqual(fresh.wait, 'select');
  assert.equal(fresh.select, null);
  const close = buildNativeChoicePlan(h.controller.snapshot());
  assert.equal(close.close, true);
  assert.deepEqual(close.rows, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-choice-reference-backdrop.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-choice-reference-backdrop", async () => {
      const parse = __imp_4_parse;
const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const node = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'buildSceneState');
const builder = source.slice(...node.range);

function fixture({ alpha = 0, screenColor = { r: 255, g: 255, b: 255 } } = {}) {
  let open = true;
  const dialogue = Object.freeze({ mode: 0, text: 'choice body', face: null, closeup: null });
  const select = Object.freeze({ id: 31, selected: 1, bodyIndex: 64, options: [65, 66], phase: 9 });
  const snap = Object.freeze({ mapId: 0, camera: { x: 0, y: 0 }, bgImageId: null,
    wait: 'select', select, dialogue, alpha, screenColor,
    effectSprite: null, effectImage: null, popup: null, titleCounter: null });
  const layouts = [];
  const c = vm.createContext({ GAME_PACK: { id: 1 }, session: { gamePack: { id: 1 }, dialogue },
    maps: new Map([[0, { imageId: 0 }]]), imageDimensions: { 0: { w: 206, h: 206 } },
    resolveInitialBg: () => ({ raw: 0, flipH: false, flipV: false }), bgRecordName: () => 'room',
    manifest: { recordByName: new Map([['room', { imageIds: [0] }]]),
      imageById: new Map([[0, { src: 'room.png', format: 'png' }]]) },
    resolveSceneLayout: () => ({ zones: [], doors: [], sprites: [] }), viewportGeometry,
    nativeMenu: { isOpen: () => open, snapshot: () => ({ choiceRef: true }) },
    mg: null, minimapController: { isOpen: () => false },
    choiceOwner: null, pagesCache: {},
    dialogueLayout(s) { layouts.push(s.dialogue); return null; },
    planHudForSnapshot, ROP1_HUD_DESCRIPTOR: {}, childItems: () => [],
    placedDrawsForScene: () => ({ draws: [], placedAdvances: [] }), placedSprites: {},
    sprites: new Map(), INSPECT: false, cursorForSnapshot: () => null, gameFrame: 0,
    isRoomIdle: () => false, timerRun: {}, iconItems: null, overlayForSnapshot, invertCountForSnapshot: () => 0,
  });
  vm.runInContext(builder, c);
  return { c, snap, layouts, close() { open = false; } };
}

// EventMgr_KeyPressed 0x37924..0x37a34 allows the phase9 choice reference.
// GMenuFrame_Render 0x3b49c..0x3b4e4 -> drawMap 0x3b020..0x3b068 clears
// and redraws only world + outer HUD before black200, without EventMgr text.
// Approved ROP1-B228 (S04-V01): the APK repaints that room under the
// notebook even while the event holds _screenAlpha == 0; the port keeps the
// held colour for the choice-reference underlay instead.
test('S08-08: choice notebook strips its body layers, keeps the held screen and the frozen choice', () => {
  const h = fixture();
  for (let frame = 0; frame < 3; frame++) {
    const scene = h.c.buildSceneState(h.snap);
    assert.equal(scene.map, null);
    assert.equal(scene.hud, null);
    assert.equal(scene.overlay.storedAlpha, 0);
    assert.deepEqual([...scene.overlay.nativeRgb565], [255, 255, 255]);
    for (const field of ['frame', 'name', 'text', 'arrow', 'face', 'closeup', 'popup', 'title']) {
      assert.equal(scene[field], null, field);
    }
  }
  assert.deepEqual(h.layouts, [null, null, null]);
  assert.equal(h.snap.wait, 'select');
  assert.equal(h.snap.select.selected, 1);
  assert.equal(h.snap.dialogue.text, 'choice body');
  h.close(); h.c.buildSceneState(h.snap);
  assert.strictEqual(h.layouts.at(-1), h.snap.dialogue, 'closing restores the original choice body to its renderer');
});

// S10-04 shares GMenuFrame_Render 0x3b49c and drawMap 0x3b020..0x3b068:
// a fresh map/HUD base replaces the old EventMgr framebuffer entirely.
// A fully visible screen (alpha 255) keeps that room base: the choice text,
// prompt, arrow and fade must still not leak into the notebook (the round-21
// refuted S10-02 claim), and only the held-colour case changed (ROP1-B228).
test('S10-04: rendering the current choice backdrop emits no textbox or text draw', () => {
  const h = fixture({ alpha: 255 }), scene = h.c.buildSceneState(h.snap), calls = [];
  assert.equal(scene.overlay, null);
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    ctx: { strokeRect() { calls.push('textbox'); }, fillRect() { calls.push('fill'); } },
    clear() { calls.push('clear'); }, derivedBackground: () => ({}), invertCountOf: () => 0,
    paintMap() { calls.push('map'); }, paintHudOuter() { calls.push('outer'); },
    drawSpriteParts() { calls.push('sprite'); }, drawAnchored() { calls.push('image'); },
    drawRunText() { calls.push('text'); }, paintPopup() { calls.push('popup'); },
  });
  renderer.paintComposedScene({ state: scene, showMap: scene.map, geometry: {}, background: {}, hud: scene.hud });
  assert.deepEqual(calls, ['clear', 'map', 'outer']);
  assert.equal(h.snap.dialogue.text, 'choice body');
  assert.equal(h.snap.select.phase, 9);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-choice-reference-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-choice-reference-playtime", async () => {
      const parse = __imp_4_parse;
const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const functions = ['frameLoop', 'commitNativeMenuOpen', 'closeNativeMenu', 'nextTickAnchor',
  'openNativeMenu', 'openReferenceShortcut', 'saveToSlot'].map(name => {
  const n = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
    .find(n => n?.type === 'FunctionDeclaration' && n.id.name === name);
  return source.slice(...n.range);
}).join('\n');
function fixture({ inheritedPause = false, ref = true, pack = 1, open = true,
  startClock = 100, lastTick = 100 } = {}) {
  let clock = startClock;
  const menu = createNativeMenu(), choice = Object.freeze({ id: 1, selected: 1 });
  const snap = { wait: ref ? 'select' : null, select: ref ? choice : null };
  const session = { gamePack: { id: pack }, snapshot: () => snap, nativeCursorNeedsCheck: false };
  const calls = [];
  const c = vm.createContext({ nativeMenu: menu, session, lastSnap: snap, GAME_PACK: { id: pack },
    request: 1, screen: 'game', requestAnimationFrame() {}, appHidden: false,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    choiceOwner: { pendingPoint: null }, retainedNativePlaytimePaused: inheritedPause,
    retainedNativePlaytimeAnchor: 0, retainedNativeChoiceRefPlaytime: false,
    playtimeMs: 0, lastPlaytimeTick: lastTick, lastTick, lastMenuTick: lastTick,
    gameTickMs: 55, MENU_CADENCE_MS: 50, gameFrame: 0, menuTickCount: 0,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    timerRun: { running: true, remainingMs: 5000 }, paused: false, halt: false, mg: null,
    secondary: null, menuRepaintWanted: null, lastPanelSig: null,
    quickSaveState: null, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    pauseTimer() { c.timerRun.running = false; }, resetOverviewPresentation() {},
    armedCombineSlot: null, transferDraft: null, syncChrome() {}, requestMenuPaint() {},
    gameTouchClock: () => clock, Date: { now: () => clock },
    processNativeTitleReturn: () => false, paintOwner: { busy: () => false },
    renderGame: async () => calls.push('paint'), revalidateMenuOwnership() {},
    closeSecondary() {}, clearMenuDrafts() {}, renderer: { invalidate() {} },
    isRoomIdle: s => s.wait == null, isUnconfirmedChoiceSnapshot, shortMenuLeafFor,
    syncChoiceOwner: () => ({ session, id: snap.select?.id ?? null }),
    notify() {}, secondaryOpened: [],
    openSecondary(kind, options) { c.secondary = { kind, ...options }; c.secondaryOpened.push(kind); return true; },
    audioOwner: { markNativeRoomReturn() {} },
    focusCanvas() {}, lastQuickRetry: 0, tickTimer() { calls.push('gas'); },
    gameStep() { calls.push('process'); },
    resumeTimer() {}, timerRemainingMs: () => 0, mapTitleText: () => null,
    canSaveAt: () => ({ ok: true }), saveGame(storage, slot, sessionIn, options) {
      c.savedPlaytimes.push(options.playtimeMs); return {};
    },
    savedPlaytimes: [], localStorage: {}, QUICK_SLOT: 'quick1', fingerprint: null,
  });
  vm.runInContext(functions, c); if (open) c.commitNativeMenuOpen(1, ref, false);
  return { c, calls, choice, snap, frame(now) { clock = now; c.frameLoop(now); } };
}

// Native: GameFrame_KeyProcess pauses playtime and gas before the room
// notebook (GameFrame_TimerPause 0x3d0cc at 0x3d8f8, GameFrame_PlaytimePause
// 0x3d6d8 at 0x3d900, then GMenuFrame_OnMsgGameMenu 0x3b2b8 at 0x3d924).
// EventMgr_KeyPressed 0x37a04..0x37a34 opens the same GMenuFrame from an
// unconfirmed choice (0x37a2c mov r0,#1 -> 0x3b2b8; 0x37/0x39 -> 0x3b26c)
// without either pause; GMenuFrame_KeyPressed CLR 0x3b1b0 -> 0x3b1f4 ->
// EventMgr_OnMsgEvent 0x377f0 returns without a clock call.
// Approved ROP1-B233 (S18-V02) corrects that: the choice notebook and the
// 7/9 short menus bank the running span and pause, and the return to the
// choice restarts the clock, so only the dwell is excluded.
test('Approved ROP1-B233 (S18-V02): choice-reference dwell is excluded from playtime', () => {
  const h = fixture({ open: false });
  h.frame(1100);
  assert.equal(h.c.playtimeMs, 1000, '1000 ms of play before the notebook');
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.equal(h.c.commitNativeMenuOpen(1, true, false), true);
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'the choice notebook pauses the play-time clock');
  h.frame(61100);
  assert.equal(h.c.playtimeMs, 1000, 'the 60 s dwell is not play time');
  h.c.closeNativeMenu();
  assert.equal(h.c.retainedNativePlaytimePaused, false, 'EventMgr_OnMsgEvent return restarts the clock');
  assert.equal(h.c.lastPlaytimeTick, 61100);
  h.frame(61600);
  assert.equal(h.c.playtimeMs, 1500, '500 ms of play after the notebook');
  assert.strictEqual(h.snap.select, h.choice);
  assert.equal(h.choice.selected, 1);
});

test('Approved ROP1-B233 (S18-V02): the 7 and 9 short menus exclude their dwell too', () => {
  for (const action of ['chars', 'keywords']) {
    const h = fixture({ open: false });
    h.frame(1100);
    assert.equal(h.c.playtimeMs, 1000);
    assert.equal(h.c.openReferenceShortcut(action), true, `${action}: the choice shortcut opens`);
    assert.deepEqual(h.c.secondaryOpened, [action === 'chars' ? 'char' : 'keyword']);
    assert.equal(h.c.retainedNativePlaytimePaused, true, `${action}: the shortcut pauses the clock`);
    h.frame(61100);
    assert.equal(h.c.playtimeMs, 1000, `${action}: dwell excluded`);
    h.c.closeNativeMenu();
    assert.equal(h.c.retainedNativePlaytimePaused, false, `${action}: return restarts the clock`);
    h.frame(61600);
    assert.equal(h.c.playtimeMs, 1500, `${action}: only play time is counted`);
  }
});

test('Approved ROP1-B233 (S18-V02): a save after the choice stores the corrected play time', () => {
  const h = fixture({ open: false });
  h.frame(1100);
  h.c.commitNativeMenuOpen(1, true, false);
  h.frame(61100);
  h.c.closeNativeMenu();
  h.frame(61600);
  assert.equal(h.c.playtimeMs, 1500);
  // The choice resolved back to room idle before the manual save.
  h.snap.wait = null; h.snap.select = null;
  h.c.saveToSlot('slot1');
  assert.deepEqual(h.c.savedPlaytimes, [1500], 'saveGame receives the corrected play time');
});

test('Approved ROP1-B233 (S18-V02): an inherited pause and ordinary notebook entries still exclude dwell', () => {
  for (const options of [{ inheritedPause: true }, { ref: false }]) {
    const h = fixture(options); h.frame(1000);
    assert.equal(h.c.playtimeMs, 0);
    assert.equal(h.c.retainedNativePlaytimePaused, true);
    h.c.closeNativeMenu();
    assert.equal(h.c.retainedNativePlaytimePaused, true,
      'a pause already in force (and the room notebook resume path) stays paused');
  }
});

// GMenuFrame_Initialize @0x3b208 sets period to 50ms; GMenuFrame_KeyPressed @0x3b144
// / Cancel @0x3b1f4 returns to EventMgr without restoring gameTickMs.
// Under Approved ROP1-B27 (S10-03), closeNativeMenu restores gameTickMs for choiceRef.
test('Approved ROP1-B27 (S10-03): closing choice-reference notebook restores gameTickMs period', () => {
  const h = fixture({ ref: true });
  h.c.frameLoop.nativeTimer = { period: 50 };
  assert.equal(h.c.nativeMenu.snapshot().choiceRef, true);
  h.c.closeNativeMenu();
  assert.equal(h.c.frameLoop.nativeTimer.period, 55);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-choice-surface.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-choice-surface", async () => {
/** Pack 1 choice/select surface: native decode + port fidelity + tap path.
 *
 * VERDICT: pack 1 HAS a native choice/select surface, and
 * `src/render/native-choice.js` + `src/ui/native-choice.js` ARE its faithful
 * port — zero placement disagreements found across ~50 checked immediates.
 * The matrix cell `pack1/select = NOT-BUILT:nothing` is wrong on the
 * NOT-BUILT half: the build exists (renderer + controller + app.js wiring
 * including the canvas-tap branch). The testing half is right: no phone case
 * answers a pack-1 choice by touch (`native-choice-menu` is desktop-only, the
 * two pack-1 phone cases are first-room/softkey). Correct label:
 * BUILT-UNTESTED. Next step is a TEST (a rop2-select-touch analogue), not a
 * build. It hit-tests inclusive pixel RECTs (NOT id-only like pack 4), then
 * two-taps exactly like packs 2/3: non-current row MOVES the cursor, the
 * current row posts key -5 which commits by switch id.
 *
 * NATIVE (libroomofprey1.arm32):
 * - Dispatch: VM table base @0x388c4 (`addls pc,pc,r0,lsl#2 @0x388bc`, max op
 *   59 `cmp #0x3b @0x388b8`); op50 -> slot @0x3898c, op51 -> @0x38990, both
 *   `b -> @0x38a08` (`bl setSelect @0x36c74`). Op 50 = 3 rows, 51 = 2 rows.
 * - setSelect @0x36c74: `cmp #0x32 @0x36c8c` (eq -> 3 rows / content 7;
 *   ne -> 2 rows / content 5); B = W>239 ? 176 : (W-2)&255 (`cmp #0xef`,
 *   `suble #2`, `movgt #0xb0`, `andle #0xff`); x = (W-B)>>1 (rsb+asr);
 *   y = (H-57-10n-7(n-1)-11L-4(L-3))>>1 (`sub #0x39`, `mul #0xa`, `mul #7`,
 *   `mul #0xb`, `sub #3`, `lsl#2`, `asr`); phase byte +0x1e := 9; cursor
 *   inits 0 via setMenu @0x5152c; B/boxX/boxY stored (+0x1d/+8/+0xc).
 * - drawSelect @0x35b30: phase 0 exits paintless; emphasized =
 *   phase>8 OR (odd AND >4), i.e. 9+/7/5 (`cmp #8/movgt`, `ands #1`,
 *   `cmp #4/movle/movgt`); selected = emphasized && cursor==row; pitch
 *   rowH+7; phase 9 paints without ticking, 8..1 draw-then-decrement
 *   (`cmp phase<<24,#0x8000000` / `suble #1`), 0 closes.
 * - drawSelectBar @0x358d0: alpha 210 if phase>4 else (phase-5)*50+210
 *   (`cmp #4/movgt #0xd2`; `sub #5`, `mov #0x32`, mul, `add #0xd2`); rowH =
 *   15L+5 via the 11+4 split (`mov #0xb` + lsl#2/mla + `add #5`); fill
 *   (x+2,y,B-4,h); outer verticals x / x+B-1 over y+2..y+h-4 in the APK
 *   (Approved ROP1-B152 draws them to y+h-3); inner x+1 /
 *   x+B-2 over y+1..y+h-2; selected bar 150 (`movne #0x96`), unselected 0;
 *   text white 255 / grey 57 at (x+7,y+5), width B-14 (`sub #0xe`); wrap
 *   ASCII 7/6 + Korean 11/10 with `;` newline and leading-space skip
 *   (@0x4732c via @0x47410); cursor drawCursor @0x4ae1c child 1, anchor 9
 *   (`mov lr,#9`), group p/RMGM (ASCIIZ @0x6e8a8).
 * - checkTouchSelect @0x35670: per-row inclusive RECT test @0x4db3c
 *   (near edges blt-miss, far edges bgt/movge = inclusive), row rect
 *   (boxX,rowY,B,rowH), pitch rowH+7; two-tap `strbne` (move) vs `mvn #4`
 *   (key -5, confirm-by-id).
 * - KeyPressed @0x378fc: input ignored once phase<=8 (`cmp #8/ble`);
 *   OK only in phase 9 (`cmp #9/bne`), confirm writes phase 8 + quest
 *   `bl @0x3b830` + resume tail; up -1/'2', down -2/'8', OK -5/'5',
 *   cancel -16, char '7', keyword '9' (key_UpDown @0x515f0, isOkKey @0x51628);
 *   selection wraps by modulo @0x6a3e8.
 *
 * Classification: IMMEDIATE = every placement number above; CONSTANT-RAM =
 * W/H display words (+0x44/+0x48), stored B/boxX/boxY/cursor/phase/line
 * counts; DEVICE-DERIVED = touch point (digitizer, per-event).
 *
 * PORT: every checked value matches (see fidelity tests). The one deliberate
 * delta is a guard, not a defect: createNativeChoice throws on opcodes other
 * than 50/51 while the native treats any op != 50 as 2-row — but the VM table
 * only ever sends 50/51 (adjacent slots pinned above), so no divergence.
 *
 * Refused (would be guessing): absolute pixel origins, bar w/h as rects
 * beyond rowH/B, touch-point cells, the +0x44/+0x48 ultimate writer, evt +0x1c
 * := 3 (no reader in the select path), notebook popup targets of
 * cancel/char/keyword, the sub-zero alpha clamp arm. The fixture pins no
 * pixel it did not read.
 *
 * Owns: this file + tests/fixtures/rop1-choice-surface/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey1.arm32, src/, tests/headless/.
 * No image is ever opened: instruction words, addresses, counts only.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-choice-surface', 'choicesurface.json'), 'utf8'));

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `p1 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}

/* ---------------- dispatch: ops 50/51 -> setSelect ---------------- */
test('rop1 choice: VM table routes op50/op51 to setSelect @0x36c74', () => {
  assert.equal(w('0x388b8'), 0xe350003b, 'cmp r0,#0x3b @0x388b8 (max op 59)');
  assert.equal(w('0x3898c'), 0xea00001d, 'b -> @0x38a08 @0x3898c (op50 slot)');
  assert.equal(w('0x38990'), 0xea00001c, 'b -> @0x38a08 @0x38990 (op51 slot)');
  // Slot index check: table base @0x388c4, 4 bytes per opcode.
  assert.equal((0x3898c - 0x388c4) / 4, 50, 'op50 slot index');
  assert.equal((0x38990 - 0x388c4) / 4, 51, 'op51 slot index');
  assert.equal(branchTarget(0x3898c), 0x38a08, 'op50 -> setSelect prologue');
  assert.equal(branchTarget(0x38990), 0x38a08, 'op51 -> setSelect prologue');
  assert.equal(branchTarget(0x38a08), 0x36c74, 'bl @0x38a08 -> EventMgr_setSelect @0x36c74');
});

/* ---------------- setSelect geometry immediates ---------------- */
test('rop1 choice: setSelect rows + B + x/y immediates (words)', () => {
  checkWords(FIX.geometry.entries.filter((e) =>
    ['0x36c8c', '0x36ca0', '0x36ca4', '0x36ca8', '0x36cac'].includes(e.addr)), 'rows');
  assert.equal(w('0x36c8c'), 0xe3500032, 'cmp r0,#0x32 @0x36c8c (op == 50)');
  assert.equal(w('0x36ca4'), 0x03a02007, 'moveq r2,#7 @0x36ca4 (3-row content)');
  assert.equal(w('0x36cac'), 0x03a0a003, 'moveq sl,#3 @0x36cac (3 rows)');
});

test('rop1 choice: menu width B = W>239 ? 176 : (W-2)&255 (words)', () => {
  assert.equal(w('0x36ce4'), 0xe35300ef, 'cmp r3,#0xef @0x36ce4 (W vs 239)');
  assert.equal(w('0x36ce8'), 0xd2433002, 'suble r3,r3,#2 @0x36ce8 (narrow W-2)');
  assert.equal(w('0x36cec'), 0xc3a060b0, 'movgt r6,#0xb0 @0x36cec (wide 176)');
  assert.equal(w('0x36cf0'), 0xd20330ff, 'andle r3,r3,#0xff @0x36cf0 (&255)');
  assert.equal(w('0x36cd8'), 0xe5933044, 'ldr r3,[r3,#0x44] @0x36cd8 (display W)');
});

test('rop1 choice: y-formula + phase/x stores (words)', () => {
  for (const a of ['0x36d40', '0x36d4c', '0x36d54', '0x36d5c', '0x36d64', '0x36d78', '0x36d7c',
    '0x36d80', '0x36d84', '0x36d90', '0x36d9c', '0x36da0', '0x36cfc']) {
    const e = FIX.geometry.entries.find((x) => x.addr === a);
    assert.ok(e, `fixture covers ${a}`);
    assert.equal(w(a), parseInt(e.word, 16), `p1 ${a} ${e.asm}`);
  }
  assert.equal(w('0x36d64'), 0xe2422039, 'sub r2,r2,#0x39 @0x36d64 (H-57)');
  assert.equal(w('0x36d84'), 0xe3a03009, 'mov r3,#9 @0x36d84 (phase starts 9)');
  assert.equal(w('0x36d90'), 0xe5c8301e, 'strb r3,[r8,#0x1e] @0x36d90 (phase byte)');
});

/* ---------------- painter: alpha, rowH, bars, colors, text ---------------- */
test('rop1 choice: bar alpha (phase>4 -> 210 else (phase-5)*50+210)', () => {
  assert.equal(w('0x35900'), 0xe3570004, 'cmp r7,#4 @0x35900');
  assert.equal(w('0x35904'), 0xc3a030d2, 'movgt r3,#0xd2 @0x35904 (210)');
  assert.equal(w('0x35914'), 0xe2477005, 'sub r7,r7,#5 @0x35914');
  assert.equal(w('0x35918'), 0xe3a03032, 'mov r3,#0x32 @0x35918 (50)');
  assert.equal(w('0x35920'), 0xe29770d2, 'adds r7,r7,#0xd2 @0x35920 (+210)');
});

test('rop1 choice: bar vectors + colors + text origin (words)', () => {
  for (const a of ['0x35940', '0x3596c', '0x3597c', '0x35984', '0x35990', '0x359a4',
    '0x359ac', '0x359b0', '0x35a0c', '0x35a2c', '0x35a30', '0x35a34', '0x35a68',
    '0x35a94', '0x35ab0', '0x35ab4', '0x35ae4', '0x35bc8']) {
    const e = FIX.geometry.entries.find((x) => x.addr === a);
    assert.ok(e, `fixture covers ${a}`);
    assert.equal(w(a), parseInt(e.word, 16), `p1 ${a} ${e.asm}`);
  }
  assert.equal(w('0x359a4'), 0x13a04096, 'movne r4,#0x96 @0x359a4 (selected 150)');
  assert.equal(w('0x35a94'), 0xe3a000ff, 'mov r0,#0xff @0x35a94 (text 255)');
  assert.equal(w('0x35ae4'), 0xe3a00039, 'mov r0,#0x39 @0x35ae4 (text 57)');
  assert.equal(w('0x35940'), 0xe24ae00e, 'sub lr,sl,#0xe @0x35940 (width B-14)');
});

/* ---------------- emphasis + phase clock ---------------- */
test('rop1 choice: emphasis (phase>8 or 7/5) + phase-0 exit (words)', () => {
  checkWords(FIX.emphasis.sites, 'emphasis');
  assert.equal(w('0x35b60'), 0xc3a07001, 'movgt r7,#1 @0x35b60 (phase>8)');
  assert.equal(w('0x35c00'), 0xe2137001, 'ands r7,r3,#1 @0x35c00 (odd/even)');
  assert.equal(w('0x35c10'), 0xc3a07001, 'movgt r7,#1 @0x35c10 (odd 7/5)');
});

test('rop1 choice: phase clock (9 stays, 8..1 decrement, 0 closes)', () => {
  checkWords(FIX.phase.sites, 'phase');
  assert.equal(w('0x35be8'), 0xe3520302, 'cmp r2,#0x8000000 @0x35be8 (phase 9 stays)');
  assert.equal(w('0x35bf0'), 0xd2433001, 'suble r3,r3,#1 @0x35bf0 (8..1 tick)');
});

/* ---------------- RECT hit-test + two-tap ---------------- */
test('rop1 choice: inclusive rect core @0x4db3c (far edges bgt/movge)', () => {
  assert.equal(w('0x4db3c'), 0xe1500002, 'cmp r0,r2 @0x4db3c (near-x)');
  assert.equal(w('0x4db54'), 0xca000005, 'bgt @0x4db54 (far-x INCLUSIVE)');
  assert.equal(w('0x4db68'), 0xa3a00001, 'movge r0,#1 @0x4db68 (far-y INCLUSIVE)');
  assert.equal(branchTarget(0x3572c), 0x4db3c, 'bl @0x3572c -> rect test @0x4db3c');
  assert.equal(branchTarget(0x356f0), 0x35640, 'bl @0x356f0 -> linecount @0x35640');
});

test('rop1 choice: row loop + two-tap (move vs key -5)', () => {
  assert.equal(w('0x35708'), 0xe3a0100b, 'mov r1,#0xb @0x35708 (rowH 11L+5 split)');
  assert.equal(w('0x35718'), 0xe2866005, 'add r6,r6,#5 @0x35718 (rowH pad)');
  assert.equal(w('0x356d4'), 0xe2866007, 'add r6,r6,#7 @0x356d4 (pitch +7)');
  assert.equal(w('0x35740'), 0xe1d320d3, 'ldrsb r2,[r3,#3] @0x35740 (cursor)');
  assert.equal(w('0x35748'), 0x15c3a003, 'strbne sl,[r3,#3] @0x35748 (move)');
  assert.equal(w('0x3575c'), 0xe3e00004, 'mvn r0,#4 @0x3575c (key -5 confirm)');
});

/* ---------------- keys + commit + cursor + wrap ---------------- */
test('rop1 choice: key codes (up/down/ok/cancel/char/keyword)', () => {
  assert.equal(w('0x515f0'), 0xe3710001, 'cmn r1,#1 @0x515f0 (up key -1)');
  assert.equal(w('0x515fc'), 0xe3510032, "cmp r1,#0x32 @0x515fc (up ASCII '2')");
  assert.equal(w('0x51604'), 0xe3510038, "cmp r1,#0x38 @0x51604 (down ASCII '8')");
  assert.equal(w('0x5161c'), 0xe3710002, 'cmn r1,#2 @0x5161c (down key -2)');
  assert.equal(w('0x51628'), 0xe3700005, 'cmn r0,#5 @0x51628 (OK key -5)');
  assert.equal(w('0x5162c'), 0x13500035, "cmpne r0,#0x35 @0x5162c (OK ASCII '5')");
  assert.equal(w('0x37a04'), 0xe3760010, 'cmn r6,#0x10 @0x37a04 (cancel -16)');
  assert.equal(w('0x37a0c'), 0xe3560037, "cmp r6,#0x37 @0x37a0c (char '7')");
  assert.equal(w('0x37a10'), 0x13560039, "cmpne r6,#0x39 @0x37a10 (keyword '9')");
  assert.equal(w('0x51564'), 0xe3a03000, 'mov r3,#0 @0x51564 (cursor inits 0)');
  assert.equal(w('0x51568'), 0xe5c03003, 'strb r3,[r0,#3] @0x51568');
});

test('rop1 choice: commit gate (phase<=8 ignored, phase-9 OK -> phase 8)', () => {
  checkWords(FIX.commit.sites, 'commit');
  assert.equal(branchTarget(0x37988), 0x3b830, 'bl @0x37988 -> quest write @0x3b830');
});

test('rop1 choice: cursor child 1, anchor 9, p/RMGM group', () => {
  assert.equal(w('0x35aac'), 0xe3a04001, 'mov r4,#1 @0x35aac (cursor child 1)');
  assert.equal(w('0x4ae44'), 0xe3a0e009, 'mov lr,#9 @0x4ae44 (anchor 9)');
  assert.ok(BIN.includes(Buffer.from('p/RMGM', 'ascii')), 'p/RMGM group string present');
  assert.equal(branchTarget(0x35adc), 0x4ae1c, 'bl @0x35adc -> drawCursor @0x4ae1c');
});

test('rop1 choice: wrap rule (7/6, 11/10, ";", space)', () => {
  checkWords(FIX.wrap.sites, 'wrap');
  assert.equal(w('0x473a8'), 0xe353003b, "cmp #0x3b @0x473a8 (';' newline)");
  assert.equal(w('0x47404'), 0xe2844007, 'add #7 @0x47404 (ASCII advance)');
  assert.equal(w('0x473e0'), 0xd284400b, 'addle #0xb @0x473e0 (Korean advance)');
});

test('rop1 choice: painter BL-target closure (fill/line/text/cursor only)', () => {
  assert.equal(branchTarget(0x359d8), 0x32b0c, 'bl @0x359d8 -> fill @0x32b0c');
  assert.equal(branchTarget(0x359fc), 0x32920, 'bl @0x359fc -> line @0x32920');
  assert.equal(branchTarget(0x35acc), 0x48fc4, 'bl @0x35acc -> text @0x48fc4');
  assert.equal(branchTarget(0x35aa0), 0x4782c, 'bl @0x35aa0 -> color @0x4782c');
  assert.equal(branchTarget(0x35968), 0x47410, 'bl @0x35968 -> wrap @0x47410');
});

/* ================= PORT FIDELITY: no disagreements ================= */
test('rop1 choice port: menu-width + defaults match the native branch', () => {
  assert.equal(CHOICE_OPCODE_THREE, 50, 'opcode 50 = 3 rows');
  assert.equal(CHOICE_OPCODE_TWO, 51, 'opcode 51 = 2 rows');
  assert.equal(CHOICE_WIDE_B, 176, 'wide B 176 (movgt #0xb0)');
  assert.equal(CHOICE_DEFAULT_W, 240, 'default W 240');
  assert.equal(CHOICE_DEFAULT_H, 400, 'default H 400');
  assert.equal(choiceMenuWidth(240), 176, 'W>239 -> 176');
  assert.equal(choiceMenuWidth(400), 176, 'wide stays 176');
  assert.equal(choiceMenuWidth(239), (239 - 2) & 255, 'W=239 boundary takes (W-2)&255');
  assert.equal(choiceMenuWidth(100), 98, 'narrow (W-2)&255');
});

test('rop1 choice port: layout origin + row boxes match the native formula', () => {
  // Hand-derived from the native formula with trivially wrappable labels
  // (single ASCII chars at text width 162 -> L = n, no wrap, no ';').
  // n=2: y = floor((400-57-20-7-22-4*(2-3))/2) = floor(298/2) = 149.
  const two = computeChoiceLayout(240, 400, ['A', 'B']);
  assert.equal(two.B, 176, 'B');
  assert.equal(two.x, 32, 'x = (240-176)>>1');
  assert.equal(two.y, 149, 'y native formula, 2 rows');
  assert.equal(two.rows[0].h, 20, 'rowH = 15*1+5');
  assert.equal(two.rows[0].x, 32, 'row x = boxX');
  assert.equal(two.rows[0].w, 176, 'row w = B');
  assert.equal(two.rows[1].y, 149 + 20 + 7, 'pitch rowH+7');
  // n=3: y = floor((400-57-30-14-33-0)/2) = floor(266/2) = 133.
  const three = computeChoiceLayout(240, 400, ['A', 'B', 'C']);
  assert.equal(three.y, 133, 'y native formula, 3 rows');
  assert.equal(three.rows[2].y, 133 + 2 * (20 + 7), 'third row stacks by pitch');
  assert.equal(CHOICE_ROW_GAP, 7, 'gap 7 (add #7)');
  assert.equal(CHOICE_ROW_PAD, 5, 'pad 5 (add #5)');
  assert.equal(CHOICE_LINE_STEP, 15, 'line step 15 (11+4 split)');
  assert.equal(CHOICE_TEXT_WIDTH_SUB, 14, 'text width B-14 (sub #0xe)');
  assert.equal(CHOICE_TEXT_DX, 7, 'text x+7');
  assert.equal(CHOICE_TEXT_DY, 5, 'text y+5');
});

test('rop1 choice port: wrap rule matches @0x4732c (7/6, 11/10, ";", space)', () => {
  assert.equal(hfChoiceLineCount('A;B', 162), 2, "';' forces a newline");
  // Pin moved 2026-09-20: move-back-means native HF_GetByteLenPrintable
  // (0x47434) consumes 0 bytes for an empty label -> 0 lines.
  assert.equal(hfChoiceLineCount('', 162), 0, 'empty counts zero');
  // HF_IsEscape bytes advance the pen zero width and are never drawn.
  assert.equal(hfChoiceLineCount('a&b', 162), 1, "'&' is zero-width");
  assert.equal(hfChoiceLineCount('a&b', 14), 1, "'&' never triggers a wrap");
  assert.deepEqual(wrapChoiceLabel('a&b', 162), ['ab'], 'escape byte not drawn');
  assert.deepEqual(wrapChoiceLabel('A; B', 162), ['A', 'B'], "';' splits, space skipped");
  // 162/7 = 23 ASCII cells per line: 24 ASCII chars must wrap to 2 lines.
  assert.equal(hfChoiceLineCount('A'.repeat(24), 162), 2, 'ASCII extent-6 wrap');
  assert.equal(hfChoiceLineCount('A'.repeat(23), 162), 1, 'ASCII fits');
});

test('rop1 choice port: emphasis + alpha match drawSelect/drawSelectBar', () => {
  assert.equal(emphasizedForPhase(9), true, 'phase 9 emphasizes');
  assert.equal(emphasizedForPhase(7), true, 'phase 7 emphasizes');
  assert.equal(emphasizedForPhase(5), true, 'phase 5 emphasizes');
  for (const p of [8, 6, 4, 3, 2, 1]) {
    assert.equal(emphasizedForPhase(p), false, `phase ${p} draws all rows unselected`);
  }
  assert.equal(alphaForPhase(9), 210, 'phase>4 -> 210');
  assert.equal(alphaForPhase(5), 210, 'phase 5 -> 210');
  assert.deepEqual([alphaForPhase(4), alphaForPhase(3), alphaForPhase(2), alphaForPhase(1)],
    [160, 110, 60, 10], '(phase-5)*50+210');
  assert.equal(CHOICE_PHASE_ACTIVE, 9, 'active phase 9');
  assert.equal(CHOICE_PHASE_CONFIRMED, 8, 'confirmed phase 8');
});

test('rop1 choice port: bar plan vectors match the native painter', () => {
  const owner = createNativeChoice({ id: 't', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  const plan = buildNativeChoicePlan(owner.snapshot());
  assert.equal(plan.rows.length, 2, 'two rows');
  for (const row of plan.rows) {
    assert.equal(row.fill.x, row.x + 2, 'fill x+2');
    assert.equal(row.fill.w, row.w - 4, 'fill w B-4');
    assert.equal(row.outerLeft.x0, row.x, 'outer left at x');
    assert.equal(row.outerRight.x0, row.x + row.w - 1, 'outer right at x+B-1');
    assert.equal(row.innerLeft.x0, row.x + 1, 'inner left at x+1');
    assert.equal(row.innerRight.x0, row.x + row.w - 2, 'inner right at x+B-2');
    assert.equal(row.text.x, row.x + 7, 'text x+7');
    assert.equal(row.text.y, row.y + 5, 'text y+5');
    assert.equal(row.text.width, row.w - 14, 'text width B-14');
  }
  assert.equal(CHOICE_COLOR_SELECTED, 150, 'selected bar 150');
  assert.equal(CHOICE_COLOR_UNSELECTED, 0, 'unselected bar 0');
  assert.equal(CHOICE_TEXT_SELECTED, 255, 'selected text 255');
  assert.equal(CHOICE_TEXT_UNSELECTED, 57, 'unselected text 57');
  assert.equal(CHOICE_CURSOR_CHILD, 1, 'cursor child 1');
  assert.equal(CHOICE_CURSOR_ANCHOR, 9, 'cursor anchor 9');
});

test('rop1 choice port: inclusive edges match the @0x4db3c idiom (bounded under ROP1-B28)', () => {
  const row = { x: 32, y: 149, w: 176, h: 20 };
  assert.equal(pointInRowInclusive(32, 149, row), true, 'near corner hits');
  assert.equal(pointInRowInclusive(32 + 176 - 1, 149 + 20 - 1, row), true, 'far painted corner hits');
  assert.equal(pointInRowInclusive(32 + 176, 149 + 20, row), false, 'far unpainted corner misses under ROP1-B28');
  assert.equal(pointInRowInclusive(31, 149, row), false, 'px < x misses');
  assert.equal(pointInRowInclusive(32 + 177, 149, row), false, 'px > x+w misses');
  assert.equal(pointInRowInclusive(32, 148, row), false, 'py < y misses');
  assert.equal(pointInRowInclusive(32, 149 + 21, row), false, 'py > y+h misses');
});

test('rop1 choice port: controller phases, keys, select-then-confirm', () => {
  const c = createNativeChoice({ id: 'k', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  assert.equal(c.snapshot().phase, 9, 'phase starts 9');
  assert.equal(c.snapshot().selection, 0, 'selection starts 0');
  assert.equal(c.handleKey(-1).effect, 'select', 'key -1 up');
  assert.equal(c.handleKey(50).effect, 'select', "ASCII '2' up");
  assert.equal(c.handleKey(-2).effect, 'select', 'key -2 down');
  assert.equal(c.handleKey(56).effect, 'select', "ASCII '8' down");
  assert.equal(c.handleKey(-16).effect, 'notebook', 'key -16 cancel intent');
  assert.equal(c.handleKey(55).effect, 'notebook', "key '7' char intent");
  assert.equal(c.handleKey(57).effect, 'notebook', "key '9' keyword intent");
  // Select-then-confirm by touch: miss, move, confirm.
  const t = createNativeChoice({ id: 't2', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  const snap = t.snapshot();
  const miss = t.handleTap(snap.x - 10, snap.y - 10);
  assert.equal(miss.effect, 'none', 'margin tap does nothing');
  const other = snap.rows[1];
  const move = t.handleTap(other.x + 1, other.y + 1);
  assert.equal(move.effect, 'select', 'first tap on other row moves');
  assert.equal(move.index, 1, 'cursor follows the tap');
  const confirm = t.handleTap(other.x + 1, other.y + 1);
  assert.equal(confirm.effect, 'confirm', 'second tap on current row confirms');
  assert.equal(confirm.phase, 8, 'confirm moves phase to 8');
  assert.equal(t.handleKey(-5).effect, 'ignored', 'input ignored once phase <= 8');
  // Phase clock: 9 paints without ticking, 8..1 tick, 0 closes.
  const p = createNativeChoice({ id: 'p', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  assert.equal(p.onPaintSuccess().effect, 'painted', 'phase 9 painted');
  assert.equal(p.snapshot().phase, 9, 'phase 9 stays');
  p.handleKey(53);
  assert.equal(p.snapshot().phase, 8, 'OK (ASCII 5) confirms to 8');
  for (let want = 8; want >= 1; want -= 1) {
    const r = p.onPaintSuccess();
    assert.equal(r.drawn, want, `draws phase ${want}`);
  }
  assert.equal(p.snapshot().phase, 0, 'reaches 0');
  assert.equal(p.onPaintSuccess().effect, 'close', 'phase 0 closes exactly once');
});

/* ---------------- tap path: built + wired, untested on phone ---------------- */
test('rop1 choice: tap branch is wired into the host (not key-only)', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('choiceOwner.controller.handleTap'),
    'app.js routes canvas taps to the choice controller');
  const uiSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'native-choice.js'), 'utf8');
  assert.ok(uiSrc.includes('handleTap'), 'controller owns a tap branch');
  assert.ok(appSrc.includes('mountNativeChoiceLayer'),
    'app.js mounts the choice layer');
});

test('rop1 choice: no phone case answers it by touch (testing gap, not build gap)', () => {
  const menuSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'native-choice-menu.mjs'), 'utf8');
  assert.ok(!menuSrc.includes('contextOptions'), 'native-choice-menu is desktop-only');
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const phoneSelect = [...casesSrc.matchAll(/id:\s*'([^']*select[^']*)'/gi)].map((m) => m[1]);
  assert.ok(!phoneSelect.some((id) => /^mobile-.*select/i.test(id) || /^rop1/i.test(id)),
    `no pack-1 phone select case (select ids here: ${JSON.stringify(phoneSelect)})`);
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('rop1 choice: fixture pins no pixel it did not read', () => {
  assert.ok(FIX.refused.length >= 5, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
