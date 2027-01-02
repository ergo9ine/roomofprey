// Consolidated unit suite (12 source files): tests/unit/rop2/rop2-domain-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { createRoP2PatchPolicy, setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}
import { ROP1_PACK, ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createRoP2Boot, drainSkipDrive, ROP2_DIALOGUE_LINES_PER_PAGE, rop2DialogueAdvance, rop2DialoguePageView } from '../../../src/packs/rop2/adapters/boot.js';
import { parseRoP2ConditionChunk } from '../../../src/packs/rop2/domain/cond.js';
import { CONDITION_NAMES_ROP2, CONDITION_WIDTHS_ROP2, ROP2_GEOMETRY } from '../../../src/packs/rop2/domain/opcode.js';
import { decodeItemSave, encodeItemSave, encodeRunSave, ITEM_SAVE_BYTES, RUN_SAVE_BYTES } from '../../../src/packs/rop2/domain/saves.js';
import { backgroundName, decodeRoP2Function, decodeRoP2FunctionBytes, loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { rop2CloseUpOrigin, rop2CloseUpRecordName } from '../../../src/packs/rop2/presentation/render/closeup.js';
import { collectionGalleryRowAt, collectionGalleryWindow, collectionMainRowAt, describeRoP2CollectionDraw, ROP2_COLLECTION_CLOSE_ZONE, ROP2_COLLECTION_GALLERY, ROP2_COLLECTION_HEADER, ROP2_COLLECTION_MAIN, ROP2_COLLECTION_POPUP } from '../../../src/packs/rop2/presentation/render/collection.js';
import { createRoP2CreditsState, describeRoP2CreditsDraw, paintRoP2CreditsPlan, ROP2_CREDITS_ART, ROP2_CREDITS_LCD, ROP2_CREDITS_MUSIC, ROP2_CREDITS_TIMING, rop2CreditsKeyPress, rop2CreditsPlanAt, rop2CreditsStateAt, rop2CreditsThreshold, stepRoP2Credits, validateRoP2CreditsAssets } from '../../../src/packs/rop2/presentation/render/credits.js';
import { color24ToCss, createEvtSprResolver, EFFECT_WIDE_BLEND_NAMES, effectBlendTableValue, effectImageRecordName, paintCameraFxOverlay, paintEffectSlots, paintFadeOverlay, paintMapDeleteFill, paintMosaicOverlay, paintRoP2PTone, planEffectSlots } from '../../../src/packs/rop2/presentation/render/effects.js';
import { resolveEffectDrawnFrame } from '../../../src/packs/rop2/domain/effect-math.js';
import { ROPE2_NATIVE_METRICS } from '../../../src/packs/rop2/presentation/render/font.js';
import { computeCellExtents, drawSpriteCell, parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { DIALOGUE_WIDTH, layoutRoP2Text, LINE_HEIGHT, rop2DefaultWrapWidth, rop2TextBoxWrapWidth, rope2DialoguePage, rope2LineCount, splitRoP2Pages, tokenizeRoP2 } from '../../../src/packs/rop2/presentation/render/text.js';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/adapters/ui/acquisition.js';
import { getRoP2FrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/domain/cadence.js';
import { rop2RepaintAfterTap, rop2RepaintScheduled } from '../../../src/packs/rop2/adapters/frame-loop.js';
import { handleRop2Keydown, rop2AdvanceDialogueTap, rop2RepaintNow } from '../../../src/packs/rop2/adapters/input-router.js';
import { installRop2HostStack } from '../../../src/packs/rop2/adapters/stack.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { createRop2WorldInputHost } from '../../../src/packs/rop2/adapters/world-input.js';
import { rop2HostSubTitleDraws } from '../../../src/packs/rop2/adapters/ui/backdrop.js';
import { projectRoP2RunRecord } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createRoP2KeyLatch } from '../../../src/packs/rop2/presentation/ui/key-latch.js';
import { rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/presentation/ui/keys.js';
import { alphaFraction } from '../../../src/platform/primitives/alpha-domains.js';
import { STANDARD_FRAME, STANDARD_TEXT } from '../../../src/platform/classic/scene.js';
import { ROP2_FAST_ENDINGS, ROP2_FAST_ROUTES } from '../../headless/rop2-fast-routes-data.mjs';
import { loadRoP2StagedModel, newRoP2MirrorSession, replayRoutePrefix, roP2PackState } from '../../headless/rop2-scene-model.mjs';
import { buildHostHarness } from '../../helpers/rop2-host-test-harness.js';
import { changedBox, countAlpha, decodeStaged, fillUniform, LCD_H, LCD_W, makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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

// --- tests/rop2-checkpoint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-checkpoint", async () => {
/** GAME-PACK 2 (RoP2) G6 fast-QA room checkpoint (pack-scoped save/load).
 *
 * `Rop2GameSession.exportCheckpoint()/importCheckpoint()` extend the base
 * GameData_SaveGame seam with the RoP2 run state (select/situ banks, raw-s8
 * inventory, heroChar, the G5 item cursor/useData, bgImageId and the per-map
 * containers), and import re-enters the saved room (native map-load entry
 * chunk) before installing the snapshot byte-for-byte — the fast-QA
 * PREFIX CHECKPOINT. This test proves the checkpoint contract on the corpus:
 *   1. walk the G7 beam-solved hub-open chain (same verb sequence as
 *      tests/rop2-nav.test.js `G5/G7 hub door` and the browser
 *      fresh-chain-rop2-hubopen case) to the scene-3 idle stop;
 *   2. export -> import into a FRESH session -> the full run bank equals the
 *      walked prefix's bank (every oracle field the route harness snapshots);
 *   3. run the divergent TAIL (enter a timer room + dispatchEvent(13,C13),
 *      the ending-22 shape) on BOTH sessions -> identical terminal gameover
 *      id + terminal instruction + per-step banks.
 * Only the prefix once + the tail per case: coverage preserved. RoP1
 * (vm.js/state.js/script.js/profile.js) is untouched and byte-identical.
 *
 * HONESTY-PASS additions (fast-lane gate audit):
 *   4. every embedded fast-route envelope must be REPRODUCED from scratch by
 *      replaying the route's frozen prefix verbs on a fresh session and
 *      exporting through the game's own `exportCheckpoint` seam — the same
 *      deep-equal the browser case now performs against the `#rop2-qs-save`
 *      export (the checkpoint is proven against the real in-page session,
 *      not just this Node mirror);
 *   5. import -> export of every envelope must round-trip byte-identically
 *      (the savepoint fixed point the browser proof relies on).
 * Note on the dispatchEvent(13,C13) tail shape below: the RoP2 chapter timer is
 * modelled elsewhere (op28/pollTimer + the honest {waitTimer:'expire'} verb),
 * but C13 in the timer scene has no door/zone/sprite hotspot, so this direct
 * dispatch exercises VM model identity between two sessions only — it does
 * not prove the TIME-GAMEOVER endings are reachable in play (see
 * docs/HEADLESS_QA.md "what the fast lane proves / does not prove" and the
 * door-verb audit lock in tests/rop2-fast-routes-data.test.js).
 */

const root = new URL('..', __TESTS_URL);
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => new URL(p, root)).find((p) => fs.existsSync(p));
const contentFile = ['public/assets2/content.json', '.analysis/rop2/assets/content.json']
  .map((p) => new URL(p, root)).find((p) => fs.existsSync(p));

function corpus() {
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  return { maps, recipes: content.recipes ?? [], items: new Map((content.items ?? []).map((r) => [r.id, r])) };
}

function newSession(maps) {
  const imageDimensions = new Map();
  for (const scene of maps) if (!imageDimensions.has(scene.imageId)) imageDimensions.set(scene.imageId, { w: 275, h: 206 });
  return new Rop2GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0 });
}

function drain(session, picks, limit = 800) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`drain stall: wait=${session.wait}`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') {
      if (!picks.length || typeof picks[0] !== 'number') throw new Error('unanswered select');
      session.respondSelect(picks.shift()); continue;
    }
    if (session.wait === 'minigame') throw new Error('minigame handoff');
    if (session.wait === 'gameover') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

function bankView(session) {
  const g = session.game;
  const trim = (a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; };
  return {
    mapId: session.mapId,
    room: session.rop2RoomId,
    wait: session.error ? 'blocked' : session.wait,
    events: trim(g.eventBytes), under: trim(g.underBytes), char: trim(g.charBytes),
    pass: trim(g.passCharBytes), listUp: trim(g.listUpCharBytes),
    keywords: trim(g.keywordBytes), select: trim(g.selectBytes), situ: trim(g.situBytes),
    inventory: [...g.itemSlots],
    heroChar: g.heroChar ?? 0,
    useDataChar: g.useDataChar ?? 0,
    roster: session.charMenuRoster(),
    cursorType: g.cursorType,
    // Corrected model (8ae626c): cursorType is the cursor ENUM; the armed item
    // TYPE/SLOT live in useData[0]/[1]. The checkpoint proof must carry them or
    // it would not distinguish an empty cursor from an armed one.
    useData: Array.isArray(g.useData) ? [...g.useData] : [-1, -1, -1],
    bgImageId: g.bgImageId ?? null,
    clearCount: g.clearCount,
    profileEndings: [...session.profile.endings],
  };
}

// The G7 beam-solved hub walk (re-derived for the CORRECTED condition/opcode
// model, 8ae626c + 559f788; frozen on the same verb alphabet as
// tests/rop2-nav.test.js `G5/G7 hub door opens IN-ENGINE`): new game ->
// coin-arm gumball (C13 useItemEq(0)) -> owner select C14 -> op21[17] box
// (C17 op31[2]) -> copper-key merge -> door 4 into scene 1 -> prologue quiz
// roster (C15 -> F25/F26 op22[1]) -> pipe maze crossed by ACTING AS chars 1/2
// (`charMenuSelect` beats, CharSelMenu OK @0x2ffdc -> setUseChar @0x400d0) ->
// disasm item 10 -> item 11 -> bit 19 -> hub door op46[3] into scene 3. The
// ONLY loadMap ever is the NEW GAME opening.
const HUB_WALK = {
  seq: [
    { door: 1 }, { door: 2 }, { use: 0 }, { dispatch: 13 }, { door: 14 },
    { mix: { slots: [0, 1], recipe: { id: 0, in0: 1, in1: 2, result0: 3, result1: null, heldMix: [0, -1, -1] } } },
    { door: 4 }, { door: 4 }, { door: 9 }, { use: 0 }, { charMenu: 1 }, { door: 3 }, { door: 3 }, { door: 4 },
    { dispatch: 11 }, { use: 0 }, { charMenu: 1 }, { door: 4 }, { door: 4 }, { dispatch: 11 },
    { use: 0 }, { door: 2 }, { door: 6 }, { use: 0 }, { door: 5 }, { dispatch: 11 }, { charMenu: 1 },
    { dispatch: 13 }, { dispatch: 13 }, { use: 0 }, { door: 5 }, { use: 0 }, { door: 7 },
    { disasm: { slot: 0, row: { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 } } },
    { charMenu: 2 }, { door: 8 }, { door: 2 },
  ],
  picks: [0, 1, 1, 1, 1, 1, 1, 1],
};

