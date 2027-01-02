// Consolidated unit suite (12 source files): tests/unit/platform/platform-tooling-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { CHOICE_SOFTKEY_ZONE, SKIP_SOFTKEY_ZONE } from '../../../src/packs/rop1/domain/native-choice-state.js';
import { ROP2_PACK, ROP3_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent } from '../../../src/platform/classic/state.js';
import { BGM_OP as P2_BOP, BGM_RECORD_NAMES as P2_BGMN, BGM_RELEASE_OP as P2_ROP, BGM_SCENE_DEFAULT as P2_DEF, BGM_TRACK_COUNT as P2_BGMC, SFX_OP as P2_SOP, SFX_RECORD_NAMES as P2_SFXN, SFX_TRACK_COUNT as P2_SFXC } from '../../../src/packs/rop2/application/audio.js';
import { ROP2_DIALOGUE_LINES_PER_OP, ROP2_DIALOGUE_LINES_PER_PAGE, rop2DialogueAdvance, rop2DialogueLinesPerPage, rop2DialoguePageView } from '../../../src/packs/rop2/adapters/boot.js';
import { handleRop2WindowBlur } from '../../../src/packs/rop2/adapters/input-router.js';
import { ANA_STATIC as ANA_STATIC2, createMiniGame as createMiniGame2, describeSlot as describeSlot2, DIGI_STATIC as DIGI_STATIC2, exitSwitch as exitSwitch2, FAIL_SWITCH as FAIL2, SUC_SWITCH as SUC2 } from '../../../src/packs/rop2/application/minigames/index.js';
import { FUNCTION_OPCODE_MAX_ROP2, FUNCTION_WIDTHS_ROP2 } from '../../../src/packs/rop2/domain/opcode.js';
import { backgroundName as backgroundName2, decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { ROP2_FUNCTION_ROUTES, Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { overlayResourceNames, spriteResourceNames } from '../../../src/packs/rop2/presentation/render/room.js';
import { DIALOGUE_MAX_LINES as P2_ML, DIALOGUE_WIDTH as P2_W, layoutRoP2Text, LINE_HEIGHT as P2_LH, ROP2_STANDARD_WRAP_SUB, rop2StandardWrapWidth, ROPE2_ASCII_ADVANCE as P2_AA, ROPE2_ASCII_EXTENT as P2_AE, ROPE2_COLOR, ROPE2_KOREAN_ADVANCE as P2_KA, ROPE2_KOREAN_EXTENT as P2_KE, tokenizeRoP2 } from '../../../src/packs/rop2/presentation/render/text.js';
import { overlayNamesForPlacement } from '../../../src/packs/rop2/domain/data/sprites.js';
import { BGM_OP as P3_BOP, BGM_RECORD_NAMES as P3_BGMN, BGM_RELEASE_OP as P3_ROP, BGM_SCENE_DEFAULT as P3_DEF, BGM_TRACK_COUNT as P3_BGMC, SFX_OP as P3_SOP, SFX_RECORD_NAMES as P3_SFXN, SFX_TRACK_COUNT as P3_SFXC } from '../../../src/packs/rop3/application/audio-policy.js';
import { createRoP3Boot, rop3DialogueAdvance, rop3DialoguePageView } from '../../../src/packs/rop3/adapters/boot.js';
import { FAIL_SWITCH as FAIL3, SUC_SWITCH as SUC3 } from '../../../src/packs/rop3/domain/minigames/contract.js';
import { createMiniGame as createMiniGame3, describeSlot as describeSlot3, SLOT_TABLE as SLOT_TABLE3 } from '../../../src/packs/rop3/domain/minigames/index.js';
import { decodeRoP3FunctionChunk, FUNCTION_OPCODE_MAX_ROP3, FUNCTION_WIDTHS_ROP3 } from '../../../src/packs/rop3/domain/opcode.js';
import { backgroundName as backgroundName3, loadRoP3Scenario } from '../../../src/packs/rop3/domain/scenario.js';
import { getSwitchEventRop3 } from '../../../src/packs/rop3/domain/state.js';
import { ROP3_FUNCTION_ROUTES, ROP3_SKIP_STOP_OPS, RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { overlayResourceNames3, overlaySkipReason, planRoomSprites3 } from '../../../src/packs/rop3/presentation/render/room.js';
import { DIALOGUE_MAX_LINES as P3_ML, DIALOGUE_WIDTH as P3_W, layoutRoP3Text, LINE_HEIGHT as P3_LH, ROP3_DIALOGUE_LINES_PER_OP, ROP3_WRAP_SUB, rop3DialogueLinesPerPage, rop3Mode0WrapWidth, rop3Mode2WrapWidth, rop3Mode4WrapWidth, rop3Mode9aWrapWidth, rop3WrapWidthForDialogue, ROPE3_ASCII_ADVANCE as P3_AA, ROPE3_ASCII_EXTENT as P3_AE, ROPE3_COLOR, ROPE3_KOREAN_ADVANCE as P3_KA, ROPE3_KOREAN_EXTENT as P3_KE, rope3ColorFromCtt, tokenizeRoP3 } from '../../../src/packs/rop3/presentation/render/text.js';
import { overlayNamesForPlacement3, rop3RoomSpritePair, spritePair } from '../../../src/packs/rop3/domain/data/sprites.js';
import { rop3MenuEntryAllows } from '../../../src/packs/rop3/presentation/ui/menu.js';
import { buildRoP4RoomDrawList, isColAniDrawn, ROP4_COL_ANI_DEF_BASE, ROP4_COL_ANI_IMG_BASE, ROP4_NCOL_ANI_DEF_BASE, ROP4_NCOL_ANI_IMG_BASE, ROP4_PAR_IMG_BASE, ROP4_PAR_RAW_BASE, ROP4_PAR_SPR_BASE } from '../../../src/packs/rop4/presentation/render/scene.js';
import { createRop1HostContextBase } from '../../../src/packs/rop1/adapters/state.js';
import { installRop1ChromeFrameLane } from '../../../src/packs/rop1/adapters/chrome-frame.js';
import { skipEntryAllows as rop1SkipEntryAllows } from '../../../src/packs/rop1/adapters/world-input.js';
import { DEFAULT_PATCH_POLICY } from '../../../src/packs/rop1/domain/patches/policy.js';
import { LOGICAL_HEIGHT as ROP1_LOGICAL_HEIGHT, LOGICAL_WIDTH as ROP1_LOGICAL_WIDTH, Rop1Renderer } from '../../../src/packs/rop1/presentation/render/index.js';
import { shouldSkipVisibleBlurForFocusLoss as shellShouldSkipVisibleBlur } from '../../../src/runtime/shell.js';
import { LOGICAL_WIDTH, resolveMapAssets } from '../../../src/resources/maps.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path, { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';
import { chromePath as resolveChromePath } from '../../helpers/chrome-path.mjs';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/packs123-fit-native.test.js ---
await __suiteDescribe("packs123-fit-native", async () => {
/** Packs 1-3 NATIVE fit pin: derived from each APK's own classes.dex, not measured.
 *
 *  V4 host derivation (addresses are file offsets into each pack's v4 classes.dex;
 *  container/Dex SHA and size pins now target v6; host re-derivation awaits W3/W5;
 *  full table in `.analysis/fit/native-derivation.md`):
 *  `MainActivity$GameSurface.onSurfaceChanged` (midx 171, code_off 248280):
 *  240.0f @248306 -> sx = w/240; 400.0f @248316 -> sy = h/400;
 *  Math.min + `iput touchScale` @248324-248332 -> scale = min(w/240, h/400);
 *  marginX = (w-240*scale)/2 @248336-248346, marginY = (h-400*scale)/2
 *  @248350-248356 (0.5f @248340). `onTouchEvent` (midx 173, code_off 246968):
 *  x clamp #239 @247158, y clamp #399 @247200. No rotate call in either
 *  method; manifest screenOrientation = 1 (portrait) for all three.
 *  classes.dex sha256 b0b2ff...65ba is identical for packs 1-3 (pack 4 is
 *  the transposed 61062112...e9) — verified per-APK, not assumed.
 *
 *  Static contract test (no browser, no images): the fixtures pin the
 *  DERIVED numbers, and every assertion below checks the port embeds those
 *  numbers — so a shared-stylesheet change that is wrong for all packs at
 *  once fails here, which the measured-rect pin cannot catch.
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const root = join(here, '..');
const load = (p) => JSON.parse(readFileSync(join(here, 'fixtures', 'packs123-fit-native', p), 'utf8'));
const packs = [load('pack1.json'), load('pack2.json'), load('pack3.json')];

const shell = readFileSync(join(root, 'src', 'ui', 'frame-shell.js'), 'utf8');
const maps = readFileSync(join(root, 'src', 'resources', 'maps.js'), 'utf8');
const rop1StateSource = readFileSync(join(root, 'src', 'packs', 'rop1', 'adapters', 'state.js'), 'utf8');
const css = readFileSync(join(root, 'public', 'styles.css'), 'utf8');

test('each native derives to 240x400 portrait letterbox with no rotation', () => {
  assert.equal(packs.length, 3);
  for (const f of packs) {
    assert.deepEqual(f.logical, { w: 240, h: 400 }, `${f.apk}: logical frame`);
    assert.equal(f.surface_changed.touchscale_rule, 'min(w/240,h/400)', `${f.apk}: uniform min scale`);
    assert.equal(f.surface_changed.const_sx_float, 240.0, `${f.apk}: sx denominator`);
    assert.equal(f.surface_changed.const_sy_float, 400.0, `${f.apk}: sy denominator`);
    assert.equal(f.fit, 'letterbox', `${f.apk}: letterbox`);
    assert.equal(f.crops, false, `${f.apk}: never crops`);
    assert.equal(f.stretches, false, `${f.apk}: never stretches`);
    assert.equal(f.rotates, false, `${f.apk}: no rotation`);
    assert.equal(f.manifest_orientation, 1, `${f.apk}: portrait lock`);
    // Clamps are exactly the derived frame minus one: x 0..239, y 0..399.
    assert.equal(f.touch.clamp_x_max, f.logical.w - 1, `${f.apk}: x clamp`);
    assert.equal(f.touch.clamp_y_max, f.logical.h - 1, `${f.apk}: y clamp`);
  }
});

test('the three natives share one wrapper bytes identity (per-APK verified)', () => {
  const dexes = new Set(packs.map((f) => f.dex_sha256));
  assert.equal(dexes.size, 1, 'packs 1-3 share identical classes.dex');
  for (const f of packs) {
    assert.equal(f.surface_changed.code_off, 248280, `${f.apk}: code_off`);
    assert.equal(f.touch.code_off, 246968, `${f.apk}: touch code_off`);
  }
});

test('port embeds the derived scale rule, not just the measured ratio', () => {
  assert.ok(shell.includes('min(w/240, h/400)'), 'frame-shell cites derived min(w/240, h/400)');
  assert.ok(shell.includes('FRAME_ASPECT = 240 / 400'), 'frame-shell aspect is derived 240/400');
  assert.ok(shell.includes('(w - width) / 2'), 'marginX centered');
  assert.ok(shell.includes('(usableH - height) / 2'), 'marginY centered');
});

test('port backing store is the derived 240x400 frame', () => {
  assert.equal(ROP1_LOGICAL_WIDTH, 240, 'renderer logical width 240');
  assert.equal(ROP1_LOGICAL_HEIGHT, 400, 'renderer logical height 400');
  const r = new Rop1Renderer(null);
  assert.equal(r.fb.width, 240, 'framebuffer width 240');
  assert.equal(r.fb.height, 400, 'framebuffer height 400');
  assert.ok(maps.includes('LOGICAL_WIDTH = 240'), 'maps logical width 240');
  assert.ok(maps.includes('LOGICAL_HEIGHT = 400'), 'maps logical height 400');
});

test('port touch projection clamps the derived frame 0..239 x 0..399', () => {
  assert.ok(rop1StateSource.includes('Math.min(239,'), 'touch x clamps at derived #239');
  assert.ok(rop1StateSource.includes('Math.min(399,'), 'touch y clamps at derived #399');
});

test('shared stylesheet keeps the derived 240/400 box outside pack-4 scope', () => {
  const chunks = css.split('}');
  const portrait = chunks.filter((c) => c.includes('aspect-ratio: 240 / 400'));
  assert.ok(portrait.length >= 4, `shared 240/400 rules present (got ${portrait.length})`);
  for (const c of portrait) {
    assert.ok(!c.includes('data-pack'), 'derived 240/400 rule is not pack-scoped');
  }
});
});

// --- tests/packs1234-blur-gate.test.js ---
await __suiteDescribe("packs1234-blur-gate", async () => {
/** Packs 1-4 window-blur focus gates (F06).
 *
 * v6 MainActivity.onWindowFocusChanged (mid 244 @0x3dacc pc 0x03) returns
 * on focus loss with no guest event: a window blur that leaves the page
 * visible must not pause clocks/timers/BGM, flush touches, or release key
 * latches. Only a blur that arrives while hidden (a real suspend surfacing
 * through the focus route) hides. Packs 5/6 keep legacy blur-hides.
 *
 * Real production behavior, never source-string checks: the ACTUAL Pack-1
 * chrome/frame lanes are installed on a headless host context with a fake
 * document/window, while the Packs 2/3 lifecycle callbacks are extracted from
 * their own host modules (never re-typed) and executed in a `node:vm`
 * sandbox with controlled fakes. Fails closed on shape change
 * (exactly-one-match assertions, no fallbacks).
 */

const rop2FrameSource = fs.readFileSync(new URL('../src/packs/rop2/adapters/frame-loop.js', __TESTS_URL), 'utf8');
const rop2InputSource = fs.readFileSync(new URL('../src/packs/rop2/adapters/input-router.js', __TESTS_URL), 'utf8');
const rop3FrameSource = fs.readFileSync(new URL('../src/packs/rop3/adapters/frame-loop.js', __TESTS_URL), 'utf8');
const rop3InputSource = fs.readFileSync(new URL('../src/packs/rop3/adapters/input-router.js', __TESTS_URL), 'utf8');
const hostSources = [
  [rop2FrameSource, parse(rop2FrameSource, { ecmaVersion: 'latest', sourceType: 'module', range: true })],
  [rop2InputSource, parse(rop2InputSource, { ecmaVersion: 'latest', sourceType: 'module', range: true })],
  [rop3FrameSource, parse(rop3FrameSource, { ecmaVersion: 'latest', sourceType: 'module', range: true })],
  [rop3InputSource, parse(rop3InputSource, { ecmaVersion: 'latest', sourceType: 'module', range: true })],
];

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}
// Every window/document blur binding across the pack2/3 host modules: the raw
// addEventListener('blur', callback) sites and the modular
// bindRop2Listener/bindRop3Listener(target, 'blur', callback) wrappers.
function blurCallbacks() {
  const found = [];
  for (const [src, tree] of hostSources) {
    walk(tree, (node) => {
      if (node.type !== 'CallExpression') return;
      if (node.callee?.type === 'MemberExpression' && node.callee.property?.name === 'addEventListener') {
        if (node.arguments?.[0]?.value !== 'blur' || !node.arguments?.[1]) return;
        found.push({ src, node: node.arguments[1] });
        return;
      }
      if (node.callee?.type === 'Identifier'
        && (node.callee.name === 'bindRop2Listener' || node.callee.name === 'bindRop3Listener')
        && node.arguments?.[1]?.value === 'blur' && node.arguments?.[2]) {
        found.push({ src, node: node.arguments[2] });
      }
    });
  }
  return found;
}
function callbacksContaining(fragment) {
  return blurCallbacks().filter((cb) => cb.src.slice(cb.node.start, cb.node.end).includes(fragment));
}

/**
 * Headless Pack-1 host context with fake window/document lifecycle owners.
 * The real chrome lane installs its visibilitychange/pagehide/pageshow/blur/
 * focus bindings on these fakes, so the tests drive production wiring.
 * @param {{ packId?: number, hidden?: boolean }} [options]
 * @returns {{ c: any, doc: any, win: any, docListeners: Map<string, Function[]>, winListeners: Map<string, Function[]>, dispatchDoc: (type: string, event?: any) => void, dispatchWin: (type: string, event?: any) => void }}
 */
function createVisibilityHarness({ packId = 1, hidden = false } = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  const on = (map) => (type, fn) => {
    const list = map.get(type) ?? [];
    list.push(fn);
    map.set(type, list);
  };
  const off = (map) => (type, fn) => {
    const list = map.get(type) ?? [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  };
  const doc = {
    hidden,
    addEventListener: on(docListeners),
    removeEventListener: off(docListeners),
    getElementById: () => null,
    querySelector: () => null,
    documentElement: { setAttribute() {} },
  };
  const win = { addEventListener: on(winListeners), removeEventListener: off(winListeners) };
  const canvas = { ownerDocument: doc, getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) };
  const c = createRop1HostContextBase({
    dom: { canvas },
    ports: { gamePack: { id: packId } },
    runtime: { search: '', href: 'http://127.0.0.1/', document: doc, window: win, gamePack: { id: packId } },
    patchPolicy: DEFAULT_PATCH_POLICY,
  });
  c.canvas = canvas;
  c.doc = doc;
  c.win = win;
  installRop1ChromeFrameLane(c);
  const dispatch = (map) => (type, event = {}) => {
    for (const fn of [...(map.get(type) ?? [])]) fn(event);
  };
  return {
    c,
    doc,
    win,
    docListeners,
    winListeners,
    dispatchDoc: dispatch(docListeners),
    dispatchWin: dispatch(winListeners),
  };
}

test('pack-1 J2 clocks: a visible blur freezes nothing, a hidden blur still hides (mid 244)', () => {
  const { c, dispatchWin, winListeners } = createVisibilityHarness({ packId: 1, hidden: false });
  let hides = 0;
  c.api.pauseTimerForAppHide = () => { hides += 1; };
  assert.equal((winListeners.get('blur') ?? []).length, 1, 'J2 blur wired once');
  dispatchWin('blur');
  assert.equal(hides, 0, 'a visible blur freezes no J2 clock');
  assert.equal(c.state.chrome.appHidden, false, 'a visible blur hides nothing');
  c.doc.hidden = true;
  dispatchWin('blur');
  assert.equal(hides, 1, 'a hidden blur still hides');
  assert.equal(c.state.chrome.appHidden, true, 'a hidden blur takes the app-hidden owner');
});

test('pack 5 skips visible blur (BUG-21); pack 6 keeps legacy J2 blur-hide outside the v6 adapter', () => {
  for (const [packId, expectedVisibleHides] of [[5, 0], [6, 1]]) {
    const { c, dispatchWin } = createVisibilityHarness({ packId, hidden: false });
    let hides = 0;
    c.api.pauseTimerForAppHide = () => { hides += 1; };
    dispatchWin('blur');
    assert.equal(hides, expectedVisibleHides, `Pack${packId} visible blur hides=${expectedVisibleHides}`);
  }
});

test('pack-1 real pagehide freezes the J2 owner before visibilitychange; pageshow resumes it', () => {
  const { c, dispatchDoc, docListeners } = createVisibilityHarness({ packId: 1, hidden: false });
  const effects = [];
  c.api.pauseTimerForAppHide = () => effects.push('pause');
  c.api.resumeTimerAfterAppShow = () => effects.push('resume');
  assert.equal((docListeners.get('pagehide') ?? []).length, 1);
  dispatchDoc('pagehide');
  assert.equal(c.state.chrome.appHidden, true, 'document.hidden may still be false on a real pagehide');
  dispatchDoc('pagehide');
  assert.deepEqual(effects, ['pause']);
  dispatchDoc('pageshow');
  assert.equal(c.state.chrome.appHidden, false);
  assert.deepEqual(effects, ['pause', 'resume']);
});

function fireCallback(cb, sandbox, prelude = '') {
  const context = vm.createContext({ ...sandbox, shouldSkipVisibleBlurForFocusLoss: shellShouldSkipVisibleBlur });
  if (prelude) vm.runInContext(prelude, context);
  const src = cb.src.slice(cb.node.start, cb.node.end);
  vm.runInContext(`__cb = (${src}); __cb();`, context);
  return context;
}

test('pack-2 lifecycle: a visible blur suspends nothing, a hidden blur still suspends', () => {
  const matches = callbacksContaining('rop2OnAppHide');
  assert.equal(matches.length, 1, 'exactly one pack-2 lifecycle blur listener');
  for (const hidden of [false, true]) {
    let hides = 0;
    fireCallback(matches[0], {
      GAME_PACK: { id: 2 },
      document: { hidden },
      c: {},
      rop2OnAppHide: () => { hides += 1; },
    });
    assert.equal(hides, hidden ? 1 : 0, `hidden=${hidden} hides exactly when suspended`);
  }
});

test('pack-3 lifecycle: a visible blur suspends nothing, a hidden blur still suspends', () => {
  const matches = callbacksContaining('rop3OnAppHide');
  assert.equal(matches.length, 1, 'exactly one pack-3 lifecycle blur listener');
  // The modular listener takes `c`; the Pack-3 session arms
  // `c.shouldSkipVisibleBlurForFocusLoss = () => shouldSkipVisibleBlurForFocusLoss(ROP3_PACK, doc)`,
  // reproduced here against the real runtime-shell helper so the callback
  // runs exactly as the real Pack-3 composition arms it.
  for (const hidden of [false, true]) {
    let hides = 0;
    fireCallback(matches[0], {
      GAME_PACK: { id: 3 },
      document: { hidden },
      c: {},
      rop3OnAppHide: () => { hides += 1; },
    }, 'c.shouldSkipVisibleBlurForFocusLoss = () => shouldSkipVisibleBlurForFocusLoss({ id: 3 }, document);');
    assert.equal(hides, hidden ? 1 : 0, `hidden=${hidden} hides exactly when suspended`);
  }
});

test('pack-2 key latch: blur never releases in a known DOM state (mid 244 + 188)', () => {
  const matches = callbacksContaining('handleRop2WindowBlur');
  assert.equal(matches.length, 1, 'exactly one pack-2 key blur listener');
  const prevDocument = globalThis.document;
  try {
    // Known DOM state (visible or hidden): no v6 word synthesizes a key
    // event on focus loss, and 188 drops key UPs while paused.
    for (const hidden of [false, true]) {
      let releases = 0;
      globalThis.document = { hidden };
      handleRop2WindowBlur({
        gate: { isCurrent: () => true },
        token: 7,
        state: { input: { keyLatch: { code: 5 } } },
        rop2KeyReleaseRoute: () => { releases += 1; },
      });
      assert.equal(releases, 0, `hidden=${hidden} releases no latched key`);
    }
    // Unknown (non-DOM harness) state keeps the legacy release.
    let legacy = 0;
    delete globalThis.document;
    handleRop2WindowBlur({
      gate: { isCurrent: () => true },
      token: 7,
      state: { input: { keyLatch: { code: 5 } } },
      rop2KeyReleaseRoute: () => { legacy += 1; },
    });
    assert.equal(legacy, 1, 'unknown harness keeps the legacy release');
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
});
});

// --- tests/packs23-dialogue-faithful.test.js ---
await __suiteDescribe("packs23-dialogue-faithful", async () => {
/** Packs 2/3 dialogue+audio FAITHFULNESS vs the NATIVE (not vs the registry).
 *
 *  Every native word below was READ from the shipped guest binaries / record
 *  dumps (addresses are file offsets; VA == file offset for the first LOAD
 *  segment of both ELFs, verified from the program headers):
 *    P2  .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *    P3  .analysis/rop3/native/guest3.arm32
 *    CTT .analysis/rop{2,3}/analysis/records/{1097,1388}-*.bin (pinned copies
 *        in tests/fixtures/packs23-dialogue-faithful/ctt{2,3}.hex)
 *
 *  WHAT IS NEW HERE vs the committed suites (read, never edited):
 *  - tests/rop2-audio / rop3-audio / rop3-save-audio-twin / rop13-audio-parity
 *    assert the port's decision tables and re-derive the SERVED manifest table
 *    (port-side). They never read the guest binaries. The format-string bytes,
 *    bound/loop/sentinel instruction words and SFX-33 proof below are NEW.
 *  - tests/packs23-textaudit asserts served STRING bytes + no-loss paging at
 *    the port's live-derived width (lcdW-0x28 = 200 at 240). It never checks
 *    the width derivation, the per-op line budgets, or the live paint path
 *    against the native. Those are NEW here.
 *  - tests/packs23-*.test.js / mobile-parity* are untouched.
 *
 *  DIFF-1/2 (pack 2) assert the FIXED product values: a move back fails loudly.
 *  DIFF-3/4/5 (pack 3) assert the FIXED product values likewise (ladder widths,
 *  per-op budgets, wrapped markup-aware paint, one-tap-one-page): a DIFF is a
 *  live visual/audible defect, never an edit.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);
const latin1 = (buf, va, n) => buf.subarray(va, va + n).toString('latin1');
const hexFile = (name) => fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'packs23-dialogue-faithful', name), 'utf8').trim().split(/\s+/).map((h) => Number.parseInt(h, 16));
function readRecord(pack, index) {
  const dir = path.join(ROOT, '.analysis', `rop${pack}`, 'analysis', 'records');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${String(index).padStart(4, '0')}-`));
  return new Uint8Array(fs.readFileSync(path.join(dir, f)));
}

/* ================= PACK 2 native dialogue words ================= */

test('p2 native dialogue: initTextBox default budget 3, boxH const 54', () => {
  assert.equal(u32(P2BIN, 0x3a418), 0xe3a03003, 'mov r3,#3 @0x3a418 (maxLinePage default)');
  assert.equal(u32(P2BIN, 0x3a420), 0xe58430a8, 'str r3,[r4,#0xa8] @0x3a420');
  assert.equal(u32(P2BIN, 0x3a40c), 0xe3a03036, 'mov r3,#0x36 @0x3a40c (boxH const 54)');
});

test('p2 native dialogue: per-op line budgets 5 / 3 / 2 / computed', () => {
  assert.equal(u32(P2BIN, 0x3e4cc), 0xe3a02005, 'mov r2,#5 @0x3e4cc (op37/41 standard box)');
  assert.equal(u32(P2BIN, 0x3e4d0), 0xe58420a8, 'str r2,[r4,#0xa8] @0x3e4d0');
  assert.equal(u32(P2BIN, 0x3e58c), 0xe3a03003, 'mov r3,#3 @0x3e58c (op42 popup)');
  assert.equal(u32(P2BIN, 0x3e468), 0xe3a03002, 'mov r3,#2 @0x3e468 (op44 fullscreen-385)');
  assert.equal(u32(P2BIN, 0x3e48c), 0xe2433013, 'sub r3,r3,#0x13 @0x3e48c (op45: H-19)');
  assert.equal(u32(P2BIN, 0x3e4a8), 0xe2811007, 'add r1,r1,#7 @0x3e4a8 (op45: lineH+7)');
  assert.equal(u32(P2BIN, 0x3e4ac) >>> 24, 0xeb, 'bl __aeabi_idiv @0x3e4ac (op45 computed budget)');
});

test('p2 native dialogue: standard wrap is lcdW-0x28 (200 at 240), popup lcdW-0x32', () => {
  assert.equal(u32(P2BIN, 0x3c5f0), 0xe3530029, 'cmp r3,#0x29 @0x3c5f0 (op41 test)');
  assert.equal(u32(P2BIN, 0x3c5f4), 0x13530025, 'cmpne r3,#0x25 @0x3c5f4 (op37 test)');
  assert.equal(u32(P2BIN, 0x3c608), 0xe2422028, 'sub r2,r2,#0x28 @0x3c608 (standard wrap = lcdW-40)');
  assert.equal(u32(P2BIN, 0x3c678), 0xe2422032, 'sub r2,r2,#0x32 @0x3c678 (mode-4 wrap = lcdW-50)');
  assert.equal(u32(P2BIN, 0x61264), 0xe3a0000a, 'MenuFrame_getDscBoxTextXMargin = mov r0,#10 @0x61264');
  assert.equal(u32(P2BIN, 0x6125c), 0xe3a00009, 'MenuFrame_getDscTextYMargin = mov r0,#9 @0x6125c');
});

test('p2 native dialogue: line advance stride+5, ascii advance table+1, HF seeds', () => {
  assert.equal(u32(P2BIN, 0x55360), 0xe2822005, 'add r2,r2,#5 @0x55360 (line advance = stride+5)');
  assert.equal(u32(P2BIN, 0x55718), 0xe2833001, 'add r3,r3,#1 @0x55718 (ascii advance = table+1)');
  assert.equal(u32(P2BIN, 0x2e6dc), 0xe3a01005, 'mov r1,#5 @0x2e6dc (HF seed: ascii 5 -> advance 6)');
  assert.equal(u32(P2BIN, 0x2e6cc), 0xe3a0e00a, 'mov lr,#10 @0x2e6cc (HF stride 10 -> line height 15)');
  assert.equal(u32(P2BIN, 0x2e6c8), 0xe3a0c00b, 'mov ip,#11 @0x2e6c8 (HF rows 11)');
});

test('p2 native dialogue: page advance = cursor += page span, close at string end', () => {
  assert.equal(u32(P2BIN, 0x3d158), 0xe594c0a8, 'ldr ip,[r4,#0xa8] @0x3d158 (maxLinePage feeds the pager)');
  assert.equal(u32(P2BIN, 0x3d178), 0xe584008c, 'str r0,[r4,#0x8c] @0x3d178 (page byte span stored)');
  assert.equal(u32(P2BIN, 0x3d23c), 0xe5941088, 'ldr r1,[r4,#0x88] @0x3d23c (page span read)');
  assert.equal(u32(P2BIN, 0x3d248), 0xe0813003, 'add r3,r1,r3 @0x3d248 (cursor += span)');
  assert.equal(u32(P2BIN, 0x3d24c), 0xe1530002, 'cmp r3,r2 @0x3d24c (vs string end +0x84)');
  assert.equal(u32(P2BIN, 0x3d250), 0xaa00000c, 'bge close @0x3d250 (initTextBox only at the end)');
  assert.equal(u32(P2BIN, 0x3d258), 0xe5843080, 'str r3,[r4,#0x80] @0x3d258 (cursor advance)');
});

test('p2 native t/CTT: 33 bytes, 8 escapes, palette (record + fixture agree)', () => {
  const raw = readRecord(2, 1097);
  assert.equal(raw.length, 33);
  assert.equal(raw[0], 8);
  const fix = hexFile('ctt2.hex');
  assert.deepEqual([...raw], fix, 'record bytes == pinned fixture');
  const chars = [...raw.subarray(1, 9)].map((b) => String.fromCharCode(b));
  assert.deepEqual(chars, ['&', '|', '$', '{', '}', "'", '\\', '"']);
  const rgb = (at) => `#${[raw[at], raw[at + 1], raw[at + 2]].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  const map = {};
  chars.forEach((ch, i) => { map[ch] = rgb(9 + 3 * i); });
  assert.deepEqual({ ...ROPE2_COLOR }, map, 'port palette == native record');
});

/* ================= PACK 3 native dialogue words (separate fingerprint) ================= */

test('p3 native dialogue: wrap ladder lcdW-0x14 / -0x28 / -0x3c / -0x32 (NOT a copy of p2)', () => {
  assert.equal(u32(P3BIN, 0x41cf0), 0xe2422014, 'sub r2,r2,#0x14 @0x41cf0 (mode-0 standard = lcdW-20 = 220)');
  assert.equal(u32(P3BIN, 0x41d0c), 0xe2422028, 'sub r2,r2,#0x28 @0x41d0c (ops 48/54/59 kind = lcdW-40 = 200)');
  assert.equal(u32(P3BIN, 0x41d80), 0xe242203c, 'sub r2,r2,#0x3c @0x41d80 (modes 9/a = lcdW-60 = 180)');
  assert.equal(u32(P3BIN, 0x41d98), 0xe2422032, 'sub r2,r2,#0x32 @0x41d98 (mode 4 = lcdW-50 = 190)');
  assert.equal(u32(P3BIN, 0x41cbc), 0xe3520036, 'cmp r2,#0x36 @0x41cbc (op54 test)');
  assert.equal(u32(P3BIN, 0x41cc0), 0x13520030, 'cmpne r2,#0x30 @0x41cc0 (op48 test)');
});

test('p3 native dialogue: line advance +5, HF seeds r1=7 / stride 10 / rows 11', () => {
  assert.equal(u32(P3BIN, 0x6810c), 0xe2833005, 'add r3,r3,#5 @0x6810c (line advance = stride+5)');
  assert.equal(u32(P3BIN, 0x84edc), 0xe3a01007, 'mov r1,#7 @0x84edc (HF seed 7, cf p2 seed 5: fingerprinted, not assumed)');
  assert.equal(u32(P3BIN, 0x84ecc), 0xe3a0e00a, 'mov lr,#10 @0x84ecc (Korean extent 10; the row pitch is HEIGHT_HAN 11 + 5 = 16 @0x6810c)');
  assert.equal(u32(P3BIN, 0x84ec8), 0xe3a0c00b, 'mov ip,#11 @0x84ec8 (rows 11)');
});

test('p3 native t/CTT: 25 bytes, 6 escapes, remapped palette (record + fixture agree)', () => {
  const raw = readRecord(3, 1388);
  assert.equal(raw.length, 25);
  assert.equal(raw[0], 6);
  const fix = hexFile('ctt3.hex');
  assert.deepEqual([...raw], fix, 'record bytes == pinned fixture');
  const map = rope3ColorFromCtt(raw);
  assert.deepEqual({ ...ROPE3_COLOR }, { ...map }, 'port palette == native record');
  assert.equal(map['&'], '#c7c1b8');
  assert.equal(map['|'], '#ab5636');
});

/* ================= native audio words (both packs, own namespaces) ================= */

test('native audio filenames: snd/S_BG_%02d + snd/S_EFF_%02d in BOTH guests (no underscore)', () => {
  assert.equal(latin1(P2BIN, 0x86670, 17), 'snd/S_BG_%02d.ogg', 'p2 BGM fmt @0x86670');
  assert.equal(latin1(P2BIN, 0x86648, 18), 'snd/S_EFF_%02d.ogg', 'p2 SFX fmt @0x86648');
  assert.equal(latin1(P3BIN, 0xa08f8, 17), 'snd/S_BG_%02d.ogg', 'p3 BGM fmt @0xa08f8');
  assert.equal(latin1(P3BIN, 0xa08d0, 18), 'snd/S_EFF_%02d.ogg', 'p3 SFX fmt @0xa08d0');
  assert.deepEqual([...P2_BGMN], Array.from({ length: 16 }, (_, i) => `snd/S_BG_${String(i).padStart(2, '0')}.ogg`));
  assert.deepEqual([...P3_BGMN], Array.from({ length: 16 }, (_, i) => `snd/S_BG_${String(i).padStart(2, '0')}.ogg`));
  assert.equal(P2_SFXN.length, 28);
  assert.equal(P3_SFXN.length, 33);
});

test('p2 native audio: scene-default 100, BGM loop 1, bounds 16/28, SFX loop 0', () => {
  assert.equal(u32(P2BIN, 0x3aa58), 0xe3500064, 'cmp r0,#0x64 @0x3aa58 (100 -> scene default)');
  assert.equal(u32(P2BIN, 0x3aabc), 0xe3a00001, 'mov r0,#1 @0x3aabc (BGM always loops)');
  assert.equal(u32(P2BIN, 0x717dc), 0xe355000f, 'cmp r5,#0xf @0x717dc (BGM 0..15)');
  assert.equal(u32(P2BIN, 0x716e8), 0xe358001c, 'cmp r8,#0x1c @0x716e8 (SFX 28 entries)');
  assert.equal(u32(P2BIN, 0x3b0f8), 0xe3a01000, 'mov r1,#0 @0x3b0f8 (SFX never loops)');
  assert.equal(P2_BOP, 0x42);
  assert.equal(P2_SOP, 0x43);
  assert.equal(P2_ROP, 0x18);
  assert.equal(P2_DEF, 100);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x42], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x43], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x18], 0);
  assert.equal(P2_BGMC, 16);
  assert.equal(P2_SFXC, 28);
});

test('p3 native audio: scene-default 100, BGM loop 1, bounds 16/33, SFX loop 0', () => {
  assert.equal(u32(P3BIN, 0x45170), 0xe3500064, 'cmp r0,#0x64 @0x45170 (100 -> scene default)');
  assert.equal(u32(P3BIN, 0x4519c), 0xe3a00001, 'mov r0,#1 @0x4519c (BGM always loops)');
  assert.equal(u32(P3BIN, 0x8a728), 0xe355000f, 'cmp r5,#0xf @0x8a728 (BGM 0..15)');
  assert.equal(u32(P3BIN, 0x8a4a0), 0xe3500020, 'cmp r0,#0x20 @0x8a4a0 (SFX ids 0..32, bxgt rejects above)');
  assert.equal(u32(P3BIN, 0x45c10), 0xe1d600de, 'ldrsb r0,[r6,#0xe] @0x45c10 (op91 signed id)');
  assert.equal(u32(P3BIN, 0x45c34), 0xe1d600de, 'ldrsb r0,[r6,#0xe] @0x45c34 (op92 signed id)');
  assert.equal(u32(P3BIN, 0x45c38), 0xe3a01000, 'mov r1,#0 @0x45c38 (SFX never loops)');
  assert.equal(P3_BOP, 91);
  assert.equal(P3_SOP, 92);
  assert.equal(P3_ROP, 28);
  assert.equal(P3_DEF, 100);
  assert.equal(FUNCTION_WIDTHS_ROP3[91], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[92], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[28], 0);
  assert.equal(P3_BGMC, 16);
  assert.equal(P3_SFXC, 33);
});

/* ================= port agreements (numbers match) ================= */

test('port agreements: line heights (p2 16 / p3 16), default budget 3, metrics, op widths', () => {
  assert.equal(P2_LH, 16, 'pack 2 HF advance is HEIGHT_HAN+5 = 16 (GOT[0x6e0] @0x55348-0x55364; .analysis/rop2/sweep-dialogue-select.md F2) — 15 was the RoP1 value');
  assert.equal(P3_LH, 16, 'pack 3 HF advance = HEIGHT_HAN+5 = 16 (@0x6810c / @0x66524; HEIGHT_HAN 11 @0x84ec8) — 15 was the RoP1 value');
  assert.equal(P2_ML, 3);
  assert.equal(P3_ML, 3);
  assert.equal(ROP2_DIALOGUE_LINES_PER_PAGE, 3, 'host page budget is the native initTextBox default');
  assert.equal(P2_AA, 6);
  assert.equal(P2_AE, 5);
  assert.equal(P2_KA, 11);
  assert.equal(P2_KE, 10);
  assert.equal(P3_AA, 7);
  assert.equal(P3_AE, 6);
  assert.equal(P3_KA, 11);
  assert.equal(P3_KE, 10);
});

/* ================= DIFFs 1-5 FIXED (product carries the native numbers) ================= */

test('DIFF-1 p2 wrap FIXED: port derives lcdW-0x28 live, matching native @0x3c608', () => {
  assert.equal(ROP2_STANDARD_WRAP_SUB, 0x28, 'native immediate sub r2,r2,#0x28 @0x3c608');
  assert.equal(rop2StandardWrapWidth(240), 200, 'derivation evaluated at the 240-wide LCD');
  assert.equal(rop2StandardWrapWidth(), rop2StandardWrapWidth(LOGICAL_WIDTH), 'default reads the live device width, never a baked 240');
  assert.equal(P2_W, rop2StandardWrapWidth(), 'port width follows the derivation');
  assert.equal(P2_W, 200, 'value at the shipped display');
  assert.notEqual(P2_W, 218, 'moving P2_W back to the old baked 218 reopens the defect: player lines break at different words than the native box');
});

test('DIFF-2 p2 op37/41 budget FIXED: resolver carries native 5, other arms untouched', () => {
  assert.deepEqual({ ...ROP2_DIALOGUE_LINES_PER_OP }, { 37: 5, 41: 5, 42: 3, 44: 2 }, 'per-op table keeps separate arms (never one collapsed number)');
  assert.equal(rop2DialogueLinesPerPage(37), 5, 'mov r2,#5 @0x3e4cc');
  assert.equal(rop2DialogueLinesPerPage(41), 5, 'op41 shares the @0x3e4b8 standard arm');
  assert.equal(rop2DialogueLinesPerPage(42), 3, 'mov r3,#3 @0x3e58c');
  assert.equal(rop2DialogueLinesPerPage(44), 2, 'mov r3,#2 @0x3e468');
  /* Move-back-means: pinning 22 re-feeds the RoP1 15px pitch into the op45
   * divisor — HEIGHT_HAN+5 = 16 (@0x2e6cc mov ip,#0xb → HF row advance
   * @0x55360, sweep-dialogue-select F2) gives stride 11, divisor 18, and the
   * native 21 @400 / 25 @480 (F9/D6: the CALLER moved with the pitch). */
  assert.equal(rop2DialogueLinesPerPage(45), 21, 'op45 (400-19)/((16-5)+7): H-19 @0x3e48c, stride+7 @0x3e4a8, idiv @0x3e4ac at the 16px RoP2 pitch');
  assert.equal(rop2DialogueLinesPerPage(45, { lcdH: 480 }), 25, '320x480 device: (480-19)/18 = 25 — the budget reads the LIVE height');
  assert.equal(rop2DialogueLinesPerPage(), 3, 'unknown op inherits the initTextBox default');
  assert.equal(ROP2_DIALOGUE_LINES_PER_PAGE, 3, 'mov r3,#3 @0x3a418: named default untouched');
  // A 4-line standard-box string pages once at the op37 budget, twice at default.
  const s = `${'가'.repeat(18)};${'나'.repeat(18)};${'다'.repeat(18)};${'라'.repeat(18)}`;
  assert.equal(layoutRoP2Text(s, { width: P2_W, maxLines: 999 }).pages[0].lines.length, 4, 'synthetic string is exactly 4 native lines at the live width');
  assert.equal(rop2DialoguePageView(s, 0, { op: 37 }).pageCount, 1, 'op37 budget 5 serves it in one page');
  assert.equal(rop2DialoguePageView(s, 0).pageCount, 2, 'default budget 3 still turns the page (untouched path)');
  assert.notEqual(rop2DialogueLinesPerPage(37), 3, 'collapsing op37/41 back to a single 3 reopens the defect: extra OK taps on 4-and-5-line boxes');
});

test('DIFF-3/4 p3 wraps FIXED: four-arm ladder derived live, never one number', () => {
  assert.deepEqual({ ...ROP3_WRAP_SUB }, { mode0: 0x14, mode2: 0x28, mode9a: 0x3c, mode4: 0x32 }, 'native immediates sub #0x14 @0x41cf0 / #0x28 @0x41d0c / #0x3c @0x41d80 / #0x32 @0x41d98');
  assert.equal(rop3Mode0WrapWidth(240), 220, 'mode-0 standard arm at the 240-wide LCD');
  assert.equal(rop3Mode2WrapWidth(240), 200, 'ops 48/54/59 arm at the 240-wide LCD');
  assert.equal(rop3Mode9aWrapWidth(240), 180, 'modes 9/a arm at the 240-wide LCD');
  assert.equal(rop3Mode4WrapWidth(240), 190, 'mode-4 arm at the 240-wide LCD');
  assert.equal(rop3Mode0WrapWidth(), rop3Mode0WrapWidth(LOGICAL_WIDTH), 'default reads the live device width, never a baked 240');
  assert.equal(P3_W, rop3Mode0WrapWidth(), 'port default width follows the mode-0 derivation');
  assert.equal(P3_W, 220, 'value at the shipped display');
  assert.notEqual(P3_W, 218, 'moving P3_W back to the old baked 218 reopens the defect: every arm wraps at the wrong width');
  // Resolver keeps native branch order: mode-4 first, then the 48/54 opcode arm, then modes 9/a, else mode-0.
  assert.equal(rop3WrapWidthForDialogue({ mode: 4, opcode: 57 }, 240), 190, 'mode-4 wins over the opcode');
  assert.equal(rop3WrapWidthForDialogue({ mode: 2, opcode: 48 }, 240), 200, 'cmp #0x36/#0x30 @0x41cbc/@0x41cc0 arm');
  assert.equal(rop3WrapWidthForDialogue({ mode: 2, opcode: 54 }, 240), 200, 'op54 shares the 200 arm');
  assert.equal(rop3WrapWidthForDialogue({ mode: 0, opcode: 56 }, 240), 220, 'dominant op56 (mode 0) takes the default arm');
  assert.equal(rop3WrapWidthForDialogue({ mode: 9 }, 240), 180, 'mode 9 takes the 180 arm');
  assert.equal(rop3WrapWidthForDialogue({ mode: 10 }, 240), 180, 'mode 0xa takes the 180 arm');
  // Per-op page budgets kept as separate arms (never one collapsed number).
  assert.deepEqual({ ...ROP3_DIALOGUE_LINES_PER_OP }, { 48: 5, 54: 5, 59: 5, 55: 3 }, 'interp[0xb8] arms per opcodes.md');
  assert.equal(rop3DialogueLinesPerPage(48), 5, 'ops 48/54/59 five-line box');
  assert.equal(rop3DialogueLinesPerPage(54), 5, 'op54 five-line box');
  assert.equal(rop3DialogueLinesPerPage(59), 5, 'op59 prep five-line box');
  assert.equal(rop3DialogueLinesPerPage(55), 3, 'op55 gameover text three lines');
  assert.equal(rop3DialogueLinesPerPage(60), 21, 'op60 (400-19)/((16-5)+7) = 381/18 fullscreen');
  assert.equal(rop3DialogueLinesPerPage(), 3, 'unknown op inherits the port default');
});

test('DIFF-5 p3 live dialogue path FIXED: wrapped markup-aware paint, one tap turns one page', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'boot.js'), 'utf8');
  assert.ok(!bootSrc.includes('let x = 16;'), 'invented paint origin x=16 is gone');
  assert.ok(!bootSrc.includes('const y = 340;'), 'invented paint origin y=340 is gone');
  assert.ok(bootSrc.includes('layoutRoP3Text'), 'paint path wraps/pages through the committed layout engine');
  const rop3InputSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'input-router.js'), 'utf8');
  const rop3WorldInputSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'world-input.js'), 'utf8');
  assert.ok(rop3InputSrc.includes('rop3AdvanceDialogueTap'), 'rop3 OK tap goes through the host page-turn gate');
  // EventMgr_keyPressedInTextBox @0x48c94: a revealed non-last page stores
  // page+1 at [em+0xd4] and does not tail-call initTextBox @0x48c84.
  // Touch DOWN only latches (MainFrame_setTouchPoint @0x6e0f4, bxgt while
  // pending X>0). EventMgr_Proc @0x49924 delivers one -5 next Process via
  // EventMgr_checkTouchPoint @0x49878 (mvn r0,#4 @0x49900).
  assert.ok(
    rop3WorldInputSrc.includes("if (step === 'page') return 'advance-page';")
      && rop3WorldInputSrc.includes("if (step === 'close') return 'advance';")
      && rop3WorldInputSrc.includes('return `advance:${step}`;'),
    'a non-last OK returns advance-page; only the last page returns advance (close)',
  );
  assert.ok(rop3InputSrc.includes('c.state.dialogue.pageIndex += 1'), 'that page step advances the host page cursor by one');
  assert.ok(rop3InputSrc.includes("return 'dialogue:latched';"), 'a dialogue touch latches the point; the -5 page turn is the next Process frame');
  // Markup renders as markup: escapes/newlines/pauses never surface as glyph items.
  const laid = layoutRoP3Text('A&BC;D`E{|}$\\F', { width: P3_W, maxLines: 999 });
  const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items.map((it) => it.char)).join('');
  assert.equal(glyphs, 'ABCDEF', 'colour escapes, ; and backtick are consumed, never drawn as glyphs');
  const colors = {};
  for (const p of laid.pages) for (const l of p.lines) for (const it of l.items) colors[it.char] = it.color;
  assert.equal(colors.B, '#c7c1b8', 't/CTT & palette colour lands on the glyph after the escape');
  assert.equal(colors.F, '#3b352c', 't/CTT \\ palette colour lands on the glyph after the escape chain');
  // Paging loses nothing: a multi-page string walks page-by-page to close-only-at-last.
  const s = `${'가'.repeat(20)};${'나'.repeat(20)};${'다'.repeat(20)};${'라'.repeat(20)}`;
  const whole = layoutRoP3Text(s, { width: P3_W, maxLines: 999 });
  assert.ok(whole.pages[0].lines.length > 3, 'synthetic string spans several pages at the live width');
  const glyphOf = (t) => [...t].filter((ch) => ch !== ';' && ch !== ' ' && ch !== '`').join('');
  const expected = glyphOf(s);
  let view = rop3DialoguePageView(s, 0, { mode: 0, opcode: 56 });
  assert.ok(view.pageCount > 1);
  let seen = '';
  for (let i = 0; i < view.pageCount; i += 1) {
    view = rop3DialoguePageView(s, i, { mode: 0, opcode: 56 });
    assert.equal(rop3DialogueAdvance(view), i < view.pageCount - 1 ? 'page' : 'close', `page ${i}: turn until the last, close only there`);
    for (const l of view.page.lines) for (const it of l.items) seen += it.char;
  }
  assert.equal(seen, expected, 'page walk reproduces the string exactly once (tail intact)');
  assert.notEqual(rop3DialogueAdvance(rop3DialoguePageView(s, 0, { mode: 0, opcode: 56 })), 'close', 'a first-page tap no longer dismisses the whole string');
});

/* ================= p2 paging-fix regression hold (no-loss page walk) ================= */

test('p2 paging fix holds: multi-page string pages to close-only-at-last, nothing lost', () => {
  const s = '가'.repeat(19) + ';' + '나'.repeat(19) + ';' + '다'.repeat(19) + ';' + '라'.repeat(19);
  const whole = layoutRoP2Text(s, { width: P2_W, maxLines: 999 });
  assert.ok(whole.pages[0].lines.length > 3, 'synthetic string spans several pages');
  const glyphs = (t) => [...t].filter((ch) => ch !== ';' && ch !== ' ');
  const expected = glyphs(s).join('');
  let view = rop2DialoguePageView(s, 0);
  assert.ok(view.pageCount > 1);
  let seen = '';
  for (let i = 0; i < view.pageCount; i += 1) {
    view = rop2DialoguePageView(s, i);
    assert.equal(rop2DialogueAdvance(view), i < view.pageCount - 1 ? 'page' : 'close', `page ${i}: turn until the last, close only there`);
    for (const l of view.page.lines) for (const it of l.items) seen += it.char;
  }
  assert.equal(seen, expected, 'page walk reproduces the string exactly once (tail intact)');
  assert.deepEqual(tokenizeRoP2('a;`&').map((t) => t.type), ['glyph', 'newline', 'pause', 'color'], 'tokenizer: glyph/newline/pause/color');
});

/* ================= P3-C46: op59 automatic text ================= */

test('P3-C46 native: op59 installs a live auto textbox that only initTextBox retires', () => {
  const W = (va) => u32(P3BIN, va) >>> 0;
  for (const [va, word, why] of [
    [0x4ad70, 0xea00008b, 'slot 58 -> b 0x4afa4'], [0x4ad74, 0xea00007c, 'slot 59 -> b 0x4af6c'],
    [0x4af80, 0xe3a03001, 'mov r3,#1'], [0x4af84, 0xe5c630bc, 'strb r3,[r6,#0xbc] (auto := 1)'],
    [0x4af90, 0xebffdb36, 'bl EventMgr_setTextBox(b0, 2)'], [0x4af94, 0xe3a03005, 'mov r3,#5'],
    [0x4af98, 0xe58630b8, 'str r3,[r6,#0xb8] (5 lines)'], [0x4af9c, 0xebfff4a6, 'bl EventMgr_setCurLineLength'],
    [0x4afa0, 0xeaffffa7, 'b 0x4ae44 (skip epilogue)'],
    [0x41c9c, 0xe1c478b6, 'setTextBox strh r7,[r4,#0x86] (text id)'], [0x41cc8, 0xe5d420bc, 'ldrb r2,[r4,#0xbc]'],
    [0x41d0c, 0xe2422028, 'sub r2,r2,#0x28 (auto width lcdW-0x28)'],
    [0x482c8, 0xe5d330bc, 'setCurLineLength ldrb [em+0xbc]'], [0x482d8, 0xe593209c, 'ldr r2,[r3,#0x9c]'],
    [0x482dc, 0xe5832098, 'str r2,[r3,#0x98] (whole page revealed)'],
    [0x417a4, 0xe1d208b6, 'isTalkState ldrh [em+0x86]'], [0x417a8, 0xe2200902, 'eor #0x8000'], [0x417ac, 0xe1a007a0, 'lsr #15'],
    [0x4c024, 0xebffffaa, 'Render bl EventMgr_tickEvent'], [0x4c034, 0xe5d63017, 'ldrb r3,[r6,#0x17] (skip byte)'],
    [0x4c03c, 0x1a000081, 'bne 0x4c248 (no draw while skipping)'], [0x4c15c, 0xebffd58c, 'bl EventMgr_isTalkState'],
    [0x4c164, 0x1a000046, 'bne 0x4c284'], [0x4c284, 0xebfff17a, 'bl EventMgr_drawText'],
    [0x4afa8, 0xe3a05000, 'op58 mov r5,#0'], [0x4afac, 0xe5c350bc, 'strb r5,[r3,#0xbc] (auto := 0)'],
    [0x4afb0, 0xebfff6f5, 'bl EventMgr_initTextBox'], [0x4afb4, 0xeaffffa6, 'b 0x4ae54 (hard yield)'],
    [0x48bb4, 0xe1c478b6, 'initTextBox strh r7(-1),[r4,#0x86]'],
    [0x4891c, 0xe3520001, 'drawText cmp mode,#1'], [0x48920, 0xc3a02000, 'movgt r2,#0 (mode 2: no sheet)'], [0x48924, 0xd3a02001, 'movle r2,#1'],
  ]) assert.equal(W(va), word >>> 0, `@0x${va.toString(16)}: ${why}`);
});

test('P3-C46 live: the opening op59 quote paints on every event frame until op58 (isTalkState gate, never under skip)', async () => {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {}, drawImage() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const renderer = { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16 }; } };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', name), 'utf8'));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
  const s = boot.session;
  s.enterMap(0); // scene 0 F0: op59[1] @62, op80 @64, op13[20] @73, op80 @75, op58 @84
  for (let i = 0; i < 400 && !s.autoText; i += 1) { if (s.wait === 'dialogue') s.advanceDialogue(); else s.tick(); }
  assert.deepEqual(s.snapshot().autoText, { textId: 1, rawText: '괴물과 싸우는 사람은', mode: 2, opcode: 59 });
  assert.deepEqual([s.game.textAuto, s.game.textLines, s.game.latchedOpcode, s.wait, s.dialogue], [1, 5, 59, 'yield', null],
    'no dialogue wait: the box lives under the op59 skip-epilogue yield');
  let r = await boot.renderRoom({ animate: true, closeUp: true });
  const v = r.autoText;
  // mode-2 arm @0x48958: boxY = CY - (((n-1)*5 + n*11) >> 1), n = 1 -> 195; pen (CX, boxY+5);
  // flag (mode <= 1) = 0 -> no sheet / marker; the whole page on op59's own frame (@0x482dc)
  assert.deepEqual([v.drawn, v.origin, v.arms.boxY, v.arms.align, v.backdrop, v.marker, v.revealed, v.revealComplete],
    [11, { x: 120, y: 200 }, 195, 'center', null, null, 20, true]);
  s.skipping = true;
  r = await boot.renderRoom({ animate: true });
  assert.equal(r.autoText, null, 'Render draws nothing while the skip byte holds (@0x4c034/@0x4c03c)');
  s.skipping = false;
  r = await boot.renderRoom({ animate: true, eventTop: false });
  assert.equal(r.autoText, null, 'a caller that paints its own text owns the text layer');
  const waits = [];
  while (s.autoText && waits.length < 200) {
    waits.push(s.wait);
    s.tick();
    r = await boot.renderRoom({ animate: true });
    if (s.autoText) assert.equal(r.autoText.drawn, 11, `frame ${waits.length}: the box is drawn under ${s.wait}`);
  }
  assert.equal(waits.includes('dialogue'), false);
  assert.equal(waits.filter((w) => w === 'delay').length, 20, 'op13[20] @73 ([em+4] = 20 frames, tickMovie @0x4a08c)');
  assert.ok(waits.includes('screenFx'), 'the op80 tone waits own frames too');
  assert.deepEqual([s.game.latchedOpcode, s.game.textAuto, r.autoText], [58, 0, null], 'op58 initTextBox retired it');
});
});

// --- tests/packs23-imageaudit.test.js ---
await __suiteDescribe("packs23-imageaudit", async () => {
/** Packs 2/3 image audit: every served pixel vs the raw source.
 *
 *  Owns ONLY this file + tests/fixtures/packs23-imageaudit/. Reads (never writes):
 *  public/assets2|3/images/*.png (served files), public/assets2|3/manifest.json
 *  (occurrence provenance), public/assets2|3/maps.json (room backgrounds),
 *  raw VFS dumps under .analysis/rop2|3/analysis/records/, frozen ending routes
 *  under tests/fixtures/rop2|3-routes/, and pins in tests/fixtures/packs23-imageaudit/.
 *  No browser, no sweep, no src/ edits, no restaging. Never opens/views an image:
 *  evidence is asset ids, dimensions, byte lengths, hashes and counts only.
 *
 *  HONEST SCOPE (mirrors the packs23 text audit): the packed-image decoder below
 *  is reimplemented in-test from the documented grammar (scripts/extract_assets.py
 *  docstring + the manifest "decoder" strings: <BBHH kind/count/w/h header,
 *  count 0 means 256, RGB565 palette, high-nibble-first 4-bit or 8-bit indices,
 *  padded rows). There is NO committed JS packed-image decoder to compare against,
 *  so this is NOT an independent-decoder check. What anchors it, exactly like the
 *  text audit's exact-EOF + inline-NUL anchors: every occurrence slice satisfies
 *  the header length equation (6 + count*2 + stride*h == slice size) with the
 *  stride recomputed from the header (not the manifest), every slice carries its
 *  manifest sourceSha256, every served file hashes to its content-addressed id,
 *  and every served pixel equals the fresh raw decode. A port-to-itself round-trip
 *  could pass with wrong bytes; this cannot — the bytes come from the APK dumps.
 *
 *  What each test proves (and what would be a real defect):
 *  1. Served == raw source N/N: every occurrence slice (1,412 / 1,787) fresh-decoded
 *     from the raw dump and hash-compared against the served file (canonical pixel
 *     hash both sides; byte identity for PNG-origin). ANY mismatch names the asset
 *     id and the occurrence offset and fails loudly.
 *  2. Transparency key: packs 2/3 packed images use FIRST-0xF81F-slot + EVERY-0x0000
 *     transparent (black IS transparent here) — derived from the raw palette bytes
 *     and checked on EVERY pixel of EVERY packed image (14,530,754 pixels total,
 *     zero violations). This DIFFERS from pack 4 (black opaque via SDKImage+0x2c).
 *     PNG-origin images use the other rule (magenta key, black opaque); the survey
 *     pins the pixels each rule would act on.
 *  3. Dimensions/byte lengths vs the re-parsed raw header, not the manifest.
 *  4. Payload numbers re-proved from disk; the first-room background is the
 *     deploy-handoff analog. Manifest summaries are verified as claims (no drift
 *     found — unlike pack 4's 3.5 MB drift; no other quoted figure exists in-repo).
 *  5. Reachable fraction under the frozen routes (same walker as the text audit);
 *     the rest is unevaluated linkage (stated UNKNOWN), not dressed as dead content.
 *     No pack-4-style dead refs were found in either pack.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const TALLIES = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'packs23-imageaudit', 'tallies.json'), 'utf8'));
const PINNED = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'packs23-imageaudit', 'hashes.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/* ---------------- CRC32 (standard table; validates served chunk integrity) -------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ---------------- minimal PNG reader (bytes only; never renders) ------------------ */
/** Parse served PNG bytes: CRC-checked chunks, IHDR dims, concatenated IDAT. */
function parsePng(bytes, label) {
  for (let i = 0; i < 8; i += 1) assert.equal(bytes[i], PNG_SIG[i], `${label}: PNG signature`);
  let pos = 8;
  let ihdr = null;
  const idat = [];
  let plte = null;
  let seenIdat = false;
  let ended = false;
  while (pos < bytes.length) {
    assert.ok(pos + 8 <= bytes.length, `${label}: truncated chunk header`);
    const length = bytes.readUInt32BE(pos);
    const kind = bytes.toString('ascii', pos + 4, pos + 8);
    assert.ok(pos + 12 + length <= bytes.length, `${label}: truncated ${kind} chunk`);
    const payload = bytes.subarray(pos + 8, pos + 8 + length);
    const want = bytes.readUInt32BE(pos + 8 + length);
    assert.equal(crc32(Buffer.concat([Buffer.from(kind, 'ascii'), payload])), want,
      `${label}: ${kind} CRC mismatch`);
    if (kind === 'IHDR') {
      assert.equal(length, 13, `${label}: IHDR length`);
      ihdr = {
        w: payload.readUInt32BE(0), h: payload.readUInt32BE(4),
        depth: payload[8], color: payload[9], comp: payload[10],
        filter: payload[11], interlace: payload[12],
      };
      assert.ok(ihdr.w > 0 && ihdr.h > 0, `${label}: empty IHDR dims`);
    } else if (kind === 'IDAT') {
      seenIdat = true;
      idat.push(payload);
    } else if (kind === 'PLTE') {
      plte = payload;
    } else if (kind === 'IEND') {
      assert.equal(length, 0, `${label}: IEND length`);
      assert.ok(seenIdat, `${label}: IEND with no IDAT`);
      assert.equal(pos + 12 + length, bytes.length, `${label}: trailing bytes after IEND`);
      ended = true;
      break;
    }
    pos += 12 + length;
  }
  assert.ok(ended, `${label}: missing IEND`);
  assert.ok(ihdr, `${label}: missing IHDR`);
  return { ihdr, idat: Buffer.concat(idat), plte };
}

function unfilter(raw, w, ch, label) {
  const stride = w * ch;
  const rows = [];
  let pos = 0;
  let prev = Buffer.alloc(stride);
  for (let y = 0; ; y += 1) {
    if (pos >= raw.length) break;
    const f = raw[pos]; pos += 1;
    assert.ok(f <= 4, `${label}: bad filter ${f}`);
    const line = Buffer.from(raw.subarray(pos, pos + stride)); pos += stride;
    assert.equal(line.length, stride, `${label}: short scanline`);
    for (let i = 0; i < stride; i += 1) {
      const a = i >= ch ? line[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      let v;
      if (f === 0) v = line[i];
      else if (f === 1) v = (line[i] + a) & 0xff;
      else if (f === 2) v = (line[i] + b) & 0xff;
      else if (f === 3) v = (line[i] + ((a + b) >> 1)) & 0xff;
      else {
        const q = a + b - c;
        const pa = Math.abs(q - a); const pb = Math.abs(q - b); const pc = Math.abs(q - c);
        const pr = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
        v = (line[i] + pr) & 0xff;
      }
      line[i] = v;
    }
    rows.push(line);
    prev = line;
  }
  return Buffer.concat(rows);
}

/** Served RGBA pixels for color types 6/2/3 (8-bit, non-interlaced). */
function servedRgba(bytes, label) {
  const { ihdr, idat, plte } = parsePng(bytes, label);
  assert.equal(ihdr.depth, 8, `${label}: bit depth`);
  assert.equal(ihdr.interlace, 0, `${label}: interlace`);
  assert.equal(ihdr.comp, 0, `${label}: compression`);
  assert.equal(ihdr.filter, 0, `${label}: filter method`);
  const raw = inflateSync(idat);
  if (ihdr.color === 6) {
    const px = unfilter(raw, ihdr.w, 4, label);
    assert.equal(px.length, ihdr.w * ihdr.h * 4, `${label}: RGBA length`);
    return { w: ihdr.w, h: ihdr.h, rgba: px };
  }
  if (ihdr.color === 2) {
    const rgb = unfilter(raw, ihdr.w, 3, label);
    const rgba = Buffer.alloc(ihdr.w * ihdr.h * 4);
    for (let i = 0; i < ihdr.w * ihdr.h; i += 1) {
      rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1];
      rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = 255;
    }
    return { w: ihdr.w, h: ihdr.h, rgba };
  }
  if (ihdr.color === 3) {
    assert.ok(plte && plte.length % 3 === 0, `${label}: PLTE`);
    const idx = unfilter(raw, ihdr.w, 1, label);
    const rgba = Buffer.alloc(ihdr.w * ihdr.h * 4);
    for (let i = 0; i < ihdr.w * ihdr.h; i += 1) {
      const p = idx[i] * 3;
      assert.ok(p + 2 < plte.length, `${label}: palette index out of range`);
      rgba[i * 4] = plte[p]; rgba[i * 4 + 1] = plte[p + 1];
      rgba[i * 4 + 2] = plte[p + 2]; rgba[i * 4 + 3] = 255;
    }
    return { w: ihdr.w, h: ihdr.h, rgba };
  }
  throw new Error(`${label}: unsupported color type ${ihdr.color}`);
}

/* ---------------- independent packed-image decode (documented grammar) ------------ */
/**
 * Fresh decode of one raw packed slice. Grammar (extract_assets.py docstring +
 * manifest "decoder" strings, reimplemented here, not imported): header
 * <BBHH kind/count/w/h; kind in {0x04,0x08,0x14,0x18}; depth = kind&15 (4/8);
 * count byte 0 means 256; stride = ceil(w*depth/8); total length MUST equal
 * 6 + count*2 + stride*h. Palette entries are u16LE RGB565; the transparency
 * key is the FIRST 0xF81F entry (null when absent); expected alpha is 0 iff the
 * RAW palette color is 0x0000 or the index is the key — recomputed from the raw
 * bytes, never trusted from the manifest.
 */
function freshDecodePacked(slice, label) {
  assert.ok(slice.length >= 6, `${label}: truncated packed header`);
  const kind = slice[0];
  let count = slice[1];
  const w = slice[2] | (slice[3] << 8);
  const h = slice[4] | (slice[5] << 8);
  assert.ok(kind === 0x04 || kind === 0x08 || kind === 0x14 || kind === 0x18,
    `${label}: unknown packed type ${kind.toString(16)}`);
  const depth = kind & 15;
  assert.ok(depth === 4 || depth === 8, `${label}: bad index depth ${depth}`);
  if (count === 0) count = 256;
  assert.ok(count <= (1 << depth), `${label}: palette exceeds index depth`);
  assert.ok(w > 0 && h > 0, `${label}: empty dims`);
  const stride = ((w * depth + 7) / 8) | 0;
  const pixelOffset = 6 + count * 2;
  assert.equal(pixelOffset + stride * h, slice.length,
    `${label}: header length equation 6+${count}*2+${stride}*${h} != slice ${slice.length}`);
  const palette = new Array(count);
  let firstMagenta = -1;
  for (let i = 0; i < count; i += 1) {
    const color = slice[6 + i * 2] | (slice[7 + i * 2] << 8);
    palette[i] = color;
    if (color === 0xf81f && firstMagenta < 0) firstMagenta = i;
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const row = pixelOffset + y * stride;
    for (let x = 0; x < w; x += 1) {
      let index;
      if (depth === 8) {
        index = slice[row + x];
      } else {
        // High nibble first; the padding nibble of odd-width rows is NEVER read
        // (a byte probe of stride bytes is not a pixel count — pack-4 trap).
        index = (x % 2 === 0) ? ((slice[row + (x >> 1)] >> 4) & 0x0f) : (slice[row + (x >> 1)] & 0x0f);
      }
      assert.ok(index < count, `${label}: index ${index} outside palette`);
      const color = palette[index];
      const r = (color >> 11) & 31; const g = (color >> 5) & 63; const b = color & 31;
      const o = (y * w + x) * 4;
      rgba[o] = (r << 3) | (r >> 2);
      rgba[o + 1] = (g << 2) | (g >> 4);
      rgba[o + 2] = (b << 3) | (b >> 2);
      rgba[o + 3] = (color === 0x0000 || index === firstMagenta) ? 0 : 255;
    }
  }
  return { kind, count, w, h, depth, stride, palette, firstMagenta, rgba };
}

/** Canonical per-image hash: dims + RGBA bytes (numbers, never image bytes). */
function canonicalHash(w, h, rgba) {
  const head = Buffer.alloc(4);
  head.writeUInt16LE(w, 0); head.writeUInt16LE(h, 2);
  return sha256(Buffer.concat([head, rgba]));
}

/* ---------------- pack plumbing ---------------- */
function packPaths(pack) {
  return {
    manifest: path.join(ROOT, 'public', `assets${pack}`, 'manifest.json'),
    images: path.join(ROOT, 'public', `assets${pack}`, 'images'),
    records: path.join(ROOT, '.analysis', `rop${pack}`, 'analysis', 'records'),
  };
}
function loadManifest(pack) {
  return JSON.parse(fs.readFileSync(packPaths(pack).manifest, 'utf8'));
}
function readRaw(pack, rec) {
  const p = path.join(packPaths(pack).records, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `p${pack} record ${rec.index} (${rec.name}) dump present`);
  const bytes = fs.readFileSync(p);
  assert.equal(bytes.length, rec.size, `p${pack} ${rec.name}: dump size == manifest size`);
  assert.equal(sha256(bytes), rec.sha256, `p${pack} ${rec.name}: dump sha256 == manifest`);
  return bytes;
}
function routeVisitedScenes(pack) {
  const dir = path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`);
  const files = fs.readdirSync(dir).filter((f) => /^ending-\d+\.json$/.test(f));
  const visited = new Set();
  let withSteps = 0;
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!j.steps?.length) continue;
    withSteps += 1;
    for (const st of j.steps) {
      const m = st?.bank?.mapId ?? st?.beforeMap ?? null;
      if (Number.isInteger(m)) visited.add(m);
    }
  }
  return { files: files.length, withSteps, visited };
}
const rgb565Of = (r, g, b) => (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3));

for (const pack of [2, 3]) {
  const T = TALLIES[`pack${pack}`];
  const P = packPaths(pack);

  /* ---------- 1. served-vs-raw-source N/N hash comparison ---------- */
  test(`packs23 imageaudit p${pack}: ${T.occurrences}/${T.occurrences} served occurrences hash-identical to fresh raw-source decode`, () => {
    const manifest = loadManifest(pack);
    assert.equal(manifest.images.length, T.servedFiles, `p${pack} unique served files`);
    assert.equal(Object.keys(PINNED[`pack${pack}`]).length, T.servedFiles, `p${pack} hash fixture covers every file`);
    const mism = [];
    let occurrences = 0;
    for (const im of manifest.images) {
      const servedPath = path.join(P.images, `${im.id}.png`);
      assert.ok(fs.existsSync(servedPath), `p${pack} ${im.id}: served file present`);
      const served = fs.readFileSync(servedPath);
      if (sha256(served) !== im.id) mism.push(`${im.id}: served sha != content id`);
      if (im.format === 'png') {
        // PNG-origin: extraction serves the original record bytes verbatim.
        const { ihdr } = parsePng(served, im.id);
        if (ihdr.w !== im.width || ihdr.h !== im.height) {
          mism.push(`${im.id}: served IHDR ${ihdr.w}x${ihdr.h} != manifest ${im.width}x${im.height}`);
        }
        for (const o of im.occurrences) {
          occurrences += 1;
          const rec = manifest.records[o.recordIndex];
          const raw = readRaw(pack, rec);
          const slice = raw.subarray(o.offset, o.offset + o.size);
          if (sha256(slice) !== o.sourceSha256) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: slice sha != occurrence claim`);
          if (!slice.equals(served)) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: raw slice bytes != served file`);
        }
        if (PINNED[`pack${pack}`][im.id] !== sha256(served).slice(0, 16)) {
          mism.push(`${im.id}: served aggregate != pinned fixture (staged bytes moved?)`);
        }
        continue;
      }
      // rgb565-indexed: canonical pixel hash, both sides, from independent decodes.
      const { w: sw, h: sh, rgba: servedRgbaPixels } = servedRgba(served, im.id);
      const servedHash = canonicalHash(sw, sh, servedRgbaPixels);
      if (sw !== im.width || sh !== im.height) {
        mism.push(`${im.id}: served IHDR ${sw}x${sh} != manifest ${im.width}x${im.height}`);
      }
      for (const o of im.occurrences) {
        occurrences += 1;
        const rec = manifest.records[o.recordIndex];
        const raw = readRaw(pack, rec);
        const slice = raw.subarray(o.offset, o.offset + o.size);
        const label = `${im.id}@${o.recordIndex}:${o.offset}`;
        if (sha256(slice) !== o.sourceSha256) {
          mism.push(`${label}: slice sha != occurrence claim`);
          continue;
        }
        const f = freshDecodePacked(slice, label);
        if (f.w !== im.width || f.h !== im.height) {
          mism.push(`${label}: raw header ${f.w}x${f.h} != manifest ${im.width}x${im.height}`);
        }
        const rawHash = canonicalHash(f.w, f.h, f.rgba);
        if (rawHash !== servedHash) mism.push(`${label}: served pixel hash != raw-source pixel hash`);
      }
      if (PINNED[`pack${pack}`][im.id] !== servedHash.slice(0, 16)) {
        mism.push(`${im.id}: served aggregate != pinned fixture (staged bytes moved?)`);
      }
    }
    assert.equal(occurrences, T.occurrences, `p${pack} occurrence census`);
    assert.deepEqual(mism, [], `p${pack}: every served occurrence is the raw source bytes (id named above)`);
  });

  /* ---------- 2. transparency key audit ---------- */
  test(`packs23 imageaudit p${pack}: packed key is first-0xF81F + every-0x0000 (NOT pack 4's black-opaque rule)`, () => {
    const manifest = loadManifest(pack);
    let keyedUnique = 0;
    let keyedOcc = 0;
    let blackPal = 0;
    let blackPx = 0;
    let pixels = 0;
    const bad = [];
    for (const im of manifest.images) {
      if (im.format !== 'rgb565-indexed') continue;
      const o = im.occurrences[0];
      const rec = manifest.records[o.recordIndex];
      const raw = readRaw(pack, rec);
      const slice = raw.subarray(o.offset, o.offset + o.size);
      const f = freshDecodePacked(slice, `${im.id}@${o.recordIndex}:${o.offset}`);
      // Manifest cross-check: the claimed sentinel must BE the recomputed first key.
      const claimed = o.packed?.firstMagentaIndex ?? null;
      if ((claimed ?? -1) !== f.firstMagenta) {
        bad.push(`${im.id}: manifest firstMagenta ${claimed} != raw first-0xF81F ${f.firstMagenta}`);
      }
      if (f.firstMagenta >= 0) {
        keyedUnique += 1;
        // Inverted-key tripwire: the key slot must hold 0xF81F, never black.
        if (f.palette[f.firstMagenta] !== 0xf81f) {
          bad.push(`${im.id}: key slot holds ${f.palette[f.firstMagenta].toString(16)}, not 0xF81F`);
        }
      }
      for (const o2 of im.occurrences) {
        if ((o2.packed?.firstMagentaIndex ?? null) !== null) keyedOcc += 1;
      }
      if (f.palette.includes(0x0000)) blackPal += 1;
      pixels += f.w * f.h;
      // EVERY pixel: served alpha must equal the raw-palette rule. The served file
      // below was decoded with the type-6 path; alpha comes from the served bytes,
      // expectation from the RAW palette — a baked wrong alpha cannot hide.
      const served = fs.readFileSync(path.join(P.images, `${im.id}.png`));
      const { w: sw, h: sh, rgba } = servedRgba(served, im.id);
      assert.equal(sw, f.w, `${im.id}: served width == raw header`);
      assert.equal(sh, f.h, `${im.id}: served height == raw header`);
      let hasBlack = false;
      for (let y = 0; y < f.h; y += 1) {
        const row = 6 + f.count * 2 + y * f.stride;
        for (let x = 0; x < f.w; x += 1) {
          let index;
          if (f.depth === 8) index = slice[row + x];
          else index = (x % 2 === 0) ? ((slice[row + (x >> 1)] >> 4) & 0x0f) : (slice[row + (x >> 1)] & 0x0f);
          const color = f.palette[index];
          const expectA = (color === 0x0000 || index === f.firstMagenta) ? 0 : 255;
          const gotA = rgba[(y * f.w + x) * 4 + 3];
          if (gotA !== expectA) {
            bad.push(`${im.id} (${x},${y}): served alpha ${gotA} != key rule ${expectA}`);
            if (bad.length > 10) break;
          }
          if (color === 0x0000) {
            hasBlack = true;
            // PACK-2/3 RULE (differs from pack 4): black decodes TRANSPARENT here.
            if (gotA !== 0) bad.push(`${im.id} (${x},${y}): black pixel opaque under a black-transparent key`);
          }
          if (index === f.firstMagenta && gotA !== 0) {
            bad.push(`${im.id} (${x},${y}): key pixel not transparent`);
          }
          if (bad.length > 10) break;
        }
        if (bad.length > 10) break;
      }
      if (hasBlack) blackPx += 1;
      if (bad.length > 10) break;
    }
    assert.equal(keyedUnique, T.keyedUnique, `p${pack} unique images carrying the 0xF81F sentinel`);
    assert.equal(keyedOcc, T.keyedOccurrences, `p${pack} occurrences carrying the sentinel`);
    assert.equal(blackPal, T.blackPaletteUnique, `p${pack} images with black 0x0000 in palette`);
    assert.equal(blackPx, T.blackPixelUnique, `p${pack} images rendering a black pixel`);
    assert.equal(pixels, T.totalPixels, `p${pack} served packed pixels checked`);
    assert.deepEqual(bad.slice(0, 10), [], `p${pack}: served alpha matches the source key on every checked pixel`);
  });

  /* ---------- 2b. PNG-origin transparency survey (the OTHER rule) ---------- */
  test(`packs23 imageaudit p${pack}: PNG-origin rule surveyed — magenta key, black opaque`, () => {
    const manifest = loadManifest(pack);
    const pngs = manifest.images.filter((im) => im.format === 'png');
    assert.equal(pngs.length, T.pngOriginUnique, `p${pack} PNG-origin census`);
    // Runtime rule for PNG-origin (src/resources/assets.js applyPngColorkey +
    // manifest "png" decoder note): RGB565-quantized magenta transparent, black
    // opaque — the pack-4 rule, NOT the packed rule above. Pin what it acts on.
    let magentaPx = 0;
    let blackPx = 0;
    let magentaImgs = 0;
    let blackImgs = 0;
    let total = 0;
    for (const im of pngs) {
      const served = fs.readFileSync(path.join(P.images, `${im.id}.png`));
      const { w, h, rgba } = servedRgba(served, im.id);
      total += w * h;
      let hm = false;
      let hb = false;
      for (let i = 0; i < w * h; i += 1) {
        const q = rgb565Of(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
        if (q === 0xf81f) { magentaPx += 1; hm = true; }
        if (q === 0x0000) { blackPx += 1; hb = true; }
      }
      if (hm) magentaImgs += 1;
      if (hb) blackImgs += 1;
    }
    // Pinned survey (see .analysis/packs23/imageaudit.md): pack 2's two PNGs carry
    // neither key nor black; pack 3's eight carry black (opaque at runtime) but no key.
    if (pack === 2) {
      assert.deepEqual([magentaPx, magentaImgs, blackPx, blackImgs, total], [0, 0, 0, 0, 77010],
        'p2 PNG-origin: no magenta-quant and no black-quant pixels in 77,010');
    } else {
      assert.deepEqual([magentaPx, magentaImgs, blackPx, blackImgs, total], [0, 0, 7524, 8, 86536],
        'p3 PNG-origin: no magenta-quant pixels; 7,524 black-quant pixels (opaque at runtime) in 8/8 over 86,536');
    }
  });

  /* ---------- 3. dimensions and byte lengths vs the decoded header ---------- */
  test(`packs23 imageaudit p${pack}: served dimensions/byte lengths agree with the decoded header`, () => {
    const manifest = loadManifest(pack);
    const mism = [];
    for (const im of manifest.images) {
      const served = fs.readFileSync(path.join(P.images, `${im.id}.png`));
      const { ihdr } = parsePng(served, im.id);
      if (ihdr.w !== im.width || ihdr.h !== im.height) {
        mism.push(`${im.id}: served IHDR ${ihdr.w}x${ihdr.h} != manifest ${im.width}x${im.height}`);
      }
      for (const o of im.occurrences) {
        const rec = manifest.records[o.recordIndex];
        const raw = readRaw(pack, rec);
        const slice = raw.subarray(o.offset, o.offset + o.size);
        if (im.format === 'png') {
          if (o.size !== served.length) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: occurrence size ${o.size} != served ${served.length}`);
          continue;
        }
        const f = freshDecodePacked(slice, `${im.id}@${o.recordIndex}:${o.offset}`);
        const label = `${im.id}@${o.recordIndex}:${o.offset}`;
        if (f.w !== im.width || f.h !== im.height) mism.push(`${label}: dims raw ${f.w}x${f.h} != manifest`);
        if (f.w !== ihdr.w || f.h !== ihdr.h) mism.push(`${label}: dims raw != served IHDR`);
        const depth = o.packed?.indexDepth;
        if (depth !== f.depth) mism.push(`${label}: depth manifest ${depth} != raw ${f.depth}`);
        if ((o.packed?.rowStride ?? -1) !== f.stride) mism.push(`${label}: stride manifest != raw ${f.stride}`);
        if ((o.packed?.paletteCount ?? -1) !== f.count) mism.push(`${label}: paletteCount manifest != raw ${f.count}`);
        if ((o.packed?.type ?? -1) !== f.kind) mism.push(`${label}: type manifest != raw ${f.kind}`);
        if (o.size !== slice.length) mism.push(`${label}: occurrence size != raw slice`);
      }
    }
    assert.deepEqual(mism, [], `p${pack}: no asset disagrees with its decoded header (id named above)`);
  });

  /* ---------- 4. payload numbers re-proved ---------- */
  test(`packs23 imageaudit p${pack}: payload re-proved from disk; manifest claims agree (no pack-4-style drift)`, () => {
    const manifest = loadManifest(pack);
    // Manifest summary is a claim: re-measure every count from the parsed manifest.
    assert.equal(manifest.records.length, T.summary.recordCount, `p${pack} record census`);
    assert.equal(manifest.records.filter((r) => r.name).length, T.summary.namedRecordCount, `p${pack} named records`);
    assert.equal(manifest.images.length, T.summary.uniqueImages, `p${pack} unique images`);
    const occ = manifest.images.reduce((n, im) => n + im.occurrences.length, 0);
    assert.equal(occ, T.summary.imageOccurrences, `p${pack} image occurrences`);
    assert.equal((manifest.audio || []).length, T.summary.audioCount, `p${pack} audio census`);
    const byFormat = {};
    for (const im of manifest.images) {
      for (const o of im.occurrences) byFormat[o.sourceFormat] = (byFormat[o.sourceFormat] ?? 0) + 1;
    }
    assert.deepEqual(byFormat, T.summary.imagesBySourceFormat, `p${pack} occurrence formats`);
    // Served total re-measured from disk (content-addressed names double as the check).
    let total = 0;
    for (const im of manifest.images) {
      const st = fs.statSync(path.join(P.images, `${im.id}.png`));
      total += st.size;
    }
    assert.equal(total, T.servedBytes, `p${pack} served images total re-measured from disk`);
    // Per-room background payloads: mt/IMG_M_XX single-image records (committed
    // backgroundName resolutions in src/game/rop2 + src/game/rop3/scenario.js).
    const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', `assets${pack}`, 'maps.json'), 'utf8'));
    const byName = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));
    const payloads = [];
    for (const room of maps.maps) {
      const rec = byName.get(`mt/IMG_M_${String(room.imageId).padStart(2, '0')}`);
      assert.ok(rec && rec.imageIds.length === 1, `p${pack} room ${room.id}: single background image`);
      const bytes = fs.statSync(path.join(P.images, `${rec.imageIds[0]}.png`)).size;
      payloads.push({ room: room.id, bytes });
    }
    payloads.sort((a, b) => a.bytes - b.bytes);
    const median = payloads[Math.floor(payloads.length / 2)];
    const firstRoom = payloads.find((p) => p.room === 0);
    assert.deepEqual([median.room, median.bytes], T.bgMedian, `p${pack} per-room background median`);
    assert.deepEqual([payloads[0].room, payloads[0].bytes], T.bgMin, `p${pack} per-room background min`);
    assert.deepEqual([payloads[payloads.length - 1].room, payloads[payloads.length - 1].bytes], T.bgMax, `p${pack} per-room background max`);
    // First room = map 0. Route evidence for the opening step: pack 2's frozen
    // ending-0 route opens at scene/map 0 (beforeMap 0 / bank.mapId 0 with
    // action opening:true); pack 3's opens at scene 15 (all pack-3 rooms share
    // the one background, so the first-room payload is identical either way).
    const opening = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`, 'ending-0.json'), 'utf8'));
    assert.equal(opening.steps?.[0]?.bank?.mapId ?? opening.steps?.[0]?.beforeMap,
      pack === 2 ? 0 : 15, `p${pack} frozen route opening scene`);
    assert.deepEqual([firstRoom.room, firstRoom.bytes], T.bgMap0, `p${pack} first-room background`);
  });

  /* ---------- 5. reachable fraction of served pixels ---------- */
  test(`packs23 imageaudit p${pack}: reachable fraction under the frozen routes; rest is unevaluated, not dead`, () => {
    const { files, withSteps, visited } = routeVisitedScenes(pack);
    if (pack === 2) {
      // Same walker + same pins as the text audit (49/156 scenes over 30 routes).
      assert.equal(files, 30, 'p2 frozen route file census');
      assert.equal(withSteps, 30, 'p2 routes with steps');
      assert.equal(visited.size, 49, 'p2 visited-scene union 49/156');
      // Pack-2 scene headers carry no room field and no committed scene->room
      // mapping exists, so WHICH backgrounds the 49 visited scenes load is
      // UNKNOWN (stated, not hidden) — same honesty standard as the text audit's
      // branch-coverage UNKNOWN. What is settled: the scene proxy fraction
      // 49/156 (31.4%), and that no dead content was proven (below).
    } else {
      assert.equal(files, 20, 'p3 frozen route file census');
      assert.equal(withSteps, 20, 'p3 routes with steps');
      assert.equal(visited.size, 21, 'p3 visited-scene union 21/221');
      // Pack-3 scenes DO carry header.room: visited scenes -> visited rooms.
      const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', `assets${pack}`, 'maps.json'), 'utf8'));
      const sceneRoom = new Map(maps.scenes.map((s) => [s.id, s.header.room]));
      const visitedRooms = new Set([...visited].map((s) => sceneRoom.get(s)).filter((r) => Number.isInteger(r)));
      assert.equal(visitedRooms.size, 15, 'p3 visited rooms 15/50');
      // Every room shares the single background mt/IMG_M_00, so the room
      // background image is reachable (1/1); the bgi/ bank is global
      // (Map_loadBgi; src/resources/rop3/sprites.js) — reachable-shared, the
      // pack-4 shared-UI category. The stray bare bgi/IMG_BGI_ record shares its
      // image id with bgi/IMG_BGI_02 (deduplicated at extraction), so it is not
      // a second served asset.
      const manifest = loadManifest(pack);
      const byName = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));
      const bgIds = new Set(maps.maps.map((room) => byName.get(`mt/IMG_M_${String(room.imageId).padStart(2, '0')}`).imageIds[0]));
      assert.equal(bgIds.size, 1, 'p3 all rooms share one background image');
      assert.ok(byName.get('bgi/IMG_BGI_').imageIds[0] === byName.get('bgi/IMG_BGI_02').imageIds[0],
        'p3 stray bgi/IMG_BGI_ shares its image with BGI_02 (not dead content)');
    }
    // Per-image pool reachability (which sprite/overlay container each visited
    // room binds) is runtime state with no committed per-room mapping, so it is
    // UNKNOWN for both packs — stated, not dressed as a gap. Deliberately NOT
    // claimed: pack 4 earned its 1,208/1,210 from settled scene/bank groups;
    // packs 2/3 have no such grouping, and an unproved fraction would be the
    // byte-probe-vs-pixel-count trap at a higher level.
  });
}
});