function drainAll(session, picks) {
  let n = 0;
  for (;;) {
    if (n++ > 2000) throw new Error(`drain stall: wait=${session.wait}`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') {
      if (!picks.length || typeof picks[0] !== 'number') throw new Error('unanswered select');
      session.respondSelect(picks.shift()); continue;
    }
    if (session.wait === 'minigame') {
      const head = picks.shift();
      if (!head || !head.mg) throw new Error('unresolved minigame handoff');
      session.resolveMinigame({ id: session.pendingRequest.slot, outcome: head.mg }); continue;
    }
    if (session.wait === 'gameover') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

function walkHub(maps) {
  const s = newSession(maps);
  s.loadMap(0);
  const picks = [...HUB_WALK.picks];
  drainAll(s, picks);
  for (const a of HUB_WALK.seq) {
    if (a.door !== undefined) s.inspect(a.door);
    else if (a.dispatch !== undefined) s.dispatchEvent(2, a.dispatch); // native zone tap (OK-key trigger 2)
    else if (a.use !== undefined) s.selectUseSlot(a.use);
    else if (a.charMenu !== undefined) s.charMenuSelect(a.charMenu);
    else if (a.mix !== undefined) s.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe);
    else if (a.disasm !== undefined) s.disassembleSlot(a.disasm.slot, a.disasm.row);
    drainAll(s, picks);
  }
  return s;
}

test('G6 checkpoint: export requires room idle; the walked hub prefix round-trips EXACTLY through a fresh session', (t) => {
  if (!mapsFile || !contentFile) return t.skip('RoP2 corpus/content not staged');
  const { maps, recipes, items } = corpus();
  const walked = walkHub(maps, recipes, items);
  assert.equal(walked.mapId, 3, 'hub walk lands in scene 3 in-engine');
  assert.equal(walked.wait, null);
  // export refuses a busy room (validator fixture: hold the room on a wait):
  const busy = walkHub(maps, recipes, items);
  busy.wait = 'dialogue';
  assert.throws(() => busy.exportCheckpoint(), /not idle/);
  busy.wait = null; busy.funcQueue.push({ id: 0, pc: 0, instructions: [] });
  assert.throws(() => busy.exportCheckpoint(), /not idle/);

  const cp = walked.exportCheckpoint();
  assert.equal(cp.pack, 'roomofprey2', 'pack-tagged room checkpoint (version/kind via the base)');
  assert.ok(cp.rop2 && cp.rop2.state && Array.isArray(cp.rop2.state.selectBytes), 'RoP2 extended state embedded');

  const fresh = newSession(maps);
  fresh.importCheckpoint(cp);
  assert.deepEqual(bankView(fresh), bankView(walked), 'imported bank == walked-prefix bank (all oracle fields)');
  assert.equal(fresh.mapId, 3);
  assert.equal(fresh.rop2RoomId, 3);
  assert.equal(fresh.game.zones.length, walked.game.zones.length, 'per-map containers re-entry-consistent');
});

test('G6 checkpoint: the divergent tail from the checkpoint matches the tail run on the walk step-for-step (ending-22 shape)', (t) => {
  if (!mapsFile || !contentFile) return t.skip('RoP2 corpus/content not staged');
  const { maps, recipes, items } = corpus();
  const walked = walkHub(maps, recipes, items);
  const cp = walked.exportCheckpoint();
  const viaCheckpoint = newSession(maps);
  viaCheckpoint.importCheckpoint(cp);
  const tail = [{ enter: 94 }, { timer: 13 }];
  const runTail = (session) => {
    const seen = [];
    for (const a of tail) {
      if (a.enter !== undefined) { session.loadMap(a.enter); drain(session, []); seen.push(bankView(session)); }
      else { session.dispatchEvent(13, 13); drain(session, []); seen.push(bankView(session)); }
      const head = session.funcQueue[0];
      seen.push({
        wait: session.wait,
        id: session.pendingRequest?.id ?? null,
        chunk: head?.id ?? null,
        offset: head ? head.instructions[head.pc - 1]?.offset ?? null : null,
      });
    }
    return seen;
  };
  const fromWalk = runTail(walked);
  const fromCp = runTail(viaCheckpoint);
  assert.deepEqual(fromCp, fromWalk, 'checkpoint prefix + tail reproduces walk + tail EXACTLY');
  const term = fromWalk.at(-1);
  assert.equal(term.wait, 'gameover', 'the timer tail reached its gameover terminal');
  assert.equal(term.id, 22, 'ending 22 fired (the frozen ending-22 terminal)');
});

// ---------------------------------------------------------------------------
// Honesty pass: the embedded fast-route envelopes are proven against the
// Node replay of the SAME frozen verbs (what the browser does through the
// #rop2-qs-load / #rop2-qs-save controls), and the import -> export
// fixed point the browser proof relies on holds for every envelope.
// Missing-pack policy (HONESTY pass 7a): with the .analysis/rop2 source
// corpus present, an unstaged public/assets2 FAILS (CI cannot silently
// skip); with no corpus either, the skip is legitimate.
// ---------------------------------------------------------------------------
const packState = roP2PackState();
function packDecision(t) {
  if (packState.staged) return true;
  if (packState.sourcePresent) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present at .analysis/rop2/assets but public/assets2 is missing). ${packState.hint}`);
  }
  t.skip('RoP2 pack not staged and no source corpus present (dev checkout)');
  return false;
}

// Native play time runs on the wall clock between pause edges:
// GameFrame_PlaytimeStart @0x43008 stores the start stamp,
// GameFrame_PlaytimePause(0) @0x42f98 only re-stamps it, and the matching
// PlaytimePause(1) folds now-start into _lPlayTime @0x97fa8; the room pump's
// GameFrame_Process @0x45940 and EventMgr_Render @0x3fcd0 both take the
// pause(0) edge. The port has no wall clock, so each live 50 ms tick is that
// interval, and every embedded prefix envelope must carry the same run.
test('G6 honesty: replaying each fast route prefix with the frozen verbs reproduces the embedded envelope via exportCheckpoint', (t) => {
  if (!packDecision(t)) return;
  const model = loadRoP2StagedModel();
  assert.ok(model, 'staged scenario + content load through the genuine product readers');
  for (const id of ROP2_FAST_ENDINGS) {
    const route = ROP2_FAST_ROUTES[id];
    const exported = replayRoutePrefix(model, route);
    assert.deepEqual(exported, route.envelope.checkpoint,
      `ending ${id}: prefix-replayed exportCheckpoint must deep-equal the embedded envelope`);
  }
});

test('G6 honesty: every embedded envelope round-trips the import -> export fixed point (the browser #rop2-qs-save proof)', (t) => {
  if (!packDecision(t)) return;
  const model = loadRoP2StagedModel();
  for (const id of ROP2_FAST_ENDINGS) {
    const route = ROP2_FAST_ROUTES[id];
    const session = newRoP2MirrorSession(model);
    // Clone: importCheckpoint installs rop2.state BY REFERENCE; the shared
    // embed object must never be mutated by a replay.
    session.importCheckpoint(JSON.parse(JSON.stringify(route.envelope.checkpoint)));
    assert.deepEqual(session.exportCheckpoint(), route.envelope.checkpoint,
      `ending ${id}: importCheckpoint -> exportCheckpoint fixed point`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-collection-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-collection-faithful", async () => {
/** Pack 2 collection hub vs NATIVE Collection_* — render geometry one-for-one,
 *  touch cell rule, keys, open state, reader gate.
 *
 *  READ-ONLY job: no src/ edits, no browser, no images. Native words read from
 *  the shipped guest binary (VA == file offset, same convention as
 *  menu-skip-faithful.test.js):
 *    .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *  Disassembly via .analysis/rop2/tools/disasm2.py; full reasoning in
 *  .analysis/rop2/collection-faithful.md.
 *
 *  DEFECT pins were GREEN by design (they asserted the port's wrong values);
 *  D1-D6 are now FIXED (moved forward — each carries a `move back means`
 *  line stating the reverted value that must turn the pin red again).
 *  D5's close band survives ONLY as a legacy shim for the sibling HOLE pin
 *  (tests/keyword-collection-faithful.test.js:286) — no live flow consults it.
 *
 *  NEW vs existing suites: tests/rop2-collection.test.js covers ONLY the grant
 *  (thresholds/bits/percent) — zero geometry/touch/keys overlap.
 *  tests/keyword-collection-faithful.test.js line 286 pins the hole (8 rows,
 *  close zone, window math) as UNCOMPARED port invention; everything else here
 *  (native words, per-value disagreements, touch rule, key/open behaviour,
 *  reader-gate scan, blindness) is NEW.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const hex = (v) => `0x${v.toString(16)}`;
const latin1 = (va, n) => P2BIN.subarray(va, va + n).toString('latin1').split('\0')[0];

/* ================= native entry words ================= */

test('native entries: Collection_Render @0x744c0 / checkTouchPoint @0x73ba4', () => {
  assert.equal(hex(u32(0x744c0)), '0xe92d4ff0', 'push @0x744c0 (Render entry)');
  assert.equal(hex(u32(0x73ba4)), '0xe92d4ff0', 'push @0x73ba4 (touch entry)');
});

/* ================= PC+8 jump tables (applied, not assumed) ================= */

test('PC+8 applied: both dispatch tables start at instr+8, +4 slot is DEFAULT', () => {
  // Touch: addls pc,pc,r3,lsl#2 @0x73bd0 → PC reads 0x73bd8, case0 = [0x73bd8].
  assert.equal(hex(u32(0x73bd0)), '0x908ff103', 'addls @0x73bd0');
  assert.equal(hex(u32(0x73c04)), '0xe59f30cc', 'case0 row scan @0x73c04 (table[0x73bd8])');
  assert.equal(hex(u32(0x73bf0)), '0xe3e00004', 'mvn r0,#4 @0x73bf0 (any-tap OK synth for S=1,2,3,5)');
  // Keys: addls pc,pc,ip,lsl#2 @0x751fc → PC reads 0x75204, case0 = [0x75204].
  assert.equal(hex(u32(0x751fc)), '0x908ff10c', 'addls @0x751fc');
  assert.equal(hex(u32(0x7521c)), '0xe3700005', 'case5 clear arm @0x7521c (cmn r0,#5: -5/0x35 → S=0)');
  assert.equal(hex(u32(0x75234)), '0xe3700005', 'popup-confirm @0x75234 (cmn r0,#5: -5/0x35 → S=4)');
});

/* ================= Render rows: native vs port (DEFECTS) ================= */

test('FIXED D1: hub rows at 236 step 25 ([236,261,286])', () => {
  assert.equal(hex(u32(0x74610)), '0xe28aa024', 'add sl,sl,#0x24 @0x74610 (y0 = CY+36 = 236)');
  assert.equal(hex(u32(0x746d0)), '0xe28aa019', 'add sl,sl,#0x19 @0x746d0 (step 25)');
  assert.equal(hex(u32(0x746c4)), '0xe35c0403', 'cmp ip,#0x3000000 @0x746c4 (exactly 3 rows)');
  // Touch loop uses the SAME consts: y0 @0x73c34, step @0x73cac, bound @0x73ca4.
  assert.equal(hex(u32(0x73c34)), '0xe2866024', 'touch y0 CY+36 @0x73c34');
  assert.equal(hex(u32(0x73cac)), '0xe2866019', 'touch step 25 @0x73cac');
  assert.equal(hex(u32(0x73ca4)), '0xe3570403', 'touch bound 3 @0x73ca4');
  // Port (fixed): move back means rowYs [142,170,198], y0 142, step 28.
  assert.deepEqual([...ROP2_COLLECTION_MAIN.rowYs], [236, 261, 286], 'move back means [142,170,198]');
  assert.equal(ROP2_COLLECTION_MAIN.y0, 236, 'move back means 142');
  assert.equal(ROP2_COLLECTION_MAIN.step, 25, 'move back means 28');
  assert.equal(ROP2_COLLECTION_GALLERY.y0, 132, 'LEGACY shim (no native counterpart; sibling HOLE pin owns it)');
  assert.equal(ROP2_COLLECTION_GALLERY.rowsPerPage, 8, 'LEGACY shim (native lists 3 rows, no paging)');
});

test('FIXED D2: rect w selection-dependent (144 sel / 132 unsel), h 16', () => {
  assert.equal(hex(u32(0x74648)), '0x13a02084', 'movne r2,#0x84 @0x74648 (unsel w 132)');
  assert.equal(hex(u32(0x7464c)), '0x3a02090', 'moveq r2,#0x90 @0x7464c (sel w 144)');
  assert.equal(hex(u32(0x74664)), '0xe3a03010', 'mov r3,#0x10 @0x74664 (h 16)');
  assert.equal(hex(u32(0x7466c)), '0xe3a0c011', 'mov ip,#0x11 @0x7466c (anchor)');
  assert.equal(hex(u32(0x746b0)), '0xe2862003', 'add r2,r6,#3 @0x746b0 (label y+3)');
  assert.equal(ROP2_COLLECTION_MAIN.rect.wSelected, 144, 'move back means fixed 144');
  assert.equal(ROP2_COLLECTION_MAIN.rect.wUnselected, 132, 'move back means fixed 144');
  assert.equal(ROP2_COLLECTION_MAIN.rect.h, 16, 'move back means 18');
  assert.equal(ROP2_COLLECTION_GALLERY.rect.w, 168, 'LEGACY shim (native 144/132 selection-dependent)');
  assert.equal(ROP2_COLLECTION_GALLERY.rect.h, 18, 'LEGACY shim (native h 16)');
});

test('FIXED D3: row text colours sel white / unsel grey (Collection_Render @0x7462c)', () => {
  assert.equal(u32(0x7490c), 0x4c4c4c, 'unselected colour literal @0x7490c (kept on neq)');
  assert.equal(hex(u32(0x74644)), '0x3e084ff', 'mvneq r8,#0xff000000 @0x74644 (selected white on eq)');
  const plan = describeRoP2CollectionDraw({ view: 'main', heading: 'H', rows: ['a', 'b', 'c'], sel: 0 });
  const texts = plan.draws.filter((d) => d.kind === 'text' && d.text !== 'H' && d.text !== '닫기');
  assert.equal(texts[0].color, '#ffffff', 'selected row white');
  assert.equal(texts[1].color, '#4c4c4c', 'unselected row grey');
});

test('FIXED D4: percent header "%s %d%s" at y142 + frame (38,137,164,20)', () => {
  assert.equal(hex(u32(0x7453c)), '0xe3a0100d', 'mov r1,#0xd @0x7453c (Text bank4 id 13)');
  assert.equal(hex(u32(0x74548)), '0xe3a01012', 'mov r1,#0x12 @0x74548 (id 18)');
  assert.equal(latin1(0x86698, 7), '%s %d%s', 'sprintf fmt @0x86698');
  assert.equal(hex(u32(0x74598)), '0xe247703a', 'sub r7,r7,#0x3a @0x74598 (header y CY-58=142)');
  assert.equal(hex(u32(0x74500)), '0xe2400052', 'sub r0,r0,#0x52 @0x74500 (frame x CX-82=38)');
  assert.equal(hex(u32(0x74508)), '0xe241103f', 'sub r1,r1,#0x3f @0x74508 (frame y CY-63=137)');
  assert.equal(hex(u32(0x744f0)), '0xe3a020a4', 'mov r2,#0xa4 @0x744f0 (frame w 164)');
  assert.equal(hex(u32(0x74514)), '0xe3a03014', 'mov r3,#0x14 @0x74514 (frame h 20)');
  const plan = describeRoP2CollectionDraw({ view: 'main', heading: 'H', rows: ['a', 'b', 'c'], sel: 0 });
  const head = plan.draws.find((d) => d.kind === 'text' && d.text === 'H');
  assert.equal(head.y, 142, 'move back means caller-string header at y106');
  assert.deepEqual({ ...ROP2_COLLECTION_HEADER.frame }, { x: 38, y: 137, w: 164, h: 20 },
    'move back means no header frame op');
  assert.ok(plan.draws.some((d) => d.kind === 'frame' && d.x === 38 && d.y === 137 && d.w === 164 && d.h === 20),
    'move back means the (38,137,164,20) frame op goes away');
  assert.equal(ROP2_COLLECTION_HEADER.fmt, '%s %d%s', 'header sprintf fmt @0x86698');
});

test('native list popup band (0,171,240,53) + msg colour — port has nothing', () => {
  assert.equal(hex(u32(0x745c8)), '0xe241101d', 'sub r1,r1,#0x1d @0x745c8 (popup y CY-29=171)');
  assert.equal(hex(u32(0x745d0)), '0xe3a03035', 'mov r3,#0x35 @0x745d0 (h 53, w=[ctx+0x4c]=240)');
  assert.equal(u32(0x74904), 0xb2c899, 'msg colour literal @0x74904');
  assert.equal(hex(u32(0x745f0)), '0xe2411010', 'sub r1,r1,#0x10 @0x745f0 (msg y CY-16=184)');
});

/* ================= touch cell rule vs port (DEFECTS) ================= */

test('FIXED D6: touch zones y236+25i x48/54 (sel-dependent, inclusive, last-wins)', () => {
  assert.equal(hex(u32(0x73c54)), '0x3a03048', 'moveq r3,#0x48 @0x73c54 (sel x CX-72=48)');
  assert.equal(hex(u32(0x73c58)), '0x13a03042', 'movne r3,#0x42 @0x73c58 (unsel x CX-66=54)');
  assert.equal(hex(u32(0x73c68)), '0x3a0c090', 'moveq ip,#0x90 @0x73c68 (sel w 144)');
  assert.equal(hex(u32(0x73c6c)), '0x13a0c084', 'movne ip,#0x84 @0x73c6c (unsel w 132)');
  assert.equal(hex(u32(0x73c84)), '0xe3a0c010', 'mov ip,#0x10 @0x73c84 (h 16, inclusive isPointInZone @0x5ba4c)');
  // Native row-0 centre (120,244) hits row 0 (zone y236..252, sel x48 w144).
  assert.equal(collectionMainRowAt(120, 244), 0, 'move back means -1 (dead space, rows ended at 214)');
  // Old port row-0 centre (120,150) hits nothing native (first zone y236).
  assert.equal(collectionMainRowAt(120, 150), -1, 'move back means 0 (port claimed row 0 in the header dead zone)');
  // 9px dead gaps: y253..260 between row 0 (ends 252) and row 1 (starts 261).
  assert.equal(collectionMainRowAt(120, 256), -1, 'move back means a row hit (no dead gaps)');
  // Row 2 with cursor elsewhere uses the unselected zone (x54 w132).
  assert.equal(collectionMainRowAt(60, 290, 0), 2, 'move back means -1 (fixed x48 zone)');
  // Gallery hit-test is a LEGACY shim (8/page invention, x36 w168 h18).
  assert.equal(collectionGalleryRowAt(120, 244, 30), 4, 'LEGACY shim (no native counterpart)');
});

test('FIXED D5: close is CLR-key only (cancel art, no touch zone) — band survives as LEGACY shim only', () => {
  assert.equal(hex(u32(0x746e0)), '0xebff4b29', 'bl GameMenu_drawCancel @0x746e0 (art only)');
  // checkTouchPoint bl targets are exactly {selectClear, KeyPressed, isPointInZone,
  // SelectTouchMenuList} — no cancel-band test exists.
  const targets = [];
  for (let a = 0x73ba4; a < 0x73cd0; a += 4) {
    const w = u32(a);
    if (w >>> 24 === 0xeb) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      targets.push(hex((a + 8 + (off << 2)) >>> 0));
    }
  }
  assert.deepEqual(targets, ['0x61c28', '0x5b834', '0x5ba4c', '0x61bfc'], 'touch callees: no cancel zone');
  assert.deepEqual({ ...ROP2_COLLECTION_CLOSE_ZONE }, { x: 0, y: 391, w: 240, h: 9 },
    'LEGACY shim only (sibling HOLE pin owns it) — move back means a live tap-to-close consulting it');
  assert.deepEqual({ ...ROP2_COLLECTION_POPUP.band }, { x: 0, y: 171, w: 240, h: 53, style: 1, alphaPct: 0x50 },
    'move back means no popup band (0,171,240,53)');
  assert.equal(ROP2_COLLECTION_POPUP.msgY, 184, 'move back means no msg row at y184');
});

/* ================= keys + open ================= */

test('KeyPressed: confirm −5/0x35 → select; CLR −16 → freeRes → StartMenu (no page keys)', () => {
  assert.equal(hex(u32(0x752b0)), '0xebfffb75', 'bl Collection_freeRes @0x7408c from the CLR arm @0x752b0');
  assert.equal(hex(u32(0x74460)), '0xe3a02009', 'mov r2,#9 @0x74460 (cursor0 → EndMenu, S=9)');
  assert.equal(hex(u32(0x74484)), '0xe3a02008', 'mov r2,#8 @0x74484 (cursor2 → KeywordMenu, S=8)');
  assert.equal(hex(u32(0x744a0)), '0xe3a02007', 'mov r2,#7 @0x744a0 (cursor1 → CharMenu, S=7)');
  // Reward-popup icon follows STATE, not earned reads: 1→132 / 2→131 / 3→130.
  assert.equal(hex(u32(0x74788)), '0x3a03084', 'moveq r3,#0x84 @0x74788 (state1 → item 132)');
  assert.equal(hex(u32(0x74770)), '0x3a03083', 'moveq r3,#0x83 @0x74770 (state2 → item 131)');
  assert.equal(hex(u32(0x7477c)), '0x3a03082', 'moveq r3,#0x82 @0x7477c (state3 → item 130)');
});

test('OnMsgOpen: S=0, 3-row menu, percent recomputed, popupMsg(4,14,80)', () => {
  assert.equal(hex(u32(0x742d4)), '0xe3a05006', 'mov r5,#6 @0x742d4 (mode byte)');
  assert.equal(hex(u32(0x742d8)), '0xe3a06000', 'mov r6,#0 @0x742d8 (state S=0 list mode)');
  assert.equal(hex(u32(0x742f0)), '0xe3a01003', 'mov r1,#3 @0x742f0 (setMenu: 3 rows)');
  assert.equal(hex(u32(0x7434c)), '0xebffff66', 'bl Collection_checkCompPercent @0x7434c (percent at open)');
  assert.equal(hex(u32(0x74350)), '0xe3a00004', 'mov r0,#4 @0x74350 (setPopupMsg w/h class)');
  assert.equal(hex(u32(0x74354)), '0xe3a0100e', 'mov r1,#0xe @0x74354 (14)');
  assert.equal(hex(u32(0x74358)), '0xe3a02050', 'mov r2,#0x50 @0x74358 (80)');
});

/* ================= reader gate: Render performs NO earned test ================= */

test('reader gate: Render bl callees are draw/text/item/popup only — no switch/counter reads', () => {
  const targets = [];
  for (let a = 0x744c0; a < 0x748ec; a += 4) {
    const w = u32(a);
    if (w >>> 24 === 0xeb) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      targets.push(hex((a + 8 + (off << 2)) >>> 0));
    }
  }
  for (const c of ['0x4019c', '0x402c0', '0x40234']) {
    assert.ok(!targets.includes(c), `no counter ${c} read in Render (earned test lives in KeywordMenu via select(2))`);
  }
  assert.deepEqual(targets, [
    '0x47fd4', '0x46e28', '0x627bc', '0x52c50', '0x75c38', '0x75c38', '0x7cc78',
    '0x75c64', '0x55f00', '0x62520', '0x62ebc', '0x62e60', '0x52c50', '0x75c38',
    '0x55f00', '0x4738c', '0x5bf60', '0x62520', '0x56794', '0x569fc', '0x52c50',
    '0x5681c', '0x52c50', '0x75c38', '0x55ec4', '0x39ec4', '0x75c38', '0x62520',
    '0x52c50', '0x55f00',
  ], 'exact Render callee set (any new bl = a new reader to vet)');
});

/* ================= viewport + blindness ================= */

test('viewport (0,50,240,300) is Map_initVar in-game — does NOT apply to this menu surface', () => {
  // Menu geometry is CX/CY-relative (ldrsh [r4,#0x48/#0x4a] @0x7463c/0x745f?/0x74688),
  // full 240x400 LCD. Porting pack-3 DP (0,45,240,280) or pack-2 map DP here is wrong.
  assert.ok(ROP2_COLLECTION_MAIN.rowYs.every((y) => y < 400), 'menu rows live in LCD space, not DP space');
});

test('blindness CLOSED for the phone case (it now cites the surface); the grant suite still cannot catch §D1–D6', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const grantSrc = fs.readFileSync(path.join(ROOT, 'tests', "unit/rop2/rop2-collection.test.js"), 'utf8');
  // Same day: rop2-collection-hub was rewritten onto the native 3-row hub
  // (rows 236/261/286, Collection_Render @0x744c0 / select @0x7442c) by the
  // pack-2 headless job. Move-back-means: a case that stops citing the
  // surface was reverted to the invented gallery.
  assert.ok(['0x744c0', '0x7442c', '0x73ba4'].some((a) => casesSrc.includes(a)),
    'the hub case cites the native surface');
  for (const a of ['0x744c0', '0x73ba4', '0x742b8', '0x751e0', '0x7442c']) {
    assert.ok(!grantSrc.includes(a), `rop2-collection.test.js never cites ${a} (grant only)`);
  }
  const win = collectionGalleryWindow(9, 30);
  assert.deepEqual([win.page, win.pages, win.start], [1, 4, 8], 'hole baseline re-cited (port window math, uncompared)');
});

test('S12-16: Collection and notebook title sprites include native vertical extent alignment (GameMenu_drawSubMenuTitle @0x46e28, SP_drawSprite @0x71fc4)', () => {
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
  const msubEntry = spritesJson.sprites.find((x) => x.name === 's/SPR_M_SUB');
  const msub = parseSpriteRecord(Uint8Array.from(msubEntry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_M_SUB');
  const imgRec = manifest.records.find((r) => r.name === 'i/IMG_M_SUB');
  const msubImages = imgRec.imageIds.map((id) => manifest.images.find((img) => img.id === id));
  const containers = [{ children: msubImages }];

  // 1. M_SUB action 6 cell 0 extents computed per SP_loadSprite: extentY = 34
  const extents = computeCellExtents(msub, containers, 6, 0, 0);
  assert.equal(extents.extentY, 34, 'M_SUB action 6 cell 0 extentY is 34');

  // 2. Subtitle plan emits flags 0x11 at (120, 122)
  const draws = rop2HostSubTitleDraws(6, 0);
  assert.equal(draws[0].flags, 0x11, 'GameMenu_drawSubMenuTitle @0x46ea0 passes flags 0x11');
  assert.equal(draws[0].y, 122, 'base subtitle origin y is 122');

  // 3. drawSpriteCell with flags 0x11 shifts origin by extentY >> 1 (34 >> 1 = 17) to y=139,
  // producing native effect anchors at y=110, 114, 118, 121, 122
  const frame = drawSpriteCell(msub, containers, {
    action: draws[0].action,
    dir: draws[0].dir,
    cell: draws[0].cell,
    x: draws[0].x,
    y: draws[0].y,
    flags: draws[0].flags,
  });
  const anchors = frame.parts.map((p) => [p.x, p.y]);
  assert.deepEqual(anchors, [
    [118, 110],
    [118, 114],
    [118, 118],
    [118, 121],
    [171, 122],
  ], 'effect anchors match native 110, 114, 118, 121, 122');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-collection-quit-resume.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-collection-quit-resume", async () => {
/** Pack-2 title Collection (case b): returning from play reloads the checkpoint.
 *
 *  Native: a return to the main menu reopens StartMenu with _isMustRead set
 *  (every GameData_SaveGame @0x41a3c, SaveEndSwitch @0x41674 and QuitGame
 *  re-arms it), so GameData_LoadForMainMenu @0x40df4 reinstalls the stored
 *  508-byte "at" run + item state and DISCARDS unsaved live changes; the
 *  Collection S=4 save then rewrites the checkpoint (+ the reward delta).
 *
 *  Boots ?game=2 for real (app-boot stub pattern) with a seeded run (played
 *  banks at map 0, event switch 4 set so the entry takes its quiet arm) +
 *  full-endings profile, drives Continue -> entry idle -> in-game menu ->
 *  Sys quit -> yes -> title -> Collection, walks S=0 (grant) -> OK -> S=4
 *  -> tick, and asserts the stored "at" is byte-identical while "ia"
 *  carries exactly the reward delta.
 *
 *  FAILS before the return-to-title hydration (unsaved live changes —
 *  accrued play clock, entry writes — are baked into the checkpoint);
 *  PASSES after.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

class FakeContext {
  constructor() {
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
    this.imageSmoothingEnabled = false;
  }
  save() {}
  restore() {}
  beginPath() {}
  rect() {}
  clip() {}
  translate() {}
  scale() {}
  arc() {}
  fill() {}
  strokeRect() {}
  fillRect() {}
  drawImage() {}
  fillText() {}
  putImageData() {}
  getImageData(x, y, w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.dataset = {};
  }
  setAttribute() {}
  getAttribute() { return null; }
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
    }
  }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.context2d = new FakeContext();
    this.context2d.canvas = this;
  }
  getContext() { return this.context2d; }
}

/** A played run at map 0 (header.scene 0 / b7 0, like the title-resume
 *  seed) with event switch 4 set (the entry takes its quiet arm) and a
 *  FULL profile so the recomputed percent is stable. */
function seedCheckpoint() {
  const session = new Rop2GameSession({ gamePack: ROP2_PACK, maps: [], sprites: [] });
  Object.assign(session, { mapId: 0, rop2RoomId: 0 });
  session.profile.endings = [255, 255, 255, 63];
  Object.assign(session.game, {
    clearCount: 0,
    heroChar: 3,
    teamIdx: 2,
    eventBytes: [16],
    selectBytes: [15, 240],
    situBytes: [1, 2, 3],
    charBytes: [228],
    keywordBytes: [255, 255, 255, 255, 255, 255, 255, 255],
    profileSwitchBytes: [255, 255, 255, 255, 255, 255, 255, 80],
    passCharBytes: [5],
    doorSwitchBytes: [9, 9],
    listUpCharBytes: [64, 0, 0],
    npcSwitches: { 0: [1, 0, 1] },
    eachMapSituBytes: [7, 7, 7, 7, 0, 0, 0],
    showHero: 1,
    playTimeMs: 70000,
    rankTimeMs: 80000,
    analogKey0: [1, 2, 3, 4],
    keywordAccessStatus: [1, 1, 0, 2],
    timer2: {
      limitMs: 90000, elapsedMs: 1000, paused: true, loaded: true,
      tickAlarmMinutes: 3, tickAlarmEventId: 300,
    },
    itemSlots: [65, 66],
    collSwitch: 0,
  });
  return session;
}

test('quit-to-title S=4 rewrites the checkpoint, discarding live changes', async () => {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  const store = new Map();
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = doc;
  globalThis.window = { addEventListener: () => {} };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try {
      data = fs.readFileSync(local);
    } catch {
      return { ok: false, status: 404 };
    }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  // Room render reads loaded-image dimensions (boot.js roomOrigin); the
  // menu-art size audit complains cosmetically, but the flow is unaffected.
  globalThis.Image = class {
    constructor() { this.width = 240; this.height = 400; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  const toHex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
  const checkpoint = projectRoP2RunRecord(seedCheckpoint());
  const storedAt = toHex(encodeRunSave(checkpoint));
  const storedIa = toHex(encodeItemSave({ itemSlots: [65, 66], collSwitch: 0 }));
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  store.set(runKey, JSON.stringify({ format: 'roomofprey2-native-save-v1', version: 1, at: storedAt, ia: storedIa }));
  store.set(ROP2_PACK.storage.profileKey, JSON.stringify({
    format: ROP2_PACK.storage.profileFormat, version: 1,
    options: [1, 1, 1, 4, 0, 1, 0], endings: [255, 255, 255, 63],
  }));
  const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=2");
  void bootPack2();
  let now = 1000;
  async function pump(n) {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += 50;
      // S18-02: the pack-2 frame owner uses the system clock (native ftime);
      // keep the stubbed wall clock in step with the synthetic rAF time.
      const realNow = Date.now;
      Date.now = () => now;
      try {
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      } finally {
        Date.now = realNow;
      }
    }
  }
  function key(k) {
    const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(ev);
  }
  function diag() {
    return `title=${canvas.dataset.rop2TitlePhase} hub=${canvas.dataset.rop2CollectionView} state=${canvas.dataset.rop2State} menu=${canvas.dataset.rop2Menu}`;
  }
  async function pollFor(cond, describe, budgetMs = 20000) {
    const start = Date.now();
    for (;;) {
      const v = cond();
      if (v) return v;
      if (Date.now() - start > budgetMs) throw new Error(`timed out waiting for ${describe} (${diag()})`);
      await pump(2);
    }
  }
  async function pressUntil(k, cond, describe, tries = 12) {
    for (let i = 0; i < tries; i += 1) {
      key(k);
      await pump(8);
      const v = cond();
      if (v) return v;
    }
    throw new Error(`key ${k} never reached ${describe} (${diag()})`);
  }
  await pump(120);
  for (let i = 0; i < 6 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
    key('Enter');
    await pump(8);
  }
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'menu' ? true : null), 'title menu');
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'start' ? true : null), 'start menu');
  await pump(10);
  key('Enter'); // start cursor defaults to Continue (1) with a save
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'confirm' ? true : null), 'continue confirm');
  key('Enter'); // continue confirm defaults to Yes (0)
  await pollFor(() => ((canvas.dataset.rop2State ?? '').startsWith('wait:') || canvas.dataset.rop2RunRestored ? true : null), 'run start');
  assert.equal(canvas.dataset.rop2TitleTarget, 'continue', 'the run is a Continue, not a new game');
  // Drain the (quiet-arm) entry to idle; fail loudly if it never idles.
  let idle = false;
  for (let i = 0; i < 400 && !idle; i += 1) {
    const st = canvas.dataset.rop2State ?? '';
    if (!st.startsWith('wait:')) { idle = true; break; }
    if (st === 'wait:dialogue' || st === 'wait:select' || st === 'wait:popup') key('Enter');
    await pump(3);
  }
  assert.equal(idle, true, `the entry never idled (${diag()})`);
  // S07-V02 / P2-S05-R2-08: EventMgr_Render @0x3fb5c -> EventMgr_tickEvent
  // @0x3fa84 -> GameFrame_SetElementFunc @0x432f4 installs GameFrame at the
  // tail of the 27th banner callback; advance one GameFrame_Process (@0x458b4
  // -> GameFrame_KeyProc @0x458e4 -> @0x44f3c) so process-start _iKeyCode=0 is
  // spent before sending a keydown-only Escape.
  await pump(2);
  // In-game menu (CLR over the idle room) -> Sys tab (5) -> quit row (3)
  // -> toggle to yes -> title. The quit itself saves nothing (native
  // QuitGame only re-arms _isMustRead).
  key('Escape');
  await pollFor(() => (canvas.dataset.rop2Menu === 'open' ? true : null), 'menu open');
  await pressUntil('ArrowLeft', () => (canvas.dataset.rop2MenuTab === '5' ? true : null), 'sys tab');
  key('Enter');
  await pump(6);
  await pressUntil('ArrowDown', () => (canvas.dataset.rop2MenuSel === '3' ? true : null), 'quit row');
  key('Enter');
  await pump(6);
  key('ArrowLeft');
  await pump(6);
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2State === 'title' ? true : null), 'back to title');
  assert.equal(canvas.dataset.rop2MenuLoadWhat, '5', 'quit-yes takes the loadWhat-5 handoff');
  // Title -> Collection (start cursor persisted at 1 -> two downs to row 3).
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'menu' ? true : null), 'post-quit menu');
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'start' ? true : null), 'post-quit start');
  await pump(10);
  key('ArrowDown'); await pump(8); key('ArrowDown'); await pump(8);
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2CollectionView === 'main' ? true : null), 'collection hub');
  await pump(6); // S=0 Proc grants the ending key (-> S=1)
  key('Enter'); // confirm -> S=4
  await pump(6); // S=4 tick saves -> S=5
  const env = JSON.parse(store.get(runKey));
  assert.equal(env.at.length, RUN_SAVE_BYTES * 2);
  assert.equal(env.at, storedAt, 'move back means unsaved live changes are baked into the checkpoint');
  assert.equal(env.ia.length, ITEM_SAVE_BYTES * 2);
  const item = decodeItemSave(Uint8Array.from(env.ia.match(/../g), (p) => Number.parseInt(p, 16)));
  assert.equal(item.collSwitch & 4, 4, 'ia carries collSwitch bit 2');
  assert.deepEqual([...item.itemSlots].sort((a, b) => a - b), [65, 66, 132], 'ia carries the stored bag + the granted key');
}, { timeout: 300000 });
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-collection-save-production.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-collection-save-production", async () => {
/** Pack-2 title Collection with NO run record creates nothing (production).
 *
 *  Boots ?game=2 for real in node (the app-boot.test.js stub pattern: DOM /
 *  canvas / fetch-over-public / Audio / localStorage stubs) with a
 *  30-ending profile but NO stored run, and drives the production title
 *  keys title -> menu -> start row 3 -> Collection hub.
 *
 *  Native: StartMenu_OnMsgOpen @0x751b8 runs GameData_LoadForMainMenu
 *  @0x40df4 while _isMustRead is set; with no "at" it takes the
 *  GameData_initSwitch arm (@0x41178, returns 0) and clears _switchEnd,
 *  so normal Collection completion is unreachable — no grant, no S=4,
 *  no records. The hub must therefore sit at S=0 (OK selects a child
 *  instead of confirming a reward), write nothing, and leave the stored
 *  profile/sob endings untouched (only the LIVE bank is cleared).
 *
 *  FAILS before the title-entry hydration (the fresh session granted the
 *  ending key and wrote a new at+ia pair); PASSES after.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

class FakeContext {
  constructor() {
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
    this.imageSmoothingEnabled = false;
  }
  save() {}
  restore() {}
  beginPath() {}
  rect() {}
  clip() {}
  translate() {}
  scale() {}
  arc() {}
  fill() {}
  strokeRect() {}
  fillRect() {}
  drawImage() {}
  fillText() {}
  putImageData() {}
  getImageData(x, y, w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.dataset = {};
  }
  setAttribute() {}
  getAttribute() { return null; }
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
    }
  }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.context2d = new FakeContext();
  }
  getContext() { return this.context2d; }
}

function installStubs() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  const store = new Map();
  const writes = [];
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = doc;
  globalThis.window = { addEventListener: () => {} };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { writes.push(key); store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try {
      data = fs.readFileSync(local);
    } catch {
      return { ok: false, status: 404 };
    }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  return { canvas, docListeners, store, writes, rafCallbacks };
}

test('production hub with no run record grants nothing and writes nothing', async () => {
  const { canvas, docListeners, store, writes, rafCallbacks } = installStubs();
  // Pre-seed a full-endings profile (30 endings open, reward bit clear):
  // boot installs it into the session (saves.loadProfile -> importRoP2Profile).
  store.set(ROP2_PACK.storage.profileKey, JSON.stringify({
    format: ROP2_PACK.storage.profileFormat, version: 1,
    options: [1, 1, 1, 4, 0, 1, 0], endings: [255, 255, 255, 63],
  }));
  const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=3"); // module top level runs startRoP2() for ?game=2
  void bootPack2();
  let now = 1000;
  async function pump(n) {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += 50;
      // S18-02: the pack-2 frame owner uses the system clock (native ftime);
      // keep the stubbed wall clock in step with the synthetic rAF time.
      const realNow = Date.now;
      Date.now = () => now;
      try {
        for (const cb of pending) cb(now);
        // let the async frame owner finish its microtasks inside the fake clock
        await new Promise((done) => setTimeout(done, 0));
      } finally {
        Date.now = realNow;
      }
    }
  }
  function key(k) {
    const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(ev);
  }
  async function pollFor(cond, describe) {
    const start = Date.now();
    for (;;) {
      const v = cond();
      if (v) return v;
      if (Date.now() - start > 20000) {
        throw new Error(`timed out waiting for ${describe} (title=${canvas.dataset.rop2TitlePhase} hub=${canvas.dataset.rop2CollectionView} err=${canvas.dataset.rop2HostError ?? canvas.dataset.rop2TitleError ?? ''})`);
      }
      await pump(2);
    }
  }
  await pump(120); // splash + title settle
  // title -> menu (the title mot may eat the first press; poll, don't count).
  for (let i = 0; i < 6 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
    key('Enter');
    await pump(4);
  }
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'menu' ? true : null), 'title menu');
  key('Enter'); // menu row 0 = start
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'start' ? true : null), 'start menu');
  key('ArrowDown'); key('ArrowDown'); key('ArrowDown'); // start row 3 = collection
  await pump(2);
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2CollectionView === 'main' ? true : null), 'collection hub');
  // S=0 Proc ticks: with the endings cleared by the missing-"at" arm no
  // reward is due, so the hub sits at S=0 (no popup, no save request).
  await pump(6);
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  assert.equal(writes.filter((k) => k === runKey).length, 0, 'move back means the hub creates run records from a fresh session');
  assert.equal(store.get(runKey), undefined, 'no run envelope is created');
  const paint = JSON.parse(canvas.dataset.rop2CollectionPaint ?? 'null');
  assert.equal(paint?.saveRequested, false, 'no save is ever requested');
  // OK on S=0 selects the cursor child (cursor 0 = endmenu) instead of
  // confirming a reward popup — the observable S=0 proof.
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2CollectionView === 'endmenu' ? true : null), 'endmenu child via S=0 select');
  await pump(6);
  assert.equal(writes.filter((k) => k === runKey).length, 0, 'browsing the children writes nothing either');
  // Only the LIVE ending bank was cleared; the stored profile keeps them.
  const profile = JSON.parse(store.get(ROP2_PACK.storage.profileKey));
  assert.deepEqual(profile.endings, [255, 255, 255, 63], 'the stored profile endings survive the missing-"at" arm');
}, { timeout: 120000 });
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-collection-title-resume.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-collection-title-resume", async () => {
/** Pack-2 title Collection (case a): the S=4 save rewrites the STORED run.
 *
 *  Native: StartMenu_OnMsgOpen @0x751b8 runs GameData_LoadForMainMenu
 *  @0x40df4 while _isMustRead is set (init 1), so title RAM holds the stored
 *  508-byte "at" run + item state; Collection_Proc S=4 -> GameData_SaveGame
 *  @0x41750 rewrites that same run (+ the updated item record). A fresh
 *  boot must therefore NOT project a fresh session over the checkpoint.
 *
 *  Boots ?game=2 for real (app-boot stub pattern) with a seeded run (played
 *  banks) + full-endings profile, drives title -> Collection, walks S=0
 *  (ending grant) -> OK -> S=4 -> tick -> S=5, and asserts the stored "at"
 *  is byte-identical while "ia" carries exactly the reward delta (key 132
 *  + collSwitch bit 2).
 *
 *  FAILS before the title-entry hydration (fresh projection overwrites 488
 *  bytes across 25 fields); PASSES after.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

class FakeContext {
  constructor() {
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
    this.imageSmoothingEnabled = false;
  }
  save() {}
  restore() {}
  beginPath() {}
  rect() {}
  clip() {}
  translate() {}
  scale() {}
  arc() {}
  fill() {}
  strokeRect() {}
  fillRect() {}
  drawImage() {}
  fillText() {}
  putImageData() {}
  getImageData(x, y, w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.dataset = {};
  }
  setAttribute() {}
  getAttribute() { return null; }
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
    }
  }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.context2d = new FakeContext();
    this.context2d.canvas = this;
  }
  getContext() { return this.context2d; }
}

/** A played run: rich banks (mirrors the codex case-a fixture) + a FULL
 *  profile, so the recomputed completion percent is stable across S=4. */
function seedCheckpoint() {
  const session = new Rop2GameSession({ gamePack: ROP2_PACK, maps: [], sprites: [] });
  // Map 0 (header.scene 0 / b7 0): the seed projection (maps:[] fallback)
  // and the title projection (real scene header) agree exactly.
  Object.assign(session, { mapId: 0, rop2RoomId: 0 });
  session.profile.endings = [255, 255, 255, 63];
  Object.assign(session.game, {
    clearCount: 0,
    heroChar: 3,
    teamIdx: 2,
    eventBytes: [170, 85],
    selectBytes: [15, 240],
    situBytes: [1, 2, 3],
    charBytes: [228],
    keywordBytes: [255, 255, 255, 255, 255, 255, 255, 255],
    profileSwitchBytes: [255, 255, 255, 255, 255, 255, 255, 80],
    passCharBytes: [5],
    doorSwitchBytes: [9, 9],
    listUpCharBytes: [64, 0, 0],
    npcSwitches: { 0: [1, 0, 1] },
    eachMapSituBytes: [7, 7, 7, 7, 0, 0, 0],
    showHero: 1,
    playTimeMs: 70000,
    rankTimeMs: 80000,
    analogKey0: [1, 2, 3, 4],
    keywordAccessStatus: [1, 1, 0, 2],
    timer2: {
      limitMs: 90000, elapsedMs: 1000, paused: true, loaded: true,
      tickAlarmMinutes: 3, tickAlarmEventId: 300,
    },
    itemSlots: [65, 66],
    collSwitch: 0,
  });
  return session;
}

test('title S=4 rewrites the stored run byte-identically (+ item reward delta)', async () => {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  const store = new Map();
  const writes = [];
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = doc;
  globalThis.window = { addEventListener: () => {} };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { writes.push(key); store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try {
      data = fs.readFileSync(local);
    } catch {
      return { ok: false, status: 404 };
    }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 240; this.height = 400; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  // Seed the stored run + item + full-endings profile BEFORE boot.
  const toHex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
  const checkpoint = projectRoP2RunRecord(seedCheckpoint());
  const storedAt = toHex(encodeRunSave(checkpoint));
  const storedIa = toHex(encodeItemSave({ itemSlots: [65, 66], collSwitch: 0 }));
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  store.set(runKey, JSON.stringify({ format: 'roomofprey2-native-save-v1', version: 1, at: storedAt, ia: storedIa }));
  store.set(ROP2_PACK.storage.profileKey, JSON.stringify({
    format: ROP2_PACK.storage.profileFormat, version: 1,
    options: [1, 1, 1, 4, 0, 1, 0], endings: [255, 255, 255, 63],
  }));
  const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=4"); // module top level runs startRoP2() for ?game=2
  void bootPack2();
  let now = 1000;
  async function pump(n) {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += 50;
      // S18-02: the pack-2 frame owner uses the system clock (native ftime);
      // keep the stubbed wall clock in step with the synthetic rAF time.
      const realNow = Date.now;
      Date.now = () => now;
      try {
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      } finally {
        Date.now = realNow;
      }
    }
  }
  function key(k) {
    const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(ev);
  }
  async function pollFor(cond, describe) {
    const start = Date.now();
    for (;;) {
      const v = cond();
      if (v) return v;
      if (Date.now() - start > 20000) {
        throw new Error(`timed out waiting for ${describe} (title=${canvas.dataset.rop2TitlePhase} hub=${canvas.dataset.rop2CollectionView} err=${canvas.dataset.rop2HostError ?? canvas.dataset.rop2TitleError ?? ''})`);
      }
      await pump(2);
    }
  }
  await pump(120);
  for (let i = 0; i < 6 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
    key('Enter');
    await pump(8);
  }
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'menu' ? true : null), 'title menu');
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'start' ? true : null), 'start menu');
  await pump(10);
  // With a save the start cursor defaults to Continue (1): down twice lands
  // the Collection row (3).
  key('ArrowDown'); await pump(8); key('ArrowDown'); await pump(8);
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2CollectionView === 'main' ? true : null), 'collection hub');
  await pump(6); // S=0 Proc grants the ending key (-> S=1)
  key('Enter'); // confirm -> S=4
  await pump(6); // S=4 tick saves -> S=5
  const runWrites = writes.filter((k) => k === runKey).length;
  assert.equal(runWrites, 1, 'the S=4 edge persists exactly once');
  const env = JSON.parse(store.get(runKey));
  assert.equal(env.at.length, RUN_SAVE_BYTES * 2);
  assert.equal(env.at, storedAt, 'move back means the fresh title session overwrites the stored run');
  assert.equal(env.ia.length, ITEM_SAVE_BYTES * 2);
  const item = decodeItemSave(Uint8Array.from(env.ia.match(/../g), (p) => Number.parseInt(p, 16)));
  assert.equal(item.collSwitch & 4, 4, 'ia carries collSwitch bit 2');
  assert.deepEqual([...item.itemSlots].sort((a, b) => a - b), [65, 66, 132], 'ia carries the stored bag + the granted key');
  const paint = JSON.parse(canvas.dataset.rop2CollectionPaint ?? 'null');
  assert.equal(paint?.saveRequested, false, 'the request clears once production confirms the write');
}, { timeout: 120000 });
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-cond-semantics.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-cond-semantics", async () => {
/** RoP2 condition-semantics lock — the cond-1/10/11/12 determination + the
 *  cursorType-aliasing removal (op30 disarm, merge/disasm arming, guards).
 *
 *  Every predicate here is pinned to the binary (`.analysis/rop2/native/
 *  onconditions-rop2.txt`, the corrected `dispatch-conditions-rop2.txt`) AND
 *  to the corpus: the DOMAIN FINGERPRINT test walks ALL 1912 condition chunks
 *  and pins each code's observed operand-value set, so any future mislabel
 *  (e.g. swapping `cursorTypeEq` and `useItemEq` again) shows up as a domain
 *  mismatch in one run: code 1's operands live in the 3-value cursor-MODE
 *  domain {0,1,2} (and are in fact the constant 1 — "an item is armed" — in
 *  all 852 sites), while code 11's operands span the 95-value item catalogue
 *  0..136 (the cursor-type enum cannot host them), and code 10 has ZERO corpus
 *  sites (fidelity-only trigger-kind compare, cf. the task-2 proven 0 sites).
 *
 *  Live consequences locked here (the shipped build had none of them):
 *   - cond 1 (852 sites) was permanently FALSE under the `cursorType :=
 *     useData[0]` aliasing; the refusal arm fires now.
 *   - cond 11 lacked the armed gate: `0/C13@7 cond11(0)` returned TRUE at the
 *     opening with nothing equipped (the step-1 divergence on the frozen
 *     routes). It is FALSE now, and TRUE only while item 0 is armed.
 *   - op30 kept the cursor armed (sticky-[cursor+0x18] misread): consumed
 *     items kept firing "using item N" (observed on `0/C4@14`, `2/C5@42`,
 *     `93/C14@20` with `useData0=-1`). Native `Cursor_setItemCursor(-1,0)`
 *     @0x3b078 clears the mode byte; op30 disarms now.
 *   - merge/disassemble arming used `!== 0` where native's guard is
 *     `cmn r0,#1` = `!== -1`, so item type 0 could never be armed (item 0 is
 *     real: cond 4 `haveItem(0)` fires in the opening, and 0 ∈ cond 11's
 *     operand set). The cursor MODE byte now receives the constant 1 and the
 *     TYPE goes to `_useData[0]` exactly like `GameData_changeUseItem
 *     @0x4202c` (`strh r4,[r2]`).
 *
 *  cond 2 decision (settled): `EventMgr_onCondDefaultSw @0x3b170` gates on
 *  `cmp r0,#0` (NON-ZERO passes). The change to `getSwitchEvent(id) !== 0` was
 *  applied for native fidelity; it is COSMETIC in the current port because the
 *  event bank is 1-bit (`state.js readBit1`). Probe: instrumented case-2 reads
 *  across a full replay of all 30 frozen routes (all VERIFIED-MODEL, 0
 *  failures) observed return values exactly {0,1} — no out-of-domain value.
 *
 *  No browser, no fixtures touched: predicates are driven through the real
 *  `Rop2GameSession.evaluateCondition` / `execute` / facade on REAL corpus
 *  data.
 */


const root = new URL('..', __TESTS_URL);
const primary = fileURLToPath(new URL('public/assets2/maps.json', root));
const fallback = fileURLToPath(new URL('.analysis/rop2/assets/maps.json', root));
const mapsFile = [primary, fallback].find((p) => fs.existsSync(p));

function loadCorpus() {
  if (!mapsFile) return null;
  return JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
}

const hexToBytes = (h) => Uint8Array.from(Buffer.from(h, 'hex'));
const cond = (code, operand) => ({ code, operands: Uint8Array.from(operand), offset: 0 });

function freshSession(maps) {
  return new Rop2GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
}

/** Walk every condition chunk of every scene, collecting cond-node sites. */
function corpusSites(scenario) {
  const sites = new Map();
  for (let code = 0; code <= 15; code += 1) {
    sites.set(code, { count: 0, scenes: new Set(), vals: new Set(), chunks: 0 });
  }
  let chunksParsed = 0;
  const walkNodes = (nodes, sceneId) => {
    for (const n of nodes) {
      if (n.kind === 'cond') {
        const s = sites.get(n.code);
        s.count += 1;
        s.scenes.add(sceneId);
        s.vals.add(n.operands[0]);
      } else if (n.kind === 'branch') {
        for (const b of n.branches) walkNodes(b, sceneId);
      }
    }
  };
  for (const scene of scenario.byScene.values()) {
    const functionCount = scene.functions.chunks.length;
    for (const c of scene.conditions.chunks) {
      const nodes = parseRoP2ConditionChunk(
        hexToBytes(c.hex), functionCount,
        { mapId: scene.sceneId, chunkId: c.id }, ROP2_GEOMETRY,
      );
      chunksParsed += 1;
      walkNodes(nodes, scene.sceneId);
    }
  }
  return { sites, chunksParsed };
}

// ---- domain fingerprints (whole-corpus, exact) --------------------------------

// The 95 distinct code-11 operand values (sorted): the ITEM catalogue the
// scenario reaches — 92 inserted types + 130/131/132, the merge/disasm-only
// results cond 4 (`haveItem`) also lists. A cursor-type enum has three values;
// this table is what pins the useItemEq label.
const CODE11_OPERANDS = Object.freeze([
  0, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 16, 18, 19, 20, 21, 22, 23, 24,
  25, 26, 27, 28, 29, 30, 31, 32, 34, 36, 37, 40, 41, 42, 44, 45, 46, 47, 48, 49,
  50, 51, 52, 53, 54, 56, 60, 64, 65, 67, 70, 71, 72, 73, 76, 77, 78, 79, 80, 81,
  82, 85, 86, 88, 89, 90, 91, 94, 95, 96, 97, 98, 99, 101, 103, 104, 107, 108,
  110, 112, 113, 114, 118, 122, 123, 125, 126, 128, 130, 131, 132, 133, 134,
  135, 136,
]);

/**
 * Per-code observed operand-0 fingerprint over the WHOLE corpus:
 * sites / scenes / exact sorted distinct op0 values (or an explicit
 * full-range description where the set is the contiguous range).
 * `why` documents which mislabel a change of the set would reveal.
 */
const DOMAIN_FINGERPRINT = Object.freeze({
  0: { sites: 0, scenes: 0, vals: [] },
  1: { sites: 852, scenes: 96, vals: [1],
    why: 'cursorTypeEq: EVERY site is the cursor-mode armed gate — domain {0,1,2}, never an item type' },
  2: { sites: 960, scenes: 103, range: [0, 255, 255], missing: [208],
    why: 'defaultSwTriple low slot byte; s16 event ids cover the byte bar 0xD0' },
  3: { sites: 2, scenes: 1, vals: [25, 26] },
  4: { sites: 27, scenes: 17, vals: [0, 16, 36, 56, 60, 130, 131, 132],
    why: 'haveItem: item types incl. 0 (opening item) and the merge/disasm-only 130/131/132' },
  5: { sites: 0, scenes: 0, vals: [] },
  6: { sites: 51, scenes: 25, vals: [1, 2, 4, 5, 6, 7, 8] },
  7: { sites: 102, scenes: 24, range: [0, 78, 79], missing: [] },
  8: { sites: 5, scenes: 3, vals: [0, 1, 2, 3, 18] },
  9: { sites: 50, scenes: 19, vals: [1, 3, 5, 8] },
  10: { sites: 0, scenes: 0, vals: [],
    why: 'triggerKindEq: ZERO corpus sites — fidelity-only (0xFF/2 are the observed RUNTIME kind bytes, not operands)' },
  11: { sites: 297, scenes: 62, vals: CODE11_OPERANDS,
    why: 'useItemEq: 95 item-catalogue operands 0..136 — a cursor-type enum (3 values) cannot generate this set' },
  12: { sites: 9, scenes: 9, vals: [2, 4, 7],
    why: 'setFgiRgbType: operand values are map image ids (r channel), never comparison gates' },
  13: { sites: 78, scenes: 78, vals: [0, 1] },
  14: { sites: 206, scenes: 112, vals: [0, 1, 2, 3, 4] },
  15: { sites: 787, scenes: 107, range: [0, 255, 178],
    missing: [12, 18, 31, 32, 34, 35, 36, 37, 38, 43, 44, 48, 49, 52, 53, 54, 58, 63, 67, 71, 76, 79, 81, 87, 88, 90, 97, 107, 121, 125, 126, 127, 130, 138, 144, 145, 146, 147, 149, 151, 152, 154, 156, 160, 165, 166, 171, 173, 174, 176, 184, 187, 190, 192, 204, 208, 212, 214, 218, 219, 222, 227, 230, 233, 236, 237, 238, 239, 240, 241, 242, 243, 247, 248, 249, 250, 252, 254] },
});

test('domain fingerprint: operand-0 value sets over the whole corpus (anti-mislabel lock)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(json);
  const { sites, chunksParsed } = corpusSites(scenario);
  assert.equal(chunksParsed, 1912, 'every RoP2 condition chunk walks to exact EOF');
  for (let code = 0; code <= 15; code += 1) {
    const want = DOMAIN_FINGERPRINT[code];
    const got = sites.get(code);
    assert.equal(got.count, want.sites, `code ${code} (${CONDITION_NAMES_ROP2[code]}) site count`);
    assert.equal(got.scenes.size, want.scenes, `code ${code} distinct scenes`);
    if (want.range) {
      const [lo, hi, count] = want.range;
      const vals = [...got.vals].sort((a, b) => a - b);
      assert.equal(vals.length, count, `code ${code} operand-0 distinct count`);
      assert.equal(vals[0], lo, `code ${code} operand-0 min`);
      assert.equal(vals[vals.length - 1], hi, `code ${code} operand-0 max`);
      const absent = [];
      const have = new Set(vals);
      for (let i = lo; i <= hi; i += 1) if (!have.has(i)) absent.push(i);
      assert.deepEqual(absent, want.missing || [], `code ${code} operand-0 holes — frozen (any shift = misparse/mislabel)`);
    } else {
      assert.deepEqual([...got.vals].sort((a, b) => a - b), want.vals,
        `code ${code} (${CONDITION_NAMES_ROP2[code]}) operand-0 set — ${want.why || 'frozen domain'}`);
    }
  }
  // The mislabel-specific separation, independent of the pinned tables:
  const c1 = [...sites.get(1).vals];
  const c11 = [...sites.get(11).vals];
  assert.ok(c1.every((v) => v >= 0 && v <= 2), 'cond 1 operands fit the 3-value cursor-MODE enum {0,1,2}');
  assert.ok(c11.some((v) => v > 2), 'cond 11 operands EXCEED the cursor enum — it is not cursorTypeEq');
  assert.equal(sites.get(11).vals.has(130) && sites.get(11).vals.has(131) && sites.get(11).vals.has(132), true,
    'the merge/disasm-only results 130/131/132 are cond-11 operands too');
  for (const v of [130, 131, 132]) {
    assert.ok(sites.get(4).vals.has(v), `cond 4 (haveItem) lists item ${v} — same catalogue, not a cursor enum`);
  }
  assert.equal(sites.get(10).count, 0, 'cond 10 has zero corpus sites (triggerKindEq is fidelity-only)');
});

test('corrected CONDITION_NAMES_ROP2 spell the four re-labelled codes', () => {
  assert.equal(CONDITION_NAMES_ROP2[1], 'cursorTypeEq');
  assert.equal(CONDITION_NAMES_ROP2[10], 'triggerKindEq');
  assert.equal(CONDITION_NAMES_ROP2[11], 'useItemEq');
  assert.equal(CONDITION_NAMES_ROP2[12], 'setFgiRgbType');
  assert.equal(CONDITION_WIDTHS_ROP2[1], 1, 'cursor mode byte');
  assert.equal(CONDITION_WIDTHS_ROP2[11], 1, 'item type byte');
});

// ---- predicate behaviour on the real VM --------------------------------------

function openingSession() {
  const json = loadCorpus();
  if (!json) return null;
  const scenario = loadRoP2Scenario(json);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const session = freshSession(maps);
  session.mapId = 0;
  return { session, scenario };
}

test('cond 1 cursorTypeEq: compares the cursor MODE byte, never the armed item type', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  assert.equal(session.game.cursorType, 0, 'fresh state: no cursor mode armed');
  assert.equal(session.evaluateCondition(cond(1, [0]), 0), true, 'cond1(0) = the INSPECT mode is active');
  assert.equal(session.evaluateCondition(cond(1, [1]), 0), false, 'cond1(1) (all 852 corpus sites) refuses: nothing armed');
  session.game.cursorType = 1;
  session.game.useData = [104, 0, -1];
  assert.equal(session.evaluateCondition(cond(1, [1]), 0), true,
    'the armed-but-wrong-item refusal arm FIRES once any item is armed (native [cursor+0x12]=1)');
  assert.equal(session.evaluateCondition(cond(1, [104]), 0), false,
    'the aliasing model is gone: an armed item type NEVER satisfies cond 1');
  assert.equal(session.evaluateCondition(cond(1, [2]), 0), false, 'give-mode not active');
  assert.equal(session.evaluateCondition(cond(1, [255]), 0), false, 'an s8-negative operand does not sign-widen (unsigned byte compare)');
});

test('cond 11 useItemEq: armed gate AND _useData item-type match — real 0/C13@7 site', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session, scenario } = ctx;
  const scene = scenario.byScene.get(0);
  const c13 = scene.conditions.chunks.find((c) => c.id === 13);
  assert.ok(c13, 'scene 0 condition chunk 13 exists');
  const nodes = parseRoP2ConditionChunk(
    hexToBytes(c13.hex), scene.functions.chunks.length,
    { mapId: 0, chunkId: 13 }, ROP2_GEOMETRY,
  );
  const flat = [];
  const walk = (ns) => { for (const n of ns) { if (n.kind === 'cond') flat.push(n); else if (n.kind === 'branch') n.branches.forEach(walk); } };
  walk(nodes);
  const armed11 = flat.find((n) => n.code === 11 && n.operands[0] === 0 && n.byteOffset === 7);
  assert.ok(armed11, '0/C13@7 really is cond 11 with operand 0');
  // Opening, nothing equipped: the OLD port returned TRUE here — the step-1
  // divergence of the frozen routes. Native returns FALSE (gate fails).
  assert.equal(session.game.cursorType, 0);
  assert.equal(session.evaluateCondition(armed11, 13), false,
    'cond11(0) is FALSE at the opening — nothing is armed (no cursorType alias, gate present)');
  // Arm item type 0 (a real catalogue item: cond 4 haveItem(0) is in the same chunk):
  session.game.cursorType = 1;
  session.game.useData = [0, 0, -1];
  assert.equal(session.evaluateCondition(armed11, 13), true,
    'cond11(0) TRUE only while the armed _useData type is 0');
  session.game.useData = [11, 2, -1];
  assert.equal(session.evaluateCondition(armed11, 13), false,
    'a different armed item type does not open the item-0 arm');
  const cond1 = flat.find((n) => n.code === 1 && n.byteOffset === 10);
  assert.ok(cond1, '0/C13@10 is cond 1 (armed-mode companion of the item-use gate)');
  assert.equal(session.evaluateCondition(cond1, 13), true, 'item 11 armed -> cond1(1) refusal arm is the TRUE branch');
});

test('op30 disarms: Cursor_setItemCursor(-1,0) @0x3b078 clears the mode byte (not sticky)', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  session.mapId = 2;
  session.game.itemSlots = [104];
  session.selectUseSlot(0);
  assert.equal(session.game.cursorType, 1, 'equipped: armed');
  const remove = { opcode: 30, operands: Uint8Array.from([104]), offset: 0 };
  session.execute({ id: 0, pc: 0, instructions: [remove] }, remove);
  assert.deepEqual(session.game.itemSlots, [], 'removeItem(104)');
  assert.equal(session.game.cursorType, 0, 'the cursor DISARMS (old port kept the item type sticky here)');
  assert.deepEqual([...session.game.useData], [-1, -1, -1], 'GameData_initUseData re-inits the tuple');
  assert.equal(session.evaluateCondition(cond(11, [104]), 0), false,
    'the consumed item can no longer fire "using item N" (the 0/C4@14, 2/C5@42, 93/C14@20 class)');
  // Disarm is unconditional: op30 on an empty hand still runs the full clear.
  session.game.cursorType = 1;
  session.execute({ id: 0, pc: 0, instructions: [remove] }, remove);
  assert.equal(session.game.cursorType, 0, 'op30 always re-issues Cursor_setItemCursor(-1,0)');
});

test('merge arms through QuickMenu_MergeDisasmSuc -> GameData_changeUseItem: useData[0]/[1] + mode 1, guard !== -1 (type 0 arms)', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  session.game.itemSlots = [26, 27];
  const snap = session.combineSlots(0, 1, { id: 9001, in0: 26, in1: 27, result0: 0 });
  void snap;
  assert.equal(session.game.cursorType, 1, 'the MODE byte receives the constant 1, not the result type (old port wrote 0 and skipped arming entirely)');
  assert.equal(session.game.useData[0], 0, '_useData[0] = merged type 0 (strh r4,[r2] @0x42054)');
  assert.equal(session.game.useData[1], session.game.itemSlots.indexOf(0), '_useData[1] = the result slot (Item_getItemSlotNum @0x571d8)');
  assert.equal(session.evaluateCondition(cond(11, [0]), 0), true,
    'type 0 is representable as armed and fires cond11(0) — the inverted `!== 0` guard made this impossible');
  assert.equal(session.evaluateCondition(cond(1, [1]), 0), true, 'and the cond-1 armed gate is open');
  // Real merge shapes keep arming too. Re-decoded 2026-09-19 (sweep):
  // getMixedResultIdx reads CSV col r1+4 with the +2 framing base — [6]=result0
  // is the FIRST insert (0x5807c) and [12]=result1 the second (0x5809c), and
  // @0x580bc `cmp r7,#0 / moveq r6,r8` PREFERS result1 for the arm (r6 = the
  // [12] column, r8 only when result1 is the -1 sentinel).
  session.game.itemSlots = [20, 21, 5];
  session.combineSlots(0, 1, { id: 3, in0: 20, in1: 21, result0: 25, result1: 30 });
  assert.ok(session.game.itemSlots.indexOf(25) < session.game.itemSlots.indexOf(30), 'result0 is inserted before result1 (0x5807c then 0x5809c; the port bag is a dense array — the ORDER of the pair is the native fact)');
  assert.deepEqual(session.game.useData.slice(0, 2), [30, session.game.itemSlots.indexOf(30)],
    'move back means result0 25 arming (the old swapped decode): result1 30 arms, result0 is the first insert (@0x580bc moveq r6,r8 prefers [12])');
  assert.equal(session.game.cursorType, 1);
});

test('disassemble arms the LAST output (@0x57f34 r5) with the same !== -1 guard', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  session.game.itemSlots = [10];
  session.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.equal(session.game.cursorType, 1, 'DI_4 row 0 (item 10 -> 11, the scene-2 hub key) arms via @0x6f6f0');
  assert.deepEqual(session.game.useData.slice(0, 2), [11, session.game.itemSlots.indexOf(11)]);
  assert.equal(session.evaluateCondition(cond(11, [11]), 0), true, 'cond11(11) opens for the disassembled key');
  // Type-0 output arms too (guard is !== -1, not !== 0).
  session.game.itemSlots = [10];
  session.disassembleSlot(0, { id: 1, parentItem: 10, outputs: [11, 0], itemDisAsm: 1 });
  assert.deepEqual(session.game.useData.slice(0, 2), [0, session.game.itemSlots.indexOf(0)],
    'the LAST output (0) arms the use-data');
  assert.equal(session.game.cursorType, 1);
});

test('cond 10 triggerKindEq: the _eventManager+0 trigger byte, not the hero', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  session.game.heroChar = 4;
  assert.equal(session.game.triggerType, 255, 'createGameState default = 0xFF entry kind (@0x3f950 model)');
  assert.equal(session.evaluateCondition(cond(10, [255]), 0), true, 'cond10(0xFF) matches the entry kind');
  assert.equal(session.evaluateCondition(cond(10, [4]), 0), false,
    'the heroCharEq subject is GONE: hero 4 does not satisfy cond 10 (0 corpus sites — fidelity only)');
  session.game.triggerType = 2;
  assert.equal(session.evaluateCondition(cond(10, [2]), 0), true, 'item-use dispatch (kind 2) opens the cond10(2) arm');
  assert.equal(session.evaluateCondition(cond(10, [255]), 0), false, 'and closes the entry arm');
});

test('cond 2 defaultSwTriple passes on NON-ZERO (onCondDefaultSw cmp r0,#0) — {0,1}-only bank probed', (t) => {
  const ctx = openingSession();
  if (!ctx) return t.skip('no corpus');
  const { session } = ctx;
  const set = (id) => ({ opcode: 71, operands: Uint8Array.from([id & 0xff, (id >> 8) & 0xff, 1]), offset: 0 });
  const triple = (id) => {
    const lo = id & 0xff;
    const hi = (id >> 8) & 0xff;
    return cond(2, [lo, hi, 255, 255, 255, 255]);
  };
  assert.equal(session.evaluateCondition(triple(7), 0), false, 'unset event bit 7 fails the arm');
  session.execute({ id: 0, pc: 0, instructions: [set(7)] }, set(7));
  assert.equal(session.evaluateCondition(triple(7), 0), true, 'set bit 7 passes');
  assert.ok([0, 1].includes(getSwitchEvent(session.game, 7)),
    'the port bank is 1-bit: getSwitchEvent domain {0,1} — the !==0 change is cosmetic (probe over all 30 frozen routes: only {0,1} ever observed)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-credits-geometry.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-credits-geometry", async () => {
/** RoP2 render-pack STAFF ROLL (true-ending credits) geometry contract — the
 *  frozen scroll/timing table, the floor((16L+395)/3) threshold, band
 *  ys/alphas, the one-frame key impulse model, the interleaved draw-plan order,
 *  the music-cue DATA (this module plays nothing), and a fail-closed
 *  validator. Every number cited to assets/guest/libroomofprey2.arm32 via
 *  .analysis/rop2/spec-port/gameover.md (EventMgr_loadStaff 0x3baa4 /
 *  EventMgr_drawStaff 0x3b874 / EventMgr_keyStaff 0x395e8 / freeStaff 0x3b844). */

const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const roll = contentJson.textBanks['t/T_S'].entries[0];
const L = rope2LineCount(roll, 240);

const fakeAssets = (overrides = {}) => ({
  font: { font: { drawGlyph: () => 0 }, layout: layoutRoP2Text, drawPage: () => 0 },
  ...overrides,
});

test('t/T_S binding: one entry, staff markup, manifest record 1108', () => {
  assert.equal(ROP2_CREDITS_ART.textBank, 't/T_S'); // str 0x86008 (Text_loadText slot 5)
  assert.equal(ROP2_CREDITS_ART.textSlot, 5); // 0x3babc mov r0,#5
  assert.equal(ROP2_CREDITS_ART.entry, 0);
  assert.equal(ROP2_CREDITS_ART.nativeBytes, 487); // 493 B record, entry at byteOffset 6
  const rec = manifest.records.find((r) => r.name === 't/T_S');
  assert.equal(rec.size, 493);
  assert.equal(contentJson.textBanks['t/T_S'].count, 1); // EXACTLY one entry — no RoP1 'THE END' phase, no phase-2 fade
  assert.ok(roll.startsWith('|STAFF&;;') && roll.includes('진승호') && roll.includes('Agatha Christie') && roll.includes('S.S.Van Dine'));
  assert.equal(roll.length, 415); // CP949 487 bytes decode to 415 chars
});

test('timing table pinned to EventMgr_loadStaff 0x3baa4-0x3bb6c', () => {
  assert.equal(ROP2_CREDITS_TIMING.scrollY0, 400); // em+0x4b8 = _lcdG[0x4e] (0x3bb04)
  assert.equal(ROP2_CREDITS_TIMING.normalStep, 3); // 0x3bafc / 0x3bb00
  assert.equal(ROP2_CREDITS_TIMING.fastStep, 15); // 0x3bae8 mov #0xf
  assert.equal(ROP2_CREDITS_TIMING.fastProgressBonus, 5); // += 15/3 (0x3b90c cmp path)
  assert.equal(ROP2_CREDITS_TIMING.heightHan, 11); // onStartApp 0x2e6c8 mov ip,#0xb
  assert.equal(ROP2_CREDITS_TIMING.bandHeight, 26); // 400/15 via magic 0x88888889 asr#3 (0x3b88c)
  assert.deepEqual({ ...ROP2_CREDITS_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
  assert.equal(ROP2_CREDITS_TIMING.textX, 120); // 0x3b96c
  assert.equal(ROP2_CREDITS_TIMING.textWidth, 240); // 0x3b974 _lcdG[0x4c]
  assert.equal(ROP2_CREDITS_TIMING.textColor, '#ffffff'); // HF_SetColor 0x00FFFFFF (0x3b930)
});

test('band tables + threshold formula (0x3b9ac-0x3b9f4, 0x3bb44 mla)', () => {
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandTopYs), [0, 26, 52, 78]);
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandTopAlphas), [100, 90, 80, 70]); // #0x64, -10/row, floor #0x3c
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandBottomYs), [296, 322, 348, 374]); // 400-4*26+i*26
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandBottomAlphas), [50, 60, 70, 80]); // 150 - topAlpha
  assert.equal(rop2CreditsThreshold(40), Math.floor((16 * 40 + 395) / 3)); // 345
  assert.equal(rop2CreditsThreshold(40), 345);
  assert.equal(rop2CreditsThreshold(L), Math.floor((16 * L + 395) / 3));
  assert.throws(() => rop2CreditsThreshold(0), /bad line count/);
});

test('draw plan: first frame scrolls BEFORE painting (y=397), ops fill → centred white roll → 8 bands top/bottom interleaved', () => withStrictOriginalRoP2(() => {
  const st = createRoP2CreditsState({ text: roll });
  assert.equal(st.scrollY, 400);
  assert.equal(st.lineCount, L); // 103 with the port's own HF-parity wrap
  assert.equal(st.threshold, rop2CreditsThreshold(L));
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(st).state);
  assert.equal(plan.scrollY, 397);
  assert.equal(plan.progress, 1);
  const kinds = plan.draws.map((d) => d.kind);
  assert.deepEqual(kinds, ['fill', 'roll-text', 'band', 'band', 'band', 'band', 'band', 'band', 'band', 'band']);
  const text = plan.draws[1];
  assert.deepEqual([text.x, text.y, text.width, text.align, text.color], [120, 397, 240, 'center', '#ffffff']);
  assert.equal(text.text, roll); // the exact host-supplied string, untouched
  const bands = plan.draws.slice(2);
  assert.deepEqual(bands.map((b) => [b.y, b.alphaPct]), [
    [0, 100], [296, 50], [26, 90], [322, 60], [52, 80], [348, 70], [78, 70], [374, 80],
  ]); // top-then-bottom per i, exactly the native loop order — PERCENT slots (DM_FillRectAlphaRGB @0x33d14 @0x3b9d8)
}));

test('key impulse: one 15px jump + progress 5, step resets to 3 the NEXT frame (0x395e8 / 0x3b90c)', () => {
  const st = createRoP2CreditsState({ text: roll, lineCount: 40 });
  const f1 = stepRoP2Credits(st).state; // y 397
  const keyed = rop2CreditsKeyPress(f1).state;
  assert.equal(keyed.step, 15);
  const f2 = stepRoP2Credits(keyed).state;
  assert.equal(f2.scrollY, 397 - 15); // 382
  assert.equal(f2.progress, 1 + 5);
  assert.equal(f2.step, 3); // impulse consumed, never permanent
  const f3 = stepRoP2Credits(f2).state;
  assert.equal(f3.scrollY, 382 - 3);
  assert.equal(f3.progress, 7);
});

test('completion: free at progress >= threshold (s16 compare 0x3ba4c), done never re-steps', () => {
  const args = { text: 'a;b;c;d', lineCount: 40 }; // threshold 345
  const r = rop2CreditsStateAt(args, 344);
  assert.equal(r.progress, 345);
  assert.equal(r.done, true);
  assert.equal(r.active, 0); // em+0x4b4 = 0 → tickMovie case26 (0x3df14) unblocks the script
  const again = stepRoP2Credits(r);
  assert.equal(again.state.progress, 345); // dead roll never keeps stepping
  assert.deepEqual(again.events, []);
  assert.equal(rop2CreditsKeyPress(r).accepted, false);
});

test('rop2CreditsPlanAt is time-parameterised at the host gameTickMs and matches the stepped machine', () => {
  const args = { text: roll };
  const p0 = rop2CreditsPlanAt(args, 0, { gameTickMs: 50 });
  assert.equal(p0.scrollY, 397);
  const p10 = rop2CreditsPlanAt(args, 10 * 50 + 17, { gameTickMs: 50 }); // floors to frame 10
  assert.equal(p10.scrollY, 400 - 3 * 11);
  const pKey = rop2CreditsPlanAt(args, 2 * 50, { gameTickMs: 50, keyElapsedMs: [1 * 50] });
  assert.equal(pKey.scrollY, 400 - 3 - 15 - 3); // frames: 3, 15(impulse), 3
  assert.equal(pKey.progress, 1 + 5 + 1);
  const bottomBandAlphas = (plan) => plan.draws.filter((d) => d.kind === 'band' && d.y >= ROP2_CREDITS_TIMING.bandBottomYs[0]).map((d) => d.alphaPct);
  const bandGeometry = (plan) => plan.draws.filter((d) => d.kind === 'band').map((d) => [d.x, d.y, d.w, d.h, d.color]);
  const pStrict = rop2CreditsPlanAt(args, 10 * 50 + 17, { gameTickMs: 50, policy: createRoP2PatchPolicy({ mode: 'strict-original' }) });
  const pPatched = rop2CreditsPlanAt(args, 10 * 50 + 17, { gameTickMs: 50, policy: createRoP2PatchPolicy({ mode: 'patched' }) });
  assert.deepEqual(bottomBandAlphas(pStrict), [50, 60, 70, 80]); // strict-original: 150 - topAlpha
  assert.deepEqual(bottomBandAlphas(pPatched), [70, 80, 90, 100]); // ROP2-B22 mirrored bottom bands
  assert.equal(pStrict.frame, pPatched.frame);
  assert.equal(pPatched.frame, p10.frame);
  assert.equal(pPatched.scrollY, p10.scrollY);
  assert.deepEqual(bandGeometry(pPatched), bandGeometry(pStrict));
});

test('music cue is DATA only: bgm 13 armed by script op66, released by op24; the module plays nothing (0x3ef8c has no SM_*)', () => {
  assert.equal(ROP2_CREDITS_MUSIC.cue.bgmId, 13); // scene124 chunk1 offset 0 op66(13)
  assert.equal(ROP2_CREDITS_MUSIC.cue.asset, 'snd/S_BG_13.ogg');
  assert.match(ROP2_CREDITS_MUSIC.releaseCue.via, /scene125 chunk0 offset 298/); // op24 after op70(25)
  assert.match(ROP2_CREDITS_MUSIC.policy, /never start/);
});

test('validator fails closed: missing font, malformed band, foreign plan — never silently draws nothing', () => {
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(createRoP2CreditsState({ text: roll })).state);
  assert.equal(validateRoP2CreditsAssets(plan, fakeAssets()), true);
  assert.throws(() => validateRoP2CreditsAssets(plan, fakeAssets({ font: {} })), /never substitute a system font/);
  assert.throws(() => validateRoP2CreditsAssets({ ...plan, draws: plan.draws.slice(0, 2) }, fakeAssets()), /8 bands, got 0/);
  assert.throws(() => validateRoP2CreditsAssets({ ...plan, draws: [...plan.draws, { kind: 'wat' }] }, fakeAssets()), /unknown op wat/);
  assert.throws(() => validateRoP2CreditsAssets({ kind: 'x' }, fakeAssets()), /not a rop2 credits plan/);
  const broken = { ...plan, lineCount: 999 };
  // audit title-lcd-device-baked: the message now shows the live-lcdH form of the
  // same floor((16L + H - 5)/3) (@0x3bb04 strh of _lcdG[0x4e]); at the reference H=400
  // this is numerically floor((16*999+395)/3). A move back to a bare baked 395
  // re-asserts one device's word as if it were code.
  assert.throws(() => validateRoP2CreditsAssets(broken, fakeAssets()), /threshold .* != floor\(\(16\*999\+400-5\)\/3\)/);
  assert.throws(() => createRoP2CreditsState({ text: null }), /host must supply the exact t\/T_S/);
});