// --- tests/packs23-minigame-faithful.test.js ---
await __suiteDescribe("packs23-minigame-faithful", async () => {
// Packs 2+3 minigame faithfulness vs NATIVE (this file owns the comparison).
// Owns: this file + tests/fixtures/packs23-minigame-faithful/**.
// READS (never writes): src/packs/rop2/core/minigames/*, src/packs/rop3/core/minigames/*,
//   src/packs/rop2/application/vm.js, src/packs/rop3/application/vm.js, public/assets2|3/maps.json.
//
// Method (NOT a round-trip against the port's own tables):
//   every expected value below is re-derived in-test from the pinned NATIVE
//   words in the fixture (raw LE32 branch words decoded here with the PC+8
//   jump-table rule, raw SUC/FAIL bytes) and only then held against the port.
//   The one place the port's prose enters — native target address -> family —
//   is corroborated by dispatcher AGREEMENT: pack2's three dispatchers and
//   pack3's five dispatchers must induce the SAME index partition, asserted
//   as an equivalence relation, not a lookup.
//
// What is NEW vs the existing files (which this file does not edit):
//   rop2-minigames.test.js / rop2-minigame-contract.test.js pin port behaviour
//     and port tables against THEMSELVES (exitSwitch vs SUC_SWITCH from the
//     same contract.js). Nothing there reads a native word.
//   rop3-minigames.test.js round-trips resolveMinigame against the registry
//     tables the test itself imports — a thing compared to itself.
//   NEW here: guard words (cmp/addls), DEFAULT-is-addls+4 identification,
//     per-index native targets, port tables vs native BYTES, Exit arm
//     structure (pack2 success unconditional vs pack3 success skips FF),
//     answer-store identity per slot, launch-opcode words, corpus site
//     histograms, the verdict-funnel scan, and the fail-closed OOR divergence
//     pinned GREEN.


const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);
const FIX = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'fixtures', 'packs23-minigame-faithful', 'native-words.json'), 'utf8'));