test('painter replays the plan against a 2D context: black fill, per-line centred glyphs via the host font trio, 8 band rects', () => withStrictOriginalRoP2(() => {
  const calls = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
  };
  const glyphs = [];
  const font = {
    font: {
      drawGlyph: (c2, ch, x, y) => { glyphs.push([ch, x, y]); },
    },
    layout: layoutRoP2Text,
    drawPage: (c2, f, page, x, y) => {
      let n = 0;
      for (const line of page.lines) for (const it of line.items) { f.drawGlyph(c2, it.char, x + it.drawX, y, it.color); n += 1; }
      return n;
    },
  };
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(createRoP2CreditsState({ text: 'ab;cd' })).state);
  const audit = paintRoP2CreditsPlan(ctx, plan, fakeAssets({ font }));
  assert.equal(audit.lines, plan.lineCount);
  assert.equal(audit.bands, 8);
  assert.equal(calls[0][0], 'fillRect'); // black clear first
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[2] === 374 && c[6] === 80 / 100), 'last bottom band (374) at 80 PERCENT = globalAlpha 0.8 — old /255 painted 0.314');
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[2] === 0 && c[4] === 26 && c[6] === 1), 'first top band (240x26 at y=0) fully opaque (alphaPct 100 — old /255: 0.392)');
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[2] === 296 && c[6] === 0.5), 'first bottom band 50 PERCENT = 0.5 (old /255: 0.196)');
  assert.ok(glyphs.length > 0 && glyphs.some((g) => g[0] === 'a'));
}));

test('ALPHA DOMAIN guard: band alphas are PERCENTs reaching DM_FillRectAlphaRGB @0x33d14 (0x3b9d8 bl) — validator + guard reject the byte domain (no clamp: 0xff wraps to 138)', () => {
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(createRoP2CreditsState({ text: roll })).state);
  for (const d of plan.draws.filter((x) => x.kind === 'band')) {
    assert.ok(Number.isInteger(d.alphaPct) && d.alphaPct >= 0 && d.alphaPct <= 100, `${d.alphaPct} must be an integer percent`);
  }
  assert.equal(alphaFraction(plan.draws[2]), 1); // top band 0: 100 PERCENT → fully opaque (old /255: 0.392)
  assert.equal(alphaFraction({ alphaPct: 70 }), 0.7);
  assert.throws(() => alphaFraction({ alphaPct: 0xff }), /not an integer PERCENT 0\.\.100/);
  const scrambled = { ...plan, draws: plan.draws.map((d) => (d.kind === 'band' ? { ...d, alphaPct: 0xff } : d)) };
  assert.throws(() => validateRoP2CreditsAssets(scrambled, fakeAssets()), /not an integer PERCENT 0\.\.100/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-dialogue-art-gate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-dialogue-art-gate", async () => {
/** S21-13 — an on-demand close-up load owns the frame and input.
 *
 * NATIVE EventMgr_setTextScript opcode 38 arm: jump table 0x3e438 ->
 * 0x3e4ec calls EventMgr_loadImage @0x3e4f8 (GM_LoadImage is synchronous,
 * 0x3e3a8) before installing the textbox at 0x3e51c. Java_co_kr_eamobile_
 * CletEntry_nativeLoop @0x7cdec takes the shared mutex at 0x7ce04, runs
 * timerLoop + updateScreen, and unlocks at 0x7ce24; nativeKeyHandleEvent
 * @0x7cea8 takes the same mutex, so no key or later update can pass a
 * running resource load.
 *
 * The test boots the shipped scene-0 vending-machine event 13 (function 16
 * opcode 38 [1,102,45]) with the ic/IMG_CU_01 PNG held unresolved, and runs
 * the boot-owned gate (noteDialogueArt / dialogueInputBlocked) plus the
 * extracted document keydown handler.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function bootToCloseUp() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const cuRecord = manifestJson.records.find((r) => r.name === 'ic/IMG_CU_01');
  const cuSrcs = new Set((cuRecord?.imageIds ?? []).map((id) => manifestJson.images.find((i) => i.id === id)?.src));
  const held = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src, format) {
      if (cuSrcs.has(src)) {
        const p = new Promise((resolve) => { held.push({ src, resolve }); });
        renderer.cache.set(src, p);
        return p;
      }
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(0);
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await boot.renderRoom({ gameFrame: true });
  s.dispatchEvent(1, 13);
  for (let n = 0; n < 200; n += 1) {
    if (s.wait === 'dialogue' && Number.isInteger(s.dialogue?.closeupId)) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.ok(Number.isInteger(s.dialogue?.closeupId), 'event 13 reaches its opcode 38 close-up line');
  return { boot, s, held, renderer };
}

function makeGate(boot) {
  return { fn: { rop2NoteDialogueArt: boot.noteDialogueArt, rop2DialogueInputBlocked: boot.dialogueInputBlocked } };
}

/** A real modular host context over the boot session, with the boot-owned gate. */
function makeGateHost(boot, session) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const c = {
    GAME_PACK: { id: 2 }, INSPECT: false, canvas, doc: null, win: null, ports: null,
    eventLogicalPoint: () => null, fetchJson: async () => null,
    gate: { isCurrent: () => true }, token: 's21', isPrimaryPointerButton: () => true,
    locationHref: () => 'http://localhost/?game=2', locationSearch: () => '',
    mkButton: () => null, notify: () => {}, patchPolicy: null,
    renderer: { ctx: {}, presentation: null }, reportError: () => {}, restoreActivePolicy: () => {},
    rop2: {
      session,
      noteDialogueArt: (snap) => boot.noteDialogueArt(snap),
      dialogueInputBlocked: () => boot.dialogueInputBlocked(),
      isScenePaintPending: () => false,
      completeDialogueReveal: () => 'none',
      turnDialoguePage: () => 'close',
      dialogueRevealState: () => ({ armed: false, page: 0, pageCount: 1, lastKey: null }),
      primeFrameArt: () => {},
      syncSceneFromVm: () => {},
    },
    rop2Hud: { eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 }, right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    } },
    rop2Status: () => {}, sessionAbort: new AbortController(), setMarginTapHandler: () => {},
    startBtn: null, newcycleBtn: null, state: createRop2HostState({ patchPolicy: null }),
  };
  c.sessionSignal = c.sessionAbort.signal;
  c.state.session.gameStarted = true;
  installRop2HostStack(c);
  return c;
}

/** A boot whose ic/IMG_CU_01 load stays pending, so noteDialogueArt arms the
 *  real gate and the renderer request is visible. */
async function createGateBoot() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const cuRecord = manifestJson.records.find((r) => r.name === 'ic/IMG_CU_01');
  const cuSrcs = new Set((cuRecord?.imageIds ?? []).map((id) => manifestJson.images.find((i) => i.id === id)?.src));
  const held = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src, format) {
      if (cuSrcs.has(src)) {
        const p = new Promise((resolve) => { held.push({ src, resolve }); });
        renderer.cache.set(src, p);
        return p;
      }
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, held };
}

function dialogueSession() {
  const s = {
    wait: 'dialogue',
    dialogue: { textId: 44, face: null },
    mapId: 0,
    effects: [],
    funcQueue: [],
    tick() {},
    snapshot() { return { wait: s.wait, dialogue: s.dialogue, queue: [], skipping: false, error: null }; },
    requestDialogueAdvance() { s.dialogue = { textId: 45, closeupId: 1, face: null }; return true; },
  };
  return s;
}

test('S21-13 the close-up art gate holds the event owner until the image resolves', async () => {
  const { boot, s, held } = await bootToCloseUp();
  const { fn } = makeGate(boot);
  const snap = { wait: s.wait, dialogue: s.dialogue };
  fn.rop2NoteDialogueArt(snap);
  assert.equal(fn.rop2DialogueInputBlocked(), true, 'the load owns the frame and input');
  assert.equal(held.length, 1, 'the production loader started the ic/IMG_CU_01 request');
  const frameBefore = s.gameFrameCount;
  for (let i = 0; i < 10; i += 1) {
    // The production pump runs NO slice while the gate is closed.
    if (!fn.rop2DialogueInputBlocked()) s.tick(50);
  }
  assert.equal(s.gameFrameCount, frameBefore, 'no VM frame passes the load');
  assert.equal(s.dialogue, snap.dialogue, 'the textbox state cannot change under the load');
  held[0].resolve({ __id: held[0].src, width: 113, height: 113, px: new Uint8ClampedArray(113 * 113 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(fn.rop2DialogueInputBlocked(), false, 'the gate opens once the image is resident');
});

test('S21-13/S05-09 # is deferred, not dropped, while the close-up art load is in flight', () => {
  const session = dialogueSession();
  const boot = { noteDialogueArt: () => {}, dialogueInputBlocked: () => true };
  const c = makeGateHost(boot, session);
  let prevented = 0;
  handleRop2Keydown(c, {
    key: '#', target: null,
    preventDefault: () => { prevented += 1; }, stopPropagation: () => {},
  });
  assert.equal(prevented, 1, 'the deferred key is consumed by the host');
  assert.equal(c.state.input.deferredInputs.length, 1, 'the press waits in the GL-style input queue');
  assert.equal(c.state.input.deferredInputs[0].kind, 'key');
  assert.equal(c.state.input.deferredInputs[0].event.key, '#');
  assert.equal(c.canvas.dataset.rop2SoftkeyTap, 'key:#:defer-dialogue-loading');
  // The movie-skip arm did not run under the load.
  assert.doesNotMatch(c.canvas.dataset.rop2SoftkeyTap ?? '', /skip-pending/);
});

test('S21-13 production advance (rop2AdvanceDialogueTap) arms the gate for the installed close-up', async () => {
  const { boot, held } = await createGateBoot();
  const session = dialogueSession();
  const c = makeGateHost(boot, session);
  assert.equal(rop2AdvanceDialogueTap(c), 'close');
  assert.deepEqual(session.dialogue, { textId: 45, closeupId: 1, face: null });
  assert.equal(boot.dialogueInputBlocked(), true, 'the advance arms the synchronous-load gate');
  assert.equal(held.length, 1, 'the close-up request is in flight before input returns');
});

test('S21-13 production world dispatch (rop2DrainWorldDispatch) arms the gate too', async () => {
  const { boot, held } = await createGateBoot();
  const session = dialogueSession();
  // The dispatched script has already installed its close-up dialogue.
  session.dialogue = { textId: 45, closeupId: 1, face: null };
  const c = makeGateHost(boot, session);
  c.rop2RepaintAfterTap = async () => session.snapshot();
  c.rop2VmFn = (name) => {
    const fn = session[name];
    if (typeof fn !== 'function') throw new Error(`world dispatch MISSING: ${name}`);
    return fn;
  };
  await c.rop2DrainWorldDispatch({
    verbLabel: 'world:press:hotspot', kind: 'hotspot', trigger: 1, eventId: 13,
    mapBefore: 0, effectsBefore: 0, dispatched: true, okSeq: 1,
  });
  assert.equal(boot.dialogueInputBlocked(), true, 'the world-dispatch tail arms the gate');
  assert.equal(held.length, 1, 'the close-up request is in flight before the host consumes input');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-dialogue-closeup.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-dialogue-closeup", async () => {
/** Pack-2 op38 close-up illustration — load, dim, draw, clear, like the original.
 *
 * Native evidence (.analysis/rop2/native/assets/guest/libroomofprey2.arm32):
 *   LOAD: the op38 arm of EventMgr_setTextScript @0x3e4ec reads the image id
 *     as u8(op[0]) (`ldrb r0,[r4,#0xe] @0x3e4f4`), passes slot 1
 *     (`mov r1,#1 @0x3e4f0`) to EventMgr_loadImage @0x3e358, which sprintf's
 *     "ic/IMG_CU_%02d" ("%s%02d" @0x85e20 + "ic/IMG_CU_" @0x86040) and loads it
 *     into em+0x374 via GM_LoadImage (after freeImage(1)); then reads text id
 *     op[2] (`ldrb r0,[r4,#0x10] @0x3e510`) with box mode 0 (`mov r1,#0
 *     @0x3e514`) for EventMgr_setTextBox.
 *   DRAW ORDER: EventMgr_Render's talk path @0x3fde0 runs drawScreenEffect,
 *     then `ldrsb [evframe,#8]; cmp #0x26 @0x3fdec; beq @0x3fdf0` routes opcode
 *     38 through EventMgr_drawCloseUp @0x3c0b8 BEFORE EventMgr_drawText
 *     @0x3cb88; every other opcode draws text only.
 *   DIM + GEOMETRY: drawCloseUp no-ops when [em,#0x37c] == 0 (no image, no
 *     wash either: `ldr r2,[r4,#0x37c] @0x3c0d0; cmp #0; beq @0x3c0d8`), else
 *     DM_FillRectAlphaRGB(fb, 0, 0, lcdW, lcdH, 0x50, 0) — the fullscreen 80%
 *     black wash — and a GM_DrawEffect of the image at x = (lcdW-imgW)>>1
 *     (ASR @0x3c17c) and y = CY-((imgH+74)>>1) (LSR @0x3c124, +0x4a @0x3c10c),
 *     mirror 0x10 / rot 0 / 100/100 / blend 0 / alpha 0xff / q 5 / anchor 9
 *     (a plain opaque top-left blit).
 *   LIFETIME: EventMgr_initTextBox @0x3a3b8 frees slot 1 (@0x3a3c0) and slot 0
 *     (@0x3a3cc), so the close-up lives exactly while the op38 box is up: it
 *     dies on every OK/dwell close, every skip-discarded string and every
 *     event end (all three run initTextBox).
 * Reachability: 278 shipped op38 sites; scene 0 chunk 16 op38[1,102,45] and
 * scene 5 (door-lock room) chunk 2 bytes 33/37 `26 08 04 14` / `26 09 04 15`
 * (image 8/9, name 4, texts 20/21) are pinned below from the real corpus.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'sprites.json'))
  && fs.existsSync(path.join(ASSETS2, 'manifest.json'));
const MAPS_PATH = [path.join(ASSETS2, 'maps.json'), path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json')]
  .find((p) => fs.existsSync(p));

// .text/.rodata are identity-mapped in this ELF (sh_addr == sh_offset).
const word = (addr) => BIN.readUInt32LE(addr);
const cstr = (addr, len) => BIN.subarray(addr, addr + len).toString('latin1').split('\0')[0];

function unitSession() {
  return new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}
function run(session, opcode, operands) {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
}

test('op38 close-up guest words: load arm, Render branch, dim + blit, lifetime frees', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3e4f0, 0xe3a01001, 'mov r1,#1 — the close-up slot'],
    [0x3e4f4, 0xe5d4000e, 'ldrb r0,[r4,#0xe] — u8(op[0]) is the image id'],
    [0x3e4f8, 0xebffff96, 'bl EventMgr_loadImage @0x3e358'],
    [0x3e510, 0xe5d40010, 'ldrb r0,[r4,#0x10] — op[2] is the text id'],
    [0x3e514, 0xe3a01000, 'mov r1,#0 — box mode 0'],
    [0x3fdec, 0xe3530026, 'cmp r3,#0x26 — Render routes opcode 38'],
    [0x3fdf0, 0x0a000001, 'beq — to the close-up arm'],
    [0x3fdfc, 0xebfff0ad, 'bl EventMgr_drawCloseUp @0x3c0b8'],
    [0x3fe00, 0xebfff360, 'bl EventMgr_drawText @0x3cb88 — AFTER the close-up'],
    [0x3c0d0, 0xe594237c, 'ldr r2,[r4,#0x37c] — the loaded-image guard'],
    [0x3c0d8, 0x0a00002f, 'beq — no image, no wash, return'],
    [0x3c11c, 0xe3a0c050, 'mov ip,#0x50 — the wash is PERCENT 80'],
    [0x3c130, 0xebffdef7, 'bl DM_FillRectAlphaRGB @0x33d14'],
    [0x3c0f8, 0xe19480b2, 'ldrh r8,[r4,#0x376] — imgW'],
    [0x3c0f0, 0xe194e0b3, 'ldrh lr,[r4,#0x378] — imgH'],
    [0x3c0fc, 0xe1d534fc, 'ldrsh r3,[r5,#0x4c] — lcdW'],
    [0x3c100, 0xe1d574fa, 'ldrsh r7,[r5,#0x4a] — lcd CY'],
    [0x3c10c, 0xe28ee04a, 'add lr,lr,#0x4a — imgH + 74'],
    [0x3c124, 0xe04770ae, 'sub r7,r7,lr,lsr #1 — y = CY-((imgH+74)>>1)'],
    [0x3c17c, 0xe1a080c8, 'mov r8,r8,asr #1 — x = (lcdW-imgW)>>1'],
    [0x3c134, 0xe3a02010, 'mirror 0x10 — plain orientation'],
    [0x3c14c, 0xe3a03064, 'scale 100'],
    [0x3c13c, 0xe3a020ff, 'alpha BYTE 0xff — opaque'],
    [0x3c144, 0xe3a02005, 'q 5'],
    [0x3c150, 0xe3a02009, 'mov r2,#9 — anchor 9, top-left'],
    [0x3c15c, 0xe58d601c, 'str r6,[sp,#0x1c] — blend 0'],
    [0x3c164, 0xe58d6010, 'str r6,[sp,#0x10] — rot 0'],
    [0x3c198, 0xeb003f52, 'bl GM_DrawEffect @0x4bee8'],
    [0x3a3c0, 0xebffffca, 'bl EventMgr_freeImage(1) — initTextBox frees the close-up'],
    [0x3a3cc, 0xebffffc7, 'bl EventMgr_freeImage(0)'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  assert.equal(cstr(0x86040, 10), 'ic/IMG_CU_', 'the close-up record prefix');
  assert.equal(cstr(0x85e20, 7), '%s%02d', 'the loadImage format');
});

test('op38 publishes its image byte as closeupId; other text ops publish none; skip publishes nothing', () => {
  const s = unitSession();
  run(s, 38, [8, 4, 20]);
  assert.equal(s.wait, 'dialogue');
  assert.deepEqual(
    { opcode: s.dialogue.opcode, mode: s.dialogue.mode, nameId: s.dialogue.nameId, textId: s.dialogue.textId, closeupId: s.dialogue.closeupId, face: s.dialogue.face },
    { opcode: 38, mode: 0, nameId: 4, textId: 20, closeupId: 8, face: null },
    'op38[8,4,20]: image 8, name 4, text 20, mode 0 (@0x3e4ec)',
  );
  assert.equal(s.snapshot().dialogue.closeupId, 8, 'the snapshot carries it to the host paint path');
  s.advanceDialogue();
  assert.equal(s.dialogue, null, 'OK close drops the box (initTextBox freed the slot)');
  run(s, 43, [4, 21]);
  assert.equal(s.dialogue.closeupId, null, 'op43 has no image byte (@0x3e5cc reads name/text only)');
  s.advanceDialogue();
  run(s, 39, [102, 1, 43]);
  assert.equal(s.dialogue.closeupId, null, 'op39 has no image byte (face word, @0x3e520)');
  assert.equal(s.dialogue.face.faceId, 2);
  s.advanceDialogue();
  s.setSkipEvent(true);
  assert.equal(run(s, 38, [9, 4, 21]), 1, 'under skip setTextScript returns before every setTextBox (@0x3e418)');
  assert.equal(s.dialogue, null, 'no box, no close-up while skipping');
  s.setSkipEvent(false);
});

test('real corpus sites: scene 0 chunk 16 op38[1,102,45]; door-lock room chunk 2 images 8/9', (t) => {
  if (!MAPS_PATH) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(MAPS_PATH, 'utf8')));
  const scene0 = scenario.byScene.get(0);
  const chunk16 = scene0.functions.chunks.find((c) => c.id === 16);
  const ins16 = decodeRoP2Function(chunk16.hex, { mapId: 0, chunkId: 16 });
  const op38 = ins16.find((i) => i.opcode === 38);
  assert.deepEqual(Array.from(op38.operands), [1, 102, 45], 'scene 0 chunk 16 parks op38[1,102,45]');
  const scene5 = scenario.byScene.get(5);
  const chunk2 = scene5.functions.chunks.find((c) => c.id === 2);
  assert.equal(chunk2.hex.slice(33 * 2, 37 * 2), '26080414', 'door-lock room chunk 2 @33: op38 image 8, name 4, text 20');
  assert.equal(chunk2.hex.slice(37 * 2, 41 * 2), '26090415', 'door-lock room chunk 2 @37: op38 image 9, name 4, text 21');
  const texts = new Map(scene5.strings.entries.map((e) => [e.id, e.text]));
  assert.equal(texts.get(20), '196이 아니었어요.');
  assert.equal(texts.get(21), '..이 숫자를 남긴 사람은 {961을 등 뒤로& 쓴 겁니다!');
});

test('close-up naming and geometry: ic/IMG_CU_%02d at ((W-w)>>1, CY-((h+74)>>1))', () => {
  assert.equal(rop2CloseUpRecordName(8), 'ic/IMG_CU_08');
  assert.equal(rop2CloseUpRecordName(1), 'ic/IMG_CU_01');
  // 113x113 art @240x400: x = (240-113)>>1 = 63, y = 200-((113+74)>>1) = 107.
  assert.deepEqual(rop2CloseUpOrigin(240, 400, 113, 113), { x: 63, y: 107 });
  // Live LCD words, not baked 240x400: @320x480 x = (320-113)>>1 = 103, y = 240-93 = 147.
  assert.deepEqual(rop2CloseUpOrigin(320, 480, 113, 113), { x: 103, y: 147 });
});

/* ------------------------------------------------------ boot integration */

function makeBootRenderer() {
  const base = new URL('../public/assets2/', __TESTS_URL);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, roundRect() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(image, x, y) { ops.push(['drawImage', image?.__id ?? '', x, y]); },
    fillText() {},
    // a white LCD read-back, so the 565 alpha lerps (prim565) are measurable
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }; },
    putImageData(d, x, y) { ops.push(['putImageData', x, y, d.width, d.height, [d.data[0], d.data[1], d.data[2]], d]); },
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson, ops };
}

function cuImageSrc(idx) {
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
  const rec = manifest.records.find((r) => r.name === `ic/IMG_CU_${String(idx).padStart(2, '0')}`);
  const image = manifest.images.find((im) => im.id === rec.imageIds[0]);
  return image.src;
}

test('an op38 box paints the 80% wash + ic/IMG_CU art BEFORE the dialogue sheet', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  // the door-lock room's first close-up line: op38, image 8, mode 0.
  s.dialogue = { ...s.dialogue, opcode: 38, mode: 0, nameId: 4, nameLeft: true, face: null, scroll: null, closeupId: 8 };
  s.textDsc = 0;
  await boot.ensureDialogueArt(s.dialogue);
  await boot.renderRoom();
  ops.length = 0;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.deepEqual(painted.closeup, { id: 8, x: 63, y: 107, w: 113, h: 113, pending: false });
  // DM_FillRectAlphaRGB(0, 0, 240, 400, 80%, 0x000000) over the white
  // read-back: a = 80*255/100 = 204, inv = 51.
  const a = Math.trunc((80 * 255) / 100); const inv = 255 - a;
  const r5 = (inv * 0xf8) >> 11; const g6 = (inv * 0xfc) >> 10;
  const ink = [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (r5 << 3) | (r5 >> 2)];
  const wash = ops.find((o) => o[0] === 'putImageData' && o[1] === 0 && o[2] === 0 && o[3] === 240 && o[4] === 400);
  assert.ok(wash, 'the fullscreen 80% black wash is painted (drawCloseUp @0x3c130)');
  assert.deepEqual(wash[5], ink, 'at 80% alpha over the read-back');
  const art = ops.find((o) => o[0] === 'drawImage' && o[1] === cuImageSrc(8) && o[2] === 63 && o[3] === 107);
  assert.ok(art, 'ic/IMG_CU_08 is blitted at the native origin (63,107)');
  assert.ok(ops.indexOf(wash) < ops.indexOf(art), 'wash first, then the art (drawCloseUp order)');
  const sheet = ops.find((o) => o[0] === 'putImageData' && o[1] === 0 && o[2] === 326 && o[3] === 240 && o[4] === 400 - 326);
  assert.ok(sheet, 'the DSC sheet body still paints (drawText @0x3fe00 runs after)');
  const sa = Math.trunc((60 * 255) / 100); const sinv = 255 - sa;
  const sr5 = (sinv * 0xf8 + sa * 8) >> 11; const sg6 = (sinv * 0xfc + sa * 8) >> 10;
  const sheetBodyIdx = (3 * 240 + 1) * 4;
  assert.deepEqual(
    [sheet[6].data[sheetBodyIdx], sheet[6].data[sheetBodyIdx + 1], sheet[6].data[sheetBodyIdx + 2]],
    [(sr5 << 3) | (sr5 >> 2), (sg6 << 2) | (sg6 >> 4), (sr5 << 3) | (sr5 >> 2)],
    'DSC 0x080808 body at row y=329 carries 60% 565 alpha over white',
  );
  assert.ok(ops.indexOf(art) < ops.indexOf(sheet), 'close-up BEFORE the dialogue box (Render @0x3fdfc → @0x3fe00)');
});

test('without loaded art the box paints no wash (the [em,#0x37c] guard)', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  s.dialogue = { ...s.dialogue, opcode: 38, mode: 0, nameId: null, nameLeft: false, face: null, scroll: null, closeupId: 9 };
  await boot.renderRoom();
  ops.length = 0;
  // NOTE: no ensureDialogueArt — the art is still in flight.
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(painted.closeup.pending, true, 'art pending');
  assert.equal(painted.closeup.id, 9);
  assert.equal(ops.some((o) => o[0] === 'putImageData' && o[3] === 240 && o[4] === 400), false, 'no fullscreen wash without the image (@0x3c0d8 beq)');
  assert.equal(ops.some((o) => o[0] === 'drawImage' && o[1] === cuImageSrc(9)), false, 'no art blit without the image');
});

test('non-38 boxes and observation paints carry no close-up', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  s.dialogue = { ...s.dialogue, opcode: 43, mode: 0, nameId: null, nameLeft: false, face: null, scroll: null };
  await boot.ensureDialogueArt(s.dialogue);
  await boot.renderRoom();
  ops.length = 0;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(painted.closeup, null, 'op43 paints no close-up (Render beq falls to drawText-only)');
  assert.equal(ops.some((o) => o[0] === 'putImageData' && o[3] === 240 && o[4] === 400), false, 'no fullscreen wash for op43');
  const obs = boot.paintDialogue('관찰 페인트');
  assert.equal(obs.closeup, null, 'observation paints (no live box) carry no close-up');
});

test('the close-up dies with the box: a following non-38 box paints none', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  s.dialogue = { ...s.dialogue, opcode: 38, mode: 0, nameId: null, nameLeft: false, face: null, scroll: null, closeupId: 8 };
  await boot.ensureDialogueArt(s.dialogue);
  await boot.renderRoom();
  ops.length = 0;
  assert.equal(boot.paintDialogue(s.dialogue.rawText).closeup.pending, false, 'the op38 box shows its art');
  // OK close (initTextBox frees slot 1) → the next box is an op43 narration.
  s.dialogue = { ...s.dialogue, opcode: 43, mode: 0, closeupId: null };
  ops.length = 0;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(painted.closeup, null, 'the new box paints no close-up');
  assert.equal(ops.some((o) => o[0] === 'drawImage' && o[1] === cuImageSrc(8)), false, 'the old art is gone with the old box');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-dialogue-confirm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-dialogue-confirm", async () => {
// [S01-01] Native EventMgr_keyPressedInTextBox @0x3d1f8:
// Manual dialogue OK ends only in EventMgr_initTextBox @0x3a3b8 (0x3d28c); it clears
// the textbox (+0x7e := -1 @0x3a3ec) and returns without executing script actions.
// EventMgr_isNtPopup @0x397bc tests popup type <= 3 (types 0..3: item, char, keyword, profile).
// EventMgr_closeEvtPopup @0x39780 writes popup fields -1 and returns (0x39794-0x397a0).
// Following script actions execute on the next scheduled event frame tick (EventMgr_Render
// -> tickEvent -> doInterpreteScript @0x3f120).

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

test('S01-01: native EventMgr_keyPressedInTextBox and closeEvtPopup execute no actions; isNtPopup accepts 0..3', () => {
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (fs.existsSync(binPath)) {
    const buf = fs.readFileSync(binPath);
    // 0x3d28c: b EventMgr_initTextBox @0x3a3b8
    assert.equal(buf.readUInt32LE(0x3d28c) >>> 24, 0xea, 'b initTextBox');
    // 0x397a0: bx lr (EventMgr_closeEvtPopup return)
    assert.equal(buf.readUInt32LE(0x397a0), 0xe12fff1e, 'bx lr in closeEvtPopup');
    // 0x397c0: cmp r0, #3 in EventMgr_isNtPopup (accepts unsigned 0..3)
    assert.equal(buf.readUInt32LE(0x397c0), 0xe3500003, 'cmp r0, #3 in EventMgr_isNtPopup');
  }
});

function createSession(instructions) {
  const maps = [
    {
      id: 0,
      imageId: 0,
      functions: {
        count: 1,
        chunks: [{ id: 0, instructions }],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
  ];
  const dims = new Map([[0, { w: 275, h: 206 }]]);
  return new Rop2GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0 });
}

test('S01-01: manual dialogue advance clears presentation only; next opcode executes on scheduled tick', () => {
  // Opening f25-like sequence: op45 text137, op73 keyword, op73 keyword
  const instructions = [
    { opcode: 45, operands: Uint8Array.from([137]), offset: 0 },
    { opcode: 73, operands: Uint8Array.from([0, 1]), offset: 10 },
    { opcode: 73, operands: Uint8Array.from([1, 1]), offset: 20 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();

  assert.equal(session.wait, 'dialogue');
  assert.notEqual(session.dialogue, null);
  assert.equal(session.funcQueue[0].pc, 1);

  // Manual acknowledgment via requestDialogueAdvance
  const requested = session.requestDialogueAdvance(() => true);
  assert.equal(requested, true);

  // Presentation is cleared immediately (dialogue is null)
  assert.equal(session.dialogue, null, 'dialogue presentation is cleared immediately');
  assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack is pending');

  // Script has NOT advanced to op73 yet during the input callback
  assert.equal(session.funcQueue[0].pc, 1, 'opcode 73 has not executed during input');

  // Scheduled frame tick consumes the ack and executes op73 (which yields)
  session.tick(50);
  assert.equal(session.funcQueue[0].pc, 2, 'opcode 73 executed on the scheduled frame tick');
  assert.equal(session.wait, 'yield', 'op73 yielded on the scheduled frame tick');

  // Next frame tick services yield and reaches the second op73
  session.tick(50);
  assert.equal(session.funcQueue[0].pc, 3, 'second opcode 73 executed on next frame tick');
});

test('S01-01: popup dismiss clears presentation only; next opcode executes on scheduled tick', () => {
  // op72 keyword popup (val 2), followed by op73 keyword set (val 1)
  const instructions = [
    { opcode: 72, operands: Uint8Array.from([5, 2]), offset: 0 },
    { opcode: 73, operands: Uint8Array.from([6, 1]), offset: 10 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();

  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(session.funcQueue[0].pc, 1);

  // Dismiss popup via requestPopupDismiss
  const requested = session.requestPopupDismiss(() => true);
  assert.equal(requested, true);

  // Presentation is cleared immediately (popup is null)
  assert.equal(session.popup, null, 'popup presentation cleared immediately');
  assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack pending');

  // Following op73 has NOT executed yet
  assert.equal(session.funcQueue[0].pc, 1, 'following op73 has not executed during input');

  // Scheduled frame tick consumes ack and executes following op73
  session.tick(50);
  assert.equal(session.funcQueue[0].pc, 2, 'op73 executed on scheduled frame tick');
});

test('S01-01: profile popup type 3 (op74 shipped opening) dismisses via native ack without throwing', () => {
  // Shipped opening Scene 0 Function 25: op74 creates profile popup type 3, followed by op69 (fade)
  const instructions = [
    { opcode: 74, operands: Uint8Array.from([0]), offset: 71 },
    { opcode: 69, operands: Uint8Array.from([1, 1]), offset: 73 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();

  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(session.popup.type, 3, 'op74 creates profile popup type 3');
  assert.equal(session.funcQueue[0].pc, 1);

  // Manual acknowledgment via requestPopupDismiss (used by rop2Seams.popupDismiss / acquisition adapter)
  const requested = session.requestPopupDismiss(() => true);
  assert.equal(requested, true, 'requestPopupDismiss accepts profile popup type 3 in pack 2');

  // Presentation is cleared immediately (popup is null)
  assert.equal(session.popup, null, 'popup presentation cleared immediately');
  assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack pending');

  // Following op69 has NOT executed yet during input
  assert.equal(session.funcQueue[0].pc, 1, 'following opcode has not executed during input');

  // Scheduled frame tick consumes ack and executes op69
  session.tick(50);
  assert.equal(session.funcQueue[0].pc, 2, 'op69 executed on scheduled frame tick');
});

test('S01-01: pack 2 accepts popup types 0..3 and rejects type 4+; pack 1 rejects type 3', () => {
  // Pack 2 supports types 0, 1, 2, 3
  for (const type of [0, 1, 2, 3]) {
    const session = createSession([{ opcode: 73, operands: Uint8Array.from([0, 1]), offset: 0 }]);
    session.loadMap(0);
    session.wait = 'popup';
    session.popup = { type, id: 1 };
    assert.equal(session.requestPopupDismiss(() => true), true, `pack 2 accepts popup type ${type}`);
  }

  // Pack 2 rejects type 4 (select popup)
  {
    const session = createSession([{ opcode: 73, operands: Uint8Array.from([0, 1]), offset: 0 }]);
    session.loadMap(0);
    session.wait = 'popup';
    session.popup = { type: 4, id: 1 };
    assert.throws(
      () => session.requestPopupDismiss(() => true),
      /unsupported popup type 4/,
      'pack 2 rejects popup type 4'
    );
  }

  // Pack 1 accepts 0..2 but rejects type 3
  {
    const maps = [{
      id: 0,
      imageId: 0,
      functions: { count: 1, chunks: [{ id: 0, instructions: [{ opcode: 73, operands: Uint8Array.from([0, 1]), offset: 0 }] }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    }];
    const session = new GameSession({ maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP1_PACK, clearCount: 0 });
    session.loadMap(0);
    session.wait = 'popup';
    session.popup = { type: 3, id: 1 };
    assert.throws(
      () => session.requestPopupDismiss(() => true),
      /unsupported popup type 3/,
      'pack 1 rejects popup type 3'
    );
  }
});

function setupShippedOpeningOp74() {
  const mapsPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'maps.json'))
    ? path.join(ROOT, 'public', 'assets2', 'maps.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json');
  const mapsJson = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(0);
  const sc0 = scenario.byScene.get(0);
  const f25Chunk = sc0.functions.chunks.find((c) => c.id === 25);
  const f25Ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(f25Chunk.hex, 'hex')));
  assert.equal(f25Ins[30].opcode, 74, 'op74 profile popup at index 30');
  assert.equal(f25Ins[30].offset, 71, 'op74 at offset 71');
  assert.equal(f25Ins[31].opcode, 69, 'op69 fade at offset 73');
  assert.equal(f25Ins[31].offset, 73, 'byte 73 is following opcode');
  assert.equal(f25Ins[32].opcode, 74, 'op74 profile popup at offset 76');
  assert.equal(f25Ins[32].offset, 76, 'byte 76 reached on continuation');

  session.wait = null;
  session.funcQueue = [{ id: 25, pc: 30, instructions: f25Ins }];
  session.pump();
  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(session.popup.type, 3, 'scene0/f25 op74 creates profile popup type 3');
  assert.equal(session.funcQueue[0].pc, 31, 'PC is 31 (next opcode is at byte 73)');

  const canvas = { dataset: {} };
  const rop2KeyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    advanceRoomTick: () => false,
  };
  const rop2Host = {
    title: { tick() {} },
    select: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
    acquisition: null,
  };
  const rop2Hud = {
    eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 },
      right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    },
  };
  const factory = buildHostHarness();
  const host = factory(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent
  );
  rop2Host.acquisition = createRoP2AcquisitionAdapter({
    session: host.rop2Session,
    content: () => ({}),
  });
  rop2Host.acquisition.mount();

  return { session, host, rop2Host, rop2KeyLatch, f25Ins, canvas };
}

test('S01-01: shipped opening scene0/f25 op74 profile popup type 3: production keydown OK/#, queued touch, zero input-time ticks and next-frame continuation', async () => {
  // 1. Production keydown 'Enter' (OK) through actual onKeydown and rop2GameSlice
  {
    const { session, host, f25Ins } = setupShippedOpeningOp74();
    host.onKeydown({ key: 'Enter', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.popup, null, 'popup type 3 cleared immediately');
    assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack pending');
    assert.equal(session.funcQueue[0].pc, 31, 'zero input-time ticks: PC remains at byte 73');
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 73);

    // Scheduled tick consumes ack and executes opcode at byte 73
    host.rop2GameSlice();
    assert.equal(session.funcQueue[0].pc, 32, 'scheduled tick executed op69');
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 76, 'byte 76 reached on scheduled continuation');
  }

  // 2. Production keydown '#' through actual onKeydown and rop2GameSlice
  {
    const { session, host, f25Ins } = setupShippedOpeningOp74();
    host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.popup, null, 'popup type 3 cleared immediately');
    assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack pending');
    assert.equal(session.funcQueue[0].pc, 31, 'zero input-time ticks: PC remains at byte 73');
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 73);

    host.rop2GameSlice();
    assert.equal(session.funcQueue[0].pc, 32);
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 76, 'byte 76 reached on scheduled continuation');
  }

  // 3. Queued touch through actual routeRoP2LogicalTap and rop2GameSlice
  {
    const { session, host, rop2KeyLatch, f25Ins } = setupShippedOpeningOp74();
    await host.routeRoP2LogicalTap(120, 200);
    assert.notEqual(session.popup, null, 'popup is RETAINED on touch press');
    assert.equal(session.wait, 'popup');
    assert.equal(session.funcQueue[0].pc, 31, 'zero input-time ticks: PC remains at byte 73');
    assert.deepEqual(rop2KeyLatch.touch, { x: 120, y: 200 }, 'touch point latched in production latch.touch');

    // Next frame: rop2GameSlice consumes touch at frame head, dismisses popup, and runs one tick
    host.rop2GameSlice();
    await Promise.resolve(); // flush async rop2EventTouchFrame
    assert.equal(rop2KeyLatch.touch, null, 'production latch.touch consumed at frame head');
    assert.equal(session.popup, null, 'popup dismissed at frame head');
    assert.equal(session.funcQueue[0].pc, 32, 'scheduled tick advanced PC');
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 76, 'reaches byte 76');
  }

  // 4. Sensitivity control: the assertions above would catch an input-time tick.
  // The old mutant inserted exactly this after requestPopupDismiss; applying it
  // by hand to the real session must reproduce PC 32.
  {
    const { session: mSession, host: mHost } = setupShippedOpeningOp74();
    mHost.onKeydown({ key: 'Enter', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(mSession.funcQueue[0].pc, 31, 'production keydown never ticks');
    mSession.requestPopupDismiss(() => true);
    mSession.tick(50); // the mutant body, applied directly
    assert.equal(mSession.funcQueue[0].pc, 32, 'an input-time tick WOULD be visible as PC 32');
  }

  // 5. Sensitivity control: dropping the latched touch must leave the popup and
  // PC untouched — the original setTouchPoint()=>false mutant is now expressed
  // on the real production latch.
  {
    const { session: mTouchDropSession, host: mTouchDropHost, rop2KeyLatch: mTouchDropLatch } = setupShippedOpeningOp74();
    await mTouchDropHost.routeRoP2LogicalTap(120, 200);
    assert.notEqual(mTouchDropLatch.touch, null, 'production latched the touch');
    mTouchDropLatch.touch = null; // the touch-drop mutant
    mTouchDropHost.rop2GameSlice();
    await Promise.resolve();
    assert.notEqual(mTouchDropSession.popup, null, 'a dropped touch leaves the popup open');
    assert.equal(mTouchDropSession.funcQueue[0].pc, 31, 'a dropped touch does not advance PC');
  }

  // 6. Production host wiring in the modular lanes.
  const bridgeSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/session-bridge.js', __TESTS_URL), 'utf8');
  const inputSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/input-router.js', __TESTS_URL), 'utf8');
  assert.match(
    bridgeSrc,
    /popupDismiss\(\) \{\s*if \(typeof c\.rop2\.session\.requestPopupDismiss === 'function'\) \{\s*c\.rop2\.session\.requestPopupDismiss\(\(\) => true\);/,
    'the session-bridge popupDismiss seam delegates to requestPopupDismiss'
  );
  assert.match(
    inputSrc,
    /const livePopup = hashSnap\.wait === 'popup'[\s\S]{0,160}?hashSnap\.popup != null[\s\S]{0,120}?if \(livePopup\) \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*c\.canvas\.dataset\.rop2SoftkeyTap = `key:#:\$\{c\.state\.session\.host\.acquisition\.handleKey\('#'\)/,
    'the keydown # arm routes a live popup to host.acquisition.handleKey (S11-03: pack-2 pending ack is not live)'
  );
  assert.match(
    inputSrc,
    /function readRop2PopupKeyVerdict\(c, mapped\) \{\s*if \(mapped === 'OK'\) return c\.state\.session\.host\.acquisition\.handleKey\(mapped\);/,
    'the keydown OK arm routes to host.acquisition.handleKey'
  );
  assert.match(
    inputSrc,
    /const verdict = `popup:\$\{c\.state\.session\.host\.acquisition\.handlePointer\(lx, ly\) \?\? 'none'\}`;/,
    'the touch router routes popup taps to host.acquisition.handlePointer'
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-dialogue-paging.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-dialogue-paging", async () => {
/** RoP2 dialogue paging — the host must serve EVERY page of a multi-page text.
 *
 *  Native evidence: a `;`-boxed string is paged by ONE OK key per displayed
 *  page. `EventMgr_keyPressedInTextBox @0x3d1f8` advances the text byte cursor
 *  `_eventManager+0x80` by the current page's byte span `+0x8c`
 *  (0x3d23c-0x3d258) and only calls `EventMgr_initTextBox @0x3a3b8` (close)
 *  when `+0x80 >= +0x84` (the whole string). That span is the return of
 *  `HF_GetByteLenPrintable @0x526f0` for the `maxLinePage` line budget stored
 *  at `_eventManager+0xa8` by `EventMgr_setTextScript @0x3e3fc`
 *  (`EventMgr_setCurLineLength @0x3d140` reads it at 0x3d158). The port renders
 *  one page (boot.js `paintDialogue`) and the tap path used to call
 *  `advanceDialogue()` straight away, so 4+ line strings lost their tail.
 *
 *  These tests drive the REAL corpus (no synthesised strings):
 *   - scene 0 / chunk 24 / op37 / text 88 is the game's FIRST dialogue and is
 *     exactly 4 lines: 2 pages at the port constant (10,172-site audit's 28
 *     standard-box 4-line sites);
 *   - scene 0 / chunk 24 / op37 / text 90 is exactly 3 lines: 1 page;
 *   - the skip path is exercised over text 88 on a real Rop2GameSession.
 *
 *  Rendered geometry is out of scope (browser QA owns that): this locks the
 *  paging API, the host decision (`hasMore` -> page vs close), the clamp/null
 *  contract, and the skip drive.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const MAPS = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => path.join(ROOT, p)).find((p) => fs.existsSync(p));

/** EventMgr_setTextScript @0x3e3fc id-slot per outer opcode. */
const TEXT_ID_SLOT = Object.freeze({ 37: 0, 38: 2, 39: 2, 41: 0, 42: 1, 43: 1, 44: 0, 45: 0 });
const COLOR = new Set(['&', '|', '$', '{', '}', "'", '\\', '"']);

function loadMaps() {
  return MAPS ? JSON.parse(fs.readFileSync(MAPS, 'utf8')) : null;
}

function sceneTextMap(maps, sceneId) {
  const scene = maps.scenes.find((s) => s.id === sceneId);
  return new Map((scene?.strings?.entries ?? []).map((e) => [e.id, e.text]));
}

/** First real site in a scene whose text op resolves `textId` through the op's
 *  own id slot (the audit's resolution), or null. */
function findTextSite(maps, sceneId, textId, opcode) {
  const scene = maps.scenes.find((s) => s.id === sceneId);
  const slot = TEXT_ID_SLOT[opcode];
  if (!scene || slot === undefined) return null;
  for (const chunk of scene.functions?.chunks ?? []) {
    let ins;
    try { ins = decodeRoP2Function(chunk.hex, { mapId: sceneId, chunkId: chunk.id }); } catch { continue; }
    for (const i of ins) {
      if (i.opcode === opcode && i.operands[slot] === textId) return { sceneId, chunkId: chunk.id, opcode };
    }
  }
  return null;
}

/** Non-space drawable glyph stream (colors/breaks/pause removed). */
function drawableChars(text) {
  const out = [];
  for (const tok of tokenizeRoP2(text)) {
    if (tok.type === 'glyph' && tok.char !== ' ' && !COLOR.has(tok.char)) out.push(tok.char);
  }
  return out;
}

function pageGlyphs(page) {
  const out = [];
  for (const line of page.lines) {
    for (const it of line.items) if (it.kind === 'glyph' && it.char !== ' ') out.push(it.char);
  }
  return out;
}

function wholeLineCount(text) {
  return layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: 999 }).pages[0].lines.length;
}

test('rop2 dialogue page budget: the native maxLinePage default (initTextBox) that the port frame fits', () => {
  // EventMgr_initTextBox @0x3a3b8 `mov r3,#3` @0x3a418 / `str r3,[r4,#0xa8]`
  // @0x3a420 is the budget inherited by the dominant op38/39/43 sites; the
  // port's standard frame fits exactly this many 15px rows.
  assert.equal(ROP2_DIALOGUE_LINES_PER_PAGE, 3, 'single named native page budget');
  const fits = Math.floor((STANDARD_FRAME.y + STANDARD_FRAME.h - STANDARD_TEXT.y) / STANDARD_TEXT.lineHeight);
  assert.equal(fits, ROP2_DIALOGUE_LINES_PER_PAGE, 'the port standard frame fits exactly the page budget');
  assert.equal(STANDARD_TEXT.maxLines, ROP2_DIALOGUE_LINES_PER_PAGE, 'the frame layout constant agrees');
});

test('rop2 dialogue paging: a REAL multi-page site serves every page in order and closes only at the last', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  // scene 0 text 135 is a corpus op45 tutorial page (chunk 25), 11 lines.
  const site = findTextSite(maps, 0, 135, 45);
  assert.ok(site, 'scene 0 has a real op45 site resolving text 135');
  assert.equal(site.chunkId, 25, 'text 135 lives in chunk 25');
  const text = sceneTextMap(maps, 0).get(135);
  assert.ok(typeof text === 'string' && text.length > 0, 'text 135 resolves in its own scene bank');

  const expected = drawableChars(text);
  assert.equal(wholeLineCount(text), 11, 'text 135 is an 11-line string');
  const whole = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: 999 });
  // The committed paging API's split agrees with the maxLines layout.
  const split = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: ROP2_DIALOGUE_LINES_PER_PAGE });
  assert.equal(split.pages.length, 4, '11 lines at a 3-line page = 4 pages');
  assert.equal(splitRoP2Pages(whole, ROP2_DIALOGUE_LINES_PER_PAGE).length, 4, 'splitRoP2Pages agrees');

  const seen = [];
  const turns = [];
  for (let i = 0; i < split.pages.length; i += 1) {
    const view = rop2DialoguePageView(text, i);
    assert.ok(view, `page ${i} is served (never null for a real string)`);
    assert.equal(view.pageIndex, i, 'pages are served in order');
    assert.equal(view.pageCount, 4, 'page count');
    assert.equal(view.hasMore, i < 3, `hasMore is true only before the last page (page ${i})`);
    turns.push(rop2DialogueAdvance(view));
    seen.push(...pageGlyphs(view.page));
  }
  // A tap turns each page and closes only the last — never skips or closes early.
  assert.deepEqual(turns, ['page', 'page', 'page', 'close'], 'one OK tap per page, close only at the last');
  assert.deepEqual(seen, expected, 'every glyph survives across all pages, once and in order');
  // The defect: page 0 alone drops most of the tail (this site needed the fix).
  const page0 = pageGlyphs(rop2DialoguePageView(text, 0).page);
  assert.ok(page0.length < expected.length, 'page 0 alone loses the tail of text 135');
});

test('rop2 dialogue paging: a REAL 4-line blank-tail standard box still page-turns without dropping glyphs', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  // scene 0 text 88 is the game's opening line (chunk 24, op37 standard box).
  const site = findTextSite(maps, 0, 88, 37);
  assert.ok(site, 'scene 0 has a real op37 site resolving text 88');
  assert.equal(site.chunkId, 24, 'the opening text 88 lives in chunk 24');
  const text = sceneTextMap(maps, 0).get(88);
  const expected = drawableChars(text);
  assert.equal(wholeLineCount(text), 4, 'text 88 is exactly the audit 4-line standard-box string');
  const split = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: ROP2_DIALOGUE_LINES_PER_PAGE });
  assert.equal(split.pages.length, 2, '4 lines (last blank) at a 3-line page = 2 pages');
  const seen = [];
  for (let i = 0; i < split.pages.length; i += 1) {
    const view = rop2DialoguePageView(text, i);
    seen.push(...pageGlyphs(view.page));
    assert.equal(view.hasMore, i < 1, 'page 0 reports more, page 1 closes');
  }
  assert.deepEqual(seen, expected, 'both pages reproduce the string exactly once');
});

test('rop2 dialogue paging: a REAL single-page site closes on the first tap', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const site = findTextSite(maps, 0, 90, 37);
  assert.ok(site, 'scene 0 has a real op37 site resolving text 90');
  const text = sceneTextMap(maps, 0).get(90);
  assert.equal(wholeLineCount(text), 3, 'text 90 is exactly one page at the budget');
  const view = rop2DialoguePageView(text, 0);
  assert.equal(view.pageCount, 1);
  assert.equal(view.hasMore, false, 'no page turn remains');
  assert.equal(rop2DialogueAdvance(view), 'close', 'the first tap closes the box');
});

test('rop2 dialogue paging: page index clamps to the last page; a null/empty layout is null (textMissing)', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const text = sceneTextMap(maps, 0).get(88);
  const layout = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: ROP2_DIALOGUE_LINES_PER_PAGE });
  const last = layout.pages.length - 1;
  const clamped = rope2DialoguePage(layout, 999);
  assert.equal(clamped.pageIndex, last, 'a too-large index clamps to the last page');
  assert.equal(clamped.hasMore, false, 'the clamped last page reports no more');
  assert.equal(rope2DialoguePage(layout, -5).pageIndex, 0, 'a negative index clamps to page 0');
  assert.equal(rope2DialoguePage(null), null, 'no layout -> null (textMissing diagnostic, not an empty box)');
  assert.equal(rope2DialoguePage({ pages: [] }), null, 'empty pages -> null');
  assert.equal(rop2DialoguePageView('', 0), null, 'empty string -> null');
  assert.equal(rop2DialoguePageView(null, 0), null, 'null string -> null');
  assert.equal(rop2DialoguePageView(text, -5).pageIndex, 0, 'the host helper clamps too');
  assert.equal(rop2DialogueAdvance(null), 'close', 'a null view closes (nothing to page)');
});