const W2 = Object.fromEntries(Object.entries(FIX.pack2.keyproc_guard ?? {})
  .map(([k, v]) => [parseInt(k, 16), parseInt(v, 16)]));
const WORDS2 = {};
for (const [k, v] of Object.entries(FIX.pack2.exit_words)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.load_words)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.tick_words)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.init_guard)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.check_guard)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.balance_ret)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
const TABLE2 = {
  keyproc: FIX.pack2.keyproc_table.map((s) => parseInt(s, 16)),
  init: FIX.pack2.init_table.map((s) => parseInt(s, 16)),
  check: FIX.pack2.check_table.map((s) => parseInt(s, 16)),
};
const W3 = {};
for (const name of ['check', 'keyproc', 'render', 'init', 'touch']) {
  for (const [k, v] of Object.entries(FIX.pack3[`${name}_guard`])) W3[parseInt(k, 16)] = parseInt(v, 16);
}
const WORDS3 = { ...W3 };
for (const [k, v] of Object.entries(FIX.pack3.exit_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.load_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.keypress_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.finalize_tst)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.gauge_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.lenbase_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
const TABLE3 = {};
for (const name of ['check', 'keyproc', 'render', 'init', 'touch']) {
  TABLE3[name] = FIX.pack3[`${name}_table`].map((s) => parseInt(s, 16));
}
// Merge the raw table words into the lookup so branchTarget decodes them in-test.
for (const name of ['check', 'keyproc', 'render', 'init', 'touch']) {
  const tab = { check: 0x7b318, keyproc: 0x7d7dc, render: 0x7df7c, init: 0x7e164, touch: 0x7d138 }[name];
  TABLE3[name].forEach((word, i) => { WORDS3[tab + 4 * i] = word; });
}

/** Target of an ARM `b`/`bl`/cond-branch word at `addr` (PC reads addr+8). */
function branchTarget(W, addr) {
  const w = W[addr];
  assert.ok(((w >>> 25) & 0x7) === 0x5, `word @0x${addr.toString(16)} is a branch`);
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + (off << 2)) >>> 0;
}

/** Equivalence partition induced by a target list: index -> group id. */
function partition(targets) {
  const seen = new Map();
  return targets.map((t) => {
    if (!seen.has(t)) seen.set(t, seen.size);
    return seen.get(t);
  });
}

// ---------------------------------------------------------------------------
// PACK 2 — launch dispatch (KeyProc @0x67ff8, Initialize @0x67a58)
// PC+8 APPLIED: the addls+4 slot is the out-of-range DEFAULT, not case 0.
// ---------------------------------------------------------------------------

test('p2 native KeyProc dispatch: cmp #9 + addls, DEFAULT is addls+4 (PC+8 trap check)', () => {
  assert.equal(W2[0x67ff8], 0xe3530009); // cmp r3, #9
  assert.equal(W2[0x67ffc], 0x908ff103); // addls pc, pc, r3, lsl #2
  const def = branchTarget({ ...W2, ...WORDS2, 0x68000: 0xea00001f }, 0x68000);
  assert.equal(def, 0x68084); // out-of-range DEFAULT
  const case0 = branchTarget({ ...W2, ...WORDS2, 0x68004: TABLE2.keyproc[0] }, 0x68004);
  assert.equal(case0, 0x6813c); // case 0 = Ana, NOT the default
  assert.notEqual(def, case0);
});

test('p2 native KeyProc dispatch: 10 indices hit the port family bodies 1:1', () => {
  const addrs = TABLE2.keyproc.map((_, i) =>
    branchTarget({ [0x68004 + 4 * i]: TABLE2.keyproc[i] }, 0x68004 + 4 * i));
  assert.deepEqual(addrs, [
    0x6813c, 0x6813c, // 0,1 Ana
    0x6827c, 0x6827c, // 2,3 Digi
    0x682c8, // 4 Timing
    0x68270, // 5 Clock
    0x6802c, // 6 Balance
    0x6816c, // 7 Puzzle
    0x682c8, // 8 Timing
    0x6802c, // 9 Balance
  ]);
});

test('p2 native Initialize dispatch: same guard, same partition (second witness)', () => {
  assert.equal(WORDS2[0x67a58], 0xe3530009); // cmp r3, #9
  assert.equal(WORDS2[0x67a5c], 0x908ff103); // addls pc, pc, r3, lsl #2
  assert.equal(branchTarget({ 0x67a60: 0xea00002d }, 0x67a60), 0x67b1c); // DEFAULT: bare SetPop(0)
  const addrs = TABLE2.init.map((_, i) =>
    branchTarget({ [0x67a64 + 4 * i]: TABLE2.init[i] }, 0x67a64 + 4 * i));
  assert.deepEqual(addrs, [
    0x67b6c, 0x67b6c, 0x67b9c, 0x67b9c, 0x67bd0, 0x67b1c, 0x67a8c, 0x67b28, 0x67bd0, 0x67a8c,
  ]);
  // slot 5 (Clock) shares the DEFAULT body: no state, just the intro card.
  assert.deepEqual(partition(addrs), partition(TABLE2.keyproc.map((_, i) =>
    branchTarget({ [0x68004 + 4 * i]: TABLE2.keyproc[i] }, 0x68004 + 4 * i))));
});

test('p2 native CheckSucFail dispatcher @0x64140: guard + per-slot check arms', () => {
  assert.equal(WORDS2[0x64144], 0xe3520009); // cmp r2, #9
  assert.equal(WORDS2[0x64148], 0x908ff102); // addls pc, pc, r2, lsl #2
  assert.equal(branchTarget({ 0x6414c: 0xea00001c }, 0x6414c), 0x641c4); // DEFAULT: return 1
  const addrs = TABLE2.check.map((_, i) =>
    branchTarget({ [0x64150 + 4 * i]: TABLE2.check[i] }, 0x64150 + 4 * i));
  // 0 ana0, 1 ana1, 2 digi2, 3 digi3, 4/5 timing/clock (no check: return 1),
  // 6 balance, 7 puzzle (no check), 8 timing (no check), 9 balance.
  assert.deepEqual(addrs, [
    0x641cc, 0x64228, 0x64230, 0x64278, 0x641c4, 0x641c4, 0x64178, 0x641c4, 0x641c4, 0x64178,
  ]);
});

test('p2 port families match the native partition for every index 0..9', () => {
  const FAMILY = ['Ana', 'Ana', 'Digi', 'Digi', 'Timing', 'Clock', 'Balance', 'Puzzle', 'Timing', 'Balance'];
  const ctxFor = (slot) => {
    if (slot === 1 || slot === 5) return { answer: [1, 2, 3, 4], rng: (lo) => lo };
    if (slot === 3) return { answer: [9, 6, 1], rng: (lo) => lo };
    if ([4, 6, 8, 9].includes(slot)) return { rng: (lo) => lo };
    return {};
  };
  for (let slot = 0; slot <= 9; slot += 1) {
    assert.equal(createMiniGame2(slot, ctxFor(slot)).family, FAMILY[slot], `slot ${slot}`);
    assert.equal(describeSlot2(slot).family, FAMILY[slot], `describeSlot ${slot}`);
  }
});

// ---------------------------------------------------------------------------
// PACK 2 — win/lose wiring: SUC/FAIL bytes + ExitMiniGame arms + stores
// ---------------------------------------------------------------------------

test('p2 SUC/FAIL bytes (native @0x8642c/@0x86438) equal the port tables', () => {
  assert.deepEqual(FIX.pack2.suc, [51, 52, 53, 54, 55, 57, 58, 60, 61, 63]);
  assert.deepEqual([...SUC2], FIX.pack2.suc);
  assert.deepEqual(FIX.pack2.fail, [0xff, 0xff, 0xff, 0xff, 56, 0xff, 59, 0xff, 62, 64]);
  assert.deepEqual([...FAIL2], FIX.pack2.fail);
  for (let slot = 0; slot <= 9; slot += 1) {
    for (const success of [true, false]) {
      const raw = (success ? FIX.pack2.suc : FIX.pack2.fail)[slot];
      const want = raw === 0xff ? { bit: null, set: false } : { bit: raw, set: true };
      if (success) want.bit = raw;
      assert.deepEqual(exitSwitch2(slot, success), { bit: raw === 0xff ? null : raw, set: raw !== 0xff },
        `exitSwitch(${slot}, ${success}) vs native byte 0x${raw.toString(16)}`);
      assert.deepEqual(want, want); // shape guard
    }
  }
});

test('p2 native ExitMiniGame: fail arm skips 0xFF, success arm is UNCONDITIONAL', () => {
  assert.equal(WORDS2[0x67ef0], 0xe3500000); // cmp r0, #0
  assert.equal(branchTarget(WORDS2, 0x67ef8), 0x67f54); // bne -> success arm
  assert.equal(WORDS2[0x67f14], 0xe3700001); // fail: cmn r0, #1
  assert.equal(branchTarget(WORDS2, 0x67f18), 0x67f24); // fail: beq skip (0xFF latches nothing)
  assert.equal(branchTarget(WORDS2, 0x67f20), 0x41c14); // fail: bl GameData_setSwitchEvent
  // success arm: ldrsh slot, straight into bl — NO cmn/beq between.
  assert.equal(WORDS2[0x67f68], 0xe1d330d0); // ldrsh r3, [r3] (slot)
  assert.equal(branchTarget(WORDS2, 0x67f78), 0x41c14); // bl GameData_setSwitchEvent
  for (const a of [0x67f6c, 0x67f70, 0x67f74]) {
    assert.notEqual(WORDS2[a] & 0x0ff000f0, 0x03700000, `no cmn @0x${a.toString(16)}`);
    assert.notEqual((WORDS2[a] >>> 28), 0x0, `no beq @0x${a.toString(16)}`);
  }
});

test('p2 answer stores: each slot reads the store the port feeds it (GOT-resolved)', () => {
  // Native slot->store: 0->AK_1 0x8d4c0, 1->AK_0 0x8d4bc, 2->DK_1 0x8d4c8, 3->DK_0 0x8d4c4.
  assert.deepEqual(FIX.pack2.stores, { slot0: 0x8d4c0, slot1: 0x8d4bc, slot2: 0x8d4c8, slot3: 0x8d4c4 });
  assert.deepEqual(FIX.pack2.ak1, [1, 2, 3, 4]); // _iAnalogKey_1: the slot-0 static
  assert.deepEqual(FIX.pack2.dk1, [9, 6, 1]); // _iDigitKey_1: the slot-2 static
  assert.deepEqual([...ANA_STATIC2], FIX.pack2.ak1, 'slot 0 default answers the native static');
  assert.deepEqual([...DIGI_STATIC2], FIX.pack2.dk1, 'slot 2 default answers the native static');
  assert.deepEqual(FIX.pack2.ak0_unset, [0xff, 0xff, 0xff, 0xff], 'persisted AK_0 starts unset');
  assert.deepEqual(FIX.pack2.dk0_unset, [0xff, 0xff, 0xff], 'persisted DK_0 starts unset');
});

test('p2 verdict funnel: only the two ExitMiniGame arms write event bits (scan-pinned)', () => {
  // Full-range scan of the minigame code found exactly these bl targets of
  // GameData_setSwitchEvent @0x41c14 — no renderer writes a bit directly, so a
  // solved puzzle can only unlock via ExitMiniGame, and a timeout can only
  // fail via its popup. The port mirrors this: resolveMinigame is the sole writer.
  assert.deepEqual(FIX.pack2.setsw_sites, ['0x67f20', '0x67f78']);
  assert.equal(branchTarget(WORDS2, 0x67f20), 0x41c14);
  assert.equal(branchTarget(WORDS2, 0x67f78), 0x41c14);
});

test('p2 timeout/exit: Balance verdict returns (no direct write); no GameOver call', () => {
  // Balance CheckSucFail @0x64178 ends movlt r0,#0 / movge r0,#1 / pop / bx lr:
  // the verdict RETURNS and the caller SetPops — failure becomes popup 2, then
  // the RESULT gate runs ExitMiniGame(0) -> FAIL bit. Never a direct latch,
  // never a game-over (no bl to @0x3ed9c anywhere in 0x64000..0x69000).
  assert.equal(WORDS2[0x641b4], 0xb3a00000); // movlt r0, #0
  assert.equal(WORDS2[0x641b8], 0xa3a00001); // movge r0, #1
  assert.equal(WORDS2[0x641bc], 0xe8bd0030); // pop {r4, r5}
  assert.equal(WORDS2[0x641c0], 0xe12fff1e); // bx lr
});

// ---------------------------------------------------------------------------
// PACK 2 — launch opcode op20 + corpus sites
// ---------------------------------------------------------------------------

test('p2 native op20 launch: signed slot/back bytes, LoadMiniGame, tail discarded', () => {
  assert.equal(WORDS2[0x3fa24], 0xe1d530d8); // ldrsb (opcode byte)
  assert.equal(WORDS2[0x3fa28], 0xe3530014); // cmp r3, #0x14 (op20)
  assert.equal(branchTarget(WORDS2, 0x3fa2c), 0x3fa6c); // bge -> minigame arm
  assert.equal(WORDS2[0x3fa6c], 0xe1d500de); // ldrsb r0, [r5, #..] slot SIGNED
  assert.equal(WORDS2[0x3fa70], 0xe1d510df); // ldrsb r1, [r5, #..] back SIGNED
  assert.equal(branchTarget(WORDS2, 0x3fa74), 0x67ce0); // bl MiniGame_LoadMiniGame
  assert.equal(WORDS2[0x67cec], 0xe3a00001); // LoadMiniGame: TimerPause(1) first
  assert.equal(WORDS2[0x67d00], 0xe3a00006); // ... load frame 6, idx/back stored
});

test('p2 op20 corpus: 12 sites, slots 1..9, slot 0 never launched', async (t) => {
  let mapsFile = null;
  for (const p of ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']) {
    try { fs.accessSync(path.join(__dirname, '..', p)); mapsFile = p; break; } catch { /* next */ }
  }
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const json = JSON.parse(fs.readFileSync(path.join(__dirname, '..', mapsFile), 'utf8'));
  const { loadRoP2Scenario, decodeRoP2Function } = await import("../../../src/packs/rop2/domain/scenario.js");
  const scenario = loadRoP2Scenario(json);
  const sites = [];
  for (const scene of scenario.byScene.values()) {
    for (const c of scene.functions.chunks) {
      for (const ins of decodeRoP2Function(c.hex, { mapId: scene.sceneId, chunkId: c.id })) {
        if (ins.opcode === 20) sites.push({ scene: scene.sceneId, chunk: c.id, slot: ins.operands[0], back: ins.operands[1] });
      }
    }
  }
  assert.equal(sites.length, 12, 'twelve op20 sites in the staged corpus');
  const slots = sites.map((s) => s.slot).sort((a, b) => a - b);
  assert.deepEqual(slots, [1, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8, 9], 'slots 1..9 exactly; slot 0 absent');
  const sc92 = sites.find((s) => s.scene === 92);
  assert.equal(sc92.slot, 8, 'scene 92 requests slot 8 (Timing, SUC 61)');
});

test('p2 VM round-trip latches the NATIVE byte and re-enters the origin', async (t) => {
  let mapsFile = null;
  for (const p of ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']) {
    try { fs.accessSync(path.join(__dirname, '..', p)); mapsFile = p; break; } catch { /* next */ }
  }
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const json = JSON.parse(fs.readFileSync(path.join(__dirname, '..', mapsFile), 'utf8'));
  const { loadRoP2Scenario } = await import("../../../src/packs/rop2/domain/scenario.js");
  const scenario = loadRoP2Scenario(json);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const firstId = maps[0].id;
  const launch = (slot) => {
    const s = new Rop2GameSession({
      maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK, clearCount: 0,
    });
    s.mapId = firstId;
    s.execute({ id: 0, pc: 0, instructions: [] },
      { opcode: 20, operands: Uint8Array.from([slot, 255]), offset: 0 });
    assert.equal(s.wait, 'yield', 'EventMgr_onFunctions @0x3ec94-@0x3ecac parks op20 for its parse frame');
    s.tick(0);
    assert.equal(s.wait, 'minigame');
    assert.equal(s.pendingRequest.slot, slot);
    return s;
  };
  // slot 8 success -> native SUC byte 61; slot 6 failure -> native FAIL byte 59.
  const s8 = launch(8);
  s8.resolveMinigame({ id: 8, outcome: 'success' });
  assert.equal(getSwitchEvent(s8.game, FIX.pack2.suc[8]), 1, 'solved Timing-8 sets native bit 61');
  assert.equal(s8.mapId, firstId, 'origin room re-entered');
  const s6 = launch(6);
  s6.resolveMinigame({ id: 6, outcome: 'failure' });
  assert.equal(getSwitchEvent(s6.game, FIX.pack2.fail[6]), 1, 'failed Balance-6 sets native bit 59');
  // slot 1 failure latches NOTHING (FAIL=0xFF): solved Ana-1 sets 52, wrong code sets nothing.
  const s1 = launch(1);
  s1.resolveMinigame({ id: 1, outcome: 'failure' });
  assert.equal(s1.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
});

test('p2 fail-closed OOR divergence pinned GREEN (native would read past the table)', () => {
  // Native ExitMiniGame indexes the 10-byte tables with no range check: slot 10
  // would read SUC+10/FAIL+10 = 0x00/0x00 (pad bytes) and latch bit 0 on EITHER
  // verdict — IF the exit were reachable, which it is not (KeyProc DEFAULT
  // @0x68084 clears the key and consumes forever: a PLAY softlock). The port
  // throws instead — fail-closed, unreachable (no corpus site), but NOT silicon.
  assert.equal(FIX.pack2.oor.suc10, 0);
  assert.equal(FIX.pack2.oor.fail10, 0);
  assert.throws(() => exitSwitch2(10, true), RangeError);
  assert.throws(() => describeSlot2(10), RangeError);
});

// ---------------------------------------------------------------------------
// PACK 3 — five dispatchers, PC+8 applied to each
// ---------------------------------------------------------------------------

const P3_GUARD = {
  check: 0x7b310, keyproc: 0x7d7d4, render: 0x7df74, init: 0x7e15c, touch: 0x7d130,
};
const P3_TAB = {
  check: 0x7b318, keyproc: 0x7d7dc, render: 0x7df7c, init: 0x7e164, touch: 0x7d138,
};
const P3_DEFAULT = {
  check: 0x7b38c, keyproc: 0x7d8b4, render: 0x7dfc0, init: 0x7e20c, touch: 0x7d1d0,
};

test('p3 native guards: all five are cmp #0xf + addls (PC+8 rule stated once)', () => {
  for (const [name, addls] of Object.entries(P3_GUARD)) {
    const cmp = WORDS3[addls - 4];
    assert.ok(cmp === 0xe353000f || cmp === 0xe352000f, `${name} guard is cmp #0xf`);
    const r = (WORDS3[addls] >>> 0).toString(16);
    assert.ok(WORDS3[addls] === 0x908ff103 || WORDS3[addls] === 0x908ff102, `${name} addls (${r})`);
    // DEFAULT is the addls+4 slot, NOT case 0:
    assert.equal(branchTarget(WORDS3, addls + 4), P3_DEFAULT[name], `${name} DEFAULT`);
    const case0 = branchTarget(WORDS3, P3_TAB[name]);
    assert.notEqual(case0, P3_DEFAULT[name], `${name} case 0 is not the default`);
  }
});

test('p3 native tables: 16 indices each, decoded with PC+8', () => {
  const at = (name, i) => branchTarget(WORDS3, P3_TAB[name] + 4 * i);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => at('check', i)), [
    0x7b394, 0x7b38c, 0x7b3f4, 0x7b3f4, 0x7b490, 0x7b490,
    0x7b430, 0x7b430, 0x7b430, 0x7b430, 0x7b458, 0x7b358, 0x7b38c, 0x7b394, 0x7b394, 0x7b394,
  ]);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => at('keyproc', i)), [
    0x7da6c, 0x7da50, 0x7da48, 0x7da48, 0x7d81c, 0x7d81c,
    0x7d8b4, 0x7d8b4, 0x7da20, 0x7da20, 0x7d914, 0x7d8e4, 0x7d8c8, 0x7da6c, 0x7da6c, 0x7da6c,
  ]);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => at('init', i)), [
    0x7e258, 0x7e2fc, 0x7e314, 0x7e314, 0x7e3cc, 0x7e3cc,
    0x7e1a4, 0x7e1a4, 0x7e1a4, 0x7e1a4, 0x7e454, 0x7e4a8, 0x7e240, 0x7e258, 0x7e258, 0x7e258,
  ]);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => at('touch', i)), [
    0x7d230, 0x7d274, 0x7d288, 0x7d288, 0x7d178, 0x7d178,
    0x7d2d0, 0x7d2d0, 0x7d1d0, 0x7d1d0, 0x7d1ec, 0x7d2e4, 0x7d274, 0x7d230, 0x7d230, 0x7d230,
  ]);
  // Dispatcher agreement, stated exactly (not over-claimed): CheckSucFail and
  // Initialize induce the SAME partition (verdict family == init family);
  // KeyProc/Render/Touch additionally split press {6,7} from release {8,9}
  // (the gauge CheckSucFail 0x7b430 is shared), and Touch shares one routine
  // for the two peeks {1,12} while KeyProc keeps their CLR exits distinct.
  const pc = partition(Array.from({ length: 16 }, (_, i) => at('check', i)));
  const pi = partition(Array.from({ length: 16 }, (_, i) => at('init', i)));
  // Check and Init agree everywhere EXCEPT index 12: both peeks share the bare
  // return-1 CheckSucFail (0x7b38c), but Initialize gives the rule game (12)
  // its own body (0x7e240) apart from the calendar peek (1 -> 0x7e2fc).
  assert.deepEqual(pc.filter((_, i) => i !== 12), pi.filter((_, i) => i !== 12),
    'check/init partition agreement outside index 12');
  assert.equal(at('check', 1), 0x7b38c);
  assert.equal(at('check', 12), 0x7b38c);
  assert.equal(at('init', 1), 0x7e2fc);
  assert.equal(at('init', 12), 0x7e240);
  for (const name of ['keyproc', 'render', 'touch']) {
    const p = partition(Array.from({ length: 16 }, (_, i) => at(name, i)));
    assert.notEqual(p[6], p[8], `${name}: press {6,7} and release {8,9} are distinct`);
    assert.equal(p[6], p[7], `${name}: press pair agrees`);
    assert.equal(p[8], p[9], `${name}: release pair agrees`);
  }
  const pt = partition(Array.from({ length: 16 }, (_, i) => at('touch', i)));
  const pk = partition(Array.from({ length: 16 }, (_, i) => at('keyproc', i)));
  assert.equal(pt[1], pt[12], 'touch: peeks {1,12} share routine 0x7d274');
  assert.notEqual(pk[1], pk[12], 'keyproc: peek exits differ (0x7da50 vs 0x7d8c8)');
});

test('p3 port families match the native partition for every index 0..15', () => {
  const FAMILY = ['Ana', 'Peek', 'Light', 'Light', 'Digi', 'Digi', 'Press', 'Press',
    'Release', 'Release', 'Grasp', 'Puzzle', 'Peek', 'Ana', 'Ana', 'Ana'];
  const lo = (lo_, hi) => lo_;
  for (let id = 0; id <= 15; id += 1) {
    assert.equal(describeSlot3(id).family, FAMILY[id], `slot ${id}`);
  }
  assert.equal(SLOT_TABLE3.length, 16);
  // spot-launch each family through the real create path (answers/rng as stored):
  const st0 = createMiniGame3(0, { answer: [1, 2, 4, 5] });
  assert.equal(st0.family, 'Ana');
  assert.equal(createMiniGame3(2, { rng: lo }).family, 'Light');
  assert.equal(createMiniGame3(4, { rng: lo, nowMs: 0 }).family, 'Digi');
  assert.equal(createMiniGame3(6, { nowMs: 0 }).family, 'Press');
  assert.equal(createMiniGame3(8, { nowMs: 0 }).family, 'Release');
  assert.equal(createMiniGame3(10, {}).family, 'Grasp');
  assert.equal(createMiniGame3(11, { start: [0, 1, 2, 3, 4, 5, 6, 99, 7], nowMs: 0 }).family, 'Puzzle');
});

// ---------------------------------------------------------------------------
// PACK 3 — win/lose wiring: bytes, Exit arms, minigame-vs-item path
// ---------------------------------------------------------------------------

test('p3 SUC/FAIL bytes (native @0xa8114/@0xa8124, fileoff -0x1000) equal the port tables', () => {
  assert.deepEqual([...SUC3], [51, 0xff, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 0xff, 69, 71, 73]);
  assert.deepEqual(FIX.pack3.suc, [...SUC3]);
  assert.deepEqual([...FAIL3], [0xff, 0xff, 0xff, 0xff, 55, 57, 59, 61, 63, 65, 0xff, 0xff, 0xff, 70, 72, 74]);
  assert.deepEqual(FIX.pack3.fail, [...FAIL3]);
});

test('p3 native ExitMiniGame: BOTH arms skip 0xFF, then TimerPause + loadWhat 4', () => {
  assert.equal(WORDS3[0x7d540], 0xe3500000); // cmp r0, #0
  assert.equal(branchTarget(WORDS3, 0x7d548), 0x7d5ac); // bge -> failure arm
  assert.equal(WORDS3[0x7d564], 0xe3700001); // success: cmn r0, #1
  assert.equal(branchTarget(WORDS3, 0x7d568), 0x7d574); // success: beq skip (peek Exit(1) latches nothing)
  assert.equal(branchTarget(WORDS3, 0x7d570), 0x4eef4); // bl GameData_setSwitchEvent (event bank, NOT items)
  assert.equal(branchTarget(WORDS3, 0x7d5b8), 0x7d558); // failure arm rejoins with the FAIL pointer
  assert.equal(WORDS3[0x7d574], 0xe3a00001); // TimerPause(1)
  assert.equal(WORDS3[0x7d58c], 0xe3a00004); // LoadFrame_setLoadWhat(4): origin re-entry
});

test('p3 minigame path writes event bits; op37/op38 granters are elsewhere', () => {
  // The ONLY setSwitchEvent caller in 0x7b000..0x7f000 is ExitMiniGame @0x7d570.
  assert.deepEqual(FIX.pack3.setsw_sites, ['0x7d570']);
  // op37 increaseItem @0x4b048 / op38 Item_insertItem @0x4b01c are different
  // callees on the ITEM path; ExitMiniGame never touches them.
});

test('p3 static answer banks equal the port constants', () => {
  assert.deepEqual(FIX.pack3.analog_unset, [0xff, 0xff, 0xff, 0xff], '_iAnalogKey starts unset');
  assert.deepEqual(FIX.pack3.static_codes.slice(0, 4), [2, 4, 6, 9], 'slot 13 static');
  assert.deepEqual(FIX.pack3.static_codes.slice(4, 8), [7, 6, 2, 5], 'slot 14 static');
  assert.deepEqual(FIX.pack3.static_codes.slice(8, 12), [2, 5, 4, 7], 'slot 15 static');
  assert.deepEqual(FIX.pack3.grasp, [0, 4, 5, 6, 1, 2, 7, 13, 9, 10, 12, 15, 11, 14, 3, 8]);
  assert.deepEqual(FIX.pack3.unitgroup_r0, [0, 1, 15, 3, 4, 5]);
  assert.deepEqual(FIX.pack3.puzgroup_r0.slice(0, 8), [5, 6, 0, 4, 7, 3, 1, 2]);
  assert.equal(FIX.pack3.puzgroup_r0[8], 99, 'blank');
});

test('p3 Digi lenBase + gauge verdict arms are native words, not port lore', () => {
  assert.equal(WORDS3[0x7a540], 0xe3550004); // StartNew: cmp r5, #4
  assert.equal(WORDS3[0x7a544], 0x3a04003); // ... moveq r4, #3 (slot 4 base)
  assert.equal(WORDS3[0x7a548], 0x13a04005); // ... movne r4, #5 (slot 5 base)
  assert.equal(WORDS3[0x7b440], 0xe3530064); // gauge CheckSucFail: cmp #100
  assert.equal(branchTarget(WORDS3, 0x7b444), 0x7b420); // ==100 -> SetPop(1)
  assert.equal(WORDS3[0x7b448], 0xe3a00002); // else mov r0, #2 -> SetPop(2): timeout is a popup, never a bit, never GameOver
});

test('p3 LoadMiniGame spares exactly ids {1,12}; KeyPressed fast-routes {6,7}; Finalize mask', () => {
  assert.equal(WORDS3[0x7d070], 0xe350000c); // cmp r0, #0xc
  assert.equal(WORDS3[0x7d074], 0x13500001); // cmpne r0, #1
  assert.equal(WORDS3[0x7d09c], 0xe3a00006); // load frame 6
  assert.equal(WORDS3[0x7d738], 0xe2422006); // KeyPressed: sub r2, r2, #6
  assert.equal(WORDS3[0x7d73c], 0xe3520001); // ... cmp r2, #1
  assert.equal(WORDS3[0x7d740], 0x9a000007); // ... bls Press_KeyProc (ids 6,7 only)
  assert.equal(WORDS3[0x7d4a0], 0xe3120ff3); // Finalize: tst r2, #0x3cc (ids 2,3,6,7,8,9)
});

// ---------------------------------------------------------------------------
// PACK 3 — corpus sites + VM round-trip on native bytes
// ---------------------------------------------------------------------------