test('rop2 dialogue skip: skipping a REAL multi-page dialogue clears it without stranding the VM', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new Rop2GameSession({
    maps: vmMaps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.loadMap(0);
  let guard = 0;
  while (session.wait !== 'dialogue' && session.busy && guard++ < 5000) {
    if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  assert.equal(session.wait, 'dialogue', 'the opening parks on its first textbox');
  assert.equal(session.dialogue.textId, 88, 'the first dialogue is the 4-line multi-page site');
  const view = rop2DialoguePageView(session.dialogue.rawText, 0);
  assert.equal(view.hasMore, true, 'the skipped dialogue is genuinely multi-page');

  // The skip drive throws unless a dialogue owns input (never drives blind).
  const bare = new Rop2GameSession({
    maps: vmMaps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  assert.throws(() => drainSkipDrive(bare), /does not own input/, 'skip is gated on the dialogue wait');

  const driven = drainSkipDrive(session);
  assert.ok(driven.steps >= 1, 'skip drove at least one tick');
  assert.equal(driven.skipping, false, 'the skip flag is cleared at the terminus');
  assert.equal(session.error, null, 'skip never halted the VM');
  // The multi-page wait is fully consumed, and whatever remains is a real,
  // resumable VM state (a fresh dialogue or idle) — never a stranded half-wait.
  const after = session.snapshot();
  assert.ok(after.wait === null || after.wait === 'yield' || after.wait === 'screenFx' || (after.wait === 'dialogue' && after.dialogue !== null),
    'skip leaves a coherent state (yield/effect/idle or a fresh textbox), not a mid-page limbo');
  assert.notEqual(after.dialogue?.textId, 88, 'the skipped multi-page textbox is gone');

  // It resumes: drive the remaining waits to idle.
  let resume = 0;
  while (session.busy && resume++ < 5000) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  assert.equal(session.wait, null, 'the VM drains back to room idle after the skip');
  assert.equal(session.busy, false, 'not stranded');
});
test('rop2 native wrap ladder (EventMgr_setTextBox @0x3c5a4): mode4 -> lcdW-0x32, op37/41 -> lcdW-0x28, DEFAULT (op38/39/42/43/45 + select body) -> lcdW-2*10', () => {
  // The three arms @0x3c5e4-0x3c67c. The old single-arm model wrapped EVERY
  // dialogue string at lcdW-40; the phone wraps the dominant op38/39/43
  // family (9,233 of the 10,172 text sites) at the DEFAULT arm lcdW-20:
  //   ldrsh r7,[_lcdG,#0x4c]; bl getDscBoxTextXMargin (=10 @0x61264);
  //   sub r2,r7,r2,asr #15 @0x3c660  ->  lcdW - 20.
  assert.equal(rop2TextBoxWrapWidth(37, { lcdW: 240 }), 200, 'op37 arm @0x3c608');
  assert.equal(rop2TextBoxWrapWidth(41, { lcdW: 240 }), 200, 'op41 shares the arm');
  assert.equal(rop2TextBoxWrapWidth(null, { mode: 4, lcdW: 240 }), 190, 'mode 4 checked FIRST @0x3c5e4/0x3c678');
  assert.equal(rop2TextBoxWrapWidth(44, { mode: 4, lcdW: 240 }), 190);
  assert.equal(rop2TextBoxWrapWidth(38, { mode: 0, lcdW: 240 }), 220, 'op38 default arm');
  assert.equal(rop2TextBoxWrapWidth(39, { mode: 0, lcdW: 240 }), 220, 'op39 face text default arm');
  assert.equal(rop2TextBoxWrapWidth(43, { mode: 0, lcdW: 240 }), 220, 'op43 (dominant) default arm');
  assert.equal(rop2TextBoxWrapWidth(42, { mode: 6, lcdW: 240 }), 220, 'op42 modes 5..8 are NOT op37/41 and not mode 4');
  assert.equal(rop2TextBoxWrapWidth(45, { mode: 1, lcdW: 240 }), 220, 'op45 default arm');
  // Device-derived: prove the ladder at a second live width (never bake 220).
  assert.equal(rop2DefaultWrapWidth(320), 300);
  assert.equal(rop2TextBoxWrapWidth(37, { lcdW: 320 }), 280);
  assert.equal(rop2TextBoxWrapWidth(null, { mode: 4, lcdW: 320 }), 270);
  assert.equal(DIALOGUE_WIDTH, 200, 'the op37/41 arm keeps its historical name/const');
});

test('rop2 HF line advance is HEIGHT_HAN+5 = 16 (GOT[0x6e0] @0x55348-0x55364, select rowH 16*lines agrees)', () => {
  assert.equal(ROPE2_NATIVE_METRICS.koreanRows, 11);
  assert.equal(LINE_HEIGHT, 11 + 5, '15 was the RoP1 advance; RoP2 rows step 16px');
});

test('rop2 op39 face word + op38/43 name byte land on the native slots (setTextScript arms; vm snapshot fields)', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new Rop2GameSession({
    maps: vmMaps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  // Drive scene 0 to its first op39 face line (chunk 2: op43[255,0], op39[103,1,1]...).
  session.loadMap(0);
  let guard = 0;
  let seen39 = null;
  while (guard++ < 5000 && !seen39) {
    if (session.wait === 'dialogue') {
      if (session.dialogue?.face) { seen39 = session.snapshot().dialogue; break; }
      session.advanceDialogue();
    } else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else if (!session.busy) break;
    else session.tick();
  }
  assert.ok(seen39, 'scene 0 reaches an op39 face dialogue');
  // @0x3e520: face = s8(op[0]) % 10, name id = op[0] (>99 = right-side arm
  // @0x3b764), motion = s8(op[1]). The first real face line is scene 0
  // op39[102,5,94] — the old port read face = op[1] (the MOTION byte, 5), a
  // mislabel of the 4-argument setTextBoxWithFace call.
  assert.equal(seen39.face.a, 102, 'face word = op[0]');
  assert.equal(seen39.face.faceId, 2, 'op39[102,...] face slot 102 % 10 = 2');
  assert.equal(seen39.face.motion, 5, 'op39[102,5,...] motion = op[1]');
  assert.equal(seen39.profileId, 102, '+0xb3 name id = op[0] (CharGetName 102 = right side)');
  assert.equal(seen39.side, 'right', 'id > 99 -> right (drawNameBox 0x3b764 bhi arm)');
  assert.equal(seen39.opcode, 39, 'the snapshot carries the opcode for the host wrap/page ladder');
});

test('rop2 op37/41/42 scroll bytes ride the dialogue (setTextBox arms +0x74/+0x78 @0x3e4c8/@0x3e5ac; setTextBox default -1 @0x3c62c)', (t) => {
  const maps = loadMaps();
  if (!maps) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new Rop2GameSession({
    maps: vmMaps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.loadMap(0);
  let guard = 0;
  let first = null;
  while (guard++ < 5000) {
    if (session.wait === 'dialogue') {
      if (session.dialogue?.opcode === 37) { first = session.snapshot().dialogue; break; }
      session.advanceDialogue();
    } else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else if (!session.busy) break;
    else session.tick();
  }
  assert.ok(first, 'the opening reaches an op37 scroll box (scene 0 chunk 22: op37[76,1])');
  // op[1] = 1 -> +0x78 = 1 and +0x74 = 1: the OK key is swallowed by
  // keyPressedInTextBox @0x3d210 until the box ticks itself. The port serves
  // it on OK (the auto page-turn engine of +0x74 is not decoded) but the
  // native bytes must be VISIBLE to the host — never silently dropped.
  assert.deepEqual(first.scroll, { dwell: 1, auto: 1 }, 'scroll bytes published verbatim');
});

test('rop2 next-page marker: i/IMG_GUI children 13/14 blink on MainFrame%10 at (lcdW-14, lcdH-15) anchor 9 — 240 AND 320 wide (0x3cb00/0x39ec4)', async () => {
  const { ROP2_TEXTBOX_MARKER } = await import("../../../src/packs/rop2/presentation/render/text.js");
  assert.equal(ROP2_TEXTBOX_MARKER.record, 'i/IMG_GUI');
  assert.deepEqual([ROP2_TEXTBOX_MARKER.child, ROP2_TEXTBOX_MARKER.blinkChild, ROP2_TEXTBOX_MARKER.blinkDx, ROP2_TEXTBOX_MARKER.anchor], [13, 14, 4, 9]);
  assert.deepEqual(ROP2_TEXTBOX_MARKER.at(240, 400), { x: 226, y: 385 });
  assert.deepEqual(ROP2_TEXTBOX_MARKER.at(320, 480), { x: 306, y: 465 }, 'device-derived position lives with the screen, never 226/385 baked');
  assert.equal(ROP2_TEXTBOX_MARKER.blinkPeriod, 10);
  assert.equal(ROP2_TEXTBOX_MARKER.blinkOnThrough, 4, 'children 13+14 both drawn only while frame%10 <= 4 (0x39efc bgt-skip)');
  // The port's app.js (RoP1 path) blinks p/RMGC child 4 with gameFrame%6===1
  // — neither the cell nor the cadence exists in pack 2.
});

test('rop2 standard box is the mode-0 DSC sheet (drawDscBox @0x39c18): rows 898989/575757/292929, body 080808, edges 4b4d4b, text (10, lcdH-65), alpha = 60-20*[+0xbe] — 240 AND 320', async () => {
  const { ROP2_TEXTBOX_SHEET } = await import("../../../src/packs/rop2/presentation/render/text.js");
  assert.equal(ROP2_TEXTBOX_SHEET.heightFromBottom, 74, '#0x4a @0x3cc80');
  // literal pool @0x39d94..0x39da4 (loads @0x39c3c/0x39cdc/0x39d08/0x39d34/0x39d64)
  assert.deepEqual(ROP2_TEXTBOX_SHEET.rows.map((r) => [r.dy, r.color]), [[0, '#898989'], [1, '#575757'], [2, '#292929']]);
  assert.equal(ROP2_TEXTBOX_SHEET.body.color, '#080808');
  assert.equal(ROP2_TEXTBOX_SHEET.edges.color, '#4b4d4b');
  assert.deepEqual(ROP2_TEXTBOX_SHEET.fills(240, 400, 326).map((f) => [f.x, f.y, f.w, f.h, f.color]), [
    [0, 329, 1, 71, '#4b4d4b'], [239, 329, 1, 71, '#4b4d4b'], [0, 399, 240, 1, '#4b4d4b'],
    [0, 326, 240, 1, '#898989'], [0, 327, 240, 1, '#575757'], [0, 328, 240, 1, '#292929'],
    [0, 329, 240, 74, '#080808'],
  ], 'the seven DM_FillRectAlphaRGB calls in guest order (body last, height H-y)');
  assert.deepEqual(ROP2_TEXTBOX_SHEET.textOrigin(240, 400), { x: 10, y: 335 }, 'xMargin 10 @0x61264 + yMargin 9 @0x6125c — the port paints 11/337 (RoP1)');
  assert.deepEqual(ROP2_TEXTBOX_SHEET.textOrigin(320, 480), { x: 10, y: 415 }, 'the sheet lives with the screen bottom');
  assert.equal(ROP2_TEXTBOX_SHEET.alphaPct(2), 20, 'fresh face (+0xbe=2 @0x3e1f8) -> 20% sheet');
  assert.equal(ROP2_TEXTBOX_SHEET.alphaPct(1), 40);
  assert.equal(ROP2_TEXTBOX_SHEET.alphaPct(0), 60 & 0xff, 'the resting sheet: +0xbe only fades it in (the gate is the mode<=1 flag @0x3c848/0x3c85c)');
  assert.deepEqual([ROP2_TEXTBOX_SHEET.skipLabel.child, ROP2_TEXTBOX_SHEET.skipLabel.dxFromRight, ROP2_TEXTBOX_SHEET.skipLabel.dyFromBottom], [16, -29, -8]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-effects-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-effects-paint", async () => {
const BLEND_TABLES_JSON = path.join(
  path.dirname(fileURLToPath(__TESTS_URL)), '..', '.analysis', 'rop2', 'blend-tables.json');


function loadPack2() {
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const mapsJson = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  const resolver = createEvtSprResolver({
    containerNames: new Set(records.keys()),
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      if (!hex) return null;
      return parseSpriteRecord(Uint8Array.from(Buffer.from(hex, 'hex')), name);
    },
  });
  return { manifest, scenario, images, records, resolver };
}

function realMetaFor(images, records) {
  return (id) => {
    const record = records.get(effectImageRecordName(id));
    return (record?.imageIds || []).map((child) => {
      const img = images.get(child);
      return { width: img.width, height: img.height, src: img.src, id: child };
    });
  };
}

/** Resolving decoder with a per-test cache (same bytes, no re-decode). */
function makeResolveDecoded(realMeta) {
  const decoded = new Map();
  return (plan, child) => {
    const key = `${plan.id}:${child}`;
    if (!decoded.has(key)) decoded.set(key, decodeStaged(realMeta(plan.id)[child].src));
    return decoded.get(key);
  };
}

test('rop2 effects paint: blank canvas scores zero; map-delete fills solid', () => {
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  assert.equal(countAlpha(lcd.px, (a) => a !== 0), 0);
  const audit = paintMapDeleteFill(lcd.ctx, 0x000000, LCD_W, LCD_H);
  assert.deepEqual(audit, { fill: 'mapDelete', color: 0, w: LCD_W, h: LCD_H });
  assert.equal(countAlpha(lcd.px, (a) => a === 255), LCD_W * LCD_H);
  assert.equal(lcd.px[0], 0);
  assert.equal(lcd.px[1], 0);
  assert.equal(lcd.px[2], 0);
});

test('rop2 effect colors keep native 0xRRGGBB channel order', () => {
  assert.equal(color24ToCss(0x00ff0000), '#ff0000');
  assert.equal(color24ToCss(0x000000ff), '#0000ff');
  // the pen is the packed 565 word (0xe8196f -> 0xe8cd), replicated: channel order kept
  assert.equal(color24ToCss(0x00e8196f), '#ef186b');
});

test('rop2 PTone mode 8 uses native RGB565 subtractive blending instead of a blue CSS fill', () => {
  const lcd = makeSoftwareCanvas(2, 1);
  fillUniform(lcd.ctx, 2, 1, 'rgb(248,0,0)');
  const audit = paintFadeOverlay(lcd.ctx, 0x00e8196f, 1, 2, 1, 8);
  assert.deepEqual(audit, {
    overlay: 'fade', color: 0x00e8196f, alpha: 1, mode: 8, w: 2, h: 1,
  });
  assert.deepEqual(pixelAt(lcd.px, 2, 0, 0), [239, 0, 0, 255]);
  assert.deepEqual(pixelAt(lcd.px, 2, 1, 0), [239, 0, 0, 255]);
  assert.notDeepEqual(pixelAt(lcd.px, 2, 0, 0), [111, 25, 232, 255]);
});

test('rop2 effects paint: op14 plans are centred screen-space sprite draws', () => {
  const { records, resolver } = loadPack2();
  const slots = [
    { id: 0, mot: 0, mode: 1, pos: 4, frame: 0, loaded: true },
    { id: 1, mot: 0, mode: 1, pos: 4, frame: 0, loaded: true },
  ];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: (id) => {
      const record = records.get(effectImageRecordName(id));
      return (record?.imageIds || []).map((child) => ({ width: 10, height: 10, child }));
    },
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  assert.equal(plans.length, 2);
  for (const plan of plans) {
    assert.equal(plan.skipped, undefined);
    assert.equal(plan.x, 120);
    assert.equal(plan.y, 200);
  }
  assert.ok(plans[0].parts.length > 0);
  // Slot 1 (EVT_01 mot 0) is a genuine empty cell — the slot starts invisible
  // until op12 switches its mot. Not skipped: it draws zero parts, honestly.
  assert.deepEqual(plans[1].parts, []);
  assert.equal(plans[1].cellSkipped, false);
  // Unloaded / hidden / empty slots never draw (handle-0 + mode-ff skips).
  const skips = planEffectSlots(
    [null, { id: 43, mot: 0, mode: 1, pos: 4, frame: 0, loaded: false }],
    {
      definition: (id) => resolver.definition(id),
      childMeta: () => [],
      lcdW: LCD_W, lcdH: LCD_H,
      maxFrame: () => -1,
    },
  );
  assert.deepEqual(skips.map((plan) => plan.skipped), ['empty', 'unloaded']);
});

test('rop2 effects paint: EVT_01 mot1 is one 60% screen part, CENTRED (scaled)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const slots = [{ id: 1, mot: 1, mode: 0, pos: 4, frame: 0, loaded: true }, null];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  // s/SPR_EVT_01 mot 1 cell 0: ONE wide part — child 0 (35x37), blend 4
  // (screen), alpha 255, scale 60/60, flip 0x10 (plain), angle 0, anchor (70,20).
  // MOVE (room-paint sweep): the part is SCALED, so the native box is CENTRED
  // (RotateEx leaf re-anchors 0x12 @0x4d698), not top-left. Anchor
  // (120+70,200+20) = (190,220) minus half the 21x22 box -> [180,209,21,22].
  // Move back means: the RotateEx `bl GM_CalcAnchor` stops re-anchoring.
  assert.equal(plans[0].parts.length, 1);
  assert.equal(plans[0].parts[0].op, 'drawEffect');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.deepEqual(audit, {
    slots: 2,
    images: 1,
    parts: 1,
    skipped: ['1:empty'],
    wide: [{
      slot: 0, id: 1, child: 0, blend: 4, blendName: 'screen', alpha255: 255,
      flip: 0x10, angle: 0, mirrorX: false, mirrorY: false,
      box: [180, 209, 21, 22], fallback: null,
    }],
    fallback: [],
  });
  // Screen over the transparent (black) canvas is the src identity: child 0
  // is fully opaque (1295/1295 staged), so all 21x22 nearest samples land.
  assert.equal(countAlpha(lcd.px, (a) => a !== 0), 21 * 22);
  const before = new Uint8ClampedArray(LCD_W * LCD_H * 4);
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [180, 209, 21, 22]);
  // Screen hand-spot through mot 3 cell 0 part 0: child 0 at 100% with flip
  // 0x10, so dst (190,220) samples staged tile (0,0) = (8,0,0).
  // Screen vs (96,96,96):
  //   R: 31-(30*19)//31 = 13 -> 107; G: 31-(31*19)//31 = 12 -> 97; B: 99.
  const slots3 = [{ id: 1, mot: 3, mode: 0, pos: 4, frame: 0, loaded: true }, null];
  const plans3 = planEffectSlots(slots3, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  // W0 child 0 plain @70,20 + W1 child 1 plain @-33,-48 + W0 20% V-flip.
  assert.equal(plans3[0].parts.length, 3);
  plans3[0].parts = [plans3[0].parts[0]];
  const grey = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(grey.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const audit3 = paintEffectSlots(grey.ctx, plans3, makeResolveDecoded(realMeta));
  assert.deepEqual(audit3.wide[0].box, [173, 202, 35, 37]);
  assert.equal(audit3.wide[0].mirrorX, false);
  assert.deepEqual(pixelAt(grey.px, LCD_W, 173, 202), [107, 97, 99, 255]);
});

test('rop2 effects paint: mot2 key pixels leave the backdrop intact', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  // Mot 2 cell 0: W0 child 0 (35x37, fully opaque staged) at 100% plain
  // @70,20 + W1 child 1 (52x43, 1229/2236 opaque staged) at 60% plain
  // @-33,-48. Boxes (173,202,35,37) and (72,140,31,25) CENTRED
  // (W1 is scaled: RotateEx leaf re-anchors 0x12 @0x4d698), disjoint.
  // MOVE (room-paint sweep): W1's old pin (87,152) assumed top-left.
  const slots = [{ id: 1, mot: 2, mode: 0, pos: 4, frame: 0, loaded: true }, null];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  assert.equal(plans[0].parts.length, 2);
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(lcd.px);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.deepEqual(audit.wide.map((entry) => entry.box), [[173, 202, 35, 37], [72, 140, 31, 25]]);
  assert.deepEqual(audit.wide.map((entry) => [entry.mirrorX, entry.mirrorY]), [[false, false], [false, false]]);
  assert.deepEqual(audit.fallback, []);
  // Independent recompute from the decoded child bytes: every dst pixel in
  // W1's box is EITHER untouched backdrop (key sample) OR the 565 screen of
  // the sampled src over the backdrop. The native stretcher convention
  // (step = idiv((sw<<10),dw)+1, src(i) = (i*step)>>10, 0x4d20c/0x4d228) is
  // duplicated here in three lines, deliberately.
  const ch1 = decodeStaged(realMeta(1)[1].src);
  const upscale5 = (v) => (v << 3) | (v >> 2);
  const upscale6 = (v) => (v << 2) | (v >> 4);
  const screen5 = (s, d) => 31 - Math.trunc(((31 - s) * (31 - d)) / 31);
  const stepU = Math.trunc((52 * 1024) / 31) + 1;
  const stepV = Math.trunc((43 * 1024) / 25) + 1;
  let keySamples = 0;
  let dataSamples = 0;
  for (let dy = 0; dy < 25; dy += 1) {
    for (let dx = 0; dx < 31; dx += 1) {
      const u = (dx * stepU) >> 10;
      const v = (dy * stepV) >> 10;
      const si = (v * 52 + u) * 4;
      const got = pixelAt(lcd.px, LCD_W, 72 + dx, 140 + dy);
      if (ch1.px[si + 3] === 0) {
        keySamples += 1;
        assert.deepEqual(got, [96, 96, 96, 255], `key sample must not touch dst (${dx},${dy})`);
      } else {
        dataSamples += 1;
        const sR = ch1.px[si] >> 3;
        const sB = ch1.px[si + 2] >> 3;
        const sG5 = (ch1.px[si + 1] >> 2) >> 1;
        assert.deepEqual(got, [
          upscale5(screen5(sR, 12)),
          upscale6(screen5(sG5, 12) << 1),
          upscale5(screen5(sB, 12)),
          255,
        ], `screen value mismatch (${dx},${dy})`);
      }
    }
  }
  assert.ok(keySamples > 0, 'child 1 must contribute key samples');
  assert.ok(dataSamples > 0, 'child 1 must contribute data samples');
  assert.equal(keySamples + dataSamples, 31 * 25);
  // No pixel outside either part box changed (key-aware: W1's own key
  // samples are the only in-box pixels still equal to the backdrop).
  for (let y = 0; y < LCD_H; y += 1) {
    for (let x = 0; x < LCD_W; x += 1) {
      const inW0 = x >= 173 && x < 208 && y >= 202 && y < 239;
      const inW1 = x >= 72 && x < 103 && y >= 140 && y < 165;
      if (!inW0 && !inW1) {
        assert.deepEqual(pixelAt(lcd.px, LCD_W, x, y), [96, 96, 96, 255], `outside pixel changed (${x},${y})`);
      }
    }
  }
  assert.ok(changedBox(before, lcd.px, LCD_W, LCD_H) !== null, 'parts must paint');
});

test('rop2 effects paint: EVT_00 top-row tiles multiply-mirror; 180-degree row draws with folded flip (@0x4b30c)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  // The pack-2 opening still: every EVT_00 mot-0 cell ends in FOUR wide parts
  // over child 0 (63x63, fully opaque staged), blend 3 (multiply), alpha 255,
  // scale 100/100, at 63px-spaced anchors with (flip,angle) =
  // (0x10,0) (8,0) (8,180) (0x10,180). S04-03: the binary shows angle 180
  // IS drawn — GM_DrawImageBlendingRotateClip @0x4b30c folds the flip through
  // table @0x862a4 and reaches GM_DrawImageBlendingClip with transpose=0.
  // All four parts draw: a 2x2 multiply mosaic.
  const slots = [{ id: 0, mot: 0, mode: 1, pos: 4, frame: 0, loaded: true }, null];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  const wideParts = plans[0].parts.filter((part) => part.op === 'drawEffect');
  assert.equal(wideParts.length, 4);
  plans[0].parts = wideParts;
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(lcd.px);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.deepEqual(audit.fallback, []);
  assert.deepEqual(audit.skipped, ['1:empty']);
  assert.deepEqual(audit.wide.map((entry) => [
    entry.child, entry.blend, entry.blendName, entry.alpha255,
    entry.flip, entry.angle, entry.mirrorX, entry.mirrorY, entry.box,
  ]), [
    [0, 3, 'multiply', 255, 0x10, 0, false, false, [85, 212, 63, 63]],
    [0, 3, 'multiply', 255, 8, 0, true, false, [148, 212, 63, 63]],
    [0, 3, 'multiply', 255, 8, 180, false, true, [85, 275, 63, 63]],
    [0, 3, 'multiply', 255, 0x10, 180, true, true, [148, 275, 63, 63]],
  ]);
  // Union is BOTH ROWS (S04-03: 180° parts now draw).
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [85, 212, 126, 126]);
  // Hand-spots (565 multiply vs (96,96,96), d5 = 12): the tile's bright
  // corner (62,62) = (255,251,255) -> T = 12 -> (99,97,99); its dark corner
  // (0,0) = (66,65,66) -> T = 3 -> (24,24,24). Both rows mirror.
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 147, 274), [99, 97, 99, 255]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 148, 274), [99, 97, 99, 255]);
  // The 180° row is now drawn: bottom row pixel should be multiply-blended, not backdrop
  assert.notDeepEqual(pixelAt(lcd.px, LCD_W, 85, 275), [96, 96, 96, 255], '180° row is drawn');
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 85, 212), [24, 24, 24, 255]);
  // Exact H symmetry across the top-row tile seam (over the visible overlap).
  for (let y = 212; y < 275; y += 1) {
    for (let u = 2; u < 63; u += 1) {
      assert.deepEqual(
        pixelAt(lcd.px, LCD_W, 85 + u, y),
        pixelAt(lcd.px, LCD_W, 148 + 62 - u, y),
        `H symmetry breaks at row ${y} offset ${u}`,
      );
    }
  }
  // Per-part isolation: all four parts paint exactly their own child box.
  const boxes = [[85, 212, 63, 63], [148, 212, 63, 63], [85, 275, 63, 63], [148, 275, 63, 63]];
  wideParts.forEach((part, index) => {
    const solo = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(solo.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    const soloBefore = Uint8ClampedArray.from(solo.px);
    const soloPlans = [{ slot: 0, id: 0, parts: [part] }];
    paintEffectSlots(solo.ctx, soloPlans, makeResolveDecoded(realMeta));
    assert.deepEqual(changedBox(soloBefore, solo.px, LCD_W, LCD_H), boxes[index]);
  });
  // Coverage on a transparent canvas: opaque count equals all four tiles (63x63 each).
  const clear = makeSoftwareCanvas(LCD_W, LCD_H);
  paintEffectSlots(clear.ctx, plans, makeResolveDecoded(realMeta));
  assert.equal(countAlpha(clear.px, (a) => a === 255), 3969 * 4);
  // Multiply over the opening's black backdrop is a no-op for all four tiles.
  const black = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(black.ctx, LCD_W, LCD_H, 'rgb(0,0,0)');
  const blackBefore = Uint8ClampedArray.from(black.px);
  paintEffectSlots(black.ctx, plans, makeResolveDecoded(realMeta));
  assert.deepEqual(changedBox(blackBefore, black.px, LCD_W, LCD_H), null);
});

test('rop2 effects paint: EVT_24 blend0 alpha ramp lerps in the 565 domain', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  // EVT_24 mot 0 ramps a 1x46 uniform line (child 2 = (148,89,74) everywhere
  // staged) at 100/200: cell 0 is W2 alpha 40 + two alpha-0 wides, cell 1 is
  // W2 alpha 80, cell 14 is W2 alpha 255 + two narrow parts. The line is
  // SCALED, so the native box is CENTRED (120,39,1,92) in all three cells
  // (MOVE, room-paint sweep: the old pin (120,85) assumed top-left).
  const planCell = (frame) => planEffectSlots(
    [{ id: 24, mot: 0, mode: 1, pos: 4, frame, loaded: true }, null],
    {
      definition: (id) => resolver.definition(id),
      childMeta: realMeta,
      lcdW: LCD_W, lcdH: LCD_H,
      maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    },
  );
  // Alpha 0 is a native no-op (out = dst): cell 0's alpha-0 wide part alone
  // leaves the canvas untouched.
  const plans0 = planCell(0);
  const wide0 = plans0[0].parts.filter((part) => part.op === 'drawEffect');
  assert.equal(wide0.length, 3);
  plans0[0].parts = [wide0[1]];
  const lcd0 = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd0.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before0 = Uint8ClampedArray.from(lcd0.px);
  const audit0 = paintEffectSlots(lcd0.ctx, plans0, makeResolveDecoded(realMeta));
  assert.equal(audit0.wide[0].blend, 0);
  assert.equal(audit0.wide[0].blendName, 'copy');
  assert.equal(audit0.wide[0].alpha255, 0);
  assert.deepEqual(changedBox(before0, lcd0.px, LCD_W, LCD_H), null);
  // Alpha 80 over (96,96,96): R (18*10+12*21)>>5 = 13 -> 107;
  // G ((11<<1)*20+(12<<1)*42)>>6 = 22 -> 89 (green dst term is (dG5<<1) =
  // 24 here — the dst-green LSB drop is unobservable on this backdrop);
  // B (9*10+12*21)>>5 = 10 -> 82.
  const plans1 = planCell(1);
  plans1[0].parts = plans1[0].parts.filter((part) => part.op === 'drawEffect');
  const lcd1 = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd1.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before1 = Uint8ClampedArray.from(lcd1.px);
  const audit1 = paintEffectSlots(lcd1.ctx, plans1, makeResolveDecoded(realMeta));
  assert.deepEqual(audit1.wide[0].box, [120, 39, 1, 92]);
  assert.equal(audit1.wide[0].alpha255, 80);
  assert.deepEqual(pixelAt(lcd1.px, LCD_W, 120, 39), [107, 89, 82, 255]);
  assert.deepEqual(pixelAt(lcd1.px, LCD_W, 120, 130), [107, 89, 82, 255]);
  assert.deepEqual(changedBox(before1, lcd1.px, LCD_W, LCD_H), [120, 39, 1, 92]);
  // Independent full-box recompute from the decoded child bytes (native
  // stretcher step = idiv((46<<10),92)+1 = 513).
  const ch2 = decodeStaged(realMeta(24)[2].src);
  const stepV = Math.trunc((46 * 1024) / 92) + 1;
  for (let dy = 0; dy < 92; dy += 1) {
    const v = (dy * stepV) >> 10;
    const si = v * 4;
    const sR = ch2.px[si] >> 3;
    const sB = ch2.px[si + 2] >> 3;
    const sG6 = ch2.px[si + 1] >> 2;
    const oR = (sR * 10 + 12 * 21) >> 5;
    const oB = (sB * 10 + 12 * 21) >> 5;
    const oG6 = (((sG6 >> 1 << 1) * 20 + 24 * 42) >> 6);
    assert.deepEqual(pixelAt(lcd1.px, LCD_W, 120, 39 + dy), [
      (oR << 3) | (oR >> 2), (oG6 << 2) | (oG6 >> 4), (oB << 3) | (oB >> 2), 255,
    ], `blend0 ramp mismatch at row ${dy}`);
  }
  // Alpha 255 is the src identity.
  const plans14 = planCell(14);
  plans14[0].parts = plans14[0].parts.filter((part) => part.op === 'drawEffect');
  const lcd14 = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd14.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const audit14 = paintEffectSlots(lcd14.ctx, plans14, makeResolveDecoded(realMeta));
  assert.equal(audit14.wide[0].alpha255, 255);
  assert.deepEqual(pixelAt(lcd14.px, LCD_W, 120, 39), [148, 89, 74, 255]);
});

test('rop2 effects paint: blend table matches the native builder bytes', () => {
  assert.deepEqual(EFFECT_WIDE_BLEND_NAMES, {
    0: 'copy', 1: 'darken', 2: 'lighten', 3: 'multiply', 4: 'screen',
    5: 'blend5', 6: 'blend6', 7: 'add', 8: 'blend8', 9: 'blend9',
    10: 'blend10', 11: 'blend11', 12: 'blend12', 13: 'blend13',
    14: 'difference', 15: 'blend15', 16: 'gray', 17: 'invert',
  });
  // Spots below come from EXECUTING the real DM_SetBlendingTable565 bytes in
  // a minimal ARM emulator over all 32x32 inputs per mode (18/18 EXACT;
  // tables dumped to .analysis/rop2/blend-tables.json and checked in full
  // below). MOVE (room-paint sweep): the old sim-derived pins for modes 9
  // and 11 were wrong (9: 717/1024 mismatches; 11 le-term 450/1024 — the old
  // sim is self-inconsistent: sb_dispatch and [sp,#0x3c] share the one r3).
  // Move back means: the builder bytes change (they cannot — shipped ROM).
  assert.equal(effectBlendTableValue(0, 7, 29), 7);
  assert.equal(effectBlendTableValue(1, 9, 9), 9);
  assert.equal(effectBlendTableValue(1, 24, 8), 8);
  assert.equal(effectBlendTableValue(2, 24, 8), 24);
  assert.equal(effectBlendTableValue(2, 8, 24), 24);
  assert.equal(effectBlendTableValue(3, 31, 31), 31);
  assert.equal(effectBlendTableValue(3, 16, 16), 8);
  assert.equal(effectBlendTableValue(3, 0, 5), 0);
  assert.equal(effectBlendTableValue(3, 5, 0), 0);
  assert.equal(effectBlendTableValue(4, 0, 0), 0);
  assert.equal(effectBlendTableValue(4, 31, 0), 31);
  assert.equal(effectBlendTableValue(4, 0, 31), 31);
  assert.equal(effectBlendTableValue(4, 16, 16), 24);
  assert.equal(effectBlendTableValue(5, 0, 31), 30);
  assert.equal(effectBlendTableValue(5, 9, 9), 12);
  assert.equal(effectBlendTableValue(5, 31, 31), 31);
  assert.equal(effectBlendTableValue(6, 16, 16), 4);
  assert.equal(effectBlendTableValue(6, 0, 31), 31);
  assert.equal(effectBlendTableValue(6, 31, 0), 1);
  assert.equal(effectBlendTableValue(7, 10, 5), 15);
  assert.equal(effectBlendTableValue(7, 20, 20), 31);
  assert.equal(effectBlendTableValue(7, 0, 0), 0);
  assert.equal(effectBlendTableValue(8, 20, 20), 9);
  assert.equal(effectBlendTableValue(8, 0, 31), 0);
  assert.equal(effectBlendTableValue(9, 0, 0), 0);
  assert.equal(effectBlendTableValue(9, 20, 20), 29);
  assert.equal(effectBlendTableValue(9, 15, 31), 30);
  assert.equal(effectBlendTableValue(9, 31, 15), 31);
  assert.equal(effectBlendTableValue(10, 9, 9), 5);
  assert.equal(effectBlendTableValue(10, 20, 20), 24);
  assert.equal(effectBlendTableValue(10, 31, 15), 29);
  assert.equal(effectBlendTableValue(11, 0, 0), 0);
  assert.equal(effectBlendTableValue(11, 31, 31), 31);
  assert.equal(effectBlendTableValue(11, 17, 0), 4);
  assert.equal(effectBlendTableValue(11, 16, 31), 31);
  assert.equal(effectBlendTableValue(11, 16, 16), 16);
  assert.equal(effectBlendTableValue(11, 31, 0), 31);
  assert.equal(effectBlendTableValue(12, 9, 9), 9);
  assert.equal(effectBlendTableValue(12, 20, 5), 9);
  assert.equal(effectBlendTableValue(13, 9, 9), 0);
  assert.equal(effectBlendTableValue(13, 20, 20), 31);
  assert.equal(effectBlendTableValue(14, 2, 3), 1);
  assert.equal(effectBlendTableValue(14, 31, 0), 31);
  assert.equal(effectBlendTableValue(15, 9, 9), 13);
  assert.equal(effectBlendTableValue(15, 0, 1), 1);
  assert.equal(effectBlendTableValue(16, 29, 17), 0);
  assert.equal(effectBlendTableValue(17, 2, 3), 29);
  assert.equal(effectBlendTableValue(17, 31, 31), 0);
  // Slots outside 0..17 refuse to guess (the painter falls back, audited).
  assert.equal(effectBlendTableValue(18, 9, 9), null);
  assert.equal(effectBlendTableValue(63, 9, 9), null);
  // Full-table check against the emulator dump (18 modes x 32 x 32).
  const dumped = JSON.parse(fs.readFileSync(BLEND_TABLES_JSON, 'utf8'));
  for (let m = 0; m < 18; m += 1) {
    for (let s = 0; s < 32; s += 1) {
      for (let d = 0; d < 32; d += 1) {
        assert.equal(effectBlendTableValue(m, s, d), dumped[String(m)][s * 32 + d],
          `blend table mismatch mode ${m} s${s} d${d}`);
      }
    }
  }
});

test('rop2 effects paint: unsupported wide combos fall back audited', () => {
  const red = { width: 4, height: 3, px: new Uint8ClampedArray(4 * 3 * 4).fill(255) };
  for (let i = 0; i < red.px.length; i += 4) {
    red.px[i] = 200;
    red.px[i + 1] = 16;
    red.px[i + 2] = 16;
  }
  const widePart = (scale, arg6) => ({
    op: 'drawEffect', child: 0, x: 10, y: 20, anchorWidth: 4, anchorHeight: 3,
    mode: 0x10, scale, effectParams: { arg4: 100, arg5: 100, arg6, arg7: 255, p8: 0 },
  });
  // MOVE (room-paint sweep): blends 0..17 and angles {0,90,180,270} are all
  // exact now (blend 5/7/10 decoded, 90/270 transpose proven) — the fallback
  // only fires for corpus-unreachable combos: blend > 17, other angles,
  // unknown flip bytes. Src-over approximation at the native box, flagged in
  // the audit — never a guessed formula.
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  const before = Uint8ClampedArray.from(lcd.px);
  const audit = paintEffectSlots(
    lcd.ctx,
    [{ slot: 0, id: 99, parts: [widePart(18, 0)] }],
    () => red,
  );
  assert.deepEqual(audit.fallback, ['0:wide-0-fallback-blend-18']);
  assert.equal(audit.wide[0].fallback, 'blend-18');
  assert.equal(audit.wide[0].blendName, null);
  assert.deepEqual(audit.wide[0].box, [10, 20, 4, 3]);
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [10, 20, 4, 3]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 10, 20), [200, 16, 16, 255]);
  // A 45-degree angle has no leaf mapping: same rule.
  const lcd2 = makeSoftwareCanvas(LCD_W, LCD_H);
  const audit2 = paintEffectSlots(
    lcd2.ctx,
    [{ slot: 0, id: 99, parts: [widePart(3, 45)] }],
    () => red,
  );
  assert.deepEqual(audit2.fallback, ['0:wide-0-fallback-angle-45-flip-16']);
  assert.equal(audit2.wide[0].fallback, 'angle-45-flip-16');
  assert.deepEqual(audit2.wide[0].box, [10, 20, 4, 3]);
  // An unknown flip byte: same rule.
  const lcd3 = makeSoftwareCanvas(LCD_W, LCD_H);
  const badFlip = { ...widePart(3, 0), mode: 0x07 };
  const audit3 = paintEffectSlots(
    lcd3.ctx,
    [{ slot: 0, id: 99, parts: [badFlip] }],
    () => red,
  );
  assert.deepEqual(audit3.fallback, ['0:wide-0-fallback-angle-0-flip-7']);
  assert.equal(audit3.wide[0].fallback, 'angle-0-flip-7');
});

test('rop2 effects paint: room 0 + op14 image + 50% overlay scores counts', () => {
  const { images, records, resolver, scenario } = loadPack2();
  const scene = scenario.byScene.get(scenario.firstSceneId);
  const bgName = backgroundName(scene.imageId);
  const bgRecord = records.get(bgName);
  const bgImg = images.get(bgRecord.imageIds[0]);
  const bg = decodeStaged(bgImg.src);
  const realMeta = realMetaFor(images, records);
  // First-park effect state, both slots live (frames from the VM oracle).
  const slots = [
    { id: 0, mot: 0, mode: 1, pos: 4, frame: 25, loaded: true },
    { id: 1, mot: 0, mode: 1, pos: 4, frame: 1, loaded: true },
  ];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  lcd.ctx.drawImage(bg, 0, 0);
  const bgOpaque = countAlpha(lcd.px, (a) => a === 255);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.equal(audit.slots, 2);
  assert.equal(audit.images, 2);
  assert.ok(audit.parts > 1);
  // S04-03: angle 180 parts now draw natively (GM_DrawImageBlendingRotateClip
  // @0x4b30c folds the flip and proceeds with transpose=0).
  assert.deepEqual(audit.skipped, []);
  assert.deepEqual(audit.fallback, []);
  // Slot 0's four multiply tiles are named in the audit; slot 1 mot 0 is the
  // empty cell (no wide entries).
  assert.equal(audit.wide.length, 4);
  for (const entry of audit.wide) {
    assert.equal(entry.slot, 0);
    assert.equal(entry.child, 0);
    assert.equal(entry.blend, 3);
    assert.equal(entry.blendName, 'multiply');
    assert.equal(entry.fallback, null);
  }
  const composedOpaque = countAlpha(lcd.px, (a) => a === 255);
  // Pinned union count: background + both slots, real staged pixels. Re-pin
  // only when staged art regenerates (same rule as the sprite-fidelity pins).
  // RE-PIN (opening-flower audit): 68231 -> 61087 is EXACTLY the two skipped
  // 180-degree quads (re-adding them through the preserved non-fx fold path
  // reproduces 68231; verified in the audit, not blind-pinned).
  assert.equal(audit.parts, 28); // slot 0 only; slot 1 mot 0 is the empty cell
  assert.equal(bgOpaque, 51139);
  // S04-03: all four multiply quads draw (including 180-degree row), bringing composed opaque count to 66039
  assert.equal(composedOpaque, 66039);
  // A 50%-alpha black overlay (ptone level 50, mode 0) is DM_FillRectAlphaRGB:
  // a 565 read-modify-write of the whole LCD (src/render/rop2/prim565.js) —
  // the RGB565 framebuffer has no alpha, so every pixel comes out opaque and
  // colors move toward black.
  const overlay = paintFadeOverlay(lcd.ctx, 0x000000, 50 / 100, LCD_W, LCD_H, 0);
  assert.deepEqual(overlay, { overlay: 'fade', color: 0, alpha: 0.5, mode: 0, w: LCD_W, h: LCD_H });
  assert.equal(countAlpha(lcd.px, (a) => a === 255), LCD_W * LCD_H);
  assert.equal(countAlpha(lcd.px, (a) => a > 0), LCD_W * LCD_H);
  // Ptone approximation audit: m!=0 records the mode (565-blend path).
  const approx = paintFadeOverlay(makeSoftwareCanvas(8, 8).ctx, 0x00e8196f, 1, 8, 8, 8);
  assert.equal(approx.mode, 8);
  // Mosaic over varied pixels: dims kept, block 2 visibly coarsens, audit cites.
  const before = Uint8ClampedArray.from(lcd.px);
  const mosaic = paintMosaicOverlay(lcd.ctx, 2, LCD_W, LCD_H, (w, h) => {
    const temp = makeSoftwareCanvas(w, h);
    return { canvas: temp, ctx: temp.ctx };
  });
  assert.deepEqual(mosaic, { overlay: 'mosaic', level: 2, w: LCD_W, h: LCD_H });
  assert.equal(lcd.width, LCD_W);
  assert.equal(lcd.height, LCD_H);
  let changed = 0;
  for (let i = 0; i < lcd.px.length; i += 4) {
    if (lcd.px[i] !== before[i] || lcd.px[i + 1] !== before[i + 1] || lcd.px[i + 2] !== before[i + 2]) changed += 1;
  }
  // RE-PIN (opening-flower audit): mosaic diff downstream of shifted centered tiles.
  // RE-PIN (primitives audit): 12443 -> 12074 is downstream of the 50% fade now
  // being the 565-exact DM_FillRectAlphaRGB (quantised pixels coarsen into
  // more equal neighbours); the mosaic path itself is unchanged.
  // RE-PIN (S04-03): 12074 -> 12082 downstream of 180-degree multiply tiles now drawing.
  assert.equal(changed, 12082);
});

function buildVmSession() {
  const mapsJson = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({
      ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings,
    });
  }
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  const resolver = createEvtSprResolver({
    containerNames: new Set(manifest.records.map((record) => record.name)),
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      if (!hex) return null;
      return parseSpriteRecord(Uint8Array.from(Buffer.from(hex, 'hex')), name);
    },
  });
  const session = new Rop2GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
    evtSprResolver: resolver,
  });
  return { scenario, session };
}

function driveVmToDialogue(session, limit = 500) {
  let ticks = 0;
  while (session.wait !== 'dialogue') {
    assert.ok(ticks < limit, `no dialogue park within ${limit} ticks (wait=${session.wait})`);
    assert.equal(session.wait === 'select' || session.wait === 'popup', false, `unexpected ${session.wait} wait`);
    session.tick();
    ticks += 1;
  }
  return ticks;
}

test('rop2 effects paint: park-89 frames paint audited multiply tiles (VM-driven)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);
  driveVmToDialogue(session);
  assert.equal(session.dialogue.textId, 88);
  session.advanceDialogue();
  driveVmToDialogue(session);
  // Textbox 89 is the reported one ("ppaeasa ... useumeul"): both slots still
  // loop mot 0 here (the op12 screen mots fire at later parks).
  assert.equal(session.dialogue.textId, 89);
  assert.equal(session.evtSpr[0].id, 0);
  assert.equal(session.evtSpr[0].mot, 0);
  assert.equal(session.evtSpr[1].id, 1);
  assert.equal(session.evtSpr[1].mot, 0);
  const plans = planEffectSlots(session.evtSpr, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  // Opening-real backdrop: the map-delete black fill.
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  paintMapDeleteFill(lcd.ctx, 0x000000, LCD_W, LCD_H);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  // S04-03: angle 180 parts now draw natively (GM_DrawImageBlendingRotateClip
  // @0x4b30c folds the flip and proceeds with transpose=0).
  assert.deepEqual(audit.skipped, []);
  assert.deepEqual(audit.fallback, []);
  assert.equal(audit.parts, plans[0].parts.length);
  // The audit names the child and blend of every wide part (4 entries: the
  // top-row multiply tiles plus the two natively-skipped bottom-row entries).
  assert.equal(audit.wide.length, 4);
  assert.deepEqual(audit.wide.map((entry) => [
    entry.slot, entry.child, entry.blend, entry.blendName, entry.alpha255,
  ]), [
    [0, 0, 3, 'multiply', 255],
    [0, 0, 3, 'multiply', 255],
    [0, 0, 3, 'multiply', 255],
    [0, 0, 3, 'multiply', 255],
  ]);
  assert.deepEqual(audit.wide.map((entry) => [entry.mirrorX, entry.mirrorY]), [
    [false, false], [true, false], [false, true], [true, true],
  ]);
  // In situ: the DRAWN tiles multiply over the narrow layer (they darken it —
  // the vignette — instead of painting grey). Recompute the full paint's tile
  // union from the narrow-only buffer + decoded tile bytes, per pixel.
  // (Never assert.deepEqual two full-frame buffers: the diff renderer OOMs.)
  const narrow = makeSoftwareCanvas(LCD_W, LCD_H);
  paintMapDeleteFill(narrow.ctx, 0x000000, LCD_W, LCD_H);
  const narrowPlans = plans.map((plan) => (
    plan.skipped ? plan : { ...plan, parts: plan.parts.filter((part) => part.op !== 'drawEffect') }
  ));
  paintEffectSlots(narrow.ctx, narrowPlans, makeResolveDecoded(realMeta));
  const tile = decodeStaged(realMeta(0)[0].src);
  const mul5 = (s, d) => Math.trunc((s * d) / 31);
  const up5 = (v) => (v << 3) | (v >> 2);
  const up6 = (v) => (v << 2) | (v >> 4);
  // S04-03: both rows draw (angle 180 folds flip and proceeds with transpose=0).
  const tileBoxes = [
    { bx: 85, by: 212, mx: false, my: false },
    { bx: 148, by: 212, mx: true, my: false },
    { bx: 85, by: 275, mx: false, my: true },
    { bx: 148, by: 275, mx: true, my: true },
  ];
  let modulated = 0;
  for (let y = 0; y < LCD_H; y += 1) {
    for (let x = 0; x < LCD_W; x += 1) {
      const holder = tileBoxes.find(({ bx, by }) => x >= bx && x < bx + 63 && y >= by && y < by + 63);
      const got = pixelAt(lcd.px, LCD_W, x, y);
      const ref = pixelAt(narrow.px, LCD_W, x, y);
      if (!holder) {
        assert.deepEqual(got, ref, `tile touched outside pixel (${x},${y})`);
        continue;
      }
      const u = holder.mx ? 62 - (x - holder.bx) : x - holder.bx;
      const v = holder.my ? 62 - (y - holder.by) : y - holder.by;
      const si = (v * 63 + u) * 4;
      assert.notEqual(tile.px[si + 3], 0, 'bug tile is fully opaque');
      const expected = [
        up5(mul5(tile.px[si] >> 3, ref[0] >> 3)),
        up6(mul5((tile.px[si + 1] >> 2) >> 1, (ref[1] >> 2) >> 1) << 1),
        up5(mul5(tile.px[si + 2] >> 3, ref[2] >> 3)),
        255,
      ];
      assert.deepEqual(got, expected, `in-situ multiply mismatch (${x},${y})`);
      if (got[0] !== ref[0] || got[1] !== ref[1] || got[2] !== ref[2]) modulated += 1;
    }
  }
  assert.ok(modulated > 0, 'tiles must modulate the narrow layer in this frame');
  // Across parks 89..93 the op12 screen mots go live: every wide entry stays
  // audited (child + blend named, never a fallback) and screen blends appear.
  const blends = new Set(audit.wide.map((entry) => entry.blend));
  for (const expected of [90, 91, 92, 93]) {
    session.advanceDialogue();
    driveVmToDialogue(session);
    assert.equal(session.dialogue.textId, expected);
    const parkPlans = planEffectSlots(session.evtSpr, {
      definition: (id) => resolver.definition(id),
      childMeta: realMeta,
      lcdW: LCD_W, lcdH: LCD_H,
      maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    });
    const parkLcd = makeSoftwareCanvas(LCD_W, LCD_H);
    paintMapDeleteFill(parkLcd.ctx, 0x000000, LCD_W, LCD_H);
    const parkAudit = paintEffectSlots(parkLcd.ctx, parkPlans, makeResolveDecoded(realMeta));
    assert.deepEqual(parkAudit.fallback, [], `unexpected fallback at park ${expected}`);
    for (const entry of parkAudit.wide) {
      assert.ok(Number.isInteger(entry.child), `park ${expected}: child named`);
      assert.ok(typeof entry.blendName === 'string', `park ${expected}: blend named`);
      assert.equal(entry.fallback, null);
      blends.add(entry.blend);
    }
  }
  assert.ok(blends.has(3), 'multiply tiles paint in the window');
  assert.ok(blends.has(4), 'op12 screen mots paint in the window');
});

test('rop2 effects paint: 90/270 transpose geometry + mirror table are exact', () => {
  // Synthetic 4x3 src: r5 = u+4 (down-column code), b5 = v+8 (across code),
  // g = 0. All pixels nonzero-565 (no key skips). Blend 0 copy + alpha 255
  // reads the mapping back byte-exact through the 565 round-trip.
  const sw = 4;
  const sh = 3;
  const px = new Uint8ClampedArray(sw * sh * 4);
  for (let v = 0; v < sh; v += 1) {
    for (let u = 0; u < sw; u += 1) {
      const i = (v * sw + u) * 4;
      px[i] = (u + 4) << 3;
      px[i + 1] = 0;
      px[i + 2] = (v + 8) << 3;
      px[i + 3] = 255;
    }
  }
  const img = { width: sw, height: sh, px };
  const upscale5 = (v) => (v << 3) | (v >> 2);
  const run = (flip, angle) => {
    const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(0,0,0)');
    // Native footprint at 100%: 3x4 top-left (drawSpriteCell boxW/boxH).
    const part = {
      op: 'drawEffect', child: 0, x: 10, y: 20, left: 10, top: 20,
      anchorWidth: 4, anchorHeight: 3, boxW: 3, boxH: 4,
      mode: flip, scale: 0, alpha255: 255, angle, transposed: true,
      effectParams: { arg4: 100, arg5: 100, arg6: angle, arg7: 255, p8: 0 },
    };
    const audit = paintEffectSlots(lcd.ctx, [{ slot: 0, id: 7, parts: [part] }], () => img);
    assert.deepEqual(audit.fallback, []);
    return lcd;
  };
  // 90, flip 0x10 -> (id,V): dst(X,Y) = src(u=Y, v=2-X).
  const lcd90 = run(0x10, 90);
  const filled = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(filled.ctx, LCD_W, LCD_H, 'rgb(0,0,0)');
  assert.deepEqual(changedBox(filled.px, lcd90.px, LCD_W, LCD_H), [10, 20, 3, 4]);
  assert.deepEqual(pixelAt(lcd90.px, LCD_W, 10, 20), [upscale5(4), 0, upscale5(10), 255]);
  assert.deepEqual(pixelAt(lcd90.px, LCD_W, 12, 23), [upscale5(7), 0, upscale5(8), 255]);
  // 270, flip 0x10 -> fold 0x0c -> (H,id): dst(X,Y) = src(u=3-Y, v=X).
  const lcd270 = run(0x10, 270);
  assert.deepEqual(changedBox(filled.px, lcd270.px, LCD_W, LCD_H), [10, 20, 3, 4]);
  assert.deepEqual(pixelAt(lcd270.px, LCD_W, 10, 20), [upscale5(7), 0, upscale5(8), 255]);
  assert.deepEqual(pixelAt(lcd270.px, LCD_W, 12, 23), [upscale5(4), 0, upscale5(10), 255]);
  // 90, flip 8 -> (H,V): dst(X,Y) = src(u=3-Y, v=2-X).
  const lcd90h = run(8, 90);
  assert.deepEqual(pixelAt(lcd90h.px, LCD_W, 10, 20), [upscale5(7), 0, upscale5(10), 255]);
  assert.deepEqual(pixelAt(lcd90h.px, LCD_W, 12, 23), [upscale5(4), 0, upscale5(8), 255]);
});

test('rop2 effects paint: blend 16 renders gray, alpha ignored', () => {
  const px = new Uint8ClampedArray([
    255, 255, 255, 255, 8, 0, 0, 255,
    0, 0, 0, 0, 200, 100, 50, 255,
  ]);
  const img = { width: 2, height: 2, px };
  const run = (alpha255) => {
    const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    const part = {
      op: 'drawEffect', child: 0, x: 10, y: 20, left: 10, top: 20,
      anchorWidth: 2, anchorHeight: 2, boxW: 2, boxH: 2,
      mode: 0x10, scale: 16, alpha255, angle: 0, transposed: false,
      effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: alpha255, p8: 0x40 },
    };
    const audit = paintEffectSlots(lcd.ctx, [{ slot: 0, id: 19, parts: [part] }], () => img);
    assert.deepEqual(audit.fallback, []);
    assert.equal(audit.wide[0].blendName, 'gray');
    return lcd;
  };
  // White -> sum 2000, gray8 250 -> (31,62,31) -> (255,251,255).
  // (8,0,0) -> sum 24, gray8 3 -> black, PAINTED (not a skip: the alpha-0
  // pixel keeps the backdrop instead). (200,100,50) -> sum 1048, gray8 131
  // -> r5 16, g6 32, b5 16 -> (132,130,132).
  const lcd = run(255);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 10, 20), [255, 251, 255, 255]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 11, 20), [0, 0, 0, 255]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 10, 21), [96, 96, 96, 255]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 11, 21), [132, 130, 132, 255]);
  // Alpha 0 does NOT no-op gray (no alpha slot on the gray path).
  const lcd0 = run(0);
  assert.deepEqual(pixelAt(lcd0.px, LCD_W, 10, 20), [255, 251, 255, 255]);
  assert.deepEqual(pixelAt(lcd0.px, LCD_W, 11, 21), [132, 130, 132, 255]);
});

test('rop2 effects paint: green lerp drops the dst-green LSB (odd backdrop)', () => {
  // src (8,4,8), blend 0, alpha 80 over backdrop (96,100,96): dG6 = 25
  // (odd) but the native term is (dG5<<1) = 24, so oG6 = (0+24*42)>>6 =
  // 15 -> 60 (the old dG6 read gives 16 -> 65).
  const img = { width: 1, height: 1, px: new Uint8ClampedArray([8, 4, 8, 255]) };
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,100,96)');
  const part = {
    op: 'drawEffect', child: 0, x: 10, y: 20, left: 10, top: 20,
    anchorWidth: 1, anchorHeight: 1, boxW: 1, boxH: 1,
    mode: 0x10, scale: 0, alpha255: 80, angle: 0, transposed: false,
    effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: 80, p8: 0 },
  };
  paintEffectSlots(lcd.ctx, [{ slot: 0, id: 7, parts: [part] }], () => img);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 10, 20), [66, 60, 66, 255]);
});

// S04-02: native EventMgr_drawEffSprite @0x3be48 draws the stored frame
// THEN advances (@0x3bf3c draw, @0x3bf40 store, @0x3bf60 increment).
// The port must snapshot drawnFrame before stepping, and planEffectSlots
// must use it. Similarly, EventMgr_drawFocusLine @0x3bb84 draws at
// @0x3bbe0 then increments at @0x3bbe4.
test('rop2 effects: stepEvtSprSlots snapshots drawnFrame before advancing (native draw-then-step order @0x3bf3c/@0x3bf40)', () => {
  const { resolver } = loadPack2();
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);
  driveVmToDialogue(session);
  // Both slots are now loaded and looping.
  const slot0 = session.evtSpr[0];
  assert.ok(slot0, 'slot 0 loaded');
  assert.ok(slot0.loaded, 'slot 0 loaded=true');
  // Record the frame before stepping.
  const frameBefore = slot0.frame & 0xff;
  // Step once.
  session.stepEvtSprSlots();
  // drawnFrame should be the pre-step frame.
  assert.equal(slot0.drawnFrame, frameBefore, 'drawnFrame snapshots the pre-step cell');
  // The stored frame should have advanced past the drawn frame.
  assert.notEqual(slot0.frame & 0xff, frameBefore, 'frame counter advances after snapshot');
  // planEffectSlots should use the snapshot for non-held slots.
  const plans = planEffectSlots(session.evtSpr, {
    definition: (id) => resolver.definition(id),
    childMeta: (id) => {
      const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
      const images = new Map(manifest.images.map((img) => [img.id, img]));
      const record = manifest.records.find((r) => r.name === effectImageRecordName(id));
      return record ? (record.imageIds || []).map((child) => ({ width: (images.get(child) || {}).width || 1, height: (images.get(child) || {}).height || 1, src: '', id: child })) : null;
    },
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  const p0 = plans.find((p) => p.slot === 0);
  assert.ok(p0 && !p0.skipped, 'slot 0 planned');
  assert.equal(p0.drawn, frameBefore, 'planEffectSlots draws the pre-step snapshot cell');
});

test('rop2 effects: stepFocusLine snapshots drawnFrame before advancing (native draw-then-step order @0x3bbe0/@0x3bbe4)', () => {
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);
  driveVmToDialogue(session);
  // Manually enable the focus line with a loadable resolver (SPR_CCTR has 5 frames).
  session.focusLine.active = true;
  session.focusLine.loaded = true;
  session.focusLine.frame = 0;
  session.focusLineResolver = { loadable: () => true, maxFrame: () => 4 };
  const frameBefore = session.focusLine.frame & 0xff;
  session.stepFocusLine();
  assert.equal(session.focusLine.drawnFrame, frameBefore,
    'focus line drawnFrame snapshots before step');
  assert.notEqual(session.focusLine.frame & 0xff, frameBefore,
    'focus line frame advances after snapshot');
});

// ORIGINAL-BUG P2-S03-09: EventMgr_Render @0x3fb08 calls drawScreenEffect at @0x3fbe8
// (pass 0), and if isTalkState == 1 (@0x3fbec), calls drawScreenEffect again at @0x3fde0
// (pass 1) before drawText @0x3fdf4.
test('rop2 effects: talk frames snapshot and composite double effect pass (ORIGINAL-BUG P2-S03-09 @0x3fbe8/@0x3fde0)', () => withStrictOriginalRoP2(() => {
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);
  driveVmToDialogue(session);
  const slot0 = session.evtSpr[0];
  assert.ok(slot0 && slot0.loaded, 'slot 0 loaded');
  assert.equal(session.isTalkState(), true, 'session is in talk state');

  slot0.frame = 0;
  const frameStart = slot0.frame & 0xff;
  session.advanceEvtSprFrame();
  // In talk state, slot stepped twice: drawnPasses has [frameStart, frameStart + 1]
  assert.ok(Array.isArray(slot0.drawnPasses), 'drawnPasses array recorded');
  assert.equal(slot0.drawnPasses.length, 2, 'talk state records 2 passes');
  assert.equal(slot0.drawnPasses[0], frameStart, 'pass 0 drawn frame');
  assert.equal(slot0.drawnPasses[1], (frameStart + 1) & 0xff, 'pass 1 drawn frame');
  assert.equal(slot0.frame & 0xff, (frameStart + 2) & 0xff, 'frame counter advanced twice');

  // Verify planEffectSlots supports both passes
  const { resolver } = loadPack2();
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const childMeta = (id) => {
    const record = manifest.records.find((r) => r.name === effectImageRecordName(id));
    return record ? (record.imageIds || []).map((child) => ({
      width: (images.get(child) || {}).width || 1, height: (images.get(child) || {}).height || 1, src: '', id: child,
    })) : null;
  };
  const plans0 = planEffectSlots(session.evtSpr, {
    definition: (id) => resolver.definition(id),
    childMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    passIndex: 0,
  });
  const plans1 = planEffectSlots(session.evtSpr, {
    definition: (id) => resolver.definition(id),
    childMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    passIndex: 1,
  });
  assert.equal(plans0[0].drawn, frameStart, 'plan 0 uses pass 0 frame');
  assert.equal(plans1[0].drawn, (frameStart + 1) & 0xff, 'plan 1 uses pass 1 frame');
}));

// S04-05: EventMgr_Render @0x3fb08 applies PTone over the complete event frame
// (@0x3fc30..0x3fc84 / @0x3fd94..0x3fdd8), AFTER drawText @0x3fdf4 and
// menu/popup chrome. Dialogue text, faces and frame must receive the tint.
test('rop2 effects: held PTone tints dialogue glyphs over the complete event frame (S04-05 @0x3fdf4/@0x3fc34)', () => {
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  // White dialogue glyph on canvas:
  lcd.ctx.fillStyle = '#ffffff';
  lcd.ctx.fillRect(50, 50, 10, 10);
  const before = pixelAt(lcd.px, LCD_W, 50, 50);
  assert.deepEqual(before, [255, 255, 255, 255]);

  // Apply held PTone mode 10, level 90, color 0x008000 (shipped scene 27 timeout):
  const ptoneState = { on: 1, mode: 10, level: 90, color: 0x008000, target: 100 };
  const audit = paintRoP2PTone(lcd.ctx, ptoneState, LCD_W, LCD_H);
  assert.equal(audit.overlay, 'fade');
  assert.equal(audit.mode, 10);

  const after = pixelAt(lcd.px, LCD_W, 50, 50);
  const r5 = after[0] >> 3;
  const g6 = after[1] >> 2;
  const b5 = after[2] >> 3;
  const w565 = (r5 << 11) | (g6 << 5) | b5;
  assert.equal(w565, 0xf79e, 'white glyph tinted to 565 0xf79e by PTone');
});

test('rop2 effects: host order renderRoom -> dialogue/overlays -> paintPTone defers tone to overlay full frame (S04-05 @0x3fdf4/@0x3fc30)', async () => {
  const order = [];
  let seenOpts = null;
  const fakeRoom = { actorBadge: false, title: null, dialogue: {} };
  const c = {
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { width: 240, height: 400, dataset: {} },
    state: createRop2HostState(),
    patchPolicy: null,
    renderer: { ctx: {} },
    rop2: {
      menuLoading: null,
      paintingEnteredEventBeforeMenu: false,
      snapshot: () => ({ error: null, wait: 'dialogue', dialogue: { rawText: 'hello', page: 0 } }),
      session: {
        snapshot: () => ({ error: null, wait: 'dialogue', dialogue: { rawText: 'hello', page: 0 } }),
        dialogueRevealed: 5, funcQueue: [], selectRetiredThisFrame: false,
      },
      renderRoom: async (opts) => { seenOpts = opts; order.push('renderRoom'); return fakeRoom; },
      ensureDialogueArt: async () => {},
      paintDialogue: () => {
        order.push('paintDialogue');
        return { drawn: 1, pageIndex: 0, pageCount: 1, hasMore: false, penColor: '#ffffff' };
      },
      paintPTone: () => order.push('paintPTone'),
      paintSelect: () => order.push('paintSelect'),
      dialogueRevealState: () => ({ armed: false, page: 0, pageCount: 1 }),
      primeFrameArt: () => {},
    },
  };
  c.state.session.hfPen = { color: '#4c4c4c' };
  c.state.session.gameStarted = true;
  c.state.session.host = {
    title: { mounted: () => false },
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
    select: { invalidate: () => {} },
    acquisition: { invalidate: () => {} },
  };
  c.state.menu.active = { isOpen: () => false };
  c.paintRop2Overlays = () => order.push('paintRop2Overlays');
  c.paintRop2RoomTimerHud = () => {};
  c.paintRop2WorldSavePopupHud = () => {};
  c.publishRop2BandAudit = () => {};
  await rop2RepaintNow(c, { scheduled: false });
  // S11-05 adds the optional frameOwnerHold flag for the confirming GameFrame
  // pass; gameFrame/ptone ownership is unchanged.
  assert.equal(seenOpts.ptone, false, 'rop2RepaintNow defers PTone during renderRoom with ptone: false');
  assert.equal(seenOpts.gameFrame, true, 'the GameFrame room pass paints under no QuickMenu');
  assert.deepEqual(order, ['renderRoom', 'paintDialogue', 'paintRop2Overlays', 'paintPTone'],
    'host order: renderRoom -> dialogue -> overlays -> paintPTone');
});

// ORIGINAL-BUG P2-S04-06: Map_setToneAlpha @0x5cd7c and Map_drawMap @0x60400 pass
// tone alpha to DM_FillRectBlendingAlphaRGB @0x34024 without a zero-alpha guard.
// Fixed-point weights 31/62 still darken destination channels and drop the low green
// bit at alpha=0 (565 destination 0x5ab5 becomes 0x5274).
test('rop2 effects: zero-alpha camera tone darkens framebuffer (ORIGINAL-BUG P2-S04-06 @0x60400/@0x34024)', () => withStrictOriginalRoP2(() => {
  const lcd = makeSoftwareCanvas(1, 1);
  // 565 0x5ab5 (R=11, G=21, B=21) expanded to 8-bit:
  lcd.px[0] = 90;
  lcd.px[1] = 85;
  lcd.px[2] = 173;
  lcd.px[3] = 255;
  const before = pixelAt(lcd.px, 1, 0, 0);
  const wBefore = ((before[0] >> 3) << 11) | ((before[1] >> 2) << 5) | (before[2] >> 3);
  assert.equal(wBefore, 0x5ab5, 'initial pixel is 565 0x5ab5');

  const audit = paintCameraFxOverlay(lcd.ctx, {
    kind: 'tone', exact: true, box: [0, 0, 1, 1], color: 0xffffff, alpha255: 0, mode: 4,
  });
  assert.equal(audit.overlay, 'tone');

  const after = pixelAt(lcd.px, 1, 0, 0);
  const wAfter = ((after[0] >> 3) << 11) | ((after[1] >> 2) << 5) | (after[2] >> 3);
  assert.equal(wAfter, 0x5274, 'nominal alpha 0 darkens 0x5ab5 to 0x5274 due to fixed-point weights 31/62');
}));

// S04-V02: SP_loadSprite @0x72440 called by EventMgr_loadEvtSpr @0x3e878
// unconditionally resets the counter at slot+0x44 to 0 (@0x72a1c mov r3, #0; strb r3, [r0, #0x38]).
// Reused or reloaded effect slots must restart their counter at 0 instead of inheriting stale frames.
test('rop2 effects: loadEvtSpr resets frame counter to zero unconditionally (S04-V02 @0x3e878/@0x72a1c)', () => {
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);

  // Load effect 1 into slot 0
  session.loadEvtSpr(1, 0, 1, 4);
  assert.equal(session.evtSpr[0].frame, 0, 'initial frame is 0');

  // Advance frame to 10
  session.evtSpr[0].frame = 10;
  session.evtSprCount = 0; // simulate slot being freed/reset for reload

  // Reload slot 0 with effect 24
  session.loadEvtSpr(24, 0, 0, 4);
  assert.equal(session.evtSpr[0].frame, 0, 'reloaded slot restarts frame at 0, not stale 10');
});