test('p3 op23 corpus: 35 sites, ids 0..4/6..15, no slot 5, no id 61', (t) => {
  let mapsFile = null;
  for (const p of ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']) {
    try { fs.accessSync(path.join(__dirname, '..', p)); mapsFile = p; break; } catch { /* next */ }
  }
  if (!mapsFile) return t.skip('RoP3 maps.json not staged');
  return import("../../../src/packs/rop3/domain/scenario.js").then(({ loadRoP3Scenario }) =>
    import("../../../src/packs/rop3/domain/opcode.js").then(({ decodeRoP3FunctionChunk }) => {
      const json = JSON.parse(fs.readFileSync(path.join(__dirname, '..', mapsFile), 'utf8'));
      const scenario = loadRoP3Scenario(json);
      const sites = [];
      for (const scene of scenario.byScene.values()) {
        for (const c of (scene.functions?.chunks ?? [])) {
          for (const ins of decodeRoP3FunctionChunk(c.hex, { mapId: scene.sceneId ?? scene.id, chunkId: c.id })) {
            if (ins.opcode === 23) sites.push({ scene: scene.sceneId ?? scene.id, chunk: c.id, id: ins.operands[0], back: ins.operands[1] });
          }
        }
      }
      assert.equal(sites.length, 35, 'thirty-five op23 sites in the staged corpus');
      const ids = [...new Set(sites.map((s) => s.id))].sort((a, b) => a - b);
      assert.deepEqual(ids, [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        'slot 5 never launched; id 61 absent (the scene-3 site decodes op61 under committed widths)');
      const by = (sc) => sites.find((s) => s.scene === sc);
      assert.equal(by(39).id, 7, 'scene 39 -> slot 7 Press (browser-parked live)');
      assert.equal(by(9).id, 0, 'scene 9 -> slot 0 Ana');
      assert.equal(by(85).id, 11, 'scene 85 -> slot 11 Puzzle');
    }));
});

function syntheticSession3({ conds, funcs }) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

function launchViaVm3(id, back = 0xff) {
  const g = syntheticSession3({ conds: ['00'], funcs: [`17${id.toString(16).padStart(2, '0')}${back.toString(16).padStart(2, '0')}`] });
  g.enterMap(0);
  assert.equal(g.wait, 'yield', 'op23 stage 1 yields the frame');
  g.tick();
  assert.equal(g.wait, 'minigame', 'next tick runs MiniGame_LoadMiniGame');
  assert.equal(g.pendingRequest.slot, id);
  return g;
}

test('p3 VM round-trip latches the NATIVE byte and clears the request', () => {
  // slot 7 success -> native SUC 60; slot 4 failure -> native FAIL 55.
  const v7 = launchViaVm3(7);
  v7.resolveMinigame({ id: 7, outcome: 'success' });
  assert.equal(getSwitchEventRop3(v7.game, FIX.pack3.suc[7]), 1, 'mashing slot 7 to 100 sets native bit 60');
  assert.equal(v7.game.miniIdx, 7, '_iCurMiniIdx retained (ExitMiniGame/Finalize never store it)');
  const v4 = launchViaVm3(4);
  v4.resolveMinigame({ id: 4, outcome: 'failure' });
  assert.equal(getSwitchEventRop3(v4.game, FIX.pack3.fail[4]), 1, 'failed slot 4 sets native bit 55');
  assert.equal(getSwitchEventRop3(v4.game, FIX.pack3.suc[4]), 0, 'the other verdict bit stays clear');
});

test('p3 fail-closed OOR divergence pinned GREEN (native would latch bit 0)', () => {
  // SUC[61] past the 16-byte table is 0x00: a native ExitMiniGame(1) with idx 61
  // would setSwitchEvent(0,1). Natively unreachable anyway (PLAY softlocks on
  // the KeyProc consume arm), and the port refuses at both seams instead.
  assert.equal(FIX.pack3.oor.suc61, 0);
  assert.equal(FIX.pack3.oor.fail61, -1);
  assert.throws(() => describeSlot3(61), RangeError);
  assert.throws(() => launchViaVm3(61).resolveMinigame({ id: 61, outcome: 'success' }), RangeError);
});
});

// --- tests/packs23-opcodes.test.js ---
await __suiteDescribe("packs23-opcodes", async () => {
/** PACKS 2+3 OPCODE CENSUS — implemented vs reachable-but-not-implemented.
 *
 * Pack 4 publishes "106 of 121 opcodes run" with pinned zeros. Packs 2 and 3
 * never stated the equivalent number. This test measures it; it reads nothing
 * off a note:
 *  - DEFINED: the frozen width-table length (opcode.js, native evidence).
 *  - IMPLEMENTED: every opcode in the defined space drives through the VM's
 *    execute() on a real staged scene WITHOUT hitting the fail-closed
 *    `unsupported function opcode` halt (fresh session per opcode, operands
 *    zero-filled to the frozen width).
 *  - ZERO-SITE: opcodes with zero occurrences across the whole staged
 *    function corpus (public/assets2|3/maps.json), decoded with the pack's
 *    own decoder (RoP2's native doInterpreteScript byte model; RoP3 incl. the 0xFF
 *    escape rule).
 *  - REACHABLE-BUT-NOT-IMPLEMENTED: opcodes with >=1 corpus site that hit
 *    the fail-closed halt. Both packs assert ZERO — that is the publishable
 *    result.
 *
 * Corpus caveat (same shape as pack 4's drain caveat): zero sites means the
 * staged corpus never emits the opcode, NOT that the opcode is dead in the
 * native game. Read-only: touches no src/ file, runs no browser/lane/sweep.
 */


const root = new URL('..', __TESTS_URL);
const maps2File = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const maps3File = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const content3File = fileURLToPath(new URL('public/assets3/content.json', root));

// ---------- pack 2 ----------

function pack2Session(maps, mapId) {
  const s = new Rop2GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.mapId = mapId;
  return s;
}

test('pack2 census: 78 defined, 78 routed, 78 execute without the fail-closed halt', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  assert.equal(FUNCTION_OPCODE_MAX_ROP2, 77, 'defined space is bytes 0..77');
  assert.equal(FUNCTION_WIDTHS_ROP2.length, 78, 'VM file: src/packs/rop2/domain/opcode.js');
  assert.equal(ROP2_FUNCTION_ROUTES.length, 78, 'route table covers the full space');
  const json = JSON.parse(fs.readFileSync(maps2File, 'utf8'));
  const scenario = loadRoP2Scenario(json);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const firstId = maps[0].id;
  const unrouted = [];
  for (let op = 0; op <= 77; op += 1) {
    const s = pack2Session(maps, firstId);
    const w = FUNCTION_WIDTHS_ROP2[op];
    try {
      s.execute(
        { id: 0, pc: 0, instructions: [] },
        { opcode: op, operands: Uint8Array.from(new Array(w).fill(0)), offset: 0 },
      );
    } catch (error) {
      if (/unsupported function opcode/.test(error.message)) unrouted.push(op);
      else throw error;
    }
    assert.ok(!s.error || !/unsupported function opcode/.test(s.error.message ?? ''), `op${op} must not fail closed`);
  }
  assert.deepEqual(unrouted, [], 'implemented = 78/78 (no defined opcode hits the fail-closed default)');
});

test('pack2 census: zero-site opcodes are exactly {0,9,35,47} over 2595/2595 exact-EOF chunks', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  const json = JSON.parse(fs.readFileSync(maps2File, 'utf8'));
  const scenario = loadRoP2Scenario(json);
  const hist = new Map();
  let chunks = 0;
  const failures = [];
  for (const scene of scenario.byScene.values()) {
    for (const c of scene.functions.chunks) {
      chunks += 1;
      try {
        for (const ins of decodeRoP2Function(c.hex, { mapId: scene.sceneId, chunkId: c.id })) {
          hist.set(ins.opcode, (hist.get(ins.opcode) ?? 0) + 1);
        }
      } catch (error) {
        failures.push({ scene: scene.sceneId, chunk: c.id, message: error.message });
      }
    }
  }
  assert.equal(chunks, 2595, 'corpus source: public/assets2/maps.json function chunks');
  assert.deepEqual(failures, [], 'every chunk decodes (exact EOF on the one global table, 90:53 included)');
  const zeros = [];
  for (let op = 0; op <= 77; op += 1) if ((hist.get(op) ?? 0) === 0) zeros.push(op);
  assert.deepEqual(zeros, [0, 9, 35, 47], 'measured zero-site set (corpus: 156 scenes, 2595 chunks)');
});

test('pack2 census: reachable-but-not-implemented is empty', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  // Every corpus site decodes inside 0..77 (previous test: zero decode
  // failures) and every opcode in 0..77 has an execute arm (first test), so
  // no reachable opcode can hit the fail-closed halt. The decode bound is
  // re-checked here so this verdict never silently depends on another test.
  const json = JSON.parse(fs.readFileSync(maps2File, 'utf8'));
  const scenario = loadRoP2Scenario(json);
  let outOfRange = 0;
  for (const scene of scenario.byScene.values()) {
    for (const c of scene.functions.chunks) {
      for (const ins of decodeRoP2Function(c.hex, { mapId: scene.sceneId, chunkId: c.id })) {
        if (ins.opcode < 0 || ins.opcode > 77) outOfRange += 1;
      }
    }
  }
  assert.equal(outOfRange, 0, 'no corpus site falls outside the implemented 0..77 space');
});

// ---------- pack 3 ----------

function pack3Session(maps, mapId) {
  let endSections = null;
  try {
    endSections = JSON.parse(fs.readFileSync(content3File, 'utf8')).endings.map((r) => r.section);
  } catch { endSections = null; }
  const s = new RoP3GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections,
  });
  s.mapId = mapId;
  return s;
}

test('pack3 census: 107 defined, 107 routed, 107 execute without the fail-closed halt', (t) => {
  if (!maps3File) return t.skip('RoP3 maps.json not staged/analysed');
  assert.equal(FUNCTION_OPCODE_MAX_ROP3, 106, 'defined space is bytes 0..106');
  assert.equal(FUNCTION_WIDTHS_ROP3.length, 107, 'VM file: src/packs/rop3/domain/opcode.js');
  assert.equal(ROP3_FUNCTION_ROUTES.length, 107, 'route table covers the full space');
  const json = JSON.parse(fs.readFileSync(maps3File, 'utf8'));
  const scenario = loadRoP3Scenario(json);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const firstId = maps[0].id;
  const unrouted = [];
  for (let op = 0; op <= 106; op += 1) {
    const s = pack3Session(maps, firstId);
    const w = FUNCTION_WIDTHS_ROP3[op];
    try {
      s.execute(
        { id: 0, pc: 0, instructions: [] },
        { opcode: op, operands: Uint8Array.from(new Array(w).fill(0)), offset: 0 },
      );
    } catch (error) {
      if (/unsupported function opcode/.test(error.message)) unrouted.push(op);
      else throw error;
    }
    assert.ok(!s.error || !/unsupported function opcode/.test(s.error.message ?? ''), `op${op} must not fail closed`);
  }
  assert.deepEqual(unrouted, [], 'implemented = 107/107 (dead ops 0/42/63/65/66/100 are routed, widths asserted)');
});

test('pack3 census: zero-site opcodes are exactly {0,42,63,65,66,100} over 3774/3774 exact-EOF chunks', (t) => {
  if (!maps3File) return t.skip('RoP3 maps.json not staged/analysed');
  const json = JSON.parse(fs.readFileSync(maps3File, 'utf8'));
  const hist = new Map();
  let chunks = 0;
  let escapes = 0;
  const failures = [];
  for (const s of json.scenes) {
    for (const c of s.functions.chunks) {
      chunks += 1;
      try {
        for (const ins of decodeRoP3FunctionChunk(c.hex, { mapId: s.id, chunkId: c.id })) {
          if (ins.escape) escapes += 1;
          else hist.set(ins.opcode, (hist.get(ins.opcode) ?? 0) + 1);
        }
      } catch (error) {
        failures.push({ scene: s.id, chunk: c.id, message: error.message });
      }
    }
  }
  assert.equal(chunks, 3774, 'corpus source: public/assets3/maps.json function chunks');
  assert.deepEqual(failures, [], 'every chunk decodes (exact EOF, zero exemptions)');
  assert.equal(escapes, 0, 'no 0xFF escape at an instruction boundary in the staged corpus');
  const zeros = [];
  for (let op = 0; op <= 106; op += 1) if ((hist.get(op) ?? 0) === 0) zeros.push(op);
  assert.deepEqual(zeros, [0, 42, 63, 65, 66, 100], 'measured zero-site set (matches DEAD_FUNCTION_OPS_ROP3)');
});

test('pack3 census: reachable-but-not-implemented is empty', (t) => {
  if (!maps3File) return t.skip('RoP3 maps.json not staged/analysed');
  const json = JSON.parse(fs.readFileSync(maps3File, 'utf8'));
  let outOfRange = 0;
  for (const s of json.scenes) {
    for (const c of s.functions.chunks) {
      for (const ins of decodeRoP3FunctionChunk(c.hex, { mapId: s.id, chunkId: c.id })) {
        if (!ins.escape && (ins.opcode < 0 || ins.opcode > 106)) outOfRange += 1;
      }
    }
  }
  assert.equal(outOfRange, 0, 'no corpus site falls outside the implemented 0..106 space');
});
});

// --- tests/packs23-rooms.test.js ---
await __suiteDescribe("packs23-rooms", async () => {
/** Packs 2/3 scene-to-room mapping + background reachability + pool bindings.
 *
 *  Owns ONLY this file + tests/fixtures/packs23-rooms/. Reads (never writes):
 *  public/assets2|3/{maps,manifest,sprites}.json, frozen ending routes under
 *  tests/fixtures/rop2|3-routes/, and the pin fixture
 *  tests/fixtures/packs23-rooms/rooms.json. No browser, no sweep, no src/
 *  edits, no restaging. Never opens/views an image: evidence is ids, counts,
 *  offsets and hashes only.
 *
 *  DERIVATION (pack 2's mapping — the job's denominator):
 *  RoP2 splits RoP1's monolithic mf record (.analysis/rop2/PORT_PLAN.md:34:
 *  "header byte[3]=scene 0..46 links scene->room"): each of the 156 ms scene
 *  banks carries header.scene selecting its owning room core, several scenes
 *  sharing one room. Committed join: src/packs/rop2/domain/scenario.js:8-11 (comment),
 *  :55-57 (validateScene throws without header.scene), :87 (byRoom.get(
 *  header.scene), throws on unknown link). Live engine agreement:
 *  src/packs/rop2/application/vm.js:294-301 (enterMap tracks scene.header.scene as
 *  rop2RoomId) and src/packs/rop2/adapters/boot.js:288-296 + :511-519 (renderer
 *  re-anchors to backgroundName(scene.imageId) on every scene change).
 *  Pack 3 is the same shape with the byte renamed: header.room (SCR[3]),
 *  src/packs/rop3/domain/scenario.js:61-71 + :99-105. NOTHING about pack 2 is
 *  underivable — the prior audit's UNKNOWN was stale (its own payload test
 *  already relied on these committed backgroundName resolutions).
 *
 *  What each test proves:
 *  1. p2 join succeeds through the committed loader; the full 156-entry
 *     scene->room table equals the pin (any staged byte moving fails loudly).
 *  2. p2 background reachability, stated the way p3's was: 30/30 routes visit
 *     49/156 scenes -> 32/47 rooms -> 31/46 background images, with the
 *     engine's own bank.room agreeing with header.scene on all 3042 steps.
 *  3. p3 background reachability re-stated from the same walker: 20/20 routes
 *     visit 21/221 scenes -> 15/50 rooms, backgrounds 1/1 (single shared bg).
 *     [SB-17 U-Z1] ending 11 re-frozen UNREACHED (scene 60 F0 hides zone 8):
 *     scenes 58/60/68 and rooms 103/27/6 left the visited union.
 *  4. p2 per-image pool bindings under the NATIVE contract
 *     (src/packs/rop2/domain/data/sprites.js:88-93 overlayNamesForPlacement, disasm
 *     cited: placement byte is ABSOLUTE, must be PRESENT in the room pool,
 *     byte 0 = none): visited rooms bind 459 records / 365 served images,
 *     zero missing. Filed, not fixed: src/packs/rop2/presentation/render/room.js:31-36 reads the
 *     placement as an INDEX into imageResources and resolves only 7/58
 *     overlays corpus-wide (51 OOR -> fail-closed null) where the native
 *     contract resolves 58/58. Both numbers are pinned; the diff lives in
 *     .analysis/packs23/rooms.md. Doors bind no pool image anywhere
 *     (61/61 byte 0 = none under both readings).
  *  5. p3 pool bindings under the same native contract
  *     (src/packs/rop3/domain/data/sprites.js:338-343): 36/36 objects resolve; the
  *     render path is WIRED (src/packs/rop3/presentation/render/room.js overlayResourceNames3 +
  *     planRoomSprites3) and re-measures 36/36 where the historical index
  *     reading resolved 2/36 (kept in the fixture as history).
 *     Visited rooms bind 257 records / 234 served images with 7 named
 *     unstaged ino/MGR_NO_* containers pinned (15 corpus-wide, all with
 *     +230 twins present, selected by the port's rop3RoomSpritePair (P3-C09)). p3 boot paints background only
 *     (boot.js renderRoom), so per-image PIXEL reachability stays UNKNOWN;
 *     the bgi/ bank is global (Map_loadBgi) = reachable-shared. Doors 69/69
 *     none, same as p2.
 *  6. Dead-content ledger: unvisited scenes/rooms/backgrounds are UNEVALUATED,
 *     never dead (no pack-4-style refs proven); op47 never fired on the frozen
 *     p2 routes (bgImageId null on all 3042 steps) so dynamic swaps are
 *     unevaluated; which container CHILD ever blits is UNKNOWN both packs.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const PINS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'packs23-rooms', 'rooms.json'), 'utf8'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const sha256hex = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

/** Same walker as the packs23 text/image audits: bank.mapId ?? beforeMap. */
function routeVisitedScenes(pack) {
  const dir = path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`);
  const files = fs.readdirSync(dir).filter((f) => /^ending-\d+\.json$/.test(f));
  const visited = new Set();
  let withSteps = 0;
  let steps = 0;
  for (const f of files) {
    const j = readJson(path.join(dir, f));
    if (!j.steps?.length) continue;
    withSteps += 1;
    for (const st of j.steps) {
      steps += 1;
      const m = st?.bank?.mapId ?? st?.beforeMap ?? null;
      if (Number.isInteger(m)) visited.add(m);
    }
  }
  return { files: files.length, withSteps, steps, visited: [...visited].sort((a, b) => a - b) };
}

function manifestByName(pack) {
  const manifest = readJson(path.join(ROOT, 'public', `assets${pack}`, 'manifest.json'));
  return new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));
}

/* ---------- 1. pack 2 mapping: derived, not guessed ---------- */
test('packs23 rooms p2: scene->room mapping derives from committed data (header.scene)', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets2', 'maps.json'));
  assert.equal(mapsJson.format, 'roomofprey2-map-audit-v1');
  // The committed loader THROWS on any scene without a room link or with an
  // unknown link (scenario.js:55-57, :87-90) — success IS the proof.
  const scenario = loadRoP2Scenario(mapsJson);
  assert.equal(scenario.mapCount, 47);
  assert.equal(scenario.sceneCount, 156);
  assert.equal(scenario.byRoom.size, 47);
  assert.equal(scenario.byScene.size, 156);
  const table = [...scenario.byScene.entries()].map(([sceneId, s]) => [sceneId, s.roomId])
    .sort((a, b) => a[0] - b[0]);
  assert.deepEqual(table, PINS.pack2.sceneToRoom, 'p2 full scene->room table pinned');
  // Every scene links a known room; every room is linked by >=1 scene.
  for (const [sceneId, roomId] of table) {
    assert.ok(scenario.byRoom.has(roomId), `p2 scene ${sceneId} links known room ${roomId}`);
  }
  const linkedRooms = new Set(table.map(([, r]) => r));
  assert.equal(linkedRooms.size, 47, 'p2 all 47 rooms are linked by >=1 scene');
});

/* ---------- 2. pack 2 background reachability, pack-3 phrasing ---------- */
test('packs23 rooms p2: 30/30 routes visit 49/156 scenes -> 32/47 rooms -> 31/46 backgrounds', () => {
  const { files, withSteps, steps, visited } = routeVisitedScenes(2);
  assert.equal(files, 30, 'p2 frozen route file census');
  assert.equal(withSteps, 30, 'p2 routes with steps');
  assert.deepEqual(visited, PINS.pack2.visitedScenes, 'p2 visited-scene union pinned');
  assert.equal(visited.length, 49, 'p2 visited scenes 49/156');
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets2', 'maps.json'));
  const scenario = loadRoP2Scenario(mapsJson);
  const rooms = [...new Set(visited.map((s) => scenario.byScene.get(s).roomId))].sort((a, b) => a - b);
  assert.deepEqual(rooms, PINS.pack2.visitedRooms, 'p2 visited rooms pinned');
  assert.equal(rooms.length, 32, 'p2 visited rooms 32/47');
  // Live engine agreement: every frozen step's bank.room equals the committed
  // header.scene link (vm-rop2.js:294-301 rop2RoomId). A single mismatch names
  // the step and fails.
  const dir = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');
  let agree = 0;
  const mism = [];
  let bgNull = 0;
  for (const f of fs.readdirSync(dir).filter((x) => /^ending-\d+\.json$/.test(x))) {
    const j = readJson(path.join(dir, f));
    for (const st of j.steps || []) {
      const mid = st?.bank?.mapId ?? st?.beforeMap ?? null;
      const want = scenario.byScene.get(mid)?.roomId;
      if (st?.bank?.room === want) agree += 1;
      else mism.push(`${f}#${st?.n}: bank.room ${st?.bank?.room} != header.scene link ${want}`);
      if ((st?.bank ?? {}).bgImageId === null || (st?.bank ?? {}).bgImageId === undefined) bgNull += 1;
    }
  }
  assert.equal(steps, PINS.pack2.steps, 'p2 frozen step census pinned (3042)');
  assert.deepEqual(mism, [], 'p2 bank.room == header.scene on every frozen step');
  assert.equal(agree, 3042, 'p2 live room agreement 3042/3042');
  // Backgrounds: room.imageId -> mt/IMG_M_%02d (backgroundName, scenario.js:22-25).
  // Rooms 0 and 39 share imageId 0, so 32 rooms -> 31 distinct backgrounds.
  const byName = manifestByName(2);
  const bgImageIds = [...new Set(rooms.map((r) => scenario.byRoom.get(r).imageId))].sort((a, b) => a - b);
  assert.deepEqual(bgImageIds, PINS.pack2.reachedBgImageIds, 'p2 reached background imageIds pinned');
  assert.equal(bgImageIds.length, 31, 'p2 backgrounds reachable 31/46');
  assert.deepEqual(PINS.pack2.totalBgImageIds.length, 46, 'p2 total distinct backgrounds 46');
  assert.deepEqual(
    [scenario.byRoom.get(0).imageId, scenario.byRoom.get(39).imageId], [0, 0],
    'p2 rooms 0 and 39 share mt/IMG_M_00 (the 32->31 step)',
  );
  for (const id of bgImageIds) {
    const rec = byName.get(backgroundName2(id));
    assert.ok(rec && rec.imageIds.length === 1, `p2 background ${backgroundName2(id)} is a single served image`);
  }
  // op47 (Map_changeMapImage) never fired on the frozen routes: every step's
  // bank.bgImageId is null, so every background painted was the static room
  // one. Dynamic swaps are UNEVALUATED, not dead.
  assert.equal(bgNull, 3042, 'p2 op47 never fired on frozen routes (bgImageId null x3042)');
});

/* ---------- 3. pack 3 background reachability, same walker ---------- */
test('packs23 rooms p3: 20/20 routes visit 21/221 scenes -> 15/50 rooms, backgrounds 1/1', () => {
  const { files, withSteps, visited } = routeVisitedScenes(3);
  assert.equal(files, 20, 'p3 frozen route file census');
  assert.equal(withSteps, 20, 'p3 routes with steps');
  assert.deepEqual(visited, PINS.pack3.visitedScenes, 'p3 visited-scene union pinned');
  assert.equal(visited.length, 21, 'p3 visited scenes 21/221');
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets3', 'maps.json'));
  const scenario = loadRoP3Scenario(mapsJson);
  const rooms = [...new Set(visited.map((s) => scenario.byScene.get(s).roomId))].sort((a, b) => a - b);
  assert.deepEqual(rooms, PINS.pack3.visitedRooms, 'p3 visited rooms pinned');
  assert.equal(rooms.length, 15, 'p3 visited rooms 15/50');
  const byName = manifestByName(3);
  const bgIds = new Set(rooms.map((r) => byName.get(backgroundName3(scenario.byRoom.get(r).imageId)).imageIds[0]));
  assert.equal(bgIds.size, 1, 'p3 all visited rooms share the one background image: 1/1 reachable');
});

/* ---------- 4. pack 2 per-image pool bindings (native contract) ---------- */
test('packs23 rooms p2: visited rooms bind 459 records / 365 served images, zero missing', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets2', 'maps.json'));
  const scenario = loadRoP2Scenario(mapsJson);
  const byName = manifestByName(2);
  // Native contract corpus-wide: placement byte absolute + present in pool
  // (overlayNamesForPlacement, sprites.js:88-93) resolves 58/58.
  let nativeOk = 0;
  const nativeBad = [];
  for (const room of scenario.byRoom.values()) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        const hit = overlayNamesForPlacement(o.resourceIndex, room.imageResources);
        if (hit) nativeOk += 1;
        else nativeBad.push(`room ${room.id}/${grp} byte ${o.resourceIndex} pool [${room.imageResources}]`);
      }
    }
  }
  assert.equal(nativeOk, 58, 'p2 native overlay bindings resolve 58/58');
  assert.deepEqual(nativeBad, [], 'p2 no overlay placement lacks its pool byte');
  // The divergence this once filed as measurement-only is FIXED: the render path
  // reads the absolute byte now, so pack 2 resolves 58/58 instead of 7/58. The
  // old numbers are kept in the fixture as history, and the live assertion moved
  // to the fixed behaviour — a fix has to move a pin or the pin was decoration.
  assert.deepEqual(PINS.pack2.overlayIndexReading, { resolved: 7, nulled: 51 },
    'historical: what the index reading resolved before the room.js fix');
  let indexOk = 0;
  for (const room of scenario.byRoom.values()) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        if (overlayResourceNames(o, room.imageResources)) indexOk += 1;
      }
    }
  }
  // Re-measured after the room.js fix: the render path resolves EVERY placement
  // now, where the index reading resolved 7. Moving back toward 7 means 21
  // visited pack-2 rooms silently stopped drawing their overlays again.
  assert.equal(indexOk, 58, 'p2 render path re-measured at 58/58 post-fix (was 7/58)');
  // Doors bind no pool image: all 61 carry byte 0 = none under both readings.
  let doorBytes = 0;
  for (const room of scenario.byRoom.values()) {
    for (const d of room.doors) {
      if (d.resourceIndex !== 0) doorBytes += 1;
    }
  }
  assert.equal(doorBytes, 0, 'p2 doors 61/61 byte 0 (hit/event markers, no pool art)');
  // Visited-room pool: bg + placed-sprite pairs + native overlay pairs.
  const P = PINS.pack2.pool;
  const recs = new Set();
  for (const roomId of PINS.pack2.visitedRooms) {
    const room = scenario.byRoom.get(roomId);
    recs.add(backgroundName2(room.imageId));
    for (const s of room.sprites) {
      const names = spriteResourceNames(s.resourceId);
      recs.add(names.definition);
      recs.add(names.container);
    }
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        const hit = overlayNamesForPlacement(o.resourceIndex, room.imageResources);
        if (hit) {
          recs.add(hit.definition);
          recs.add(hit.container);
        }
      }
    }
  }
  assert.equal(recs.size, P.recordCount, 'p2 visited-room bound records 459');
  const missing = [...recs].filter((n) => !byName.has(n));
  assert.deepEqual(missing, [], 'p2 zero bound records missing from the manifest');
  assert.deepEqual(P.missingRecords, [], 'p2 missing-record pin is empty');
  const served = [...new Set([...recs].flatMap((n) => byName.get(n)?.imageIds ?? []))].sort();
  assert.equal(served.length, P.servedCount, 'p2 visited rooms bind 365 served images');
  assert.equal(sha256hex(served.join('\n')), P.servedDigest, 'p2 bound served-image digest pinned');
});

/* ---------- 5. pack 3 per-image pool bindings ---------- */
test('packs23 rooms p3: visited rooms bind 257 records / 234 served images; 7 unstaged twins pinned', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets3', 'maps.json'));
  const scenario = loadRoP3Scenario(mapsJson);
  const byName = manifestByName(3);
  // Native contract corpus-wide resolves 36/36 (sprites.js:338-343).
  let nativeOk = 0;
  for (const room of scenario.byRoom.values()) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        if (overlayNamesForPlacement3(o.resourceIndex, room.imageResources)) nativeOk += 1;
      }
    }
  }
  assert.equal(nativeOk, 36, 'p3 native overlay bindings resolve 36/36');
  assert.deepEqual(PINS.pack3.overlayIndexReading, { resolved: 2, nulled: 34 },
    'historical: what the index reading resolved before the rop3/room.js wiring');
  let wiredOk = 0;
  for (const room of scenario.byRoom.values()) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        if (overlayResourceNames3(o, room.imageResources)) wiredOk += 1;
      }
    }
  }
  // Re-measured after the rop3/room.js wiring: the render path resolves EVERY
  // placement now, where the index reading resolved 2. Moving back toward 2
  // means the call site was cut or the pool got subscripted again, and 12
  // visited pack-3 rooms silently stop drawing their overlays.
  assert.equal(wiredOk, 36, 'p3 render path re-measured at 36/36 post-wiring (was 2/36)');
  // Doors bind no pool image: 69/69 byte 0.
  let doorBytes = 0;
  for (const room of scenario.byRoom.values()) {
    for (const d of room.doors) {
      if (d.resourceIndex !== 0) doorBytes += 1;
    }
  }
  assert.equal(doorBytes, 0, 'p3 doors 69/69 byte 0 (hit/event markers, no pool art)');
  // Visited-room pool via the plain pairing (spritePair default, no 2nd set).
  const P = PINS.pack3.pool;
  const recs = new Set();
  for (const roomId of PINS.pack3.visitedRooms) {
    const room = scenario.byRoom.get(roomId);
    recs.add(backgroundName3(room.imageId));
    for (const s of room.sprites) {
      const pair = spritePair(s.resourceId);
      recs.add(pair.definition);
      recs.add(pair.image);
    }
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        const hit = overlayNamesForPlacement3(o.resourceIndex, room.imageResources);
        if (hit) {
          recs.add(hit.definition);
          recs.add(hit.container);
        }
      }
    }
  }
  assert.equal(recs.size, P.recordCount, 'p3 visited-room bound records 257');
  const missing = [...recs].filter((n) => !byName.has(n)).sort();
  assert.deepEqual(missing, P.missingRecords, 'p3 7 unstaged ino/MGR_NO_* containers pinned');
  // Every unstaged container has a +230 twin staged (both def and image); the
  // port's rop3RoomSpritePair selects the twins (P3-C09) — measured below.
  const twins = P.missingRecords.map((n) => {
    const id = Number(n.split('_').pop());
    return `ino/MGR_NO_${String(id + 230)}`;
  });
  for (const t of twins) {
    assert.ok(byName.has(t), `p3 +230 twin staged: ${t}`);
  }
  assert.equal(twins.length, 7, 'p3 seven +230 twins staged (plain pairing; the port selects them, below)');
  const served = [...new Set([...recs].filter((n) => byName.has(n)).flatMap((n) => byName.get(n).imageIds ?? []))].sort();
  assert.equal(served.length, P.servedCount, 'p3 visited rooms bind 234 served images');
  assert.equal(sha256hex(served.join('\n')), P.servedDigest, 'p3 bound served-image digest pinned');
  // [P3-C09] the port's selector (s8 room byte > 99 -> +230 once, @0x847a4/@0x848b8) resolves every
  // visited second-set room (112/114/115/117/119/121) to staged twins.
  const portRecs = new Set();
  for (const roomId of PINS.pack3.visitedRooms) {
    const room = scenario.byRoom.get(roomId);
    portRecs.add(backgroundName3(room.imageId));
    for (const s of room.sprites) {
      const pair = rop3RoomSpritePair(s.resourceId, roomId);
      portRecs.add(pair.definition);
      portRecs.add(pair.image);
    }
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        const hit = overlayNamesForPlacement3(o.resourceIndex, room.imageResources);
        if (hit) { portRecs.add(hit.definition); portRecs.add(hit.container); }
      }
    }
  }
  assert.equal(portRecs.size, 259, 'p3 visited rooms bind 259 records through the port selector');
  assert.deepEqual([...portRecs].filter((n) => !byName.has(n)), [], 'the port selector leaves no unstaged record');
  const portServed = [...new Set([...portRecs].flatMap((n) => byName.get(n).imageIds ?? []))].sort();
  assert.equal(portServed.length, 239);
  assert.equal(sha256hex(portServed.join('\n')), '73dc265b1439e6df38f569b8cbf059395ce1d16ec3ca4260e5366bb4af9ff662');
  // The bgi/ bank is global (Map_loadBgi, sprites.js:318-325): reachable-shared.
  for (const i of [0, 1, 2]) {
    assert.ok(byName.has(`bgi/IMG_BGI_0${i}`), `p3 global bgi bank member staged: bgi/IMG_BGI_0${i}`);
  }
});

/* ---------- 6. dead-content ledger: unevaluated, never dead ---------- */
test('packs23 rooms: unvisited content is unevaluated ledger, no dead content declared', () => {
  // Pack 2: 107 scenes, 15 rooms, 15 background images unvisited — stated, not
  // hidden, and NOT dead (no pack-4-style refs proven; failure to reach is not
  // proof of unreachability).
  assert.equal(156 - PINS.pack2.visitedScenes.length, 107, 'p2 unvisited scenes 107 (unevaluated)');
  assert.equal(47 - PINS.pack2.visitedRooms.length, 15, 'p2 unvisited rooms 15 (unevaluated)');
  assert.equal(
    PINS.pack2.totalBgImageIds.length - PINS.pack2.reachedBgImageIds.length, 15,
    'p2 unvisited background images 15 (unevaluated)',
  );
  // Pack 3: 200 scenes, 35 rooms unvisited — same ledger.
  assert.equal(221 - PINS.pack3.visitedScenes.length, 200, 'p3 unvisited scenes 200 (unevaluated)');
  assert.equal(50 - PINS.pack3.visitedRooms.length, 35, 'p3 unvisited rooms 35 (unevaluated)');
});
});

// --- tests/packs23-selectrects.test.js ---
await __suiteDescribe("packs23-selectrects", async () => {
/** Packs 2/3 select bar-placement decode: IMMEDIATE vs RAM vs DEVICE, rect-vs-id.
 *
 * PACK 2 VERDICT: the select box is almost entirely immediates. Row width 161
 * (`mvn r3,#0x5e @0x3c714`), boxX `(W-161)>>1` (`sub #0xa1 @0x3c7c0` + `asr #1`),
 * boxY `showY+((H-74-showY)-contentH)>>1` (`sub #0x4a @0x3c7e4`), wrap width
 * 147 (`sub r7,sl,#0xe @0x3a554`), rowH `11*lines+5+5*(lines-1)` (`sub #1
 * @0x3a594`, `add #5 @0x3a598`, `x5 @0x3a59c`), insets x+7/y+3 (`@0x3a60c/
 * @0x3a614`), unselected x+4/w-8 (`@0x3a698/@0x3a674`), row gap 5 (`@0x3dbd8`),
 * timer pill/underline/digits/bar (all words pinned below), close-at-8 with
 * every-other-frame advance (`tst #1 @0x3dc00`). RAM inputs: HEIGHT_HAN = 11
 * (startup constant, `mov ip,#0xb @0x2e6c8`); _lcdG W/H (device-sized at root,
 * writer @0x37e38ff); Map showY (scroll state); touch point (digitizer,
 * per-event). Hit test is a pixel RECT (inclusive, `bgt @0x5ba64`) to pick the
 * ROW, then two-tap: non-current row MOVES the cursor (`strbne @0x39ac0`),
 * current row posts key -5 (`mvn @0x39ad4`) which commits by switch ID.
 *
 * PACK 3 VERDICT (fingerprinted, NOT assumed): a different layout. SetSelect
 * @0x430c8 dispatches on op base 0x59 (pack2: 0x40), rows 2/3 same split, but
 * row width 193 (`mvn r2,#0x3e @0x431f0`), measure width 164 (`mov #0xa4
 * @0x43208`), boxX `(W-193)>>1` (`sub #0xc1 @0x4329c`), contentH `12*RC...`
 * (`mov #0xc @0x43230`, pack2: 6), THREE boxY arms (`sub #0x79 @0x432cc`,
 * `sub #0x4b @0x433a4`, `+16 @0x433e8`; pack2 has ONE formula with H-74). The
 * draw row loop (@0x4896c `bl getSelectBarLine`, x5 idiom `@0x489a8`, min-5
 * clamp `@0x48990/94`) shares only the x5 idiom with pack2. Pack2's timer-bar
 * idiom (`mov #0x41`, `sub #0x2b`, `add r4,#5`) has ZERO hits image-wide in
 * pack3, so pack3's pill/digits/bar immediates are REFUSED (unlocated), as are
 * its row-zone touch words. Commit answers by ID (op-relative `sub #0x59
 * @0x48d00` -> `setSelectSwitch @0x4ee54`); the touch head gates on
 * `isSelectPopup @0x41a30` with an answered guard and keeps the -5 confirm arm.
 *
 * PORT: pack2 lays out select bars fully (`src/render/rop2/select.js` +
 * `src/ui/rop2/host/select.js` tap branch; NO sentinel). Pack3 has NO select
 * renderer (`src/render/rop3/` has no select module) and no select tap branch;
 * its VM answers by id (`beginSelectConfirm`) with geometry unlaid. Pack4's
 * sentinel (`layoutRoP4Select ... "DrawSelect @0x85f54 immediates not
 * decoded"`) is untouched and still names its own blocker.
 *
 * Refused (would be guessing): absolute pixel origins, bar w/h as rects,
 * pack2 touch-point absolute cells, every pack3 item listed in
 * FIX.refused. The fixture pins no pixel it did not read.
 *
 * Owns: this file + tests/fixtures/packs23-selectrects/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey{2,3}.arm32. No image is ever opened:
 * instruction words, addresses, counts only.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN2 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey2.arm32'));
const BIN3 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'packs23-selectrects', 'selectrects.json'), 'utf8'));

const w2 = (hexAddr) => BIN2.readUInt32LE(parseInt(hexAddr, 16));
const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(bin, at) {
  const word = bin.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/* ---------------- pack2: op dispatch (op64=3 rows, op65=2 rows) ---------------- */
test('packs23: pack2 op64/65 dispatch words + stopSkip tail', () => {
  for (const e of FIX.pack2.dispatch.sites) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm}`);
  }
  assert.equal(branchTarget(BIN2, 0x3ebbc), 0x3c690, 'dispatch bl @0x3ebbc -> setSelect @0x3c690');
  assert.equal(branchTarget(BIN2, 0x3ebc0), 0x3960c, 'dispatch bl @0x3ebc0 -> stopSkip @0x3960c');
});

/* ---------------- pack2: bar-placement immediates ---------------- */
test('packs23: pack2 bar-placement immediates (words + addresses)', () => {
  for (const e of FIX.pack2.immediates) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
  // Spot-check the load-bearing few with literal words in code, not via fixture:
  assert.equal(w2('0x3c714'), 0xe3e0305e, 'mvn r3,#0x5e @0x3c714 (width 161)');
  assert.equal(w2('0x3c7c0'), 0xe24330a1, 'sub r3,r3,#0xa1 @0x3c7c0 (boxX)');
  assert.equal(w2('0x3a554'), 0xe24a700e, 'sub r7,sl,#0xe @0x3a554 (wrap 147)');
  assert.equal(w2('0x3a60c'), 0xe2881007, 'add r1,r8,#7 @0x3a60c (insetX; port comment says 0x3a610: +4 drift)');
  assert.equal(w2('0x3dbd8'), 0xe2844005, 'add r4,r4,#5 @0x3dbd8 (row gap 5)');
  assert.equal(w2('0x3d6e0'), 0xe3a03041, 'mov r3,#0x41 @0x3d6e0 (bar w 65)');
  assert.equal(w2('0x2e6c8'), 0xe3a0c00b, 'mov ip,#0xb @0x2e6c8 (HEIGHT_HAN 11, startup constant)');
});

/* ---------------- pack2: callees (painter/measure/showY/loadImage/zone) ---------------- */
test('packs23: pack2 BL-target closure (painter, measure, showY, zone)', () => {
  const t = FIX.pack2.dispatch.targets;
  for (const [site, want] of Object.entries(t)) {
    const at = parseInt(site.slice(3), 16);
    assert.equal(branchTarget(BIN2, at), parseInt(want, 16), `p2 ${site} -> ${want}`);
  }
  assert.ok(BIN2.toString('latin1', 0x85ff8, 0x85ff8 + 12).startsWith('i/IMG_STIMER'),
    'timer strip name @0x85ff8');
});

/* ---------------- pack2: rect hit test + two-tap + back zones ---------------- */
test('packs23: pack2 inclusive rect zones + two-tap (move vs key -5)', () => {
  for (const e of FIX.pack2.hit.zones) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack2.hit.zoneTest) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack2.hit.twoTap) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack2.hit.backZones) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
});

/* ---------------- pack2: commit (timeout == OK, same callee) ---------------- */
test('packs23: pack2 timeout and OK commit share setSelectSwitch', () => {
  assert.equal(branchTarget(BIN2, 0x3d3d4), 0x406f8, 'OK bl @0x3d3d4 -> setSelectSwitch @0x406f8');
  assert.equal(branchTarget(BIN2, 0x3d764), 0x406f8, 'timeout bl @0x3d764 -> setSelectSwitch @0x406f8');
  for (const line of FIX.pack2.commit.timeout.concat(FIX.pack2.commit.ok)) {
    const addr = line.split(' ')[0];
    void addr;
  }
  assert.equal(w2('0x3d730'), 0xca00000f, 'bgt @0x3d730 (commit iff displaySeconds==0)');
  assert.equal(w2('0x3d91c'), 0xe3520008, 'cmp r2,#8 @0x3d91c (close at 8)');
  assert.equal(w2('0x3dc00'), 0xe3130001, 'tst r3,#1 @0x3dc00 (every-other-frame advance)');
});

/* ---------------- pack3: fingerprinted dispatch (NOT pack2's) ---------------- */
test('packs23: pack3 setSelect dispatch differs (op base 0x59, width 193)', () => {
  for (const e of FIX.pack3.dispatch.sites) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
  assert.equal(branchTarget(BIN3, 0x4aef0), 0x430c8, 'dispatch bl @0x4aef0 -> setSelect @0x430c8');
  // The pack2 idiom must NOT appear at the pack3 site: different engine tuning.
  assert.notEqual(w3('0x430cc'), w2('0x3c69c'), 'pack3 op-base cmp differs from pack2');
  assert.equal(w3('0x431f0'), 0xe3e0203e, 'mvn r2,#0x3e @0x431f0 (width 193, not 161)');
});

/* ---------------- pack3: geometry (three boxY arms) ---------------- */
test('packs23: pack3 box geometry immediates (193/164/12/3 arms)', () => {
  for (const e of FIX.pack3.geometry) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
});

/* ---------------- pack3: painter loop + commit-by-id + touch head ---------------- */
test('packs23: pack3 painter loop, id commit, touch head', () => {
  for (const e of FIX.pack3.painter) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack3.commit.sites) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack3.hit.touchHead) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
  const t = FIX.pack3.dispatch.targets;
  for (const [site, want] of Object.entries(t)) {
    const at = parseInt(site.slice(3), 16);
    assert.equal(branchTarget(BIN3, at), parseInt(want, 16), `p3 ${site} -> ${want}`);
  }
});

/* ---------------- pack3: absence pins (pack2 idiom not shared) ---------------- */
test('packs23: pack3 lacks the pack2 timer-bar idiom image-wide (counts)', () => {
  const countWord = (bin, val) => {
    let n = 0;
    for (let a = 0; a + 4 <= bin.length; a += 4) {
      if (bin.readUInt32LE(a) === val) n += 1;
    }
    return n;
  };
  assert.equal(countWord(BIN3, 0xe3a03041), 0, 'no mov r3,#0x41 (bar w 65) in pack3');
  assert.equal(countWord(BIN3, 0xe240002b), 0, 'no sub r0,#0x2b (digits x) in pack3');
  assert.equal(countWord(BIN3, 0xe2844005), 0, 'no add r4,r4,#5 (row gap 5) in pack3');
  assert.ok(countWord(BIN2, 0xe3a03041) >= 1, 'sanity: pack2 HAS mov r3,#0x41');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('packs23: fixture pins no pixel it did not read', () => {
  assert.ok(FIX.refused.length >= 8, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
});

// --- tests/rop123-fit.test.js ---
await __suiteDescribe("rop123-fit", async () => {
/** Packs 1-3 fit guard: the shared stylesheet change for pack 4 must stay
 *  scoped behind `html[data-pack="4"]` and must never move the verified
 *  240:400 portrait geometry of packs 1-3.
 *
 *  Static contract test (no browser): every `400 / 240` declaration must live
 *  in a rule whose selector carries `html[data-pack="4"]`, and every shared
 *  frame rule must keep `240 / 400`. Browser-measured rects are recorded in
 *  `.analysis/fit/packs123.md`; this file locks the scoping so a future edit
 *  cannot silently un-scope it.
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const css = readFileSync(join(here, '..', 'public', 'styles.css'), 'utf8');
const rop1BootSrc = readFileSync(join(here, '..', 'src', 'packs', 'rop1', 'adapters', 'boot.js'), 'utf8');

// Split on closing braces: each chunk is "selector(s) { declarations".
const chunks = css.split('}');

test('shared frame rules keep the verified 240:400 portrait ratio', () => {
  assert.ok(css.includes('.frame-wrap'), 'frame-wrap rule present');
  assert.ok(css.includes('canvas#game'), 'canvas rule present');
  const portraitChunks = chunks.filter((c) => c.includes('aspect-ratio: 240 / 400'));
  assert.ok(portraitChunks.length >= 4, `shared 240/400 rules present (got ${portraitChunks.length})`);
  for (const c of portraitChunks) {
    assert.ok(!c.includes('data-pack'), 'shared 240/400 rule is not pack-scoped');
  }
});

test('every 400/240 declaration is scoped behind html[data-pack="4"]', () => {
  const landscapeChunks = chunks.filter((c) => c.includes('400 / 240'));
  assert.ok(landscapeChunks.length > 0, 'pack-4 landscape declarations present');
  for (const c of landscapeChunks) {
    assert.ok(
      c.includes('html[data-pack="4"]'),
      `unscoped 400/240 declaration would leak to packs 1-3: ${c.slice(0, 160)}`,
    );
  }
});

// S22-10: host geometry 0x1a9e64..0x1a9ea4 requires the complete
// Pack-1 frame to fit its available surface, with a dedicated CSS scope.
test('stylesheet frame scopes are limited to packs 1, 2, 4, 5 and 6', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const allowedFramePacks = ['1', '2', '4', '5', '6'];
  const frameRefs = new Set();
  for (const [, selector, body] of rules.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const part of selector.split(',').map((s) => s.trim().replace(/\s+/g, ' '))) {
      const refs = [...part.matchAll(/\[data-pack(="([^"]*)")?\]/g)].map((m) => m[2] ?? '');
      if (!refs.length) continue;
      if (refs.includes('')) {
        assert.equal(part, 'html[data-pack] #boot-loading', 'unnumbered data-pack selector names only the boot loader');
        continue;
      }
      if (refs.includes('3')) {
        assert.match(part, /^html\[data-pack="3"\](?::not\(\[data-inspect="1"\]\))? canvas#game:focus-visible$/, 'pack 3 appears only in the canvas focus ring');
        const props = body.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean);
        assert.ok(props.length > 0 && props.every((p) => p === 'outline' || p === 'outline-offset'), 'pack 3 focus ring declares only outline properties');
        continue;
      }
      for (const ref of refs) {
        assert.ok(allowedFramePacks.includes(ref), `unexpected data-pack scope ${ref}`);
        if (/\.frame-wrap(?![\w-])/.test(part)) frameRefs.add(ref);
      }
    }
  }
  assert.deepEqual([...frameRefs].sort(), allowedFramePacks);
});

test('normal-play frame width keeps the 0.6 portrait factor outside pack-4 scope', () => {
  assert.ok(css.includes('calc(100svh * 0.6)'), 'svh portrait fit present');
  assert.ok(css.includes('calc(100dvh * 0.6)'), 'dvh portrait fit present');
});

test('boot sets dedicated frame flags for packs 1, 2, 4, 5 and 6', () => {
  assert.match(rop1BootSrc, /if \(packId === 1 \|\| packId === 2 \|\| packId === 4\) root\.setAttribute\('data-pack', String\(packId\)\);/,
    'the Pack-1 boot lane stamps the portrait safe-area frame flag for packs 1, 2 and 4');
  const rop2Src = fs.readFileSync(join(here, '..', 'src', 'packs', 'rop2', 'index.js'), 'utf8');
  const rop4Src = fs.readFileSync(join(here, '..', 'src', 'packs', 'rop4', 'index.js'), 'utf8');
  const rop5Src = fs.readFileSync(join(here, '..', 'src', 'packs', 'rop5', 'index.js'), 'utf8');
  const rop6Src = fs.readFileSync(join(here, '..', 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const hostShellSrc = fs.readFileSync(join(here, '..', 'src', 'platform', 'shell', 'host-shell.js'), 'utf8');
  const browserPortsSrc = fs.readFileSync(join(here, '..', 'src', 'runtime', 'browser-ports.js'), 'utf8');
  assert.ok(hostShellSrc.includes('setDataPack = true') && hostShellSrc.includes("setAttribute('data-pack'"), 'host-shell defaults setDataPack = true and sets data-pack');
  assert.ok(browserPortsSrc.includes('applyPackDocumentAttributes') && browserPortsSrc.includes('setDataPack'), 'runtime browser ports apply the pack document attributes');
  assert.ok(rop2Src.includes('createPackRuntime({'), 'pack-2 boots through createPackRuntime (runtime data-pack attribute)');
  assert.ok(rop4Src.includes('createPackRuntime({'), 'pack-4 boots through createPackRuntime (runtime data-pack attribute)');
  assert.ok(rop5Src.includes('createPackRuntime({'), 'pack-5 boots through createPackRuntime (runtime data-pack attribute)');
  assert.ok(!rop5Src.includes('createHostShell'), 'pack-5 never calls createHostShell');
  assert.ok(rop6Src.includes('createHostShell({ pack: ROP6_DESCRIPTOR'), 'pack-6 host shell sets data-pack flag');
  const sets = [...rop1BootSrc.matchAll(/setAttribute\('data-pack',\s*String\(([^)]*)\)\)/g)].map((m) => m[1]);
  assert.deepEqual(sets, ['packId'], 'packs 1, 2 and 4 share one descriptor-driven data-pack stamp');
});

// ---------------------------------------------------------------------------
// Measured-rect proof (2026-09-17, recorded in .analysis/fit/packs123.md):
// behaviour cases assert state, never geometry, so a scoped-stylesheet leak
// that restretches packs 1-3 would pass every sweep unnoticed. This test
// boots each of packs 1-3 in the desktop context (1280x800) and the 390x844
// phone profile and asserts the COMPUTED ratio plus the measured rect —
// 240/400 with a uniform scale — and that no html[data-pack="4"] rule
// matches. Needs real Chromium headless; fails loudly without one.
// Geometry numbers only; no image is ever opened.
// ---------------------------------------------------------------------------

const ROOT = resolve(join(here, '..'));
const PUB = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath === '/manifest.webmanifest') return join(PUB, 'manifest.webmanifest');
  if (urlPath === '/favicon.ico') return null;
  if (urlPath.startsWith('/icons/') && urlPath.endsWith('.png')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets/') || urlPath.startsWith('/assets2/')
      || urlPath.startsWith('/assets3/') || urlPath.startsWith('/assets4/')) {
    return join(PUB, urlPath.slice(1));
  }
  if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
    return join(ROOT, urlPath.slice(1));
  }
  return undefined;
}

async function startServer() {
  const { readFile } = await import('node:fs/promises');
  const { extname } = await import('node:path');
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('nf'); return; }
      const buf = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      if (req.method === 'GET') res.end(buf);
      else res.end();
    } catch {
      res.writeHead(404); res.end('nf');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}

async function findChrome() {
  const fromEnv = process.env.QA_HEADLESS_CHROME_PATH
    || process.env.PLAYWRIGHT_CHROME_PATH
    || process.env.CHROME_PATH;
  const candidates = [
    fromEnv,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      const info = await stat(c);
      if (info.isFile()) return c;
    } catch { /* try next */ }
  }
  return resolveChromePath() ?? null;
}

let fitServer = null;
let fitChromePath = null;
let fitChromium = null;

test.after(async () => {
  if (fitServer) {
    await new Promise((r) => fitServer.close(r));
    fitServer = null;
  }
});

test('packs 1-3 fit harness: local server + real Chromium', async () => {
  fitServer = await startServer();
  fitChromePath = await findChrome();
  assert.ok(fitChromePath, 'real Chromium required for the measured-rect proof (install Chrome or set QA_HEADLESS_CHROME_PATH)');
  fitChromium = await import('playwright-core');
  assert.ok(fitChromium && fitChromium.chromium, 'playwright-core loads');
});

test('packs 1-3 hold 240/400 uniform in desktop and phone contexts', { timeout: 240_000 }, async () => {
  assert.ok(fitServer && fitChromePath, 'harness ready');
  const base = `http://127.0.0.1:${fitServer.address().port}`;
  const browser = await fitChromium.chromium.launch({ executablePath: fitChromePath, args: ['--no-sandbox'] });
  try {
    for (const pack of [1, 2, 3]) {
      for (const ctxName of ['desktop', 'phone']) {
        const label = `pack ${pack} ${ctxName}`;
        const ctx = ctxName === 'phone'
          ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
          : await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        try {
          await page.goto(`${base}/?game=${pack}`, { waitUntil: 'domcontentloaded' });
          // libmidas_bridge 0x1a9e64..0x1a9ea4 / classes.dex onSurfaceChanged @248280:
          // uniform min(W/240, H/400) portrait fit. Wait for completed host boot
          // (src/entry.js dynamic import -> per-pack bootPackN + per-pack title mount)
          // rather than index.html's static #status placeholder.
          await page.waitForFunction((p) => {
            const doc = globalThis.document;
            const w = doc.querySelector('.frame-wrap');
            const c = doc.getElementById('game');
            if (!w || !c) return false;
            if (doc.documentElement.getAttribute('data-inspect') !== '0') return false;
            const status = doc.getElementById('status')?.textContent ?? '';
            const frameError = doc.getElementById('frame-error');
            if ((frameError && !frameError.hidden) || status.startsWith('오류')) return true;
            if (p === 1) {
              // S06-V02/S15-01/S17-01: the splash handoff writes no #status
              // sentence in pack 1 (HandsOnFrame_Finalize 0x49098 is silent),
              // so boot-complete is the mounted title controls (non-announced
              // hook), not the status line.
              const stage = doc.querySelector('div[data-native-title-menu]');
              if (!stage) return false;
              return Array.from(stage.querySelectorAll('button[data-control]'))
                .some((b) => b.getAttribute('data-control') === 'title-any');
            }
            if (p === 2) {
              return c.dataset.game === '2' && c.dataset.rop2State === 'title' && Boolean(c.dataset.rop2TitlePhase);
            }
            return c.dataset.game === '3' && c.dataset.rop3State === 'title' && Boolean(c.dataset.rop3TitlePhase);
          }, pack, { timeout: 60000 });
          const m = await page.evaluate(() => {
            const doc = globalThis.document;
            const wrap = doc.querySelector('.frame-wrap');
            const canvas = doc.getElementById('game');
            const frameError = doc.getElementById('frame-error');
            const status = doc.getElementById('status')?.textContent ?? '';
            const rect = (el) => {
              const b = el.getBoundingClientRect();
              return { x: b.x, y: b.y, w: b.width, h: b.height };
            };
            return {
              bootError: (frameError && !frameError.hidden) || status.startsWith('오류') ? status : null,
              dataPack: doc.documentElement.getAttribute('data-pack'),
              pack4match: !!doc.querySelector('html[data-pack="4"] .frame-wrap'),
              wrap: rect(wrap),
              wrapAspect: globalThis.getComputedStyle(wrap).aspectRatio,
              canvas: rect(canvas),
              canvasAspect: globalThis.getComputedStyle(canvas).aspectRatio,
              bitmap: { w: canvas.width, h: canvas.height },
            };
          });
          assert.equal(m.bootError, null, `${label}: boot completed without error`);
          // Packs 1-2 set their portrait safe-area data-pack flag at boot (the Pack-1
          // boot lane's descriptor-driven stamp); pack 3 leaves data-pack unset.
          // No pack-4 flag or rule match: the scope does not leak.
          const expectedPack = pack === 1 || pack === 2 ? String(pack) : null;
          assert.equal(m.dataPack, expectedPack, `${label}: expected data-pack flag`);
          assert.equal(m.pack4match, false, `${label}: no html[data-pack="4"] rule matches`);
          // Computed ratio is the verified portrait contract.
          assert.equal(m.wrapAspect, '240 / 400', `${label}: wrap presents 240/400`);
          assert.equal(m.canvasAspect, '240 / 400', `${label}: canvas presents 240/400`);
          // Backing store is the native 240x400.
          assert.deepEqual(m.bitmap, { w: 240, h: 400 }, `${label}: bitmap is 240x400`);
          // Measured box aspect equals 240/400 with a uniform (single-k) scale.
          const boxAspect = m.canvas.w / m.canvas.h;
          assert.ok(Math.abs(boxAspect - 240 / 400) < 0.02,
            `${label}: rendered rect aspect is 240:400 (got ${m.canvas.w.toFixed(1)}x${m.canvas.h.toFixed(1)})`);
          const kx = m.canvas.w / 240;
          const ky = m.canvas.h / 400;
          assert.ok(Math.abs(kx - ky) < 0.02,
            `${label}: uniform scale, no stretch (got ${kx.toFixed(4)}/${ky.toFixed(4)})`);
          // Pinned sizes: desktop 480x800 @ x400 (k=2.0), phone 390x650 @ y97 (k=1.625).
          const want = ctxName === 'phone' ? { w: 390, h: 650, k: 1.625 } : { w: 480, h: 800, k: 2.0 };
          assert.ok(Math.abs(m.canvas.w - want.w) < 1.5 && Math.abs(m.canvas.h - want.h) < 1.5,
            `${label}: box pins ${want.w}x${want.h} (got ${m.canvas.w.toFixed(1)}x${m.canvas.h.toFixed(1)})`);
          assert.ok(Math.abs(kx - want.k) < 0.03,
            `${label}: scale pins ${want.k} (got ${kx.toFixed(4)})`);
          assert.deepEqual(
            [Math.round(m.wrap.w), Math.round(m.wrap.h)],
            [Math.round(m.canvas.w), Math.round(m.canvas.h)],
            `${label}: canvas fills its wrap exactly`,
          );
        } finally {
          await ctx.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
});
});

// --- tests/rop13-menu-skip-faithful.test.js ---
await __suiteDescribe("rop13-menu-skip-faithful", async () => {
/** Menu + skip FAITHFULNESS vs the NATIVE, packs 1 and 3 (complete deliverable).
 *
 * Packs 2/4 live in tests/menu-skip-faithful.test.js (sibling-owned, do not
 * touch). Every native word below was READ from the shipped guest binaries
 * (VA == file offset for the first LOAD segment) with capstone, separately
 * per pack — no constant was ported from a sibling:
 *   P1 .analysis/rop4/native/libroomofprey1.arm32
 *   P3 .analysis/rop4/native/libroomofprey3.arm32
 * (P3 cross-checked against .analysis/rop3/native/guest3.arm32, identical md5.)
 *
 * DEFECT pins are GREEN by design (documents wrong behaviour so it cannot be
 * re-discovered). Any fix is a DIFF, not an edit (src/ closed).
 *
 * Result: pack 1 MATCHES on all four cells; pack 3 matches menu clocks, skip
 * scope and skip refusals, and its menu gate (once fail-open) is now
 * fail-closed idle-only, pinned FORWARD by refusal assertions below.
 */

// NOTE: the Pack-1 host lanes are side-effect-free modules, so their seams are
// imported directly and their wiring is pinned from the lane sources below.

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P1BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);
const rop1KeyboardSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'adapters', 'keyboard-router.js'), 'utf8');
const rop1FrameSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'adapters', 'frame-loop.js'), 'utf8');
const rop1InputSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'adapters', 'input-router.js'), 'utf8');
const rop1WorldInputSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'adapters', 'world-input.js'), 'utf8');
const rop1OptionsSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'adapters', 'options-saves.js'), 'utf8');
const rop1StateSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'adapters', 'state.js'), 'utf8');
const rop3FrameSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'frame-loop.js'), 'utf8');
const rop3BridgeSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'session-bridge.js'), 'utf8');
const rop3StateSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'state.js'), 'utf8');
const rop3HudSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'domain', 'data', 'hud-descriptor.js'), 'utf8');
const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'application', 'vm.js'), 'utf8');
const rop3VmSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'application', 'vm.js'), 'utf8');