// S04-01: SP_drawSprite's narrow-part path @0x72228-0x722f0 takes the render
// type ((b0>>5)&3) to the DM_DrawImageMirror flip word: type 1 -> 8
// (@0x7227c `cmp #1` / @0x72280 `moveq r0,#8`), type 2/3 -> 4 (@0x72284
// `movne r0,#4`), then `bl DM_DrawImageMirror` @0x722f0 with the same
// anchor 0x12 box (@0x7228c). GM_DrawImageMirrorClip565's leaves walk the
// opposite sample order inside that box: flip 8 @0x51d84 (H, dst ptr -=2),
// flip 4 @0x51c88 (V, rows start at height-1). EVT_02 is the only shipped
// effect sprite with such parts (20 of them, all in the op63 udada flash);
// the EvtSpr painter rendered every narrow part with a plain blit.
test('rop2 effects paint: narrow type-1/2 parts blit mirrored about their own box (S04-01 @0x72274-0x722f0)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const planCell = (frame) => planEffectSlots(
    [{ id: 2, mot: 0, mode: 1, pos: 4, frame, loaded: true }, null],
    {
      definition: (id) => resolver.definition(id),
      childMeta: realMeta,
      lcdW: LCD_W, lcdH: LCD_H,
      maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    },
  );
  const paintOnePart = (part) => {
    const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
    const audit = paintEffectSlots(lcd.ctx, [{ slot: 0, id: 2, parts: [part] }], makeResolveDecoded(realMeta));
    assert.deepEqual(audit.skipped, []);
    assert.deepEqual(audit.wide, []);
    return lcd;
  };
  // Source-over the transparent oracle canvas: alpha-0 samples are skipped,
  // everything else lands at its (possibly mirrored) sample.
  const expectSource = (img, u, v) => {
    const i = (v * img.width + u) * 4;
    const a = img.px[i + 3];
    if (a === 0) return [0, 0, 0, 0];
    return [Math.round((img.px[i] * a) / 255), Math.round((img.px[i + 1] * a) / 255), Math.round((img.px[i + 2] * a) / 255), a];
  };
  const checkPart = (part, axis) => {
    const img = decodeStaged(realMeta(2)[part.child].src);
    const lcd = paintOnePart(part);
    assert.equal(part.width, img.width);
    assert.equal(part.height, img.height);
    let keyPixels = 0;
    let movedPixels = 0;
    for (let v = 0; v < img.height; v += 1) {
      for (let u = 0; u < img.width; u += 1) {
        const su = axis === 'h' ? img.width - 1 - u : u;
        const sv = axis === 'v' ? img.height - 1 - v : v;
        const expected = expectSource(img, su, sv);
        const got = pixelAt(lcd.px, LCD_W, part.left + u, part.top + v);
        assert.deepEqual(got, expected,
          `part op=${part.op} mode=${part.mode} child=${part.child} (${u},${v})`);
        if (expected[3] === 0) keyPixels += 1;
        const plain = expectSource(img, u, v);
        if (plain[0] !== expected[0] || plain[1] !== expected[1] || plain[2] !== expected[2] || plain[3] !== expected[3]) movedPixels += 1;
      }
    }
    assert.ok(keyPixels > 0, `child ${part.child} must keep its key pixels (zero-skip)`);
    assert.ok(movedPixels > 0, `child ${part.child} must be asymmetric so the mirror is observable`);
  };
  // Cell 1 (mot 0) carries six mirrored narrow parts: t1 children (flip 8) and
  // t2 children (flip 4).
  const cell1 = planCell(1);
  assert.equal(cell1[0].drawnCell, 1);
  const mirrored = cell1[0].parts.filter((part) => part.op === 'drawImageMirror');
  assert.equal(mirrored.length, 6);
  assert.deepEqual(mirrored.map((part) => part.mode), [8, 8, 4, 4, 8, 8]);
  checkPart(mirrored[0], 'h'); // type 1: flip 8 (horizontal)
  assert.equal(mirrored[0].mirror, true);
  checkPart(mirrored[2], 'v'); // type 2: flip 4 (vertical)
  // Type-0 narrow parts keep the plain DM_DrawImage blit (flip word 0x10 at
  // 0x72360-0x72364) — only the mirror types flip.
  const cell0 = planCell(0);
  const plainPart = cell0[0].parts.find((part) => part.op === 'drawImage');
  assert.ok(plainPart, 'cell 0 has a plain narrow part');
  const plainImg = decodeStaged(realMeta(2)[plainPart.child].src);
  const plainLcd = paintOnePart(plainPart);
  for (let v = 0; v < plainImg.height; v += 1) {
    for (let u = 0; u < plainImg.width; u += 1) {
      assert.deepEqual(pixelAt(plainLcd.px, LCD_W, plainPart.left + u, plainPart.top + v),
        expectSource(plainImg, u, v), `plain narrow part (${u},${v})`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-repaint-asset-outage.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-repaint-asset-outage", async () => {
async function withOutageClock(startMs, fn) {
  // The retry gate reads the injected c.nowMs wall clock (readRop2WallMs), so
  // no global Date.now patch is needed; only the 50ms slice quantum is staged.
  let now = startMs;
  const prevSliceMs = getRoP2FrameSliceMs();
  setRoP2FrameSliceMs(50);
  try {
    return await fn({ now: () => now, advance: (ms) => { now += ms; } });
  } finally {
    setRoP2FrameSliceMs(prevSliceMs);
  }
}

async function flushPaint(c) {
  await c.state.frame.repaintChain.catch(() => null);
  await new Promise((done) => { setTimeout(done, 0); });
}

async function stepSlices(c, clock, count, act) {
  for (let i = 0; i < count; i += 1) {
    clock.advance(50);
    await act(i);
    await flushPaint(c);
  }
}

async function runUntilRecovered(c, clock, startMs, act, done) {
  for (let i = 0; i < 160; i += 1) {
    clock.advance(50);
    await act();
    await flushPaint(c);
    if (done()) return clock.now() - startMs;
  }
  return null;
}

function outageRoom() {
  return {
    mapId: 0, spritesDrawn: 1, partsDrawn: 1, bgW: 240, bgH: 400, mapDeleted: false, cellsAdvanced: false, actorBadge: false,
    mapFade: { overlay: 'none', alpha: 0 }, camFx: { hidden: false, state: 0, overlays: [] }, title: null, hudBand: null, cursor: null,
    fx: { slots: 0, images: 0, parts: 0, skipped: [], wide: [], fallback: [] },
  };
}

// Drive the REAL inner repaint (rop2RepaintNow) by failing the actual room
// load, exactly like a renderer image outage — never by replacing
// c.rop2RepaintNow, which would bypass the production retry gate.
function outageRenderRoom(state) {
  return async () => {
    state.calls += 1;
    if (!state.online) throw new Error('renderer: cannot load /assets2/images/example.png');
    state.paints += 1;
    return outageRoom();
  };
}

function makeOutageContext(noop) {
  const ctx = {
    canvas: { width: 240, height: 400 }, width: 240, height: 400,
    globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
    textAlign: 'left', textBaseline: 'top', font: '',
    measureText: () => ({ width: 10 }),
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
  };
  for (const m of ['save', 'restore', 'beginPath', 'rect', 'roundRect', 'clip', 'translate', 'scale', 'rotate', 'moveTo', 'lineTo', 'closePath', 'stroke', 'fill', 'clearRect', 'setTransform', 'fillRect', 'strokeRect', 'drawImage', 'fillText', 'putImageData']) ctx[m] = noop;
  return ctx;
}

function makeOutageHost({
  nowMs, wait = 'dialogue',
  dialogue = { textId: 88, rawText: '첫 장면 대사입니다.', mode: 0, opcode: 37 },
  scenePaintPending = () => false, advanceRoomTick = () => true, renderRoom = null, paintDialogue = null,
} = {}) {
  const noop = () => {};
  const patchPolicy = createRoP2PatchPolicy({ mode: 'patched' });
  const canvas = { width: 240, height: 400, dataset: {} };
  const primes = [];
  const session = {
    wait, dialogue, mapId: 0, rop2RoomId: 0, effects: [], funcQueue: [], gameFrameCount: 0,
    loaderGeneration: 1, op21HandoffFrame: false,
    skipping: false, selectRetiredThisFrame: false, dialogueRevealed: 0, error: null,
    game: {
      titleBannerStep: -1, timer2: { loaded: false, limitMs: 0, elapsedMs: 0, paused: false },
      doors: [], zones: [], edgeMap: [], pendingBagPickups: [], itemSlots: [],
      spriteMotions: {}, useData: [-1, -1, -1], cursorType: 0,
    },
    tick() { session.gameFrameCount += 1; },
    stepMainFrame() { session.gameFrameCount += 1; },
    setWallClockNow: noop, clearPreSteppedMainFrame: noop, preStepMainFrameForEventSlice: noop,
    accruePlayTime: noop, accrueChapterTime: noop, pauseGameTimer: noop,
    lastClockAnchors: () => null,
    snapshot() {
      return { error: session.error, wait: session.wait, dialogue: session.dialogue, mapId: session.mapId, queue: session.funcQueue, skipping: session.skipping, selectRetiredThisFrame: session.selectRetiredThisFrame, op21HandoffFrame: session.op21HandoffFrame };
    },
    requestDialogueAdvance() { session.wait = null; session.dialogue = null; return true; },
    advanceDialogue() { session.wait = null; session.dialogue = null; },
  };
  const ctx = makeOutageContext(noop);
  const c = {
    GAME_PACK: { id: 2 }, INSPECT: false, canvas, doc: null, win: null, ports: null,
    eventLogicalPoint: () => null, fetchJson: async () => null,
    gate: { isCurrent: () => true }, token: 'rop2-outage', isPrimaryPointerButton: () => true,
    locationHref: () => 'http://localhost/?game=2', locationSearch: () => '', mkButton: () => null,
    notify: noop, nowMs, patchPolicy,
    renderer: { ctx, presentation: null, present: () => true },
    reportError: noop, restoreActivePolicy: noop,
    rop2: {
      session, menuLoading: null, paintingEnteredEventBeforeMenu: false,
      noteDialogueArt: noop, dialogueInputBlocked: () => false,
      isScenePaintPending: () => scenePaintPending(), advanceRoomTick: () => advanceRoomTick(),
      completeDialogueReveal: () => 'none', turnDialoguePage: () => 'close',
      dialogueRevealState: () => ({ armed: false, page: 0, pageCount: 1, lastKey: null }),
      primeFrameArt: noop, syncSceneFromVm: noop, paintPTone: noop, paintSelect: noop,
      clearPreRenderDispatch: noop, capturePreRenderDispatch: noop,
      tickGameFrameSitu: () => false, takeRoomCursorOkDone: () => false, roomCursorOkBusy: () => false,
      renderRoom: async (opts) => (renderRoom ? renderRoom(opts) : outageRoom()),
      primeLoadedScene: () => { let resolve; let reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); primes.push({ promise, resolve, reject }); return promise; },
      ensureDialogueArt: async () => {},
      paintDialogue: (rawText, opts) => (paintDialogue
        ? paintDialogue(rawText, opts)
        : { drawn: 1, pageIndex: 0, pageCount: 1, hasMore: false, penColor: '#ffffff' }),
      bankView: () => ({ mapId: session.mapId, wait: session.wait }),
      pack2: {
        manifest: { recordByName: new Map(), imageById: new Map() }, sprites: { raw: { sprites: [] } },
        scenario: { byScene: new Map([[0, { sceneId: 0, roomId: 0, imageId: 0, header: { scene: 0 }, sprites: [] }]]) }, imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
      },
    },
    rop2Hud: { eventZones: { left: { x0: 0, x1: 40, y0: 383, y1: 398 }, right: { x0: 198, x1: 238, y0: 383, y1: 398 } } },
    rop2Status: noop, sessionAbort: new AbortController(), setMarginTapHandler: noop,
    startBtn: null, newcycleBtn: null, state: createRop2HostState({ patchPolicy }),
  };
  c.sessionSignal = c.sessionAbort.signal;
  c.state.session.gameStarted = true;
  installRop2HostStack(c);
  const lane = (extra = {}) => ({ tick() {}, paint() {}, ...extra });
  c.state.session.host = {
    title: lane({ status: () => ({ mounted: false, phase: 'exited' }), mount: noop, unmount: noop, dismiss: noop }),
    select: lane({ invalidate: noop, status: () => ({ mounted: false }) }),
    acquisition: lane({ invalidate: noop, status: () => ({ mounted: false }) }),
    gameover: lane({ stepFrame: noop, status: () => ({ mounted: false }) }),
    credits: lane({ stepFrame: noop, status: () => ({ mounted: false }) }),
    audio: { noteGesture: noop, handle: noop, suspend: noop, resume: noop },
    saves: { mount: noop }, pendingLoadWhat3: null, pendingLoadWhat5: false,
  };
  c.state.session.collectionHub = lane({ status: () => ({ mounted: false, artPending: false }) });
  return { c, session, primes };
}

test('asset outage: room game-slice repaint failure bounds 50ms slice retries <= 2 in 600ms, auto-recovers after >=1s, and resumes play', async () => {
  await withOutageClock(10000, async (clock) => {
    const room = { online: false, calls: 0, paints: 0 };
    const { c, session } = makeOutageHost({
      nowMs: clock.now, advanceRoomTick: () => true, renderRoom: outageRenderRoom(room),
    });
    const slice = () => c.rop2GameSlice(50);

    c.rop2GameSlice(50);
    await flushPaint(c);
    assert.equal(room.calls, 1, 'initial slice attempts the room repaint once');
    assert.equal(room.paints, 0);
    assert.match(c.canvas.dataset.rop2HostError || '', /cannot load \/assets2\/images\/example\.png/, 'image failure is recorded as the host error');

    await stepSlices(c, clock, 12, slice);
    assert.ok(room.calls >= 1 && room.calls <= 2, `inner room loads bounded <= 2 over first 600ms following failure (got ${room.calls})`);
    assert.equal(room.paints, 0);

    await stepSlices(c, clock, 8, slice);
    assert.ok(room.calls <= 3, `no runaway repeated loads over 1s outage (got ${room.calls})`);

    room.online = true;
    const recoveredAt = await runUntilRecovered(c, clock, 10000, slice, () => room.paints > 0);
    assert.ok(room.paints >= 1, 'auto retry succeeds once art becomes available');
    assert.ok(recoveredAt !== null && recoveredAt >= 1000, `auto retry succeeded at ${recoveredAt}ms (>= 1000ms)`);
    assert.equal(c.canvas.dataset.rop2HostError || '', '', 'stale image host error is cleared after repaint succeeds');

    const beforeResume = room.calls;
    assert.equal(rop2AdvanceDialogueTap(c), 'close', 'dialogue advances once room art recovers');
    assert.equal(session.wait, null, 'dialogue closes back to idle room');
    await c.rop2RepaintAfterTap();
    await flushPaint(c);
    assert.equal(room.calls, beforeResume + 1, 'post-recovery tap repaint is not throttled');

    clock.advance(50);
    c.rop2GameSlice(50);
    await flushPaint(c);
    assert.ok(room.calls >= beforeResume + 2, 'resumed room slice renders immediately');

    const beforeSteady = room.calls;
    await stepSlices(c, clock, 4, slice);
    assert.equal(room.calls, beforeSteady + 4, 'healthy post-recovery 50ms slices repaint without throttling');
  });
});

test('asset outage: real rop2RepaintScheduled and rop2RepaintAfterTap enforce shared backoff and recover cleanly', async () => {
  await withOutageClock(20000, async (clock) => {
    const room = { online: false, calls: 0, paints: 0 };
    const { c, session } = makeOutageHost({
      nowMs: clock.now, advanceRoomTick: () => false, renderRoom: outageRenderRoom(room),
    });
    const scheduled = async () => { await rop2RepaintScheduled(c).catch(() => null); };

    await scheduled();
    await flushPaint(c);
    assert.equal(room.calls, 1);
    assert.equal(room.paints, 0);

    await stepSlices(c, clock, 12, async (i) => {
      await scheduled();
      if (i === 5) await rop2RepaintAfterTap(c).catch(() => null);
    });
    assert.ok(room.calls >= 1 && room.calls <= 2, `scheduled + tap repaints bounded <= 2 over first 600ms following failure (got ${room.calls})`);
    assert.equal(room.paints, 0);

    await stepSlices(c, clock, 8, scheduled);
    assert.ok(room.calls <= 3, `no runaway scheduled retries over 1s outage (got ${room.calls})`);

    const beforeSceneSwap = room.calls;
    session.mapId = 1;
    await scheduled();
    await flushPaint(c);
    assert.equal(room.calls, beforeSceneSwap + 1, 'replacing the scene clears stale retry backoff and retries immediately');

    room.online = true;
    const recoveredAt = await runUntilRecovered(c, clock, 20000, scheduled, () => room.paints > 0);
    assert.ok(room.paints >= 1, 'scheduled repaint auto-recovers once art is available');
    assert.ok(recoveredAt !== null && recoveredAt >= 1000, `scheduled recovery at ${recoveredAt}ms`);

    const beforeHealthy = room.calls;
    for (let i = 0; i < 4; i += 1) {
      await rop2RepaintScheduled(c);
      await rop2RepaintAfterTap(c);
      await flushPaint(c);
    }
    assert.equal(room.calls, beforeHealthy + 8, 'healthy repeated scheduled/tap repaints are not throttled after recovery');
  });
});

test('asset outage: isScenePaintPending gate avoids retry storm on offline room load / Continue and unlocks on recovery', async () => {
  await withOutageClock(30000, async (clock) => {
    const room = { online: false, calls: 0, paints: 0 };
    const { c, session } = makeOutageHost({
      nowMs: clock.now, wait: null, dialogue: null,
      scenePaintPending: () => room.paints === 0, advanceRoomTick: () => false,
      renderRoom: outageRenderRoom(room),
    });
    const slice = () => c.rop2GameSlice(50);

    c.rop2GameSlice(50);
    await flushPaint(c);
    assert.equal(room.calls, 1);
    assert.equal(room.paints, 0);
    assert.equal(session.gameFrameCount, 0, 'VM stays held while initial room art fails');
    assert.equal(c.state.frame.scenePaintInFlight, false, 'scenePaintInFlight clears after failure');

    await stepSlices(c, clock, 12, slice);
    assert.ok(room.calls >= 1 && room.calls <= 2, `pending scene paint retries bounded <= 2 over first 600ms (got ${room.calls})`);
    assert.equal(room.paints, 0);
    assert.equal(session.gameFrameCount, 0);

    await stepSlices(c, clock, 8, slice);
    assert.ok(room.calls <= 3);

    room.online = true;
    await runUntilRecovered(c, clock, 30000, slice, () => room.paints > 0 && session.gameFrameCount > 0);
    assert.ok(room.paints > 0, 'auto retry completes pending room paint once art returns');
    assert.ok(session.gameFrameCount > 0, 'VM frame slices resume once room paint completes');
  });
});

test('asset outage: real rop2RepaintNow with failing renderRoom recovers dialogue paint and clears stale rop2HostError', async () => {
  await withOutageClock(40000, async (clock) => {
    const room = { online: false, calls: 0, paints: 0 };
    let dialoguePaints = 0;
    const { c, session } = makeOutageHost({
      nowMs: clock.now, advanceRoomTick: () => true,
      renderRoom: outageRenderRoom(room),
      paintDialogue: () => {
        dialoguePaints += 1;
        return { drawn: 1, pageIndex: 0, pageCount: 1, hasMore: false, penColor: '#ffffff' };
      },
    });
    const frame = async () => { await c.rop2FrameOwnerOnce(clock.now()); };
    c.canvas.dataset.rop2HostError = 'unrelated diagnostic';

    await frame();
    await flushPaint(c);
    assert.equal(room.calls, 1);
    assert.equal(dialoguePaints, 0, 'dialogue must not paint over failed room render');
    assert.equal(c.canvas.dataset.rop2HostError, 'unrelated diagnostic', 'image failure does not overwrite an unrelated diagnostic');

    await stepSlices(c, clock, 12, frame);
    assert.ok(room.calls >= 1 && room.calls <= 2, `real frame owner renderRoom calls bounded <= 2 over first 600ms (got ${room.calls})`);
    assert.equal(dialoguePaints, 0);

    await stepSlices(c, clock, 8, frame);
    assert.ok(room.calls <= 3);

    room.online = true;
    await runUntilRecovered(c, clock, 40000, frame, () => dialoguePaints > 0);
    assert.ok(dialoguePaints >= 1, 'reconnect auto-retry paints dialogue after room loads');
    assert.equal(c.canvas.dataset.rop2DialogueState, 'held');
    assert.equal(c.canvas.dataset.rop2HostError, 'unrelated diagnostic', 'recovery clears only its own stale error, not an unrelated diagnostic');

    assert.equal(rop2AdvanceDialogueTap(c), 'close', 'player can advance dialogue after recovery');
    assert.equal(session.wait, null);
    clock.advance(50);
    const beforeResumeFrame = room.calls;
    await frame();
    await flushPaint(c);
    assert.ok(room.calls >= beforeResumeFrame + 1, 'resumed room frame renders immediately');

    clock.advance(50);
    const beforeSteadyFrame = room.calls;
    await frame();
    await flushPaint(c);
    assert.equal(room.calls, beforeSteadyFrame + 1, 'steady resumed room frame renders 1:1');
  });
});

test('healthy repeated repaints are not throttled and ordinary unrelated errors propagate without asset backoff', async () => {
  await withOutageClock(50000, async (clock) => {
    let drawCalls = 0;
    const { c, session } = makeOutageHost({ nowMs: clock.now, advanceRoomTick: () => true });
    c.rop2RepaintNow = async () => {
      drawCalls += 1;
      return session.snapshot();
    };

    for (let i = 0; i < 5; i += 1) {
      await rop2RepaintAfterTap(c);
      await rop2RepaintScheduled(c);
    }
    assert.equal(drawCalls, 10, 'consecutive healthy repaints run 1:1 without throttling');

    await stepSlices(c, clock, 10, () => c.rop2GameSlice(50));
    assert.equal(drawCalls, 20, 'healthy 50ms slices run 1:1 without throttling');
  });

  await withOutageClock(60000, async (clock) => {
    let failUnrelated = true;
    let drawCalls = 0;
    const { c, session } = makeOutageHost({ nowMs: clock.now, advanceRoomTick: () => false });
    // Ordinary non-image errors stay at the public queue boundary: the queue
    // must propagate them (no asset backoff, no masking).
    c.rop2RepaintNow = async () => {
      drawCalls += 1;
      if (failUnrelated) throw new Error('unexpected render invariant');
      return session.snapshot();
    };

    await assert.rejects(() => rop2RepaintAfterTap(c), /unexpected render invariant/);
    await assert.rejects(() => rop2RepaintScheduled(c), /unexpected render invariant/);
    assert.equal(drawCalls, 2, 'unrelated errors are never throttled between calls');

    clock.advance(50);
    failUnrelated = false;
    await rop2RepaintAfterTap(c);
    await rop2RepaintScheduled(c);
    assert.equal(drawCalls, 4, 'healthy repaints immediately after unrelated errors are not throttled');
  });
});

test('asset retry input: center tap on waiting dialogue during retry notice is inert and fresh tap advances after reconnect', async () => {
  await withOutageClock(70000, async (clock) => {
    const room = { online: false, calls: 0, paints: 0 };
    const { c, session } = makeOutageHost({
      nowMs: clock.now, advanceRoomTick: () => true, renderRoom: outageRenderRoom(room),
    });
    const slice = () => c.rop2GameSlice(50);
    const dialogueBefore = session.dialogue;
    c.rop2GameSlice(50);
    await flushPaint(c);
    assert.equal(room.calls, 1);
    assert.ok(c.canvas.dataset.rop2ScenePaintRetry, 'renderer cannot-load established the web retry notice');
    assert.equal(session.wait, 'dialogue');

    await c.routeRoP2LogicalTap(120, 200);
    assert.equal(session.wait, 'dialogue', 'tap on the retry notice does not advance dialogue during failure');
    assert.equal(session.dialogue, dialogueBefore);
    assert.equal(c.state.input.deferredInputs.length, 0, 'retry-notice tap is not queued as future gameplay');

    await stepSlices(c, clock, 3, slice);
    assert.equal(session.wait, 'dialogue');
    assert.equal(c.state.input.deferredInputs.length, 0);

    room.online = true;
    await runUntilRecovered(c, clock, 70000, slice, () => room.paints > 0);
    assert.ok(room.paints > 0, 'retry repaint recovers the dialogue room after reconnect');
    await stepSlices(c, clock, 3, slice);
    assert.equal(session.wait, 'dialogue', 'no hidden replay advances dialogue after reconnect');
    assert.equal(session.dialogue, dialogueBefore);
    assert.equal(c.state.input.deferredInputs.length, 0);

    await c.routeRoP2LogicalTap(120, 200);
    await stepSlices(c, clock, 2, slice);
    assert.equal(session.wait, null, 'first fresh center tap after recovery advances dialogue normally');
  });
});

test('asset retry input: keyboard 3 and bottom key tap during idle retry notice are inert, fresh bottom tap latches after reconnect', async () => {
  await withOutageClock(80000, async (clock) => {
    const room = { online: false, calls: 0, paints: 0 };
    const { c, session } = makeOutageHost({
      nowMs: clock.now, wait: null, dialogue: null,
      scenePaintPending: () => room.paints === 0, advanceRoomTick: () => false,
      renderRoom: outageRenderRoom(room),
    });
    const slice = () => c.rop2GameSlice(50);
    c.rop2GameSlice(50);
    await flushPaint(c);
    assert.equal(room.calls, 1);
    assert.ok(c.canvas.dataset.rop2ScenePaintRetry, 'renderer cannot-load established the web retry notice');
    const latch = c.state.input.keyLatch;
    const codeBefore = latch.code;
    assert.equal(latch.touch, null);

    handleRop2Keydown(c, { key: '3', target: null, preventDefault() {}, stopPropagation() {} });
    await c.routeRoP2LogicalTap(92, 381);
    assert.equal(c.state.input.deferredInputs.length, 0, 'retry-notice key/bottom inputs are not queued as future gameplay');
    assert.equal(latch.touch, null, 'retry-notice inputs do not latch a touch during failure');
    assert.equal(latch.code, codeBefore, 'retry-notice inputs do not latch a key during failure');
    assert.equal(session.wait, null);

    room.online = true;
    await runUntilRecovered(c, clock, 80000, slice, () => room.paints > 0);
    assert.ok(room.paints > 0, 'retry repaint recovers the idle room after reconnect');
    await stepSlices(c, clock, 3, slice);
    assert.equal(c.state.input.deferredInputs.length, 0);
    assert.equal(latch.touch, null, 'no hidden replay latches the bottom tap after reconnect');
    assert.equal(latch.code, codeBefore, 'no hidden replay latches key 3 after reconnect');

    await c.routeRoP2LogicalTap(92, 381);
    assert.deepEqual(latch.touch, { x: 92, y: 381 }, 'first fresh bottom tap after recovery latches normally');
  });
});

test('asset retry input control: ordinary pending first paint without error still defers and replays center tap', async () => {
  await withOutageClock(90000, async (clock) => {
    let pending = true;
    const { c, session } = makeOutageHost({
      nowMs: clock.now, advanceRoomTick: () => true, scenePaintPending: () => pending,
    });
    const slice = () => c.rop2GameSlice(50);
    assert.equal(c.state.frame.scenePaintRetry, null, 'no retry record on a healthy pending paint');
    await c.routeRoP2LogicalTap(120, 200);
    assert.equal(c.state.input.deferredInputs.length, 1, 'healthy pending-paint tap is parked in the FIFO');
    assert.equal(session.wait, 'dialogue', 'parked tap does not advance before the paint lands');
    pending = false;
    await stepSlices(c, clock, 3, slice);
    assert.equal(c.state.input.deferredInputs.length, 0, 'parked tap is replayed once the paint lands');
    assert.equal(session.wait, null, 'replayed healthy tap advances dialogue exactly once');
  });
});
function trackRetryPopups(c) {
  const calls = [];
  const orig = c.paintRop2SceneRetryPopup;
  c.paintRop2SceneRetryPopup = (opts) => { const result = orig?.(opts); calls.push(result); return result; };
  return calls;
}

async function issueStalePrime(c, session, primes, clock = null) {
  session.op21HandoffFrame = true;
  await c.rop2RepaintNow();
  session.op21HandoffFrame = false;
  await flushPaint(c);
  const prime = primes[primes.length - 1];
  assert.ok(prime, 'prime issued through real rop2RepaintNow');
  if (!clock) return prime;
  session.mapId = 1; session.loaderGeneration = 2;
  await rop2RepaintScheduled(c).catch(() => null); await flushPaint(c);
  clock.advance(1000);
  await rop2RepaintScheduled(c).catch(() => null); await flushPaint(c);
  clock.advance(400);
  const retryB = c.state.frame.scenePaintRetry;
  assert.ok(retryB?.sceneId === 1 && retryB?.loaderGen === 2 && retryB?.failures === 2, 'setup: new-scene retry established');
  return prime;
}

test('ROP2-stale-prime: late success after scene/loader swap leaves new-scene retry untouched', async () => {
  await withOutageClock(100000, async (clock) => {
    const room = { online: false, calls: 0, paints: 0 };
    const { c, session, primes } = makeOutageHost({ nowMs: clock.now, wait: null, dialogue: null, advanceRoomTick: () => false, renderRoom: outageRenderRoom(room) });
    const popups = trackRetryPopups(c);
    const prime = await issueStalePrime(c, session, primes, clock);
    const retryB = { ...c.state.frame.scenePaintRetry }; const ownError = c.canvas.dataset.rop2HostError;
    popups.length = 0;
    prime.resolve();
    await flushPaint(c);
    assert.deepEqual({ ...c.state.frame.scenePaintRetry }, retryB, 'late success must not clear or advance the new-scene retry');
    assert.equal(c.canvas.dataset.rop2HostError, ownError, 'late success must not clear the new-scene host error');
    assert.ok(!popups.includes(true), 'late success paints no stale retry popup');
  });
});
test('ROP2-stale-prime: late renderer rejection after scene/loader swap leaves new-scene retry untouched', async () => {
  await withOutageClock(110000, async (clock) => {
    const room = { online: false, calls: 0, paints: 0 };
    const { c, session, primes } = makeOutageHost({ nowMs: clock.now, wait: null, dialogue: null, advanceRoomTick: () => false, renderRoom: outageRenderRoom(room) });
    const popups = trackRetryPopups(c);
    const prime = await issueStalePrime(c, session, primes, clock);
    const retryB = { ...c.state.frame.scenePaintRetry }; const ownError = c.canvas.dataset.rop2HostError;
    popups.length = 0;
    prime.reject(new Error('renderer: cannot load /stale-old.png'));
    await flushPaint(c);
    assert.deepEqual({ ...c.state.frame.scenePaintRetry }, retryB, 'late rejection must not replace the new-scene retry/count/deadline');
    assert.equal(c.canvas.dataset.rop2HostError, ownError, 'late rejection must not replace the new-scene host error');
    assert.ok(!popups.includes(true), 'late rejection paints no stale retry popup');
  });
});
test('ROP2-stale-prime: stale gate and return-to-title before settle create no retry/host error/popup', async () => {
  await withOutageClock(120000, async (clock) => {
    const { c, session, primes } = makeOutageHost({ nowMs: clock.now, wait: null, dialogue: null, advanceRoomTick: () => false });
    const popups = trackRetryPopups(c);
    const prime = await issueStalePrime(c, session, primes);
    c.gate = { isCurrent: () => false };
    prime.reject(new Error('unexpected stale prime failure'));
    await flushPaint(c);
    assert.equal(c.state.frame.scenePaintRetry, null, 'stale-gate settle creates no retry');
    assert.equal(c.canvas.dataset.rop2HostError || '', '', 'stale-gate non-renderer settle sets no host error');
    c.gate = { isCurrent: () => true };
    const prime2 = await issueStalePrime(c, session, primes);
    c.state.session.gameStarted = false;
    prime2.reject(new Error('renderer: cannot load /stale-title.png'));
    await flushPaint(c);
    assert.equal(c.state.frame.scenePaintRetry, null, 'return-to-title settle creates no retry');
    assert.equal(c.canvas.dataset.rop2HostError || '', '', 'return-to-title settle sets no stale host error');
    assert.ok(!popups.includes(true), 'stale settles paint no retry popup');
  });
});
test('ROP2-stale-prime control: same-scene renderer rejection still records retry and paints popup', async () => {
  await withOutageClock(130000, async (clock) => {
    const { c, session, primes } = makeOutageHost({ nowMs: clock.now, wait: null, dialogue: null, advanceRoomTick: () => false });
    const popups = trackRetryPopups(c);
    const prime = await issueStalePrime(c, session, primes);
    prime.reject(new Error('renderer: cannot load /same-scene.png'));
    await flushPaint(c);
    const retry = c.state.frame.scenePaintRetry;
    assert.equal(retry?.sceneId, 0, 'same-scene rejection records scene 0 retry');
    assert.equal(retry?.loaderGen, 1, 'same-scene rejection records loader generation 1');
    assert.equal(retry?.failures, 1, 'same-scene rejection counts one failure');
    assert.equal(retry?.nextRetryAt, clock.now() + 1000, 'same-scene rejection sets the 1s backoff deadline');
    assert.match(c.canvas.dataset.rop2HostError || '', /same-scene\.png/, 'same-scene rejection sets its host error');
    assert.ok(popups.includes(true), 'same-scene rejection still paints the retry popup');
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