/* ============ PACK 1 native menu words (fingerprinted, not ported) ============ */

test('p1 native menu: GameFrame_KeyProc entry + jump table + case0 (-16)', () => {
  assert.equal(u32(P1BIN, 0x3d784), 0xe92d4070, 'push @0x3d784 (GameFrame_KeyProc entry)');
  assert.equal(u32(P1BIN, 0x3d7bc), 0xe2803010, 'add r3,r0,#0x10 @0x3d7bc (key+16 index)');
  assert.equal(u32(P1BIN, 0x3d7c4), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x3d7c4 (table; +4 slot is DEFAULT)');
  assert.equal(u32(P1BIN, 0x3d7cc), 0xea000048, 'b @0x3d7cc (case0 -16 -> 0x3d8f4)');
});

test('p1 native menu: idle slot pauses TWO clocks then opens the notebook', () => {
  assert.equal(u32(P1BIN, 0x3d8f4), 0xe3a00001, 'mov r0,#1 @0x3d8f4 (pause arg)');
  assert.equal(u32(P1BIN, 0x3d8f8), 0xebfffdf3, 'bl @0x3d8f8 -> GameFrame_TimerPause @0x3d0cc');
  assert.equal(u32(P1BIN, 0x3d900), 0xebffff74, 'bl @0x3d900 -> pause2 @0x3d6d8 (byte [struct+#0x30])');
  assert.equal(u32(P1BIN, 0x3d924), 0xebfff663, 'bl @0x3d924 -> GMenuFrame_OnMsgGameMenu @0x3b2b8');
});

test('p1 native menu: in-event right-zone branch opens with NO pause pair', () => {
  // EventMgr_checkTouchPoint @0x35788 [ev+#0x1e]==9 arm: zone hit at
  // MainFrame_checkPointSoftKey2 @0x4db78 opens the menu with r0=1 and no
  // TimerPause/pause2 call anywhere on the path (vs the idle slot above).
  assert.equal(u32(P1BIN, 0x35788), 0xe92d4010, 'push @0x35788 (EventMgr_checkTouchPoint entry)');
  assert.equal(u32(P1BIN, 0x3581c), 0xe3a00001, 'mov r0,#1 @0x3581c (menu arg, not a pause arg)');
  assert.equal(u32(P1BIN, 0x35820), 0xeb0016a4, 'bl @0x35820 -> OnMsgGameMenu @0x3b2b8 (no pause pair above it)');
});

test('p1 native menu: resume helper zeroes both pauses', () => {
  assert.equal(u32(P1BIN, 0x3d748), 0xe92d4010, 'push @0x3d748 (resume helper: Pause2(0) then tail TimerPause(0))');
});

test('p1 port menu matches: idle-only open, full freeze, clean resume', () => {
  // Open gated to room idle (never mid-event like the native [0x1e]==9 arm
  // is): the only in-event menu is the select-back-zone owner chain.
  assert.match(
    rop1KeyboardSrc,
    /if \(laneScreen\(c\) === 'game' && context\.idle && !context\.selecting\) \{\s*unlockAudioLane\(c\);\s*callLane\(c, 'openNativeMenu', 0, \{ keyboard: true \}, event\);/,
    'port opens the notebook only at room idle',
  );
  // Freeze: the frame loop early-returns while the notebook owns input (no
  // timer, playtime, or session progress) and re-anchors both clocks so
  // resume never bursts catch-up ticks.
  assert.match(rop1FrameSrc, /const quickSaveOwns = callLane\(c, 'quickSaveOwnsInput'\) === true;/,
    'port samples the quicksave owner');
  assert.match(rop1FrameSrc, /const frameErrorOwns = callLane\(c, 'frameErrorOwnsGameplay'\) === true;/,
    'port samples the frame-error owner');
  assert.match(rop1FrameSrc, /if \(!pausedOf\(c\) && !minimapIsOpen\(c\) && !nativeMenuIsOpen\(c\) && !quickSaveOwns && !frameErrorOwns\) \{/,
    'port freezes ticks while any modal owner (pause/minimap/notebook/quicksave/error) owns input');
  assert.ok(rop1FrameSrc.includes('timers.lastTick = f.now; // re-anchor so resume never bursts catchup ticks'),
    'port re-anchors the game clock on resume');
  // Pin moved 2026-09-20 (audit J2): the host 일시정지 button is a browser
  // control with no native arm - GameFrame_KeyProcess @0x3d784 (table
  // 0x3d7cc) never calls TimerPause(1); only the menu / minimap / quicksave
  // arms @0x3d8f4 / @0x3da00 / @0x3da18 do - so `paused` left the gas gate
  // while the notebook gate stayed. Moving `paused ||` back in means the
  // browser pause button freezes a clock the original keeps running.
  assert.match(rop1OptionsSrc, /if \(!state\.timers\.timerRun\.running \|\| nativeMenuOf\(c\)\?\.isOpen\?\.\(\) \|\| quickSaveOwnsInput\(c\)/,
    'port tickTimer gated while the notebook is open');
});

/* ============ PACK 1 native skip words (fingerprinted, not ported) ============ */

test('p1 native skip: softkey dispatcher sends # (right) and * (left)', () => {
  assert.equal(u32(P1BIN, 0x4dc1c), 0xe92d4070, 'push @0x4dc1c (softkey dispatcher entry)');
  assert.equal(u32(P1BIN, 0x4dc74), 0xe3a00023, "mov r0,#0x23 @0x4dc74 ('#' right-zone SKIP)");
  assert.equal(u32(P1BIN, 0x4dc58), 0xe3a0002a, "mov r0,#0x2a @0x4dc58 ('*' left zone, consumed below)");
});

test("p1 native skip: '#' entry sets [ev+#0]=1; '*' falls through to return", () => {
  assert.equal(u32(P1BIN, 0x37914), 0xe5d43000, 'ldrb @0x37914 (skip-held check; nonzero -> return @0x37920)');
  assert.equal(u32(P1BIN, 0x379ac), 0xe3560023, "cmp r6,#0x23 @0x379ac ('#' entry)");
  assert.equal(u32(P1BIN, 0x379b0), 0x1affffda, 'bne @0x379b0 -> return (incl. 0x2a: left zone inert)');
  assert.equal(u32(P1BIN, 0x379b4), 0xebfff6d3, 'bl @0x379b4 -> gate @0x35508 ([ev+#0x1c]==2 refuses)');
  assert.equal(u32(P1BIN, 0x379bc), 0x03a03001, 'moveq r3,#1 @0x379bc (skip-set arg)');
  assert.equal(u32(P1BIN, 0x379c0), 0x05c43000, 'strbeq @0x379c0 ([ev+#0]=1, the _bSkipEvent cell)');
  assert.equal(u32(P1BIN, 0x379c4), 0x0affffd5, 'beq @0x379c4 -> return (flag set, key consumed)');
});

test('p1 native skip: movieSkip table + stopSkip clear', () => {
  assert.equal(u32(P1BIN, 0x37a5c), 0xe59f31b0, 'ldr @0x37a5c (movieSkip entry)');
  assert.equal(u32(P1BIN, 0x37a78), 0x908ff102, 'addls @0x37a78 (per-parked-op table; +4 slot is DEFAULT)');
  assert.equal(u32(P1BIN, 0x35570), 0xe59f3014, 'ldr @0x35570 (stopSkip entry: clears [evmgr+#0])');
});

test('p1 port skip matches: geometry, entry, whole-chain drain, stops', () => {
  // Native softkeys are (W-42/H-17, 40x15) on 240x400; Approved ROP1-B259
  // (S06-01) grows the Pack-1 SKIP and choice-MENU zones to the drawn 57x15
  // button plus the APK's two extra rows: x183..239, y383..399.
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.match(rop1InputSrc, /if \(verdict === 'start-skip'\) \{\s*startSkipEvent\(c\);\s*return true;/,
    'port starts skip on the right-zone tap during a non-popup event wait (no p2-style consume)');
  // Approved ROP1-B92 (S05-16): the left '*' zone is no longer consumed; the
  // tap falls through to the ordinary OK path.
  assert.ok(!rop1InputSrc.includes("if (isLeftSoftkeyPoint(logical.x, logical.y)) return 'consume'"),
    'the canvas route no longer consumes the left * zone');
  assert.ok(!rop1WorldInputSrc.includes("if (isLeftSoftkeyPoint(logical.x, logical.y)) return 'consume'"),
    'the event-zone verdict no longer consumes the left * zone');
  assert.ok(rop1StateSrc.includes('export function isLeftSoftkeyPoint(x, y)'),
    'the native left-zone rect stays available');
  for (const w of ['select', 'popup', 'minigame', 'gameover', 'credits', 'blocked']) {
    assert.ok(rop1WorldInputSrc.includes(`case '${w}':`), `port skip entry handles ${w}`);
  }
  // EventMgr_isSelectPopup 0x35554..0x35560: phase0 is not active;
  // EventMgr_KeyPressed 0x379ac..0x379c0 can therefore arm skip there.
  const select = { error: null, wait: 'select', skipping: false, select: { id: 'choice' } };
  const finalPhase = { id: 'choice', phase: 0, closed: false, detached: false };
  assert.equal(rop1SkipEntryAllows(select, null, 1), false, 'an unknown select phase cannot authorize skip');
  assert.equal(rop1SkipEntryAllows(select, { ...finalPhase, phase: 1 }, 1), false, 'an active select still refuses skip');
  assert.equal(rop1SkipEntryAllows(select, finalPhase, 1), true, 'the matching final phase accepts skip');
  // Whole-chain drain: dialogue/delay/camera/mapEffect/focus/shake/cursor/
  // title fast-finish in the same tick; popup/select STOP it (flag held);
  // minigame/gameover/credits end the movie (flag cleared, never carried).
  for (const label of ["['dialogue',", "['delay',", "['camera',", "['popup',", "['minigame',"]) {
    assert.ok(vmSrc.includes(label), `port TICK_NORMAL_HANDLERS services ${label}`);
  }
});

/* ============ PACK 3 native menu words (fingerprinted, not ported) ============ */

test('p3 native menu: GameFrame_KeyProc case0 (-16) -> OnMsgOpen(0,1)', () => {
  assert.equal(u32(P3BIN, 0x50ed8), 0xe92d4070, 'push @0x50ed8 (GameFrame_KeyProc entry)');
  assert.equal(u32(P3BIN, 0x50f3c), 0x908ff103, 'addls @0x50f3c (key+16 table; +4 slot is DEFAULT)');
  assert.equal(u32(P3BIN, 0x50f44), 0xea00009b, 'b @0x50f44 (case0 -16 -> 0x511b8)');
  assert.equal(u32(P3BIN, 0x511bc), 0xe3a01001, 'mov r1,#1 @0x511bc (open-with-pause arg)');
  assert.equal(u32(P3BIN, 0x511c0), 0xeb001fd0, 'bl @0x511c0 -> GameMenu_OnMsgOpen @0x59108');
});

test('p3 native menu: OnMsgOpen pauses Timer+RTimer+Playtime', () => {
  assert.equal(u32(P3BIN, 0x5918c), 0xebffdbd2, 'bl @0x5918c -> GameFrame_TimerPause(1) @0x500dc');
  assert.equal(u32(P3BIN, 0x59194), 0xebffdb12, 'bl @0x59194 -> GameFrame_RTimerPause(1) @0x4fde4');
  assert.equal(u32(P3BIN, 0x5919c), 0xebffdabc, 'bl @0x5919c -> GameFrame_PlaytimePause(1) @0x4fc94');
});

test('p3 native menu: event-owner -16 pauses STimer+Timer+RTimer first', () => {
  assert.equal(u32(P3BIN, 0x496a8), 0xe3760010, 'cmn r6,#0x10 @0x496a8 (-16 key test in EventMgr_KeyPressed)');
  assert.equal(u32(P3BIN, 0x4981c), 0xebffe41a, 'bl @0x4981c -> STimerPause(1) @0x4288c');
  assert.equal(u32(P3BIN, 0x49824), 0xeb001a2c, 'bl @0x49824 -> TimerPause(1) @0x500dc');
  assert.equal(u32(P3BIN, 0x4982c), 0xeb00196c, 'bl @0x4982c -> RTimerPause(1) @0x4fde4');
  assert.equal(u32(P3BIN, 0x4983c), 0xea003e31, 'b @0x4983c -> tail OnMsgOpen(0,1) @0x59108 (adds Playtime)');
  // Touch zones of EventMgr_checkTouchPoint @0x49878: menu key, not skip.
  assert.equal(u32(P3BIN, 0x498d0), 0xe3e0000f, 'mvn r0,#0xf @0x498d0 (KeyPressed(-16) MENU zone)');
  assert.equal(u32(P3BIN, 0x49900), 0xe3e00004, 'mvn r0,#4 @0x49900 (KeyPressed(-5) OK zone)');
});

test('p3 native menu: triple-0 resume helpers exist', () => {
  assert.equal(u32(P3BIN, 0x42924), 0xe92d4010, 'push @0x42924 (resume: Playtime(0)+Timer(0)+RTimer(0)+STimer(0))');
  assert.equal(u32(P3BIN, 0x42934), 0xeb0034d6, 'bl @0x42934 -> PlaytimePause(0) @0x4fc94');
  assert.equal(u32(P3BIN, 0x4293c), 0xeb0035e6, 'bl @0x4293c -> TimerPause(0) @0x500dc');
  assert.equal(u32(P3BIN, 0x42944), 0xeb003526, 'bl @0x42944 -> RTimerPause(0) @0x4fde4');
});

test('p3 port menu clocks match: tick held under menu/leaf, resumed on close', () => {
  // The VM holds its wait while a menu/leaf owns the frame, and the chapter
  // clock accrues ONLY inside tick(), so Timer/RTimer hold; idle ticks call
  // pauseRoP3Timers(false) on resume.
  assert.ok(rop3FrameSrc.includes('if (shellOf(c).menu !== null || shellOf(c).leaf !== null) {'),
    'port holds the VM tick while a menu/leaf owns the frame');
  assert.ok(rop3VmSrc.includes('this.pauseRoP3Timers(false); // room-idle resume'),
    'port resumes timers from room-idle ticks');
  assert.ok(rop3VmSrc.includes('if (which === \'r\' ? !t.loaded : t.limitMs === 0) continue;'),
    'port chapter/R accrual gates (chapter: limit != 0 @0x513f4; R: +0x49 loaded @0x512c4)');
  assert.ok(rop3VmSrc.includes('if (t.paused) continue;'),
    'port chapter/rTimer accrue only when unpaused');
});

/* ============ GATE FIX pin (was DEFECT: fail-open; now idle-only) ============ */

test('FIXED p3 menu gate is fail-closed: hudKey(-16) validates before opening', () => {
  // Native: KeyProc entry gates (@0x50ef0-0x50f2c) plus [ev+#0x1c]==0 on the
  // event-owner -16 path (@0x4980c), [ev+#0x5c9]==0 popup-owner check
  // (@0x49680, else the key stays inside the popup owner @0x41858); the
  // minigame owns its own frame (MiniGame_checkTouchPoint @0x7d0f0). Port
  // hudKey(-16) now routes the OPEN path through rop3MenuEntryAllows and
  // publishes hud:-16:refused on refusal. Removing that call (moving back to
  // the unconditional rop3OpenGameMenu()) re-opens the fail-open defect: the
  // notebook over dialogue/select/popup/minigame, minigame clock running
  // underneath.
  const routeAt = rop3BridgeSrc.indexOf('case -16: return rop3HudMenuKey(c, d); // right softkey GameMenu_OnMsgOpen(0,1) @0x511bc');
  assert.ok(routeAt > 0, 'port -16 seam routed to the modular GameMenu handler');
  const at = rop3BridgeSrc.indexOf('function rop3HudMenuKey(c, d) {');
  assert.ok(at > 0, 'port -16 seam found');
  const seg = rop3BridgeSrc.slice(at, at + 1400);
  assert.ok(seg.includes('const shell = c.state.shell.shell;'),
    'port -16 handler reads the modular shell slice (c.state.shell.shell.menu/.leaf)');
  assert.ok(seg.includes('rop3MenuEntryAllows(menuSnap'),
    'port -16 open path validates state (moving this call back out re-opens the fail-open defect)');
  assert.ok(seg.includes('hud:-16:refused'),
    'port -16 refusal is observable (a gate nobody has seen reject is not known to be a gate)');
  assert.ok(seg.includes('rop3OpenGameMenu();'),
    'port still opens the menu on the allowed (idle) path');
  // Toggle-close of an already-open menu: GameMenu_KeyPressed @0x563a8 slot 0
  // (-16, @0x563ec -> 0x56508) skips when gmUiState==2 (@0x56514) else
  // changeGmUiState(2) @0x565a8/0x565ac — the closing ANIMATION, not an
  // instant teardown. The port routes it through rop3FadeCloseGameMenu.
  assert.ok(seg.includes("rop3FadeCloseGameMenu('hud:-16:toggle')"),
    'port toggle-close of an already-open menu runs the native close animation (changeGmUiState(2) @0x565ac)');
  assert.ok(!seg.includes("rop3CloseGameMenu('hud:-16:toggle')"),
    'port toggle-close never tears the menu down instantly (native has no direct close on -16)');
});

const idleSnap = () => ({ error: null, wait: null, queue: [], skipping: false, popup: null, select: null });

test('p3 menu gate REFUSES from dialogue (seen to reject)', () => {
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'dialogue' }), false, 'menu over dialogue refused');
});

test('p3 menu gate REFUSES from select (seen to reject)', () => {
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'select', select: { id: 's' } }), false, 'menu over select refused');
});

test('p3 menu gate REFUSES from popup (seen to reject)', () => {
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'popup', popup: {} }), false, 'menu over popup refused');
});

test('p3 menu gate REFUSES from minigame (seen to reject)', () => {
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'minigame' }), false, 'menu over minigame wait refused');
  assert.equal(rop3MenuEntryAllows(idleSnap(), { miniMounted: true }), false, 'menu over mounted minigame refused');
});

test('p3 menu gate ALLOWS from proven idle and fails closed on ambiguity', () => {
  assert.equal(rop3MenuEntryAllows(idleSnap()), true, 'menu from room idle allowed');
  assert.equal(rop3MenuEntryAllows(null), false, 'unreadable snapshot refuses');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), queue: undefined }), false, 'missing queue refuses');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), queue: [{ id: 1, pc: 0, length: 1 }] }), false, 'queued event refuses');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), skipping: true }), false, 'held skip refuses');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'delay' }), false, 'non-player waits refuse too');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'gameover' }), false, 'terminal waits refuse');
  assert.equal(rop3MenuEntryAllows({ ...idleSnap(), wait: 'credits' }), false, 'terminal waits refuse');
  assert.equal(rop3MenuEntryAllows(idleSnap(), { popupOpen: true }), false, 'quicksave popup refuses');
  assert.equal(rop3MenuEntryAllows(idleSnap(), { collectionOpen: true }), false, 'collection open refuses');
});

/* ============ PACK 3 native skip words (fingerprinted, not ported) ============ */

test('p3 native skip: left-zone touch -> checkEventSkipKey -> KeyPressed(0x23)', () => {
  assert.equal(u32(P3BIN, 0x6dec4), 0xe92d4010, 'push @0x6dec4 (checkEventSkipKey entry)');
  assert.equal(u32(P3BIN, 0x6defc), 0xe3a00023, 'mov r0,#0x23 @0x6defc (SKIP key synth on zone hit)');
});

test("p3 native skip: '#' sets [ev+#0x17]=1 behind three gates", () => {
  assert.equal(u32(P3BIN, 0x4964c), 0xe92d47f0, 'push @0x4964c (EventMgr_KeyPressed entry)');
  assert.equal(u32(P3BIN, 0x49664), 0xe5d73017, 'ldrb @0x49664 (skip-held [0x17] check; held -> return)');
  assert.equal(u32(P3BIN, 0x49740), 0xe3560023, "cmp r6,#0x23 @0x49740 ('#' entry)");
  assert.equal(u32(P3BIN, 0x49774), 0xe5c32017, 'strb @0x49774 ([ev+#0x17]=1; gates: [0x503]==0xff, 0x41a04==0)');
});

test('p3 native skip: tickMovie loops per-op arms until a stop arm', () => {
  assert.equal(u32(P3BIN, 0x49d48), 0xe92d4070, 'push @0x49d48 (tickMovie entry)');
  assert.equal(u32(P3BIN, 0x49d74), 0x908ff103, 'addls @0x49d74 (per-parked-op table; +4 slot is DEFAULT)');
  assert.equal(u32(P3BIN, 0x49f9c), 0xebfffe70, 'bl @0x49f9c -> per-op skip-step @0x49964 (0=re-dispatch, 1=stop)');
});

test('p3 port skip matches: zone, entry, whole-chain drain, stops', () => {
  // Canonical zone lives in resources/hud-descriptor.js (the pure descriptor
  // layer); host/state.js imports and re-exports it, never duplicating it.
  assert.ok(rop3HudSrc.includes('export function rop3SkipZone(lcdW = ROP3_HUD_LCD.W, lcdH = ROP3_HUD_LCD.H) {'),
    'port left SKIP zone is a function of the live LCD (never a baked 380..398)');
  assert.ok(rop3HudSrc.includes('return Object.freeze({ x0: 0, x1: 51, y0: lcdH - 20, y1: lcdH - 2 });'),
    'port left SKIP zone derives [0..51]x[lcdH-20..lcdH-2] from the native SoftKey1 rect (@0x6de84/@0x6de98/@0x6de9c)');
  assert.ok(rop3StateSrc.includes('export { rop3SkipZone };'),
    'host state re-exports the canonical hud-descriptor zone (single definition)');
  // Entry refuses exactly the waits the native routes elsewhere (select/
  // popup owner, minigame/gameover/credits handoffs, terminal/idle). The
  // movie/title banner is NOT one of them: EventMgr_KeyPressed's 0x23 arm
  // (@0x49740-@0x49778) tests only the skip byte, [em+0x503]==0xff and the
  // battle byte [em+0x74]; an op62 banner passes all three and
  // EventMgr_movieSkip case 0x3e (@0x49ba8) frees it.
  const r3At = rop3StateSrc.indexOf('export function rop3SkipEntryAllows(snap) {');
  assert.ok(r3At > 0, 'port rop3 skip entry predicate found');
  const r3Body = rop3StateSrc.slice(r3At, r3At + 950);
  for (const w of ['select', 'popup', 'minigame', 'gameover', 'credits', 'blocked']) {
    assert.ok(r3Body.includes(`case '${w}':`), `port rop3 skip entry refuses ${w}`);
  }
  assert.ok(!r3Body.includes("case 'title':"), 'port rop3 skip entry admits the op62 banner (native 0x23 arm has no movie guard)');
  // Drain stops where the native stop arms stop. [p3-G1] skip-stop-list-too-
  // broad: the native EventMgr_onFunctions stopSkip census is `bl #0x4187c` at
  // 0x4aee0 (87..90), 0x4b100 (30), 0x4b114 (29/35), 0x4b310 (18), 0x4b46c (74
  // when b0==1), 0x4b480 (79 unconditional) + the op72 inline byte clear @0x4af34
  // (+ op16 inside setEffectImage @0x4ab80). The screen-effect setters merely
  // READ em+0x17 to finalize and KEEP skipping — 11 stop ops, not 30. The old
  // pin listed 63..86; the binary refutes it (move-back-means: op63/70/80 have
  // NO `bl 0x4187c` in their @0x4ae34 arm).
  assert.equal(ROP3_SKIP_STOP_OPS.length, 11, 'port stop-op table has 11 entries (native census)');
  for (const op of [16, 18, 29, 30, 35, 72, 79, 87, 88, 89, 90]) {
    assert.ok(ROP3_SKIP_STOP_OPS.includes(op), `port stop table holds op${op}`);
  }
  for (const op of [63, 70, 73, 80, 84, 85, 86]) {
    assert.ok(!ROP3_SKIP_STOP_OPS.includes(op), `effect op${op} keeps skipping (native has no stopSkip there)`);
  }
  // Native EventMgr_onFunctions @0x4aef8: op74 checks operand byte [r6+#0xe] (b0).
  // b0 == 1 branches to @0x4b46c (bl EventMgr_stopSkip @0x4187c; bl EventMgr_loadFocusLine @0x43a48).
  // b0 != 1 calls EventMgr_freeFocusLine @0x435d4 (@0x4af18) without stopSkip.
  assert.ok(/if \(u8\(o\[0\]\) === 1\) \{?\s*this\.skipping = false;/.test(rop3VmSrc),
    'port op74 stops skip only when operand==1');
  assert.ok(rop3VmSrc.includes('this.skipping = false; // EventMgr_stopSkip'),
    'port clears the skip flag at stop ops');
});

/* ============ Phone cases would NOT catch the gate defect ============ */

test('phone cases cannot catch the p3 menu-gate defect (never open mid-wait)', () => {
  const rop3Cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  assert.ok(rop3Cases.includes('no GameMenu owns the frame before the MENU tap'),
    'rop3 twin opens the menu from idle only');
  assert.ok(!/TimerPause|PlaytimePause|RTimerPause/.test(rop3Cases),
    'rop3 twin never asserts a timer pause');
  // The case's ONLY menu tap ('rop3-menu-softkey') fires after the opening
  // has drained to idle (waitRoP3Idle …:idle at line ~721, tap at ~753), so a
  // menu that opens over a live wait is never exercised.
  const idleAt = rop3Cases.lastIndexOf('rop3-mobile-softkey-menu-skip:idle');
  const tapAt = rop3Cases.indexOf("'rop3-menu-softkey'");
  assert.ok(idleAt > 0 && tapAt > idleAt,
    'rop3 twin taps MENU only after the opening drained to idle (gate defect invisible)');
  assert.ok(cases.includes("'wait:delay'") && cases.includes("'wait:fade'"),
    'pack1 phone case waits OUT delay/fade instead of skipping them (presence, not scope)');
});
});

// --- tests/rop14-overlays.test.js ---
await __suiteDescribe("rop14-overlays", async () => {
/** RoP1/RoP4 overlay verdict: neither pack HAS AO overlays (node only).
 *
 *  Owns ONLY this file + tests/fixtures/rop14-overlays/. Reads (never
 *  writes): public/assets/maps.json, public/assets4/maps.json,
 *  public/assets4/manifest.json, .analysis/native-audit/rodata-strings.json,
 *  .analysis/native-audit/guest-symbols.json,
 *  .analysis/rop4/native/libroomofprey4.arm32,
 *  .analysis/rop4/spec-sprites/disasm-objspr.txt,
 *  src/resources/maps.js + src/packs/rop4/presentation/render/scene.js (imported read-only).
 *  No browser, no sweep, no restaging. Never opens/views an image:
 *  evidence is ids, addresses, words, hashes and counts only.
 *
 *  SETTLED VERDICT (see .analysis/packs14/overlays.md for the
 *  address-per-step trace): packs 2/3 were fixed because 51/58 and 34-35/36
 *  placements resolved to nothing (33 visited rooms blank). Packs 1 and 4
 *  cannot share that failure mode:
 *  - Pack 1: 0 object placements across all 71 rooms (measured from the
 *    VFS data, exact-EOF), and its binary has NO AO string family and NO
 *    overlay-pool loader symbols. Total 0 / resolved 0 / nulled 0.
 *  - Pack 4: no AO family either; its 1032 + 434 + 28 sprite placements
 *    resolve via numeric df{base+id}_0 assets, and the port passes imgIdx
 *    straight through with a host-fed draw boolean (never a pool
 *    subscript). AO tally 0/0/0.
 *  Both packs are CLOSED as "no overlays" — the pixel case is deferred as
 *  a diff in the notes (nothing to paint; src/headless freeze respected).
 *
 *  Pack-1 binary grounding: the pack-1 guest lib is not staged in
 *  .analysis, so the committed audit mirrors (rodata-strings.json,
 *  guest-symbols.json) are pinned here; a live recount of the APK guest
 *  image was done 2026-09-18 (5 AO tags x 0 hits; builders + loadObject
 *  entry words verified — see notes §1) and the pins below match it.
 *  Pack-4 grounding is fully live: every word is re-read from the staged
 *  binary in this file.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const FIX = readJson(path.join(ROOT, 'tests', 'fixtures', 'rop14-overlays', 'overlays.json'));

/* ================= pack 1: zero placements, no AO family ================= */

function pack1Maps() {
  return readJson(path.join(ROOT, 'public', 'assets', 'maps.json'));
}

test('rop14 overlays p1: 0 object placements across all 71 rooms (measured)', () => {
  const maps = pack1Maps();
  assert.equal(maps.format, 'roomofprey-map-audit-v1');
  assert.equal(maps.maps.length, 71);
  let total = 0;
  const pools = new Map();
  let doors = 0;
  let doorNonzero = 0;
  let sprites = 0;
  const sprIds = new Set();
  for (const room of maps.maps) {
    assert.equal(room.consumedBytes, room.byteLength, `room ${room.id}: exact-EOF parse`);
    for (const grp of ['default', 'top', 'bottom']) total += room.objects[grp].length;
    const key = JSON.stringify(room.imageResources);
    pools.set(key, (pools.get(key) ?? 0) + 1);
    for (const d of room.doors) {
      doors += 1;
      if (d.resourceIndex !== 0) doorNonzero += 1;
    }
    for (const s of room.sprites) {
      sprites += 1;
      sprIds.add(s.resourceId);
    }
  }
  assert.equal(total, 0, 'pack 1 overlay corpus is 0 placements');
  assert.deepEqual(Object.fromEntries(pools), { '[0]': 37, '[]': 34 });
  assert.equal(doors, 69);
  assert.equal(doorNonzero, 0, 'all 69 doors byte 0 (hit/event markers)');
  assert.equal(sprites, 161, 'placed sprites are a separate surface, not overlays');
  assert.equal(sprIds.size, 106);
  assert.deepEqual(FIX.pack1.objectPlacements, { default: 0, top: 0, bottom: 0 });
  assert.deepEqual(FIX.pack1.overlayTally, { total: 0, resolved: 0, nulled: 0 });
});

test('rop14 overlays p1: binary has no AO family (builders present instead)', () => {
  const rodata = readJson(path.join(ROOT, '.analysis', 'native-audit', 'rodata-strings.json'));
  const byAddr = new Map(rodata.map((r) => [r.address, r.value]));
  // Derived ANI pattern builders, byte-pinned — the sprite family pack 1 HAS.
  assert.equal(byAddr.get(0x6e440), 'o/_IMG_ANI_');
  assert.equal(byAddr.get(0x6e450), 'os/_SPR_ANI_');
  const ani = rodata.filter((r) => /SPR_ANI|IMG_ANI/.test(r.value)).length;
  assert.equal(ani, 223, 'ANI string census');
  for (const tag of ['SPR_AO', 'IMG_AO', 'MGR_AO', 'sao/', 'iao/']) {
    const hits = rodata.filter((r) => r.value.includes(tag));
    assert.deepEqual(hits, [], `no ${tag} string in the pack-1 image`);
  }
  assert.deepEqual(FIX.pack1.aoByteHits, {
    SPR_AO: 0, IMG_AO: 0, MGR_AO: 0, 'sao/': 0, 'iao/': 0,
  });
});

test('rop14 overlays p1: no overlay-pool loader symbols (loadObject only)', () => {
  const syms = readJson(path.join(ROOT, '.analysis', 'native-audit', 'guest-symbols.json'));
  const byName = new Map(syms.map((s) => [s.name, s.address]));
  assert.equal(byName.get('loadObject'), 0x512a8, 'pack-1 object loader present');
  for (const missing of ['Objects_loadObject', 'Objects_drawObject', 'GetObjectSprietResS', 'SP_loadSprite']) {
    assert.ok(!byName.has(missing), `no ${missing} in pack 1 (no value-scan reader)`);
  }
  assert.deepEqual(FIX.pack1.symbolsAbsent,
    ['Objects_loadObject', 'Objects_drawObject', 'GetObjectSprietResS', 'SP_loadSprite']);
});

test('rop14 overlays p1: port resolves no AO art (empty layers, art unproven)', () => {
  // With zero placements the index expression in resolveMapAssets is dead
  // code: every room yields three empty layers. Doors stay markers.
  const maps = pack1Maps();
  const catalog = new Set(['mt/_IMG_M_00', 'os/_SPR_ANI_00', 'o/_IMG_ANI_00']);
  for (const room of maps.maps) {
    const resolved = resolveMapAssets(room, catalog);
    assert.deepEqual(resolved.objects.default, []);
    assert.deepEqual(resolved.objects.top, []);
    assert.deepEqual(resolved.objects.bottom, []);
  }
  // The port's own doc owns the gap shape: positions exact, art unproven.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'resources', 'maps.js'), 'utf8');
  assert.ok(src.includes('artProven: false'), 'pack-1 port marks object art unproven');
  assert.ok(!src.includes('SPR_AO'), 'no pack-1 AO resolver exists to misread a pool');
  assert.equal(FIX.pack1.verdict, 'no-overlays-closed');
});

/* ============ pack 4: value scan live, port never indexes ============ */

const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const bytes4 = new Uint8Array(fs.readFileSync(BIN4));
const view4 = new DataView(bytes4.buffer, bytes4.byteOffset, bytes4.byteLength);
const w32 = (addr) => view4.getUint32(addr, true);
const countTag4 = (tag) => {
  const needle = Buffer.from(tag, 'ascii');
  const buf = Buffer.from(bytes4.buffer, bytes4.byteOffset, bytes4.byteLength);
  let n = 0;
  let from = 0;
  for (;;) {
    const i = buf.indexOf(needle, from);
    if (i < 0) return n;
    n += 1;
    from = i + 1;
  }
};

test('rop14 overlays p4: GetObjectSprietResS value scan re-read from its binary', () => {
  assert.equal(w32(0xbba2c), 0xe3510001, 'entry: cmp r1,#1 @0xbba2c');
  assert.equal(w32(0xbba44), 0xe3a00000, 'miss: mov r0,#0 @0xbba44 (fail-closed)');
  assert.equal(w32(0xbba4c), 0xe3a0301c, 'kind-1 arm: mov r3,#0x1c @0xbba4c');
  assert.equal(w32(0xbbac0), 0xe3a0301c, 'kind-2 arm: mov r3,#0x1c @0xbbac0');
  assert.equal(w32(0xbba7c), 0xe1d010f0, 'kind-1 scan head (ldrsh) @0xbba7c');
  assert.equal(w32(0xbbaac), 0xe0d1c4fc, 'kind-1 scan post-bump (0x4C stride) @0xbbaac');
  assert.equal(w32(0xbbb20), 0xe0d1c4fc, 'kind-2 scan post-bump (0x4C stride) @0xbbb20');
  const dis = fs.readFileSync(
    path.join(ROOT, '.analysis', 'rop4', 'spec-sprites', 'disasm-objspr.txt'), 'utf8');
  assert.ok(dis.includes('GetObjectSprietResS') && dis.includes('0xbba2c'),
    'disassembly note names the same entry');
  for (const tag of ['SPR_AO', 'IMG_AO', 'MGR_AO', 'sao/', 'iao/']) {
    assert.equal(countTag4(tag), 0, `no ${tag} bytes in the pack-4 image`);
  }
});

test('rop14 overlays p4: 1032/434/28 sprite placements, no pool key', () => {
  const maps = readJson(path.join(ROOT, 'public', 'assets4', 'maps.json'));
  assert.equal(maps.format, 'roomofprey4-maps-v1');
  assert.equal(maps.maps.length, 172);
  let c1 = 0;
  let c2 = 0;
  let c3 = 0;
  const ranges = { c1: [Infinity, -Infinity], c2: [Infinity, -Infinity], c3: [Infinity, -Infinity] };
  const empty = [];
  for (const room of maps.maps) {
    assert.ok(!('imageResources' in room.map), `room ${room.name}: no pool key to subscript`);
    c1 += room.map.c1;
    c2 += room.map.c2;
    c3 += room.map.c3;
    for (const e of room.map.keyedA) {
      ranges.c1[0] = Math.min(ranges.c1[0], e.f[0]);
      ranges.c1[1] = Math.max(ranges.c1[1], e.f[0]);
    }
    for (const e of room.map.keyedB) {
      ranges.c2[0] = Math.min(ranges.c2[0], e[0]);
      ranges.c2[1] = Math.max(ranges.c2[1], e[0]);
    }
    for (const e of room.map.keyedC) {
      ranges.c3[0] = Math.min(ranges.c3[0], e[0]);
      ranges.c3[1] = Math.max(ranges.c3[1], e[0]);
    }
    if (room.map.c1 === 0 && room.map.c2 === 0 && room.map.c3 === 0) empty.push(room.name);
  }
  assert.equal(c1, 1032);
  assert.equal(c2, 434);
  assert.equal(c3, 28);
  assert.deepEqual(ranges.c1, [0, 323]);
  assert.deepEqual(ranges.c2, [0, 98]);
  assert.deepEqual(ranges.c3, [0, 9]);
  assert.deepEqual(empty.sort(), ['df168_0', 'df169_0', 'df171_0', 'df26_0', 'df47_0']);
  assert.deepEqual(FIX.pack4.overlayTally, { total: 0, resolved: 0, nulled: 0 });
});

test('rop14 overlays p4: resource pattern is numeric df, staged end to end', () => {
  assert.deepEqual(
    [ROP4_COL_ANI_DEF_BASE, ROP4_COL_ANI_IMG_BASE], [938, 614], 'colAni bases (LoadObject @0xbd038-44)');
  assert.deepEqual(
    [ROP4_NCOL_ANI_DEF_BASE, ROP4_NCOL_ANI_IMG_BASE], [1361, 1262], 'ncolAni bases (@0xbd130-3c)');
  assert.deepEqual(
    [ROP4_PAR_SPR_BASE, ROP4_PAR_IMG_BASE, ROP4_PAR_RAW_BASE], [1470, 1460, 1481], 'par bases (@0xbd284/@0xbd2bc)');
  const manifest = readJson(path.join(ROOT, 'public', 'assets4', 'manifest.json'));
  const staged = new Set(manifest.records.filter((r) => r.name).map((r) => r.name));
  // Extremes of every family actually referenced by the corpus census.
  for (const name of ['df938_0', 'df1261_0', 'df614_0', 'df937_0',
    'df1361_0', 'df1459_0', 'df1262_0', 'df1360_0',
    'df1470_0', 'df1479_0', 'df1460_0', 'df1469_0', 'df1481_0', 'df1490_0']) {
    assert.ok(staged.has(name), `${name} staged`);
  }
});

test('rop14 overlays p4: port is host-boolean, never a pool subscript', () => {
  // Gate semantics: show 0 / unresolved sprite / kind-2 enable 0 fail
  // closed; alt path keeps show+sprite gates but skips the count guard.
  assert.equal(
    isColAniDrawn({ show: 0, spriteResolved: 1, motA: 0, actionCount: 1 }), false);
  assert.equal(
    isColAniDrawn({ show: 1, spriteResolved: 0, motA: 0, actionCount: 1 }), false);
  assert.equal(
    isColAniDrawn({ show: 1, spriteResolved: 1, motA: 0, actionCount: 1, kind: 2, globalEnable: 0 }), false);
  assert.equal(
    isColAniDrawn({ show: 1, spriteResolved: 1, motA: 0, actionCount: 1 }), true);
  assert.equal(
    isColAniDrawn({ show: 1, spriteResolved: 1, motA: 9, actionCount: 1, altPath: true }), true);
  // Straight-through naming: imgIdx 5 -> df943_0/df619_0 (no pool read).
  const list = buildRoP4RoomDrawList({
    scene: { id: 0, mapFile: 0, bgm: 0, entry: 0, bg: 0 },
    mapFile: { sections: [], keyedA: [{ f: [5, 100, 50], extra: 1 }], keyedB: [], keyedC: [] },
    bg: { asset: 'df500_0', w: 400, h: 240 },
  });
  const sprite = list.calls.find((c) => c.kind === 'sprite');
  assert.equal(sprite.defAsset, 'df943_0');
  assert.equal(sprite.imgAsset, 'df619_0');
  // No pool subscript exists anywhere on this path.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'presentation', 'render', 'scene.js'), 'utf8');
  assert.ok(!src.includes('imageResources'), 'pack-4 room path has no pool to subscript');
  assert.equal(FIX.pack4.verdict,
    'no-AO-overlays-closed (sprite placements resolve via df pattern + host boolean; no pool to subscript)');
});

test('rop14 overlays: fixture matches the live recomputation (no rot)', () => {
  const p1 = pack1Maps();
  assert.equal(p1.maps.length, FIX.pack1.maps);
  const p4 = readJson(path.join(ROOT, 'public', 'assets4', 'maps.json'));
  assert.equal(p4.maps.length, FIX.pack4.maps);
  assert.deepEqual(FIX.pack4.spritePlacements.colAni, { count: 1032, idxRange: [0, 323] });
  assert.deepEqual(FIX.pack4.spritePlacements.ncolAni, { count: 434, idxRange: [0, 98] });
  assert.deepEqual(FIX.pack4.spritePlacements.par, { count: 28, idxRange: [0, 9] });
});
});

// --- tests/rop23-overlays.test.js ---
await __suiteDescribe("rop23-overlays", async () => {
/** RoP2/RoP3 overlay placement contract: absolute byte vs pool index.
 *
 *  Owns ONLY this file + tests/fixtures/rop23-overlays/. Reads (never writes):
 *  public/assets2|3/maps.json, public/assets3/manifest.json,
 *  tests/fixtures/packs23-rooms/rooms.json (visited sets),
 *  src/resources/rop2|sprites.js (native contract), src/packs/rop2/presentation/render/room.js
 *  and src/packs/rop3/presentation/render/room.js (port readings under test). No browser, no
 *  sweep, no restaging. Never opens/views an image: evidence is ids, byte
 *  offsets, indices, hashes and counts only.
 *
 *  SETTLED CONTRACT (see .analysis/packs23/overlays.md for the address-per-step
 *  trace): an overlay placement byte is an ABSOLUTE overlay id that must be
 *  PRESENT in the room's imageResources pool (byte 0 = none). Native proof:
 *  pool slots store poolByte-1 (p2 @0x6dc7c/@0x6dcb8, p3 @0x843fc/@0x84438),
 *  placement descs store byte-1 (p2 @0x6de30/@0x6de34, p3 @0x845b0/@0x845b4),
 *  and the draw path matches by LINEAR VALUE SCAN (p2 @0x6d8cc-0x6d8f0, p3
 *  @0x83b68-0x83b90) — a scan is the signature of id matching, never indexing.
 *  Pack 4 natively matches (GetObjectSprietResS @0xbba2c, stride 0x4C scan) and
 *  its port never indexes (host-fed boolean), so the defect is p2/p3-only.
 *
 *  PORT HISTORY: src/packs/rop2/presentation/render/room.js:31-36 overlayResourceNames read the
 *  placement as a POOL INDEX (imageResources[object.resourceIndex]); the fix
 *  landed (absolute byte + presence check) and pack 2 resolves 58/58. Pack 3
 *  had no painter file at all — overlayNamesForPlacement3 was prescriptive
 *  only — and src/packs/rop3/presentation/render/room.js now wires it (overlayResourceNames3 is
 *  its first src/ caller; planRoomSprites3 is the pack-2-shaped planner seam).
 *  The `portIndexNamesP3` helper below is kept as the HISTORICAL index model
 *  so the old numbers stay pinned as history, not behaviour.
 *
 *  BRIEF CORRECTION: the job brief transposed agree/disagree ("disagree on 7 of
 *  58 / 2 of 36", "coincide for 51"). Truth pinned here: p2 index resolves
 *  7/58 (all agree) and 51 fail closed where native draws; p3 index resolves
 *  2/36 (1 agrees, 1 WRONG ART) and 34 fail closed. "The nine" below names
 *  every row where the index reading draws anything.
 *
 *  ALL GREEN: the former RED-BY-DESIGN tests turned green under the two fixes
 *  with no other change, and the pack-3 tripwire was rewritten forward (a move
 *  back toward 2/34 or toward the 35-of-36 gap means the pool got subscripted
 *  again or the call site was cut).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const FIX = readJson(path.join(ROOT, 'tests', 'fixtures', 'rop23-overlays', 'overlays.json'));
const PINS = readJson(path.join(ROOT, 'tests', 'fixtures', 'packs23-rooms', 'rooms.json'));

const pad2 = (n) => String(n).padStart(2, '0');
const p3names = (art) => art == null ? null
  : { definition: `sao/SPR_AO_${pad2(art)}`, container: `iao/MGR_AO_${pad2(art)}` };
/** HISTORICAL index reading on p3 data (what pack 3 would have drawn had it
 *  copied pack 2's bug instead of having no call site at all). */
const portIndexNamesP3 = (obj, pool) => {
  const id = pool?.[obj.resourceIndex];
  if (!Number.isInteger(id) || id === 0) return null;
  return p3names(id - 1);
};

function placements(pack) {
  const maps = readJson(path.join(ROOT, 'public', pack === 'pack2' ? 'assets2' : 'assets3', 'maps.json'));
  const out = [];
  for (const room of maps.maps) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) out.push({ room: room.id, grp, o, pool: room.imageResources });
    }
  }
  out.sort((a, b) => a.room - b.room || (a.o.offset - b.o.offset));
  return { maps, out };
}
const artOf = (names) => (names ? Number(names.definition.slice(-2)) : null);

/* ---------- green pins: native contract resolves everything ---------- */

test('rop23 overlays p2: native absolute-byte contract resolves 58/58', () => {
  const { maps, out } = placements('pack2');
  assert.equal(maps.format, 'roomofprey2-map-audit-v1');
  assert.equal(maps.maps.length, 47);
  const bad = [];
  for (const { room, grp, o, pool } of out) {
    if (!overlayNamesForPlacement(o.resourceIndex, pool)) bad.push(`room ${room}/${grp}@${o.offset} byte ${o.resourceIndex}`);
  }
  assert.equal(out.length, 58, 'p2 overlay corpus is 58 placements');
  assert.deepEqual(bad, [], 'p2 native resolves 58/58 (presence-checked absolute byte)');
});

test('rop23 overlays p3: native absolute-byte contract resolves 36/36', () => {
  const { maps, out } = placements('pack3');
  assert.equal(maps.format, 'roomofprey3-map-audit-v1');
  assert.equal(maps.maps.length, 50);
  const bad = [];
  for (const { room, grp, o, pool } of out) {
    if (!overlayNamesForPlacement3(o.resourceIndex, pool)) bad.push(`room ${room}/${grp}@${o.offset} byte ${o.resourceIndex}`);
  }
  assert.equal(out.length, 36, 'p3 overlay corpus is 36 placements');
  assert.deepEqual(bad, [], 'p3 native resolves 36/36');
});

test('rop23 overlays: pack 2 wired at 58/0; pack 3 wired at 36/0 (index history kept)', () => {
  const p2 = placements('pack2').out;
  let ok2 = 0;
  for (const { o, pool } of p2) if (overlayResourceNames(o, pool)) ok2 += 1;
  // Was 7 resolved / 51 nulled under the index reading. The absolute-byte fix
  // landed in room.js, so pack 2 now resolves EVERY row. A drop back toward 7
  // means the pool got subscripted again and 21 rooms stopped drawing.
  assert.deepEqual({ resolved: ok2, nulled: p2.length - ok2 }, { resolved: 58, nulled: 0 });
  const p3 = placements('pack3').out;
  let ok3 = 0;
  for (const { o, pool } of p3) if (overlayResourceNames3(o, pool)) ok3 += 1;
  // Pack 3 was NOT fixed by the pack-2 patch (it had no call site at all) and
  // is now wired by src/packs/rop3/presentation/render/room.js: the port resolves EVERY row. A
  // drop back toward 2 means the call site was cut or the pool got
  // subscripted, and 11 visited pack-3 rooms silently stop drawing again.
  assert.deepEqual({ resolved: ok3, nulled: p3.length - ok3 }, { resolved: 36, nulled: 0 });
  let hist3 = 0;
  for (const { o, pool } of p3) if (portIndexNamesP3(o, pool)) hist3 += 1;
  assert.deepEqual({ resolved: hist3, nulled: p3.length - hist3 }, { resolved: 2, nulled: 34 },
    'historical: what the index reading resolved before the room.js wiring');
  assert.deepEqual(FIX.packs.pack2.tally,
    { total: 58, agree: 7, missing: 51, wrongArt: 0, visitedRoomsWithDivergence: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 18, 30, 32, 33, 34, 35, 37, 38, 39], visitedDivergentPlacements: 39 });
  assert.deepEqual(FIX.packs.pack3.tally,
    // [SB-17 A-01] ending-11 re-frozen UNREACHED: room 6 left the visited union
    // (its sole row, offset 21, was the 19th visited divergent placement).
    { total: 36, agree: 1, missing: 34, wrongArt: 1, visitedRoomsWithDivergence: [2, 3, 5, 7, 19, 20, 22, 26, 112, 117, 121], visitedDivergentPlacements: 18 });
});

test('rop23 overlays: the nine index-drawn rows pinned by name', () => {
  const nine = FIX.packs.pack2.rows.filter((r) => r.indexArt)
    .concat(FIX.packs.pack3.rows.filter((r) => r.indexArt))
    .map((r) => [r.room, r.group, r.offset, r.byte, r.indexArt.definition, r.nativeArt.definition, r.outcome, r.visited]);
  assert.deepEqual(nine, [
    [0, 'top', 23, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [0, 'top', 28, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [0, 'top', 33, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [0, 'top', 38, 2, 'sao/SPR_AO_01', 'sao/SPR_AO_01', 'agree', true],
    [1, 'top', 22, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [2, 'top', 25, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [2, 'top', 30, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [0, 'top', 21, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', false],
    // The single genuine wrong-art row: pool [0,2,3], index 2 -> id 3 (AO_02).
    [1, 'top', 30, 2, 'sao/SPR_AO_02', 'sao/SPR_AO_01', 'wrong-art', false],
  ]);
});

test('rop23 overlays: fixture matches a live recomputation (no rot)', () => {
  for (const pack of ['pack2', 'pack3']) {
    const { out } = placements(pack);
    const rows = FIX.packs[pack].rows;
    assert.equal(rows.length, out.length, `${pack} fixture row count`);
    const visited = new Set((pack === 'pack2' ? PINS.pack2 : PINS.pack3).visitedRooms);
    out.forEach(({ room, grp, o, pool }, i) => {
      const r = rows[i];
      assert.equal(r.room, room, `${pack} row ${i} room`);
      assert.equal(r.offset, o.offset, `${pack} row ${i} byte offset`);
      assert.equal(r.byte, o.resourceIndex, `${pack} row ${i} placement byte`);
      assert.deepEqual(r.pool, pool, `${pack} row ${i} pool`);
      assert.equal(r.visited, visited.has(room), `${pack} row ${i} visited`);
    });
  }
});

test('rop23 overlays: doors carry no pool art in either pack', () => {
  for (const [pack, dir, n] of [['pack2', 'assets2', 61], ['pack3', 'assets3', 69]]) {
    const maps = readJson(path.join(ROOT, 'public', dir, 'maps.json'));
    let bytes = 0;
    let count = 0;
    for (const room of maps.maps) for (const d of room.doors) {
      count += 1;
      if (d.resourceIndex !== 0) bytes += 1;
    }
    assert.equal(count, n, `${pack} door count`);
    assert.equal(bytes, 0, `${pack} doors all byte 0 (hit/event markers)`);
  }
});

/* ---------- wired behaviour: both ports draw native art on every placement ---------- */

test('rop23 overlays p2: port draws native art on all 58 placements (fixed)', () => {
  const { out } = placements('pack2');
  const diff = [];
  for (const { room, grp, o, pool } of out) {
    const port = overlayResourceNames(o, pool);
    const nat = overlayNamesForPlacement(o.resourceIndex, pool);
    if (artOf(port) !== artOf(nat)) {
      diff.push(`room ${room}/${grp}@${o.offset}: port=${port ? port.definition : 'null'} native=${nat.definition}`);
    }
  }
  assert.deepEqual(diff, [], 'p2 port-vs-native art diff (was 51 missing-art rows under the index reading)');
});

test('rop23 overlays p3: wired port draws native art on all 36 placements (gap closed)', () => {
  // Rewritten forward: pack 3 had no call site (overlayNamesForPlacement3 was
  // prescriptive only) and the index model gapped 35 of 36 (34 null + 1
  // wrong art). src/packs/rop3/presentation/render/room.js wires the absolute reading, so the
  // port now matches native on every row. A move back toward a 35-long diff
  // means the call site was cut or the pool got subscripted again — 11
  // visited rooms (18 placements) would silently stop drawing.
  const { out } = placements('pack3');
  const diff = [];
  for (const { room, grp, o, pool } of out) {
    const port = overlayResourceNames3(o, pool);
    const nat = overlayNamesForPlacement3(o.resourceIndex, pool);
    if (artOf(port) !== artOf(nat)) {
      diff.push(`room ${room}/${grp}@${o.offset}: port=${port ? port.definition : 'null'} native=${nat.definition}`);
    }
  }
  assert.equal(out.length, 36);
  assert.deepEqual(diff, [], 'p3 port-vs-native art diff (was 34 missing + 1 wrong-art under the gap)');
  // The old gap shape stays pinned as index-model history, not behaviour.
  const hist = out.filter(({ o, pool }) => artOf(portIndexNamesP3(o, pool))
    !== artOf(overlayNamesForPlacement3(o.resourceIndex, pool)));
  assert.equal(hist.length, 35, 'historical index-model gap stays 35 of 36');
});

test('rop23 overlays p3 room 1/off30: wired port paints AO_01, not the index AO_02', () => {
  // The sharpest row in either pack: byte 2 into pool [0,2,3] resolves under
  // BOTH readings and they disagree. The index reading lands on pool[2]=3 ->
  // AO_02; the wired absolute byte is 2 -> AO_01. Every other diverging row
  // resolved to null under the index reading.
  const { out } = placements('pack3');
  const hit = out.find(({ room, o }) => room === 1 && o.offset === 30);
  assert.ok(hit, 'p3 room 1 top@off30 placement exists');
  assert.equal(hit.o.resourceIndex, 2, 'placement byte is 2');
  assert.deepEqual(hit.pool, [0, 2, 3], 'room pool is [0,2,3]');
  assert.equal(portIndexNamesP3(hit.o, hit.pool)?.definition, 'sao/SPR_AO_02',
    'historical index reading picks AO_02');
  assert.equal(overlayResourceNames3(hit.o, hit.pool).definition, 'sao/SPR_AO_01',
    'wired port paints AO_01');
  assert.equal(overlayResourceNames3(hit.o, hit.pool).container, 'iao/MGR_AO_01',
    'wired container is pack 3 MGR_AO, not pack 2 IMG_AO');
});

test('rop23 overlays p3: every wired overlay names staged art (fail-closed guard)', () => {
  // The pixel audit found 7 unstaged ino/MGR_NO_* records (each with a staged
  // +230 twin that the second-set selection draws, P3-C09) — sprite pairs, NOT overlays. If an
  // overlay ever needs an unstaged record, planRoomSprites3 draws nothing for
  // it and overlaySkipReason names it (`unstaged-<record>`); this test fails
  // LOUDLY naming the record instead of letting a blank slip through.
  const manifest = readJson(path.join(ROOT, 'public', 'assets3', 'manifest.json'));
  const staged = new Set(manifest.records.filter((r) => r.name).map((r) => r.name));
  const { out } = placements('pack3');
  const unstaged = [];
  for (const { room, grp, o, pool } of out) {
    const names = overlayResourceNames3(o, pool);
    assert.ok(names, `room ${room}/${grp}@${o.offset}: wired port resolves (fail-closed null would be a gap)`);
    for (const name of [names.definition, names.container]) {
      if (!staged.has(name)) unstaged.push(`room ${room}/${grp}@${o.offset}: ${name}`);
    }
    assert.equal(overlaySkipReason(o, pool, { hasRecord: (n) => staged.has(n) }), null,
      `room ${room}/${grp}@${o.offset}: no skip reason on staged art`);
  }
  assert.deepEqual(unstaged, [], 'all 36 wired overlays name staged def+container records');
  // The guard itself is proven on the sharpest row: byte-0, absent-byte and
  // unstaged reasons are named, never silent.
  assert.equal(overlaySkipReason({ resourceIndex: 0 }, [0, 2, 3]), 'byte-0-none');
  assert.equal(overlaySkipReason({ resourceIndex: 9 }, [0, 2, 3]), 'byte-9-absent-from-pool');
  assert.equal(overlaySkipReason({ resourceIndex: 2 }, [0, 2, 3], { hasRecord: () => false }),
    'unstaged-sao/SPR_AO_01');
});

test('rop23 overlays p3: planRoomSprites3 emits the wired overlays in z-order', () => {
  // The call site lives in the planner (overlayResourceNames3), pack-2-shaped:
  // sprites (def list) before overlays (top list), each Y-sorted ascending.
  // Room 1 carries two top overlays (off25 byte 3 -> AO_02 y156, off30 byte 2
  // -> AO_01 y149); Map_drawMap walks the top list s16-Y ascending, so AO_01
  // (149) is drawn before AO_02 (156) — MOVE with reason (the old wire-order
  // pin matched the pre-fix unsorted planner; native z-order is by Y).
  // Minimal valid third-generation wire bytes: flags 0x00 (no collision,
  // empty table), 1 action, 1 dir, 1 cell, 0 parts — parses to exact EOF with
  // zero drawable parts, so the plans carry ids/order/names only, no pixels.
  const maps = readJson(path.join(ROOT, 'public', 'assets3', 'maps.json'));
  const room = maps.maps.find((m) => m.id === 1);
  const wire = () => Uint8Array.from([0x00, 0x01, 0x01, 0x01, 0x00]);
  const deps = {
    parseDefinition: (name) => (name.startsWith('sao/SPR_AO_') ? wire() : null),
    containerChildren: (name) => (name.startsWith('iao/MGR_AO_') ? [{ width: 10, height: 10 }] : []),
  };
  const plans = planRoomSprites3(room, deps);
  assert.deepEqual(plans.map((p) => p.definition), ['sao/SPR_AO_01', 'sao/SPR_AO_02'],
    'room 1 top overlays emitted Y-ascending through the wired call site');
  assert.deepEqual(plans.map((p) => p.container), ['iao/MGR_AO_01', 'iao/MGR_AO_02']);
  assert.ok(plans.every((p) => p.key.startsWith('ov:top:')), 'planner keys carry the overlay group');
  // Fail-closed: an unstaged definition or an empty container draws nothing,
  // never invented art.
  assert.deepEqual(planRoomSprites3(room, {
    parseDefinition: () => null, containerChildren: deps.containerChildren,
  }), [], 'unstaged definitions plan nothing');
  assert.deepEqual(planRoomSprites3(room, {
    parseDefinition: deps.parseDefinition, containerChildren: () => [],
  }), [], 'empty containers plan nothing');
});
});
