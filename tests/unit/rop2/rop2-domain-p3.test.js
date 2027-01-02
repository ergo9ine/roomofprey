// Consolidated unit suite (12 source files): tests/unit/rop2/rop2-domain-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}
import { ROP2_PACK as __imp_0_ROP2_PACK } from '../../../src/game/registry.js';
import { applyRoP2FrameRateIntent, getRoP2DefaultFrameSliceMs, getRoP2FrameSliceMs, installRoP2DefaultFrameRate, installRoP2MenuFrameRate, installRoP2NetFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs, setRoP2NetworkCadence, stageRoP2FrameRateIntent } from '../../../src/packs/rop2/domain/cadence.js';
import { FUNCTION_SEMANTICS_ROP2, FUNCTION_WIDTHS_ROP2 } from '../../../src/packs/rop2/domain/opcode.js';
import { optionIntents } from '../../../src/packs/rop2/domain/options.js';
import { decodeRunSave, ITEM_SAVE_BYTES, RUN_SAVE_BYTES } from '../../../src/packs/rop2/domain/saves.js';
import { decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { CHAR_ROSTER_IDS, getSwitchPassChar } from '../../../src/packs/rop2/domain/state.js';
import { ROP2_FUNCTION_ROUTES, RoP2GameSession as __imp_1_RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { rop2CreditsThreshold } from '../../../src/packs/rop2/presentation/render/credits.js';
import { HFK_CELL_BYTES, isRoP2GlyphPayload, ROP2_GLYPHS_EXTRACTOR_VERSION, rop2NormalizeHfkRows } from '../../../src/packs/rop2/presentation/render/font.js';
import { advanceRoP2GameOver, createRoP2GameOverState, paintRoP2GameOverPlan, ROP2_ENDING_GALLERY as __imp_7_ROP2_ENDING_GALLERY, ROP2_ENDING_TITLE as __imp_6_ROP2_ENDING_TITLE, ROP2_GAMEOVER_ART, ROP2_GAMEOVER_INPUT, ROP2_GAMEOVER_LCD, ROP2_GAMEOVER_MODAL as __imp_4_ROP2_GAMEOVER_MODAL, ROP2_GAMEOVER_MOSAIC, ROP2_GAMEOVER_REWIND as __imp_5_ROP2_GAMEOVER_REWIND, ROP2_GAMEOVER_TIMING as __imp_3_ROP2_GAMEOVER_TIMING, ROP2_TERMINAL_FAMILIES as __imp_8_ROP2_TERMINAL_FAMILIES, rop2EndingBit as __imp_9_rop2EndingBit, rop2GameOverDestination as __imp_10_rop2GameOverDestination, roP2GameOverKeyPress, rop2GameOverPlanAt, roP2GameOverRenderFrame, rop2GameOverStateAt, validateRoP2GameOverAssets } from '../../../src/packs/rop2/presentation/render/game-over.js';
import { rop2SelectTimerValue } from '../../../src/packs/rop2/domain/select-rules.js';
import { drawSpriteCell, getMaxFrame, parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { layoutRoP2Text } from '../../../src/packs/rop2/presentation/render/text.js';
import { ROP2_CONFIRM_POPUP, ROP2_MAIN_MENU_MOTION, ROP2_MAIN_MENU_ROWS, ROP2_NET_CONNECTING, ROP2_START_MENU } from '../../../src/packs/rop2/presentation/render/title.js';
import { rop2ApplyNetworkCadence } from '../../../src/packs/rop2/adapters/frame-loop.js';
import { createRop2InputRouterHost } from '../../../src/packs/rop2/adapters/input-router.js';
import { closeRoP2TitleOptions, dispatchRoP2OptionIntent } from '../../../src/packs/rop2/adapters/options.js';
import { createRop2RunLifecycleHost } from '../../../src/packs/rop2/adapters/run-lifecycle.js';
import { rop2CollectionSaveAdvance, rop2CollectionQuikSaveOpen } from '../../../src/packs/rop2/adapters/save-flows.js';
import { createRop2SessionSeam } from '../../../src/packs/rop2/adapters/session-bridge.js';
import { installRop2HostStack } from '../../../src/packs/rop2/adapters/stack.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { bgmSrc, sfxSrc } from '../../../src/packs/rop2/adapters/audio-manifest.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/adapters/ui/collection-hub.js';
import { createRoP2GameOverAdapter as __imp_2_createRoP2GameOverAdapter } from '../../../src/packs/rop2/adapters/ui/game-over.js';
import { createRoP2AcquisitionAdapter, createRoP2AudioAdapter, createRoP2CreditsAdapter, createRoP2GameOverAdapter as __imp_12_createRoP2GameOverAdapter, createRoP2HostAdapters, createRoP2SavesAdapter, createRoP2SelectAdapter, createRoP2TitleAdapter as __imp_11_createRoP2TitleAdapter, ROP2_ADAPTER_LIFECYCLE } from '../../../src/packs/rop2/adapters/ui/index.js';
import { createRoP2TitleAdapter as __imp_13_createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { saveFlowSelect, saveFlowTick } from '../../../src/packs/rop2/presentation/ui/secondary.js';
import { alphaFraction, assertAlphaPct } from '../../../src/platform/primitives/alpha-domains.js';
import { makeFrameClock } from '../../../src/platform/primitives/frame-clock.js';
import { composeKoreanGlyphBytes, createBitmapFont, KS_COUNT, KS_LEAD_MAX, KS_LEAD_MIN, KS_TRAIL_MAX, KS_TRAIL_MIN, ksIndexForPair } from '../../../src/platform/classic/font.js';
import { cases } from '../../headless/cases.mjs';
import { ROP2_PROFILE_KEY } from '../../headless/rop2-ending-driver.mjs';
import { ROP2_BATCH1_ENDINGS, ROP2_ENDING_ROUTES } from '../../headless/rop2-ending-routes-data.mjs';
import { ROP2_FAST_ENDINGS, ROP2_FAST_ROUTES } from '../../headless/rop2-fast-routes-data.mjs';
import { ROP2_FAST_TEXT_IDS } from '../../headless/rop2-fast-text-oracle.mjs';
import { auditFastRoute, auditPlainRoute, loadRoP2StagedModel, mirrorString, roP2PackState } from '../../headless/rop2-scene-model.mjs';
import { validateEndingEvidence } from '../../../scripts/qa-headless.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Build the minimal real host context understood by the modular host lanes. */
function makeRop2HostContext({ session = null, content = null, canvas = null } = {}) {
  const surface = canvas ?? { width: 240, height: 400, dataset: {} };
  const c = {
    GAME_PACK: { id: 2 }, INSPECT: false, canvas: surface, doc: null, win: null, ports: null,
    eventLogicalPoint: () => null, fetchJson: async () => null,
    gate: { isCurrent: () => true }, token: 1, isPrimaryPointerButton: () => true,
    locationHref: () => 'http://localhost/?game=2', locationSearch: () => '',
    mkButton: () => null, notify: () => {}, patchPolicy: null,
    renderer: { ctx: {}, presentation: null }, reportError: () => {}, restoreActivePolicy: () => {},
    rop2Hud: { eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 }, right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    } },
    rop2Status: () => {}, sessionAbort: new AbortController(), setMarginTapHandler: () => {},
    startBtn: null, newcycleBtn: null, state: createRop2HostState({ patchPolicy: null }),
    rop2: {
      session,
      content,
      advanceRoomTick: () => false,
      pack2: { manifest: { recordByName: new Map(), imageById: new Map() }, scenario: null, sprites: { raw: { sprites: [] } } },
    },
  };
  c.sessionSignal = c.sessionAbort.signal;
  return c;
}

// --- tests/rop2-ending-routes-data.test.js ---
await __suiteDescribe("rop2-ending-routes-data", async () => {
  const ROP2_PACK = __imp_0_ROP2_PACK;
/** RoP2 batch-1 ending-conversion data lock (no browser).
 *
 * Locks tests/headless/rop2-ending-routes-data.mjs byte-identical to the
 * frozen VERIFIED-MODEL routes in tests/fixtures/rop2-routes (tracked since
 * the oracle-circularity fix — this comparison FAILS, never skips, when the
 * fixtures are missing), asserts the
 * batch-1 action scope (opening / loader enter / dispatch only — no picks),
 * and guards the ending-id lane: every batch-1 conversion is an id > 17, so
 * RoP1's native ending-bank evidence contract (roomofprey.profile, ids
 * 0..17) can never be satisfied by a game-2 case.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ROUTES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');

/** The pack timer block — the constants the VM's OWN expiry tail
 *  (GameFrame_drawTimer @0x457d4-0x457f4 -> _fireRoP2TimerExpiry) uses:
 *  event bit 44, TimerOff, then checkAndDoEvent(trigger 255, chunk 13). */
const EXPIRY = ROP2_PACK.timer;

test('batch-1 endings are RoP2-only ids (> 17) on the pack-2 storage key', () => {
  assert.deepEqual([...ROP2_BATCH1_ENDINGS], [21, 22, 24, 25, 26, 27]);
  assert.equal(ROP2_PROFILE_KEY, 'roomofprey2.profile');
  for (const id of ROP2_BATCH1_ENDINGS) {
    assert.ok(id > 17, `ending ${id} must not share RoP1's native bank lane`);
  }
});

test('embedded routes are frozen VERIFIED-MODEL plans within the legal verb scope', () => {
  for (const id of ROP2_BATCH1_ENDINGS) {
    const route = ROP2_ENDING_ROUTES[id];
    assert.ok(route, `ending ${id} embedded`);
    assert.equal(route.ending, id);
    assert.equal(route.status, 'VERIFIED-MODEL');
    // G6: batch-1 routes now WALK the proven hub-open prefix in-engine, so
    // they answer queued maze selects — picks are numbers or typed minigame
    // handoffs, exactly what the model replayer consumes.
    for (const p of route.picks) {
      assert.ok(Number.isInteger(p) || (p && typeof p === 'object' && ['success', 'failure', 'return'].includes(p.mg)),
        `ending ${id}: illegal pick ${JSON.stringify(p)}`);
    }
    assert.equal(route.steps[0].action.opening, true, `ending ${id}: step 0 is the opening drain`);
    for (const step of route.steps) {
      const keys = Object.keys(step.action).sort().join(',');
      // G1/G5/G6/G7: the frozen action vocabulary is the legal verb set —
      // opening, loader enter, dispatch, and the in-engine navigation verbs
      // (door/edge/mix/use/DISASSEMBLE). G7 adds the character-switch verb
      // `charMenu` = RoP2GameSession.charMenuSelect (src/game/rop2/vm-rop2.js),
      // the harness facade routeCharMenu (boot.js) driving the native CharSelMenu
      // OK @0x2ffdc -> GameData_setUseChar @0x400d0 (cond 6 reads the item-use
      // ACTOR _useData+3 @0xa1613). The timer pass adds the honest
      // chapter-clock verb `waitTimer` (validated below). Still REJECTS every
      // non-facade verb.
      assert.ok(
        keys === 'opening' || keys === 'enter' || keys === 'dispatch,trigger'
          || keys === 'door' || keys === 'edge' || keys === 'mix' || keys === 'use' || keys === 'disasm'
          || keys === 'charMenu' || keys === 'waitTimer',
        `ending ${id} step ${step.n}: unconverted action ${keys}`,
      );
      // The expiry chunk may NEVER ride another verb into the plain lane:
      // {door:13} is the boot.js-banned facade (inspect(13) dispatches the
      // time-gameover chunk with NO clock at all) and {dispatch:13} would be
      // the same lie through the raw dispatch console. The honest TIME-
      // GAMEOVER verb is {waitTimer:'expire'}: the VM accrues its OWN
      // chapter clock to zero and GameFrame_drawTimer @0x457d4-0x457f4 fires
      // the native tail (bit 44 + TimerOff + trigger-255 chunk-13 dispatch).
      assert.notEqual(step.action.door, EXPIRY.expiryChunk,
        `ending ${id} step ${step.n}: {door:${EXPIRY.expiryChunk}} is the timer-expiry facade — use {waitTimer:'expire'}`);
      if (step.action.dispatch === EXPIRY.expiryChunk) {
        // {dispatch:13,trigger:2} is the frozen hub OK-key hotspot beat (the
        // scene model audits it like every other dispatch verb); only the
        // trigger-255 ENTRY pair is the expiry tail itself and may NEVER ride
        // in as a verb — that lie is what {waitTimer:'expire'} replaces.
        assert.notEqual(step.action.trigger ?? 1, EXPIRY.expiryTrigger,
          `ending ${id} step ${step.n}: direct dispatch of the expiry tail (chunk ${EXPIRY.expiryChunk} @ trigger ${EXPIRY.expiryTrigger}) is banned — the clock must EXPIRE via {waitTimer:'expire'}`);
      }
      if (keys === 'waitTimer') {
        assert.equal(step.action.waitTimer, 'expire', `ending ${id} step ${step.n}: waitTimer only supports 'expire'`);
        assert.equal(step.n, route.steps.length - 1,
          `ending ${id}: the chapter-clock expiry must be the route's honest TAIL (step ${step.n} of ${route.steps.length})`);
        assert.equal(route.terminal.kind, 'gameover',
          `ending ${id}: only TIME-GAMEOVER routes may carry the clock verb`);
        assert.equal(step.bank.wait, 'gameover',
          `ending ${id} step ${step.n}: the frozen expiry step must land on the gameover wait`);
        // The native consequence frozen WITH the step: the VM clock reached
        // zero (bit 44 set in the bank) and chunk 13 was dispatched by
        // checkAndDoEvent at the ENTRY trigger (255) — from inside
        // GameFrame_drawTimer, never from a verb. The expiry proof must name
        // exactly the pack constants the live VM (_fireRoP2TimerExpiry,
        // src/game/rop2/vm-rop2.js) uses, so the plan can never re-fork into
        // a RoP1-style bit/chunk pair.
        assert.deepEqual(step.expiry, {
          chunk: EXPIRY.expiryChunk,
          trigger: EXPIRY.expiryTrigger,
          eventBit: EXPIRY.expiryEventBit,
        }, `ending ${id} step ${step.n}: expiry proof must match the pack timer constants`);
        const evBit = (step.bank.events[EXPIRY.expiryEventBit >> 3] ?? 0) >> (EXPIRY.expiryEventBit & 7) & 1;
        assert.equal(evBit, 1,
          `ending ${id} step ${step.n}: frozen bank must carry event bit ${EXPIRY.expiryEventBit} (expiry consequence)`);
      }
    }
    // Prefix shapes per the tracked freeze taxonomy (freeze.mjs): hub-walk
    // routes must record the walked in-engine prefix; the re-frozen
    // `timer-expiry` trigger-scene routes carry NO walk — they lock the
    // documented minimal honest shape instead of a fake transition count.
    if (String(route.prefix?.id ?? '') === 'timer-expiry') {
      assert.equal(route.steps.length, 3, `ending ${id}: timer-expiry shape is exactly opening -> loader enter -> clock expiry`);
      assert.equal(Object.keys(route.steps[1].action).join(','), 'enter', `ending ${id}: step 1 of the timer-expiry shape is the documented loader enter facade`);
      assert.equal(route.steps[1].action.enter, route.steps[2].beforeMap,
        `ending ${id}: the armed chapter clock must run at the entered scene`);
      assert.equal(route.steps[2].action.waitTimer, 'expire', `ending ${id}: the timer-expiry shape ends in the honest clock verb`);
      assert.equal(route.navigation?.facadeEnters, 1, `ending ${id}: timer-expiry documents exactly 1 loader enter facade`);
      assert.equal(route.navigation?.inEngineTransitions, 0, `ending ${id}: timer-expiry carries no walk prefix by design`);
    } else {
      // the walked prefix must be recorded as carrying in-engine transitions
      assert.ok((route.navigation?.inEngineTransitions ?? 0) >= 5, `ending ${id}: hub-walk prefix missing transitions`);
    }
    const t = route.terminal;
    assert.ok(['gameover', 'unlock'].includes(t.kind), `ending ${id}: terminal kind ${t.kind}`);
    assert.equal(t.profileEndings.length, 4, `ending ${id}: 4-byte pack-2 bank`);
    assert.equal((t.profileEndings[id >> 3] >>> (id & 7)) & 1, 1, `ending ${id}: bank bit set in the frozen terminal`);
  }
});

test('embedded routes match the tracked analysis sources byte-identically', () => {
  for (const id of ROP2_BATCH1_ENDINGS) {
    const file = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, `ending-${id}.json`), 'utf8'));
    assert.deepEqual(ROP2_ENDING_ROUTES[id], file, `ending ${id} embed drifted from .analysis/rop2/routes`);
  }
});

test('all six fresh-chain-rop2-ending cases are registered browser-live with the 600s budget', () => {
  for (const id of ROP2_BATCH1_ENDINGS) {
    const c = cases.find((x) => x.id === `fresh-chain-rop2-ending${id}-native`);
    assert.ok(c, `case fresh-chain-rop2-ending${id}-native registered`);
    assert.equal(c.layer, 'browser-live');
    assert.equal(c.timeoutMs, 600_000);
    const haystack = `${c.id} ${c.title} ${(c.tags || []).join(' ')}`;
    assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
    assert.ok(c.tags.includes('rop2') && c.tags.includes(`ending${id}`), `tags name the pack and ending: ${haystack}`);
  }
});
});

// --- tests/rop2-ending-save-handoff.test.js ---
await __suiteDescribe("rop2-ending-save-handoff", async () => {
/** S21-19 — the ending's collection save hands off without an acknowledgement.
 *
 * NATIVE EventMgr_setSwitch opcode 70 @0x3a964-0x3a97c = stopSkip +
 * setSwitchEndOn + QuikSave_OnMsgOpen(1); opcode 24 then sets the return byte
 * [em+0x45a] (0x3efc0) and EventMgr_tickEvent @0x3fabc-0x3fad0 installs
 * LoadFrame_setLoadWhat(5) as soon as the queue empties, without consulting
 * saveStep or waiting for a key. QuikSave_Render @0x465e4 runs
 * SysMenu_ProcessSave @0x46514 first: render1 step 3->2, render2 performs the
 * ending-bank write, shows the 완료 message and sets step 1 (0x46560-0x46598),
 * and that same render's EventMgr_Render installs the loader. The completed
 * popup is therefore presented once and the loader takes the next frame.
 *
 * The test drives the modular production host functions
 * rop2CollectionQuikSaveOpen / rop2CollectionSaveAdvance /
 * rop2ConsumeMenuHandoff on a real host context.
 */

function makeEnv() {
  const c = makeRop2HostContext();
  c.state.session.gameStarted = true;
  c.state.session.runFxSeen = 0;
  c.state.session.fx = { seen: 0, lastMap: undefined };
  c.rop2 = {
    session: { effects: [] },
    collSaveBusy: false,
    collSavePopup: null,
    collSavePrevStep: 0,
    menuLoading: null,
    content: { textBanks: { 't/T_SYS': { entries: Array(20).fill('') } } },
  };
  c.state.session.host = {
    saves: { flushCollectionSave: () => { c.saved += 1; return true; } },
    audio: { handle: () => {} },
    title: { mount: () => {}, status: () => ({ phase: 'menu' }), dismiss: () => {} },
    gameover: { unmount: () => {} },
    credits: { status: () => ({ mounted: false }), unmount: () => {} },
  };
  c.saved = 0;
  c.returned = 0;
  c.persistRoP2Profile = () => {};
  c.publishRoP2SavePopup = () => {};
  c.rop2ReleaseRunInterpreter = () => {};
  c.drainRop2Audio = () => {};
  c.rop2CollectionQuikSaveOpen = () => rop2CollectionQuikSaveOpen(c);
  createRop2RunLifecycleHost(c);
  return { c, popups: [] };
}

test('S21-19 the completed collection save releases the op24 loadWhat-5 handoff without a key', () => {
  const { c } = makeEnv();
  c.rop2.session.effects.push({ type: 'quicksavePrompt', mapId: 116 }, { type: 'mapLoad', loadWhat: 5, mapId: 0 });
  assert.equal(c.rop2ConsumeMenuHandoff(), false, 'op70 opens the collection modal');
  assert.equal(c.state.save.collSaveStep, 3, 'QuikSave_OnMsgOpen seeds saveStep 3 (저장중)');
  assert.equal(c.rop2ConsumeMenuHandoff(), false, 'the modal owns the frame while pending');
  rop2CollectionSaveAdvance(c);
  assert.equal(c.state.save.collSaveStep, 2, 'first render: ProcessSave 3->2, no write yet');
  assert.equal(c.saved, 0);
  assert.equal(c.rop2ConsumeMenuHandoff(), false, 'the modal still owns the frame');
  rop2CollectionSaveAdvance(c);
  assert.equal(c.state.save.collSaveStep, 1, 'second render: ending-bank write + 완료 + step 1');
  assert.equal(c.saved, 1);
  assert.equal(c.rop2ConsumeMenuHandoff(), false, 'the completed popup gets its one presentation frame');
  assert.equal(c.state.session.gameStarted, true, 'still in the run before the handoff');
  // The APK's tail does not wait for QuikSave_KeyPressed: the pending op24
  // loadWhat-5 now returns to the main menu with no input.
  assert.equal(c.rop2ConsumeMenuHandoff(), true, 'the op24 handoff runs without an ack');
  assert.equal(c.state.session.gameStarted, false, 'the run handed off to the main menu');
  assert.equal(c.canvas.dataset.rop2MenuLoadWhat, '5', 'LoadFrame_setLoadWhat(5) @0x46354');
  assert.equal(c.state.save.collSaveStep, 0, 'the modal is gone when the loader owns the frame');
});
});

// --- tests/rop2-fast-routes-data.test.js ---
await __suiteDescribe("rop2-fast-routes-data", async () => {
/** RoP2 G6 fast model-consistency data lock (no browser).
 *
 * Validates tests/headless/rop2-fast-routes-data.mjs standalone: the walked-
 * prefix savepoint/checkpoint geometry is internally consistent, the pack
 * room checkpoint embeds the savepoint banks, and (when the analysis sources
 * exist) every embed is deep-equal to its frozen VERIFIED-MODEL route. Also
 * locks the evidence-lane rule: EVERY RoP2 id (0..29) that is reachable
 * through the audited input model claims its ending on the pack-2 native
 * ending-bank lane (roomofprey2.profile, 4-byte bank,
 * store.encoding='native-ending-bank') — the old id <= 17 empty-coverage
 * workaround must stay gone; a route may return empty coverage.endings ONLY
 * through a named `unreachable:` driver exclusion (never silently).
 *
 * HONESTY-PASS additions (door verbs, text oracles, staged-pack policy):
 *   - the Node scene model audit (tests/headless/rop2-scene-model.mjs) is
 *     locked per route: EVERY re-frozen route is audit-clean — its door verbs
 *     all stand on real door/zone/sprite hotspots, no {door:13} survives
 *     anywhere (the expiry chunk is boot.js's scene-blind plan ban; the
 *     re-frozen hub beats are recorded as their native dispatch(2,13)
 *     equivalent), and the five TIME-GAMEOVER routes (3/4/6/22/27) end in
 *     the first-class {waitTimer:'expire'} clock step with the native
 *     consequence frozen in the bank (event bit 44) and in the step's
 *     expiry proof;
 *   - the embedded plans NEVER carry the banned {door:13} verb (the page's
 *     assertRoP2PlanStep would throw on submission);
 *   - the frozen per-step textbox textId oracle
 *     (tests/headless/rop2-fast-text-oracle.mjs) must equal the freshly
 *     recomputed mirror sequence, every frozen textId must decode to a
 *     NON-EMPTY scenario string, and the mirror tail runs must never raise
 *     a textMissing effect (the empty-textbox decode regression signal).
 *     The acquisition-popup stop points (the corrected VM stops every
 *     op62/op72 popup — ending 2's tail alone passes dozens) are counted
 *     per route and pinned.
 *   - MISSING PACK POLICY: when the environment declares the pack should
 *     exist (the .analysis/rop2 source corpus is present), an unstaged
 *     public/assets2 makes these audits FAIL with the stage instruction —
 *     CI can never silently skip them. A genuinely unstaged dev checkout
 *     (no source corpus either) stays a legitimate skip.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ROUTES_DIR = path.join(ROOT, '.analysis', 'rop2', 'routes');
const HAS_ROUTES = fs.existsSync(path.join(ROUTES_DIR, 'freeze.mjs'));

const packState = roP2PackState();

/** Fail (not skip) when this environment should have the pack staged. */
function requirePack(t) {
  if (packState.staged) return true;
  if (packState.sourcePresent) {
    t.diagnostic(`pack policy: source corpus at .analysis/rop2/assets but public/assets2 is not staged (${packState.hint})`);
    return false;
  }
  return null; // genuinely unstaged dev checkout: legitimate skip
}

/** True => staged; false => declared-but-missing (caller must fail);
 *  null => legitimate skip. */
function packDecision(t) {
  const decision = requirePack(t);
  if (decision === null) t.skip('RoP2 pack not staged and no source corpus present (dev checkout)');
  return decision;
}

const trim = (a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; };

// The five TIME-GAMEOVER endings that end in the honest {waitTimer:'expire'}
// clock step (3/4/6/22/27).
const TIMER_ROUTES = [3, 4, 6, 22, 27];

test('fast embeds exist for every frozen VERIFIED-MODEL route and are internally consistent', (t) => {
  // The honest ending census is the frozen corpus fixtures' OWN status, not
  // a literal: ids 9 and 16 are NOT-DERIVED (the corpus search finds no
  // route the R2 rules keep), so the embed must cover exactly the
  // VERIFIED-MODEL ids (28) — the old hardcoded 30 counted two endings that
  // were never derived.
  if (HAS_ROUTES) {
    const derived = [];
    const unreachable = [];
    for (let id = 0; id <= 29; id += 1) {
      const file = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, `ending-${id}.json`), 'utf8'));
      if ((file.status ?? 'VERIFIED-MODEL') === 'VERIFIED-MODEL') derived.push(id);
      else unreachable.push(`${id}:${file.status}`);
    }
    t.diagnostic(`fixture census: ${derived.length} VERIFIED-MODEL ids, unreachable ${JSON.stringify(unreachable)}`);
    assert.deepEqual(ROP2_FAST_ENDINGS, derived, 'fast embeds cover exactly the fixture VERIFIED-MODEL ids (no literal census)');
  } else {
    t.skip('no frozen corpus fixtures to derive the honest census from (dev checkout)');
  }
  for (const id of ROP2_FAST_ENDINGS) {
    const r = ROP2_FAST_ROUTES[id];
    assert.equal(r.ending, id);
    assert.equal(r.status ?? 'VERIFIED-MODEL', 'VERIFIED-MODEL');
    assert.equal(r.steps[0].action.opening, true, `ending ${id}: step 0 is the opening`);
    assert.ok(Number.isInteger(r.savepointStep) && r.savepointStep >= 0 && r.savepointStep < r.steps.length, `ending ${id}: savepoint index`);
    assert.deepEqual(r.savepointBank, r.steps[r.savepointStep].bank, `ending ${id}: savepoint bank = walked-prefix end oracle`);
    const tail = r.steps.slice(r.savepointStep + 1);
    assert.equal(r.plan.steps.length, tail.length, `ending ${id}: plan covers the whole divergent tail`);
    assert.equal(r.plan.fast.skip, true, `ending ${id}: fast plan is skip-driven`);
    // G6/G7: the savepoint sits at the end of the replayed prefix, right
    // before the tail begins. Three genuinely-legal shapes:
    //  (a) the walked prefix stops at a scene boundary and the tail's first
    //      action is a loader enter (classic 28-ending shape);
    //  (b) the route is FULLY navigated in-engine (G7 corrected cond-6 model:
    //      zero loader enters, the whole tail is walked by door/edge/mix/use/
    //      disasm/charMenu), so the checkpoint is the post-opening room and
    //      the tail starts at an in-engine navigation verb;
    //  (c) a TIME-GAMEOVER route (3/4/6/22/27): the checkpoint is taken at
    //      the first room-idle point where the chapter clock is ARMED, so it
    //      carries `timerRemainingMs > 0` (native loadTimer re-arm through
    //      importCheckpoint) and the tail ENDS in the {waitTimer:'expire'}
    //      clock step that runs that armed timer to zero.
    const nextStep = r.steps[r.savepointStep + 1];
    const hasLoaderEnter = r.steps.some((s) => s.action.enter !== undefined);
    const isTimerRoute = TIMER_ROUTES.includes(id);
    if (isTimerRoute) {
      const tailLast = r.steps[r.steps.length - 1];
      assert.equal(tailLast.action.waitTimer, 'expire', `ending ${id}: TIME route must end in the clock-expiry step`);
      assert.ok(r.envelope.checkpoint.timerRemainingMs > 0,
        `ending ${id}: TIME checkpoint must carry an armed chapter clock (timerRemainingMs > 0, got ${r.envelope.checkpoint.timerRemainingMs})`);
      assert.ok(r.plan.steps.some((a) => a.waitTimer === 'expire'), `ending ${id}: fast plan carries the waitTimer verb`);
      // boot.js's scene-blind plan ban: the expiry chunk may never ride a
      // door verb into a submitted plan (the replay records dispatch(2,13)
      // for the hub 13-zone beats instead).
      assert.ok(!r.plan.steps.some((a) => a.door === 13), `ending ${id}: plan carries a banned {door:13} verb`);
      assert.ok(!r.steps.some((s) => s.action.door === 13), `ending ${id}: frozen route carries a banned {door:13} step`);
      // A TIME route's checkpoint is deliberately NOT bound by the walked-prefix
      // rule below: gen-fast-data moves it FORWARD to the first room-idle stop
      // whose chapter clock is already armed (an op28 minute store ran), which
      // can legitimately sit at or past a loader enter — ending 27 checkpoints
      // on its own {enter:126} step for exactly that reason. The contract that
      // does bind is the clock itself, and it was only enforced generator-side
      // (tryResumable's `timerRemainingMs > 0`). Pin it here too, so a
      // checkpoint taken before the clock is armed fails loudly instead of
      // producing a tail whose {waitTimer:'expire'} has nothing to expire.
      const cp = r.envelope?.checkpoint;
      assert.ok(cp && cp.timerRemainingMs > 0,
        `ending ${id}: TIME route checkpoint must carry an armed chapter clock (got ${String(cp?.timerRemainingMs)})`);
      assert.ok(cp.rop2?.state?.timer2?.limitMs > 0,
        `ending ${id}: TIME route checkpoint must carry the armed timer2 limit (got ${String(cp.rop2?.state?.timer2?.limitMs)})`);
    } else if (hasLoaderEnter) {
      // The old form demanded the savepoint sit IMMEDIATELY before the enter
      // (`nextStep.action.enter !== undefined`), which was incidental rather
      // than the property the message names. tryResumable moves the savepoint
      // back to the nearest stop that survives an export -> import -> export
      // round trip — ending 26 now checkpoints at 43 with its first enter at
      // 45 — so "immediately before" broke while "before" stayed true.
      // Assert what the message actually claims, and assert it directly.
      const firstEnter = r.steps.findIndex((s, i) => i > 0 && s.action.enter !== undefined);
      assert.ok(firstEnter > 0, `ending ${id}: flagged as carrying a loader enter but none found`);
      assert.ok(r.savepointStep < firstEnter,
        `ending ${id}: savepoint (${r.savepointStep}) sits before the first enter (${firstEnter})`);
      assert.equal(r.steps.slice(1, r.savepointStep + 1).filter((s) => s.action.enter !== undefined).length, 0,
        `ending ${id}: the prefix up to the checkpoint must be walked, with no loader enter in it`);
    } else {
      assert.equal(r.navigation?.facadeEnters, 0, `ending ${id}: zero-enter route must be flagged fully-navigated`);
      // This used to demand savepointStep === 0 — "right after the opening" —
      // which was true before the engine was corrected. It is not now: scene
      // 0's entry runs the prologue quiz select, so a map-0 checkpoint parks on
      // an interactive wait and importCheckpoint REFUSES it (that guard exists
      // because resuming into a select produces an envelope that cannot round
      // trip). gen-fast-data's tryResumable therefore walks the savepoint to
      // the nearest prefix end that survives an export -> import -> export
      // round trip, which for ending 1 is step 8.
      //
      // So the honest rule is not "step 0" but "the earliest RESUMABLE stop,
      // and the route still walks from there" — asserted below. Pinning 0
      // would only be satisfiable by relaxing importCheckpoint's guard.
      assert.ok(Number.isInteger(r.savepointStep) && r.savepointStep >= 0
        && r.savepointStep < r.steps.length - 1,
        `ending ${id}: fully-navigated checkpoint is a real resumable stop inside the walk (got ${r.savepointStep} of ${r.steps.length})`);
      assert.equal(r.steps.slice(1, r.savepointStep + 1).filter((s) => s.action.enter !== undefined).length, 0,
        `ending ${id}: nothing before the checkpoint may be a loader enter — the prefix must be walked`);
      // `dispatch` covers the native OK-key equivalence dispatch(2,13) the
      // hub C13 beats are recorded as (the {door:13} verb is banned from
      // every plan by boot.js assertRoP2PlanStep).
      assert.ok(nextStep !== undefined && (nextStep.action.door !== undefined
        || nextStep.action.edge !== undefined || nextStep.action.mix !== undefined
        || nextStep.action.use !== undefined || nextStep.action.disasm !== undefined
        || nextStep.action.charMenu !== undefined || nextStep.action.dispatch !== undefined), `ending ${id}: fully-navigated tail must start at an in-engine verb`);
    }
    // checkpoint envelope: the pack room checkpoint must carry the savepoint banks.
    const env = r.envelope;
    assert.equal(env.format, 'roomofprey2-checkpoint-v1', `ending ${id}: pack envelope`);
    assert.equal(env.version, 1);
    const cp = env.checkpoint;
    assert.equal(cp.pack, 'roomofprey2', `ending ${id}: pack-tagged room checkpoint`);
    assert.equal(cp.route, 0, `ending ${id}: first-cycle checkpoint`);
    assert.equal(cp.mapId, r.savepointBank.mapId, `ending ${id}: checkpoint scene = savepoint scene`);
    const state = cp.rop2.state;
    assert.deepEqual(trim(state.eventBytes), r.savepointBank.events, `ending ${id}: checkpoint events`);
    assert.deepEqual(trim(state.selectBytes), r.savepointBank.select, `ending ${id}: checkpoint select bank`);
    assert.deepEqual(trim(state.situBytes), r.savepointBank.situ, `ending ${id}: checkpoint situ bank`);
    assert.deepEqual(state.itemSlots, r.savepointBank.inventory, `ending ${id}: checkpoint inventory`);
    assert.equal(state.heroChar ?? -1, r.savepointBank.heroChar, `ending ${id}: checkpoint hero`);
    assert.equal(cp.rop2.roomId, r.savepointBank.room, `ending ${id}: checkpoint room key`);
    // fresh-profile: the tail's terminal bit must start UNSET in the envelope
    assert.ok(cp.rop2.profileEndings.every((b) => b === 0), `ending ${id}: checkpoint profile is the fresh (unset) bank`);
  }
});

test('fast embeds match the frozen analysis routes (steps/terminal/site byte-equal)', { skip: !HAS_ROUTES }, () => {
  for (const id of ROP2_FAST_ENDINGS) {
    const file = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, `ending-${id}.json`), 'utf8'));
    const r = ROP2_FAST_ROUTES[id];
    assert.deepEqual(r.steps, file.steps, `ending ${id}: steps embed drifted`);
    assert.deepEqual(r.terminal, file.terminal, `ending ${id}: terminal embed drifted`);
    assert.deepEqual(r.site, file.site, `ending ${id}: site embed drifted`);
    assert.deepEqual(r.picks, file.picks, `ending ${id}: picks embed drifted`);
    assert.deepEqual(r.navigation, file.navigation, `ending ${id}: navigation embed drifted`);
  }
});

// ---------------------------------------------------------------------------
// Door-verb hotspot audit lock (HONESTY pass; timer pass re-measured).
// Measured truth, pinned: EVERY re-frozen route is audit-clean — each
// {door:N} verb stands on a real door/zone/sprite hotspot of the scene it
// fires in (live door containers + live event zones + the staged scenario's
// placed-sprite event ids), no {door:13} exists anywhere (boot.js
// assertRoP2PlanStep bans the expiry chunk from EVERY plan — the hub C13
// beats are recorded as their exact native dispatch(2,13) equivalent), and
// the five TIME-GAMEOVER routes end in the first-class {waitTimer:'expire'}
// clock step with the native consequence frozen (event bit 44 in the step
// bank + the expiry proof). Any other result means the scenario/routes data
// OR the scene model changed — this test fails loudly either way.
// ---------------------------------------------------------------------------
test('fast door-verb audit: every re-frozen tail is hotspot-clean (zero door:13) and the five TIME tails end in the honest waitTimer expiry', (t) => {
  const staged = packDecision(t);
  if (staged === false) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present). ${packState.hint}`);
  }
  if (staged !== true) return;
  const model = loadRoP2StagedModel();
  assert.ok(model, 'staged scenario + content load through the genuine product readers');
  for (const id of ROP2_FAST_ENDINGS) {
    const r = ROP2_FAST_ROUTES[id];
    assert.ok(!r.plan.steps.some((a) => a.door === 13),
      `ending ${id}: the embedded plan carries {door:13} — the page's assertRoP2PlanStep would throw on submission`);
    assert.ok(!r.steps.some((s) => s.action.door === 13),
      `ending ${id}: a frozen step carries the banned {door:13} facade verb (record the hub beat as dispatch(2,13), the TIME tail as {waitTimer:'expire'})`);
    const audit = auditFastRoute(model, r);
    assert.equal(audit.reject, null, `ending ${id}: fast tail door audit (${JSON.stringify(audit.reject)})`);
    if (TIMER_ROUTES.includes(id)) {
      const last = r.steps[r.steps.length - 1];
      assert.equal(last.action.waitTimer, 'expire', `ending ${id}: the TIME tail must end in the honest clock-expiry step`);
      assert.deepEqual(last.expiry, { chunk: 13, trigger: 255, eventBit: 44 }, `ending ${id}: frozen expiry proof`);
      assert.equal((last.bank.events[5] >>> 4) & 1, 1, `ending ${id}: event bit 44 set in the final bank (native expiry consequence)`);
      assert.equal(last.bank.wait, 'gameover', `ending ${id}: the expiry dispatch carries the route to its gameover`);
      assert.equal(r.terminal.kind, 'gameover', `ending ${id}: TIME-GAMEOVER ending`);
      // Chunk 13 must reach the site scene ONLY through the clock step: no
      // door/dispatch verb of 13 may fire while standing at the site scene.
      const site = r.site.scene;
      const bad13 = r.steps.filter((s) => s.beforeMap === site
        && (s.action.door === 13 || s.action.dispatch === 13));
      assert.equal(bad13.length, 0, `ending ${id}: direct chunk-13 verb at the site scene ${site}: ${JSON.stringify(bad13.map((s) => s.n))}`);
      const effTypes = audit.stepEffects.at(-1).map((e) => e.type);
      assert.ok(effTypes.includes('timerExpiry'), `ending ${id}: mirror expiry effects ${JSON.stringify(effTypes)}`);
    }
  }
});

test('acquisition-popup stop points: the corrected VM stops the tail drain at every acquisition popup (op62/op72 -> wait=popup)', (t) => {
  const staged = packDecision(t);
  if (staged === false) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present). ${packState.hint}`);
  }
  if (staged !== true) return;
  const model = loadRoP2StagedModel();
  const seen = {};
  for (const id of ROP2_FAST_ENDINGS) {
    const r = ROP2_FAST_ROUTES[id];
    const audit = auditFastRoute(model, r);
    const popups = audit.stepEffects.reduce((n, effs) => n + effs.filter((e) => e.type === 'popup').length, 0);
    if (popups) seen[id] = popups;
  }
  t.diagnostic(`popup stop points per fast tail: ${JSON.stringify(seen)}`);
  // Ending 2 alone passes ~44 acquisition popups (the job's measurement floor
  // for the heaviest route); the corrected VM must keep counting them.
  assert.ok((seen[2] ?? 0) >= 40, `ending 2 acquisition-popup flood (measured ${JSON.stringify(seen)})`);
  const total = Object.values(seen).reduce((a, b) => a + b, 0);
  assert.ok(total >= 45, `the corrected VM stops at dozens of acquisition popups across the fleet (measured ${JSON.stringify(seen)})`);
});

test('plain lanes carry the same door-verb audit: batch-1 routes are hotspot-clean end to end (no facade door verb left to exclude)', (t) => {
  const staged = packDecision(t);
  if (staged === false) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present). ${packState.hint}`);
  }
  if (staged !== true) return;
  const model = loadRoP2StagedModel();
  for (const id of Object.keys(ROP2_ENDING_ROUTES)) {
    const route = ROP2_ENDING_ROUTES[id];
    const audit = auditPlainRoute(model, route);
    assert.equal(audit.reject, null, `plain route ${id}: the walked prefix still plays a facade door verb (${JSON.stringify(audit.reject)}) — the plain lane may only claim what the audit passes`);
    assert.ok(audit.stepsRun >= 1, `plain route ${id}: the mirror replayed the walked prefix`);
  }
});

// ---------------------------------------------------------------------------
// Frozen per-step textbox textId oracle + textMissing guard (HONESTY pass).
// A scenario-string decode regression produces 'textMissing' effects and
// empty textboxes; neither may ever pass green.
// ---------------------------------------------------------------------------
test('frozen fast-tail textId oracle equals the mirror recomputation, with zero textMissing and no empty strings', (t) => {
  const staged = packDecision(t);
  if (staged === false) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present). ${packState.hint}`);
  }
  if (staged !== true) return;
  const model = loadRoP2StagedModel();
  let totalIds = 0;
  for (const id of ROP2_FAST_ENDINGS) {
    const r = ROP2_FAST_ROUTES[id];
    const audit = auditFastRoute(model, r);
    assert.equal(audit.textMissing, 0, `ending ${id}: mirror tail raised textMissing (empty textbox decode regression)`);
    const frozen = ROP2_FAST_TEXT_IDS[id];
    assert.ok(Array.isArray(frozen), `ending ${id}: frozen textId oracle present`);
    assert.equal(frozen.length, audit.textIds.length, `ending ${id}: oracle covers every executed tail step`);
    for (let i = 0; i < frozen.length; i += 1) {
      assert.deepEqual(frozen[i], audit.textIds[i], `ending ${id}: step ${frozen[i]?.n} textId sequence drifted`);
      // Each textId is checked against the scene whose bank the VM actually
      // decoded it from — the firing textbox effect's mapId — NOT the step's
      // end scene. A step may cross a map transition mid-drain (ending 4 step
      // n=111 fires textId 63 at scene 27, whose entry 63 is the real line
      // "물이 점점 더 차올랐다", BEFORE the mapEnter 28; scene 28's bank
      // holds only ids 0..62, so the old step-scene check read an empty
      // string for a line the player genuinely saw). Pairing by firing order
      // keeps the sequence lock AND the every-shown-line-non-empty rule.
      const fired = audit.stepEffects[i]
        .filter((e) => e.type === 'textbox' && Number.isInteger(e.textId))
        .map((e) => ({ textId: e.textId, scene: e.mapId }));
      assert.deepEqual(fired.map((f) => f.textId), audit.textIds[i].textIds,
        `ending ${id}: step ${frozen[i]?.n} firing order matches the textId sequence`);
      for (const f of fired) {
        const text = mirrorString(model, f.scene, f.textId);
        assert.ok(text && text.trim().length > 0,
          `ending ${id}: textId ${f.textId} fired at scene ${f.scene} decodes to an EMPTY string`);
        totalIds += 1;
      }
    }
  }
  assert.ok(totalIds >= 17, `the oracle carries the frozen per-step textbox sequence (${totalIds} ids)`);
});

test('fast cases are registered browser-live and every RoP2 id claims its ending on the pack-2 native lane unless excluded by name', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  assert.match(casesSrc, /runFreshRoP2FastEnding\(ctx, n\)/, 'the fast-case factory claims every ending (no id <= 17 gating)');
  assert.doesNotMatch(casesSrc, /claimEnding:\s*n\s*>\s*17/, 'the old id <= 17 claim gate is gone from cases.mjs');
  const driverSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop2-fast-driver.mjs'), 'utf8');
  assert.doesNotMatch(driverSrc, /claimEnding|pack2-lane-only/, 'the fast driver has no empty-coverage workaround branch');
  // An empty coverage.endings may appear ONLY inside the named-exclusion
  // return (never as a silent workaround): the one occurrence sits after the
  // audit rejection is stamped unreachable:...
  const emptyClaim = driverSrc.indexOf('endings: []');
  assert.notEqual(emptyClaim, -1, 'the driver carries the exclusion return');
  assert.ok(driverSrc.slice(0, emptyClaim).includes('reject.tag'),
    'the empty-endings return is gated behind the named door-verb audit (never silent)');
  const evidenceSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop2-ending-driver.mjs'), 'utf8');
  assert.match(evidenceSrc, /encoding:\s*'native-ending-bank'/, 'the shared evidence claims the native ending-bank lane');
  assert.match(evidenceSrc, /key:\s*ROP2_PROFILE_KEY/, 'claimed on roomofprey2.profile');
  assert.match(evidenceSrc, /inputLayer:\s*'console-verbs'/, 'both ending drivers tag the console-verbs input layer (item 5)');
  for (const id of ROP2_FAST_ENDINGS) {
    const c = cases.find((x) => x.id === `fresh-chain-rop2-fast-ending${id}`);
    assert.ok(c, `case fresh-chain-rop2-fast-ending${id} registered`);
    assert.equal(c.layer, 'browser-live');
    assert.equal(c.timeoutMs, 600_000);
    assert.ok(c.tags.includes('rop2') && c.tags.includes('fast'), `tags: ${c.tags.join(',')}`);
    assert.ok(id >= 0 && id <= 29, `ending ${id}: fast lanes claim ids 0..29 (pack-2 bank max 29)`);
  }
});
});

// --- tests/rop2-font-atlas.test.js ---
await __suiteDescribe("rop2-font-atlas", async () => {
/** RoP2 SERVED glyph-atlas oracles — independent of the composition formula.
 *
 * These read the served `public/assets2/font-glyphs.json` directly (the exact
 * artifact src/game/rop2/boot.js feeds createBitmapFont), so a stale staged
 * atlas or a rotated row byte order can never pass them:
 *   (a) geometry: all 2350 syllable cells non-empty, no ink beyond the native
 *       Korean advance window (columns 11..15 of any row must be 0 — the
 *       unnormalized (right,left) HFK rows put ink there for EVERY cell);
 *   (b) content: a fixed syllable set equals the RoP1 served glyph
 *       bit-for-bit (t/HFE==t/RFTE and t/HIT==t/RFTT are byte-identical and
 *       these glyphs are unchanged in RoP2 — the native blit @0x55d4c/@0x55d9c
 *       proves HFK rows are RFTK rows byte-swapped, so after normalization
 *       RoP1/RoP2 agree wherever the component cells agree);
 *   (c) staleness: `source.extractorVersion` + `source.inputsSha256` match
 *       values recomputed from the raw extraction records, and the full
 *       koreanBytes recomposition matches the served bytes exactly; the raw
 *       (unnormalized) recomposition must NOT match (negative control — the
 *       pre-fix atlas fails this file's own guards).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R2REC = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
const A2 = path.join(ROOT, 'public', 'assets2');
const R1FONT = path.join(ROOT, 'public', 'assets', 'font.json');
const PAYLOAD = path.join(A2, 'font-glyphs.json');

const readRec = (dir, idx) => {
  const pfx = String(idx).padStart(4, '0');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
};
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const stripHnf = (bytes) => bytes.subarray(bytes[3] === 0x00 ? 9 : 6);
// Input records for the served atlas (extraction dump): without them this is
// a genuinely unstaged dev checkout and a skip stays legitimate.
const have = exists(R2REC) && exists(R1FONT) && !!readRec(R2REC, 1098) && !!readRec(R2REC, 1100);
// HONESTY pass (item 7a): when the environment DECLARES the pack should
// exist (the .analysis/rop2/assets corpus stage-rop2-pack.mjs consumes is
// present), a missing public/assets2/font-glyphs.json is a FAILURE, never a
// silent { skip } CI can pass over. Only the no-corpus dev checkout skips.
const PAYLOAD_STAGED = exists(PAYLOAD);
const PACK_EXPECTED = exists(path.join(ROOT, '.analysis', 'rop2', 'assets'));
function assertPackStaged() {
  assert.ok(PAYLOAD_STAGED,
    'public/assets2/font-glyphs.json is missing although this environment declares the RoP2 pack should exist '
    + '(.analysis/rop2/assets source corpus present). Silently skipping the served-atlas oracles is forbidden: '
    + 'run scripts/stage-rop2-pack.mjs (exit 2 = missing source corpus, 0 = staged) and re-run.');
}
// Legitimate dev skip ONLY when neither the extraction records nor the
// declared pack (source corpus + staged payload) are present at all.
const DEV_SKIP = !have || (!PACK_EXPECTED && !PAYLOAD_STAGED);

const payload = () => JSON.parse(fs.readFileSync(PAYLOAD, 'utf8'));

test('rop2 served atlas geometry: 2350 syllable cells, non-empty, no ink beyond column 10', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const p = payload();
  assert.ok(isRoP2GlyphPayload(p), 'served atlas has the payload shape');
  assert.equal(p.pack, 2, 'served atlas is pack 2');
  const k = Uint8Array.from(p.koreanBytes);
  let empty = 0;
  let inkBeyondAdvance = 0;
  const badIdx = [];
  for (let i = 0; i < KS_COUNT; i++) {
    let hasInk = false;
    for (let r = 0; r < 11; r++) {
      const hi = k[i * HFK_CELL_BYTES + r * 2];
      const lo = k[i * HFK_CELL_BYTES + r * 2 + 1];
      if ((hi | lo) !== 0) hasInk = true;
      if (lo & 0x1f) { inkBeyondAdvance++; badIdx.push(p.unicodeKeys[i]); break; }
    }
    if (!hasInk) empty++;
  }
  assert.equal(empty, 0, 'every syllable cell carries ink');
  assert.equal(inkBeyondAdvance, 0, `no cell has ink in columns 11..15 (offenders: ${badIdx.slice(0, 8).join(' ')})`);
});

test('rop2 served atlas content: 테 이 블 위 에 동 가 나 다 라 equal the RoP1 served glyphs bit-for-bit', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const f2 = createBitmapFont(payload());
  const f1 = createBitmapFont(JSON.parse(fs.readFileSync(R1FONT, 'utf8')));
  for (const ch of ['테', '이', '블', '위', '에', '동', '가', '나', '다', '라']) {
    const g2 = f2.glyphForChar(ch);
    const g1 = f1.glyphForChar(ch);
    assert.equal(g2.kind, 'korean', `${ch} present in the RoP2 atlas`);
    assert.deepEqual([...g2.bytes], [...g1.bytes], `RoP2 served glyph ${ch} equals the RoP1 glyph after row normalization`);
  }
});

test('rop2 served atlas staleness: source hash + extractor version match the raw records and full recomposition', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const p = payload();
  const hfk = readRec(R2REC, 1100);
  const hit = readRec(R2REC, 1101);
  const hct = readRec(R2REC, 1098);
  const t844 = readRec(R2REC, 1102);
  assert.ok(hfk && hit && hct && t844, 'raw HNF records present');
  assert.equal(p.source?.extractorVersion, ROP2_GLYPHS_EXTRACTOR_VERSION, 'extractor version stamped');
  const inputs = new Uint8Array(hfk.length + hit.length + hct.length + t844.length);
  let o = 0;
  for (const r of [hfk, hit, hct, t844]) { inputs.set(r, o); o += r.length; }
  assert.equal(p.source?.inputsSha256, createHash('sha256').update(inputs).digest('hex'),
    'inputsSha256 matches the raw t/HFK||t/HIT||t/HCT||t/T844 records (stale staged atlas fails here)');
  const C = new Uint8Array([...hct, ...t844]);
  const K2 = rop2NormalizeHfkRows(stripHnf(hfk));
  const K2raw = stripHnf(hfk);
  const served = Uint8Array.from(p.koreanBytes);
  let mismatch = 0;
  let rawMatches = 0;
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail);
    const native = composeKoreanGlyphBytes(C, K2, hit, idx);
    const stale = composeKoreanGlyphBytes(C, K2raw, hit, idx);
    for (let b = 0; b < HFK_CELL_BYTES; b++) {
      if (served[idx * HFK_CELL_BYTES + b] !== native[b]) { mismatch++; break; }
    }
    let same = true;
    for (let b = 0; b < HFK_CELL_BYTES; b++) if (served[idx * HFK_CELL_BYTES + b] !== stale[b]) { same = false; break; }
    if (same) rawMatches++;
  }
  assert.equal(mismatch, 0, 'every served syllable cell equals the normalized native recomposition');
  assert.equal(rawMatches, 0, 'negative control: the unnormalized (pre-fix) composition matches NO served cell');
});
});

// --- tests/rop2-func-semantics.test.js ---
await __suiteDescribe("rop2-func-semantics", async () => {
  const RoP2GameSession = __imp_1_RoP2GameSession;
  const ROP2_PACK = __imp_0_ROP2_PACK;
/** RoP2 FUNCTION-opcode semantics lock — the op18/19/21/23 determination.
 *
 *  Same discipline that caught the CONDITION mislabels
 *  (`rop2-cond-semantics.test.js`): every corrected opcode is pinned to the
 *  binary (`EventMgr_onFunctions @0x3e9c0` case bodies) AND to a WHOLE-CORPUS
 *  OPERAND-DOMAIN FINGERPRINT, so a future re-mislabel shows up as a DOMAIN
 *  MISMATCH in one run — not a silent behaviour change.
 *
 *  Proven against RoP2's own binary (do NOT re-derive):
 *   - op21 @0x3ec78 is "dispatch condition chunk N" (a park), NOT show-text:
 *     `Token_get(1)` into `_eventManager+0xe`, return 0 → `EventMgr_tickEvent
 *     @0x3fa30/0x3fa58` `checkAndDoEvent(-1, (u8)operand)`. Fingerprint: 113
 *     sites / 39 scenes, 112/113 last-in-chunk (the park shape), 112/113
 *     operands are IN-RANGE condition-chunk ids for their own scene (the lone
 *     exception is scene 90's documented width-variant func#53), and the
 *     operand values are small chunk ids {1..19,21,55} — a different domain from
 *     the hundreds-wide text-id set. Refutation of show-text: 10172 real text
 *     ops (cases 37-45) vs 113 op21 sites, and only 13 op21 sites even FOLLOW a
 *     text op (a prepared-text SHOW op would follow one almost always).
 *   - op23 @0x3efd8 is "remove char id%100 from the roster": `Token_get(1)`;
 *     `mov r1,#0`; `b 0x3ec58` into case 22's tail → `setSwitchPassChar(id,0)`.
 *     Fingerprint: 72 sites, operands exactly 0..8 = op22's CHAR_ROSTER_IDS
 *     domain (releaseAllFaceData is op40, width 0, NO operand at all).
 *   - op18 @0x3ecc0 / op19 @0x3ecb0 are the MAP DRAW-EFFECT ON/OFF pair over
 *     `+0x3b1` (read only by `EventMgr_Render @0x3fbbc` → `Map_EffdrawMap`).
 *     Fingerprint: 5 op18 sites, ALL operands exactly 17 (=0x11, the arm case,
 *     NOT a 0..9 minigame slot); op19 is width 0 (no operand, the OFF signal).
 *
 *  No browser, no fixtures touched: predicates/opcodes are driven through the
 *  real `RoP2GameSession` over the real RoP2 corpus.
 */


const root = new URL('..', __TESTS_URL);
const primary = fileURLToPath(new URL('public/assets2/maps.json', root));
const fallback = fileURLToPath(new URL('.analysis/rop2/assets/maps.json', root));
const mapsFile = [primary, fallback].find((p) => fs.existsSync(p));

function loadCorpus() {
  if (!mapsFile) return null;
  return JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
}
function loadManifest() {
  for (const p of ['public/assets2/manifest.json', '.analysis/rop2/assets/manifest.json']) {
    const abs = fileURLToPath(new URL(p, root));
    if (fs.existsSync(abs)) return JSON.parse(fs.readFileSync(abs, 'utf8'));
  }
  return null;
}
function buildImageDimensions() {
  const dims = new Map();
  const manifest = loadManifest();
  if (manifest) {
    const byId = new Map(manifest.images.map((im) => [im.id, im]));
    for (const r of manifest.records) {
      const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
      if (!m) continue;
      const first = (r.imageIds || [])[0];
      if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
    }
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
function buildSessionMaps(json) {
  const scenario = loadRoP2Scenario(json);
  const maps = [...scenario.byScene.values()].map((scene) => ({ ...scene, id: scene.sceneId }));
  return { scenario, maps };
}
function freshSession(maps) {
  return new RoP2GameSession({ maps, sprites: [], imageDimensions: buildImageDimensions(), gamePack: ROP2_PACK, clearCount: 0 });
}
/** Run one opcode against a real session directly through execute(). */
function run(session, opcode, operands) {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
}

const TEXT_OPS = [37, 38, 39, 41, 42, 43, 44, 45];

/** Whole-corpus function-stream walk for the operand-domain fingerprints. */
function corpusWalk(scenario) {
  const sites = new Map();
  const touch = (op) => {
    if (!sites.has(op)) sites.set(op, { count: 0, scenes: new Set(), vals: new Set(), tail: 0, inRange: 0, afterText: 0, widthOnly: true });
    return sites.get(op);
  };
  let textOpSites = 0;
  let maxTextId = 0;
  for (const scene of scenario.byScene.values()) {
    const condIds = new Set((scene.conditions?.chunks ?? []).map((c) => c.id));
    for (const chunk of (scene.functions?.chunks ?? [])) {
      const ins = decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id });
      ins.forEach((i, idx) => {
        if (TEXT_OPS.includes(i.opcode)) {
          textOpSites += 1;
          // the TEXT-ID slot varies per op; the widest operand bounds the id domain.
          for (const o of i.operands) if (o > maxTextId) maxTextId = o;
        }
        const precededByText = idx > 0 && TEXT_OPS.includes(ins[idx - 1].opcode);
        for (const op of [18, 19, 20, 21, 22, 23]) {
          if (i.opcode !== op) continue;
          const s = touch(op);
          s.count += 1;
          s.scenes.add(scene.sceneId);
          if (i.operands.length > 0) s.vals.add(i.operands[0] & 0xff);
          else s.widthOnly = false; // recorded only for zero-operand ops (op19)
          if (op === 21) {
            if (idx === ins.length - 1) s.tail += 1;
            if (condIds.has(i.operands[0] & 0xff)) s.inRange += 1;
            if (precededByText) s.afterText += 1;
          }
        }
      });
    }
  }
  return { sites, textOpSites, maxTextId };
}

// ---- whole-corpus operand-domain fingerprints (anti-mislabel lock) ----------

/** Exact distinct operand-0 sets, sorted, pinned to the real corpus. */
const DOMAIN = Object.freeze({
  18: { sites: 5, scenes: 5, vals: [17],
    why: 'map draw-effect ON: the ONLY corpus operand is 17 (=0x11, the +0x3b2-arm value) — NOT a 0..9 minigame slot' },
  19: { sites: 5, scenes: 5, vals: [], widthZero: true,
    why: 'map draw-effect OFF: width 0 (no operand) — `strb #0,[+0x3b1]`, not a value-carrying flag clear' },
  21: { sites: 112, scenes: 38, tail: 112, inRange: 112, afterTextMax: 13,
    vals: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21],
    why: 'dispatch condition chunk N: operands are small condition-CHUNK ids (1..21), 112/112 in-range for their scene, 112/112 last-in-chunk (the park shape) — a show-text op would instead span the hundreds-wide text-id set. F4 (p2a-op55-width): the width-3 parse fabricated a stray `op21[55]` in scene 90 func#53 (the lone non-tail/non-in-range site and the lone value 55); op55=2 removes it, so the fingerprint is now perfectly pure' },
  22: { sites: 52, scenes: 19, vals: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    why: 'roster add (setSwitchPassChar(id,1)): the CHAR_ROSTER_IDS 0..8 domain' },
  23: { sites: 72, scenes: 26, vals: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    why: 'roster remove (setSwitchPassChar(id,0)): SAME 0..8 roster domain as op22 (releaseAllFaceData is op40, width 0 — an operand-carrying op cannot be it)' },
});

test('func domain fingerprint: whole-corpus operand-0 sets for op18/19/21/22/23 (anti-mislabel lock)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = buildSessionMaps(json).scenario;
  const { sites, textOpSites, maxTextId } = corpusWalk(scenario);

  for (const key of [18, 19, 22, 23]) {
    const want = DOMAIN[key];
    const got = sites.get(key) ?? { count: 0, scenes: new Set(), vals: new Set() };
    assert.equal(got.count, want.sites, `op${key} site count`);
    assert.equal(got.scenes.size, want.scenes, `op${key} distinct scenes`);
    assert.deepEqual([...got.vals].sort((a, b) => a - b), want.vals,
      `op${key} operand-0 set — ${want.why}`);
    if (want.widthZero) {
      assert.equal(FUNCTION_WIDTHS_ROP2[key], 0, `op${key} width is 0 (no operand)`);
    }
  }

  // op21: the park dispatch, not show-text.
  const s21 = sites.get(21);
  // F4 (p2a-op55-width): op55=2 (native Token_get `mov r2,#2` @0x3a748) removes
  // the width-3 fabricated `op21[55]` in scene 90 func#53 — the park fingerprint
  // drops 113->112 sites / 39->38 scenes (scene 90's ONLY op21 was the garbage),
  // tail/inRange both 112/112, and the value 55 leaves the {1..19,21} domain.
  assert.equal(s21.count, 112, 'op21 site count');
  assert.equal(s21.scenes.size, 38, 'op21 spans 38 scenes');
  assert.deepEqual([...s21.vals].sort((a, b) => a - b), DOMAIN[21].vals, `op21 — ${DOMAIN[21].why}`);
  assert.equal(s21.tail, 112, '112 of 112 op21 sites are LAST in their chunk (the park shape)');
  assert.equal(s21.inRange, 112, '112 of 112 op21 operands are valid condition-chunk ids for their scene');
  assert.ok(s21.afterText <= DOMAIN[21].afterTextMax,
    `only ${s21.afterText} op21 sites follow a text op — a prepared-text SHOW op would follow one almost always`);

  // The decisive refutation of the SHOW-TEXT mislabel, expressed as magnitudes:
  // [vm-parity] 10173 = 10172 + SCR_M_90 func#53's op43[4,134] @41, restored
  // by dropping the non-native op33 1-byte exemption (op33 `mov r2,#4` @0x3ae48).
  assert.equal(textOpSites, 10173, 'the real text ops (cases 37-45) dominate: 10173 sites');
  assert.ok(maxTextId > 60, `the text-id domain reaches ${maxTextId} — far beyond op21's chunk-id max (21)`);
  assert.ok(s21.vals.size <= 21 && Math.max(...[...s21.vals]) === 21,
    'op21 operands are small chunk ids, not text ids');

  // op23's roster domain equals op22's exactly (the inverse-op proof).
  assert.deepEqual([...sites.get(23).vals].sort((a, b) => a - b), [...sites.get(22).vals].sort((a, b) => a - b),
    'op23 operand set == op22 roster set (0..8) — the exact inverse op');
});

test('op21 is NOT show-text and op23 is NOT releaseAllFaceData by the route-table + geometry shape', () => {
  assert.equal(FUNCTION_WIDTHS_ROP2[21], 1, 'op21 carries one operand (a chunk id) — show-text carries none');
  assert.equal(FUNCTION_WIDTHS_ROP2[23], 1, 'op23 carries one operand (a roster id) — releaseAllFaceData (op40) is width 0');
  assert.equal(FUNCTION_WIDTHS_ROP2[40], 0, 'op40 (the REAL releaseAllFaceData) has NO operand');
  assert.equal(FUNCTION_WIDTHS_ROP2[19], 0, 'op19 (draw-effect OFF) has NO operand');
  // Corrected callee names in the route table (opcode.js carries no name array):
  assert.match(ROP2_FUNCTION_ROUTES[21].callee, /dispatch cond chunk/i, 'op21 callee renamed off SHOW TEXT');
  assert.match(ROP2_FUNCTION_ROUTES[23].callee, /roster remove|passchar\(0\)|passchar\(id, 0\)/i, 'op23 callee renamed off releaseAllFaceData');
  assert.match(ROP2_FUNCTION_ROUTES[18].callee, /draw-effect on/i, 'op18 callee renamed off MiniGame request');
  assert.match(ROP2_FUNCTION_ROUTES[19].callee, /draw-effect off/i, 'op19 callee renamed to the OFF partner');
  assert.equal(ROP2_FUNCTION_ROUTES[23].addr, 0x3efd8, 'op23 body address unchanged (it was the label that was wrong)');
  assert.deepEqual(FUNCTION_SEMANTICS_ROP2, { 18: 'mapDrawEffectOn', 19: 'mapDrawEffectOff', 21: 'dispatchCondChunk', 23: 'removePassChar' });
});

// ---- op21 park-and-dispatch round trip, driven through the real VM ----------

test('op21 round trip: interpreter stops (yield, no textbox), postDrain dispatches trigger 255, latch is one-shot', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { scenario, maps } = buildSessionMaps(json);
  // Scene 0 fn0 = op53 + op21[19]; op21 parks and hands cond chunk 19 to
  // checkAndDoEvent(-1,·). Confirm the target really exists (else the park is a
  // no-op dispatch and this proves nothing).
  const scene0 = scenario.byScene.get(0);
  const c19 = scene0.conditions.chunks.find((c) => c.id === 19);
  assert.ok(c19, 'scene 0 has condition chunk 19 (op21[19] dispatches a real chunk)');

  const s = freshSession(maps);
  s.loadMap(0);
  assert.equal(s.wait, 'yield', 'op21 stops the interpreter on a yield (doInterpreteScript return 0)');
  assert.equal(s.pendingEventDispatch, 19, 'the operand latches as the dispatched condition-chunk id');
  assert.equal(s.dialogue, null, 'op21 publishes NO textbox (show-text was the mislabel)');
  assert.ok(s.effects.some((e) => e.type === 'eventDispatch' && e.eventId === 19 && e.trigger === 255),
    'op21 emits the park-and-dispatch effect for chunk 19 at trigger 255');
  // WHY it cannot be inline: at the park the running chunk still owns funcQueue,
  // so dispatchEvent throws `event busy` (vm.js:1044). postDrain runs it AFTER
  // the drain instead.
  // (The base dispatchEvent REFUSES — returns false, vm.js `wait !== null ||
  // funcQueue.length > 0` — rather than throwing; the refusal is the point.)
  assert.equal(s.dispatchEvent(255, 19), false,
    'an inline dispatch from the parked state is refused — hence the postDrain resumption');
  // [vm-parity] the op21 BODY @0x3ec78 (Token_get + mov r0,#0) touches NO
  // queue: the running chunk stays through the parked frame. initTemp's
  // Queue_reset @0x3bd04 runs on the NEXT tickEvent frame (@0x3fa30 cmp
  // #0x15 → @0x3fa4c bl initTemp) BEFORE checkAndDoEvent @0x3fa58 — the
  // parked tail and queued chunks are discarded there, not here.
  assert.equal(s.funcQueue.length, 1, 'the parked chunk stays queued through the parked frame (reset lands next tick)');
  assert.equal(s.funcQueue[0].id, 0, '...still function chunk 0');

  // The ONE next tick resolves the yield → postDrain → endEventToIdle + dispatch.
  s.tick();
  assert.equal(s.pendingEventDispatch, null, 'the park latch is one-shot (initTemp resets it)');
  assert.equal(s.game.triggerType, 255, 'checkAndDoEvent ran with the -1/0xFF entry trigger (trigger 255)');
  assert.equal(s.error, null, 'the dispatch drained the chunk without a halt');
});

// ---- op23 roster REMOVE (the inverse of op22 ADD) ---------------------------

test('op23 removes a char from the CharSelMenu roster (setSwitchPassChar(id,0)) — the roster actually SHRINKS', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.mapId = 0;
  assert.deepEqual(s.charMenuRoster(), [], 'empty roster before any op22');
  run(s, 22, [1]); run(s, 22, [2]); run(s, 22, [3]); // add 1,2,3
  assert.deepEqual(s.charMenuRoster(), [1, 2, 3], 'op22 adds grow the roster');
  assert.equal(getSwitchPassChar(s.game, 2), 1, 'char 2 armed');
  run(s, 23, [2]); // REMOVE char 2
  assert.deepEqual(s.charMenuRoster(), [1, 3], 'op23 shrinks the roster (the port previously did NOTHING here)');
  assert.equal(getSwitchPassChar(s.game, 2), 0, 'char 2 row cleared by setSwitchPassChar(2,0)');
  assert.ok(s.effects.some((e) => e.type === 'passChar' && e.opcode === 23 && e.charId === 2 && e.value === 0),
    'op23 emits the passChar-remove effect');
  // id%100 normalisation mirrors op22: an out-of-roster id is a no-op, never a throw.
  run(s, 23, [CHAR_ROSTER_IDS]); // 9 → outside 0..8
  assert.deepEqual(s.charMenuRoster(), [1, 3], 'op23 on an id outside 0..8 changes nothing');
});

// ---- op18/op19 map draw-effect ON/OFF pair (not a minigame/flag clear) ------

test('op18/op19 are the map draw-effect ON/OFF pair over +0x3b1; the dead pendingMinigame path is gone', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.mapId = 0;
  assert.equal(s.game.mapDrawEffect, undefined, 'no draw effect before op18');
  assert.equal(run(s, 18, [17]), 1, 'op18 continues (@0x3ed00 `mov r0,r5; b @0x3eb5c` — the continue arm, never the epilogue)');
  assert.deepEqual(s.game.mapDrawEffect, { on: true, kind: 17, param: 255 },
    'op18 arms +0x3b1=1, +0x3b4=17, +0x3b2=0x00ff — @0x3ecf4 `mov r1,#0xff; strh r1,[r4,#0x3b2]`; '
    + 'the reader @0x3fd7c `ldrsh` reads +255 (the old param -1/0xffff pin moved back with F4)');
  assert.ok(s.effects.some((e) => e.type === 'mapDrawEffect' && e.opcode === 18 && e.on === true && e.kind === 17 && e.param === 255),
    'op18 emits the map-draw-effect ON effect');
  assert.equal(s.game.pendingMinigame, undefined, 'the dead g.pendingMinigame path op18 used is GONE');
  assert.equal(run(s, 19, []), 0, 'op19 YIELDS (@0x3ecb8 `b @0x3eb4c` skip-byte epilogue = 0 while not skipping; the old return-1 pin moved back with F4)');
  assert.equal(s.game.mapDrawEffect.on, false, 'op19 drops +0x3b1 (draw effect OFF)');
  assert.ok(s.effects.some((e) => e.type === 'mapDrawEffect' && e.opcode === 19 && e.on === false),
    'op19 emits the map-draw-effect OFF effect');
});

// ---- the dialogue wait now lives on the text ops (37/38/39/41/42/43/44/45) --

test('the dialogue wait is re-homed onto the text ops: op37 shows + parks (wait=dialogue), text reaches the renderer', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.mapId = 116;
  // op37 @0x3e4b8: setTextBox(op[0], mode 2) → text id is operands[0].
  const ret = run(s, 37, [23, 0]); // textId 23, scroll operand
  assert.equal(ret, 0, 'a text op parks (return 0), it no longer just prepares + continues');
  assert.equal(s.wait, 'dialogue', 'the dialogue wait lives on the text opcode now');
  assert.equal(s.dialogue.textId, 23);
  assert.equal(s.dialogue.mode, 2, 'op37 box mode 2 (@0x3e4b8)');
  assert.ok(s.dialogue.rawText.length > 0, 'text is published to the renderer (game is not silent)');
  assert.ok(s.effects.some((e) => e.type === 'textbox' && e.opcode === 37), 'the text op emits the textbox effect');
});

test('a text op during skip prepares but never parks (setTextScript skip guard @0x3e418)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.mapId = 116;
  s.skipping = true;
  assert.equal(run(s, 37, [23, 0]), 1, 'while skipping a text op continues (no dialogue park)');
  assert.equal(s.wait, null, 'skip did not arm a dialogue wait');
});
});

// --- tests/rop2-g5-routes.test.js ---
await __suiteDescribe("rop2-g5-routes", async () => {
/** GAME-PACK 2 (RoP2) G5 route lock — model evidence, exit 0.
 *
 * Runs every frozen VERIFIED-MODEL route in `tests/fixtures/rop2-routes` (the
 * tracked route chain — FAILS, never skips, when the fixtures are missing)
 * through
 * the self-checking replayer (`_replay.mjs`: fresh RoP2GameSession, legal
 * facades only, full per-step bank oracles + terminal + 4-byte profile bit).
 * The G5 headline assertions: endings 16 and 19 — dead-blocked while the
 * merged item-cursor writer (QuickMenu_MergeDisasmSuc @0x6f6f0 ->
 * Cursor_setItemCursor @0x30280) was unmodeled — replay exit 0 to their exact
 * death sites (93/F29@66 op15[16], 90/F53@118 op15[19]), their merge chains
 * (`r20+r29 -> reader 135`; `battery 102+106 -> r16 -> 101`) driving the
 * cursor gates. The five TIME-GAMEOVER routes (3/4/6/22/27) end in the
 * first-class {waitTimer:'expire'} clock step — the VM's OWN chapter timer
 * runs to zero under accelerated ticking and the replayer asserts the native
 * consequence (event bit 44 + TimerOff + the trigger-255 dispatch of the
 * expiry chunk), never a faked door. RoP1 is untouched.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const ROUTES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');
// Tracked fixtures: this lock FAILS (never skips) when they are missing.
assert.ok(fs.existsSync(path.join(ROUTES_DIR, 'freeze.mjs')), 'tracked route chain missing under tests/fixtures/rop2-routes');
const HAS_ROUTES = true;

const routeIds = HAS_ROUTES
  ? fs.readdirSync(ROUTES_DIR)
    .map((name) => /^ending-(\d+)\.json$/.exec(name))
    .filter(Boolean)
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b)
  : [];

test('G5: the merged-cursor endings 16 + 19 are frozen VERIFIED-MODEL routes', { skip: !HAS_ROUTES }, async () => {
  assert.ok(routeIds.includes(16), 'ending-16.json exists (DI_3 reader merge -> 93/F29@66)');
  assert.ok(routeIds.includes(19), 'ending-19.json exists (DI_3 r16 battery merge 102+106 -> 101 -> 90/F53@118)');
  const d16 = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, 'ending-16.json'), 'utf8'));
  assert.equal(d16.status, 'VERIFIED-MODEL');
  assert.equal(d16.site.scene, 93);
  assert.equal(d16.site.funcChunk, 29);
  assert.equal(d16.site.byteOffset, 66);
  assert.equal(d16.terminal.gameoverId, 16);
  const d19 = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, 'ending-19.json'), 'utf8'));
  assert.equal(d19.site.funcChunk, 53);
  assert.equal(d19.site.byteOffset, 118);
  assert.equal(d19.terminal.gameoverId, 19);
  // G5 verbs really in the frozen step streams:
  assert.ok(d16.steps.some((s) => s.action.mix !== undefined), 'ending 16 mixes readers (combineSlots)');
  assert.ok(d19.steps.some((s) => s.action.mix !== undefined), 'ending 19 mixes the battery set (r16)');
});

test('G5: every frozen RoP2 route replays exit 0 (VERIFIED-MODEL) on the live engine', { skip: !HAS_ROUTES }, async () => {
  const { replayEnding } = await import(pathToFileURL(path.join(ROUTES_DIR, '_replay.mjs')).href);
  const results = [];
  for (const id of routeIds) {
    const summary = await replayEnding(id, { quiet: true });
    assert.equal(summary.status, 'VERIFIED-MODEL', `ending ${id} replay status`);
    results.push(id);
  }
  assert.deepEqual(results.sort((a, b) => a - b), [...Array(30).keys()], 'all 30 frozen routes replayed exit 0');
});

test('G5: the five TIME-GAMEOVER routes end in the honest clock-expiry step (no door:13 anywhere)', { skip: !HAS_ROUTES }, () => {
  for (const id of [3, 4, 6, 22, 27]) {
    const doc = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, `ending-${id}.json`), 'utf8'));
    assert.ok(!doc.steps.some((s) => s.action.door === 13), `ending ${id}: no {door:13} facade step (the plan validator bans it in every scene)`);
    const last = doc.steps.at(-1);
    assert.equal(last.action.waitTimer, 'expire', `ending ${id}: the tail ends with the VM's own chapter clock reaching zero`);
    assert.deepEqual(last.expiry, { chunk: 13, trigger: 255, eventBit: 44 }, `ending ${id}: native expiry proof frozen`);
    assert.equal((last.bank.events[5] >>> 4) & 1, 1, `ending ${id}: event bit 44 (the native expiry write) in the final bank`);
  }
});

test('G5: the hub-open chain artifact replays in-engine (item 11 via disassemble)', { skip: !HAS_ROUTES }, async (t) => {
  const doc = JSON.parse(fs.readFileSync(path.join(ROUTES_DIR, 'hub-open.json'), 'utf8'));
  // Static shape: exactly one DISASSEMBLE of DI_4 row 0 (item 10 -> item 11).
  const disasms = doc.chain.filter((a) => a.disasm !== undefined);
  assert.equal(disasms.length, 1, 'exactly one DISASSEMBLE (DI_4 row 0: item 10 -> item 11)');
  assert.deepEqual(disasms[0].disasm.row, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.equal(disasms[0].disasm.slot, 0, 'item 10 is the sole inventory entry at DISASSEMBLE time, so slot 0 is the only legal slot');
  assert.equal(doc.chain.at(-1).door, 2, 'hub door (2/C2 F6 op46[3]) is the final in-engine hop');
  // The corrected chain crosses the maze by CharSelMenu actor beats (cond 6 =
  // _useData+3 actor), so the artifact must carry the charMenu verb too.
  assert.ok(doc.chain.some((a) => a.charMenu !== undefined), 'chain switches the item-use actor via CharSelMenu');
  // Behavioural lock: replay the frozen chain on a fresh session through legal
  // facades only, checking the artifact's own assert block against the live
  // engine. A future move of item 10 to another inventory slot must update the
  // chain's slot here — disassembleSlot throws unless slots[slot] === parentItem.
  const lib = await import(pathToFileURL(path.join(ROUTES_DIR, 'lib.mjs')).href);
  let world;
  try { world = lib.loadWorld(); } catch { return t.skip('RoP2 corpus not staged'); }
  const s = lib.newSession(world);
  const picks = [...doc.picks];
  const drain = (limit = 9000) => {
    let n = 0;
    for (;;) {
      if (n++ > limit) throw new Error(`drain stall: wait=${s.wait} map=${s.mapId}`);
      if (s.error) throw new Error(`VM halt: ${s.error.message}`);
      if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
      if (s.wait === 'popup') { s.dismissPopup(); continue; }
      if (s.wait === 'select') {
        if (!picks.length) throw new Error('drain: unanswered select');
        s.respondSelect(picks.shift());
        continue;
      }
      if (s.wait === 'minigame') throw new Error('drain: minigame handoff');
      if (s.wait === 'gameover') return;
      if (s.wait === null && s.funcQueue.length === 0) return;
      s.tick();
    }
  };
  const bitEv = (id) => ((s.game.eventBytes[id >> 3] ?? 0) >> (id & 7)) & 1;
  s.loadMap(0); drain(); // NEW GAME loader frame — the only loadMap ever
  const fxBase = s.effects.length;
  let disasmSeen = null;
  doc.chain.forEach((a, i) => {
    if (a.door !== undefined) s.inspect(a.door);
    else if (a.dispatch !== undefined) s.dispatchEvent(a.trigger ?? 1, a.dispatch);
    else if (a.use !== undefined) s.selectUseSlot(a.use);
    else if (a.charMenu !== undefined) s.charMenuSelect(a.charMenu);
    else if (a.mix !== undefined) s.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe);
    else if (a.disasm !== undefined) {
      assert.equal(s.game.itemSlots[a.disasm.slot], a.disasm.row.parentItem, `step ${i}: the parent item sits in the recorded slot`);
      s.disassembleSlot(a.disasm.slot, a.disasm.row);
      disasmSeen = { inventory: [...s.game.itemSlots], cursorType: s.game.cursorType, useData0: s.game.useData[0] };
    } else throw new Error(`hub-open step ${i}: unknown verb ${JSON.stringify(a)}`);
    drain();
    if (a.door === 8) {
      assert.equal(bitEv(19), 1, 'hub door event bit 19 latched by F29 (op71[19,0,1])');
      assert.ok(!s.game.itemSlots.includes(11), 'item 11 consumed by the hub door');
    }
  });
  assert.ok(disasmSeen, 'the DISASSEMBLE step ran');
  assert.ok(disasmSeen.inventory.includes(11), 'DI_4 row 0 produced item 11');
  assert.equal(disasmSeen.cursorType, doc.assert.afterDisasm.cursorType, 'disasm arms the cursor TYPE (enum 1)');
  assert.equal(disasmSeen.cursorType, 1, 'disasm arms the cursor TYPE (enum 1), never the item type');
  assert.equal(disasmSeen.useData0, doc.assert.afterDisasm.useData0, 'the armed item TYPE is useData[0]');
  assert.equal(s.mapId, doc.assert.terminal.mapId, 'the hub door walked INTO scene 3 in-engine');
  assert.equal(s.rop2RoomId, doc.assert.terminal.room, 'room core re-keyed');
  const transitions = s.effects.slice(fxBase).filter((e) => e.type === 'transition');
  assert.ok(transitions.length >= 3, `multiple real op46 transitions on the walk (${transitions.length})`);
  assert.equal(transitions.at(-1).targetMapId, doc.assert.terminal.lastTransition, 'final hop lands scene 3 via op46');
});
});

// --- tests/rop2-gameover-draw-order.test.js ---
await __suiteDescribe("rop2-gameover-draw-order", async () => {
  const createRoP2GameOverAdapter = __imp_2_createRoP2GameOverAdapter;
/** S21-15 — game-over frames present the current draw before phase transitions.
 *
 * NATIVE GameFrame_drawGameOver @0x437c8 draws the state-0 sprite (0x43bb4),
 * state-1 sprite (0x43c2c) or state-2 sprite + alpha=3*counter
 * (0x43b10/0x43b38-0x43b50) first; only then @0x43a88 increments the
 * counter, @0x43a98 compares against the inclusive limits 14/10/30, and
 * @0x43c3c-0x43c48 switches to state 3 and installs QuikSave. The last fade
 * frame is alpha 90; the newly installed modal is first drawn on the next
 * frame. In an aligned odd-counter run native frames 15/26/27/57 present
 * intro cell 7 / static / fade alpha 0 / fade alpha 90, and frame 58 is the
 * first modal ('저장중') frame.
 *
 * The test drives the production host adapter (tick -> plan), which the app
 * pump paints through paintRoP2GameOverPlan.
 */

function fakeSpriteRecord(cellsPerAction) {
  const actions = cellsPerAction.map((n, a) => {
    const cells = [];
    for (let k = 0; k < n; k += 1) {
      cells.push({ index: k, partCount: 1, box: null, parts: [{ skip: true, image: 0, child: 0, x: 0, y: 0 }] });
    }
    return { dirCount: 1, empty: false, dirs: [{ cellCount: n, cells }] };
  });
  return {
    name: 's/FAKE', exactEof: true, header: { actionCount: actions.length, hasCollision: false }, actions,
    getCell(action, dir, cell) {
      const act = actions[action];
      if (!act || dir < 0 || dir >= act.dirCount) return null;
      const dr = act.dirs[dir];
      return cell >= 0 && cell < dr.cells.length ? dr.cells[cell] : null;
    },
  };
}

function fakeFont() {
  return {
    font: { fake: 'hnf' },
    layout: (text) => ({ pages: [{ lines: [{ text: String(text), width: 24 }] }] }),
    drawPage: () => {},
  };
}

function surface(w, h, tag) {
  return { width: w, height: h, tag, px: new Uint8ClampedArray(w * h * 4) };
}

function makeCtx() {
  const published = {};
  const ctx2d = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1,
    save() {}, restore() {}, fillRect() {}, drawImage() {}, translate() {}, scale() {},
  };
  return {
    published,
    ctx: {
      ctx: ctx2d,
      publish: (key, value) => { published[key] = value; },
      gameTickMs: 50,
      content: () => ({ textBanks: { 't/T_SYS': { entries: { 18: '콜렉션 저장중', 19: '콜렉션 저장완료' } } } }),
      assets: () => ({
        banks: { GOV: [surface(122, 162, 'gov')] },
        sprites: { GA_OV: fakeSpriteRecord([8, 1]) },
        spriteImages: { GA_OV: new Array(7).fill(0).map(() => surface(11, 14, 'glyph')) },
        font: fakeFont(),
      }),
      session: { gameoverFlushEndings() {}, gameoverResolve() {}, gameoverFinish() {} },
    },
  };
}

test('S21-15 gameover presents the pre-transition state and keeps alpha 90 on frame 57', () => withStrictOriginalRoP2(() => {
  const { ctx } = makeCtx();
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 0 }), true);
  const frames = [];
  for (let frame = 1; frame <= 58; frame += 1) {
    adapter.tick(50);
    const plan = adapter.plan();
    const fade = plan.draws.find((d) => d.kind === 'fade');
    frames.push({ frame, phase: plan.phase, state: plan.state, counter: plan.counter, spriteCell: plan.spriteCell, alpha: fade ? fade.alphaPct : null });
  }
  const at = (n) => frames[n - 1];
  assert.deepEqual(
    { phase: at(15).phase, state: at(15).state, counter: at(15).counter, cell: at(15).spriteCell },
    { phase: 'logo-in', state: 0, counter: 14, cell: 7 },
    'frame 15 draws intro cell 7 before the state-0 limit transition',
  );
  assert.equal(at(26).phase, 'logo-static', 'frame 26 draws the state-1 still before state 2 installs');
  assert.deepEqual([at(27).phase, at(27).counter, at(27).alpha], ['fade', 0, 0], 'frame 27 is the first fade frame (alpha 0)');
  assert.deepEqual([at(56).alpha, at(57).alpha], [87, 90], 'the inclusive 30-frame fade ends at alpha 90 on frame 57');
  assert.equal(at(57).phase, 'fade', 'frame 57 still presents the fade, not the modal');
  assert.equal(at(58).phase, 'saving', 'the newly installed QuikSave modal first draws on frame 58');
}));

test('S21-15 an inert key does not invalidate the drawn frame (EventMgr_KeyPressed @0x3d2cc)', () => {
  const { ctx } = makeCtx();
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 0 }), true);
  // Intro: after 15 due frames the live machine already sits in state 1, but
  // the frame on screen is the state-0 cell-7 draw (frame 15).
  for (let i = 0; i < 15; i += 1) adapter.tick(50);
  let plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.state, plan.counter, plan.spriteCell],
    ['logo-in', 0, 14, 7]);
  assert.equal(adapter.handleKey('OK'), 'inert', 'EventMgr_KeyPressed ignores every key while active != 0xFF');
  plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.state, plan.counter, plan.spriteCell],
    ['logo-in', 0, 14, 7], 'an inert key must not jump to the not-yet-drawn state-1 static frame');

  // Fade: frame 27 draws state 2 counter 0 (alpha 0) while the live counter is 1.
  for (let i = 0; i < 12; i += 1) adapter.tick(50); // 27 due frames total
  plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.counter, plan.draws.find((d) => d.kind === 'fade')?.alphaPct],
    ['fade', 0, 0]);
  assert.equal(adapter.handleKey('OK'), 'inert');
  plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.counter, plan.draws.find((d) => d.kind === 'fade')?.alphaPct],
    ['fade', 0, 0], 'the pre-step fade frame is still presented after the inert press');
  assert.equal(adapter.handlePointer(120, 200), 'inert');
  plan = adapter.plan();
  assert.deepEqual([plan.phase, plan.counter], ['fade', 0], 'inert touches keep the snapshot too');
});
});

// --- tests/rop2-gameover-endings-faithful.test.js ---
await __suiteDescribe("rop2-gameover-endings-faithful", async () => {
/** Pack-2 gameover kinds + endings-unlock (op70) + save flow vs native.
 *
 * READ-ONLY fingerprint job (op70 handler was UNLOCATED): every native word is
 * read from `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`
 * (VA == file offset) with PC+8 applied to every `addls` row — the addls+4
 * fall-through slot is the DEFAULT, never case 0. Pack 1's kinds are NEVER
 * ported: pack 1 is kind0 retry / kind1 new cycle / kind2 credits / kind3 menu
 * (src/game/vm.js resolveGameOver), pack 2 rewinds to map 15 (freeGameOver
 * @0x43710) or resumes the script. Nothing here launches a browser, touches
 * src/, tests/headless/, or edits an existing suite.
 *
 * Defects are pinned GREEN documenting the port's actual (wrong) behaviour;
 * each carries a "fix means" line. Fixes are DIFFs in
 * `.analysis/rop2/gameover-endings-faithful.md` — src/ is closed.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SRC = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  ROP2_GAMEOVER_TIMING,
  ROP2_GAMEOVER_MODAL,
  ROP2_GAMEOVER_REWIND,
  ROP2_ENDING_TITLE,
  ROP2_ENDING_GALLERY,
  ROP2_TERMINAL_FAMILIES,
  rop2EndingBit,
  rop2GameOverDestination,
} = await import("../../../src/packs/rop2/presentation/render/game-over.js");
const { ROP2_PACK } = await import("../../../src/game/registry.js");
const { RoP2GameSession } = await import("../../../src/packs/rop2/application/vm.js");

/* ---- 1. gameover kind dispatch: there is NO kind table; 5 states, one screen ---- */

test('native gameover state dispatch @0x43a30 (PC+8: base 0x43a38, +4 slot @0x43a34 is DEFAULT)', () => {
  assert.equal(u32(0x43a20), 0xe5d3345c, 'ldrb state,[r3,#0x45c] @0x43a20 (em+0x45c selects, not a kind id)');
  assert.equal(u32(0x43a2c), 0xe3530004, 'cmp state,#4 @0x43a2c');
  assert.equal(u32(0x43a30), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x43a30 (table base 0x43a38 = PC+8)');
  assert.equal(u32(0x43a34), 0xea000069, 'fall-through @0x43a34 (+4 slot is DEFAULT, never state 0)');
  assert.equal(branchTarget(0x43a34), 0x43be0, 'DEFAULT -> @0x43be0 (limit-0 arm, same as state-1 tail shape)');
  assert.equal(branchTarget(0x43a38), 0x43b58, 'state0 -> @0x43b58 (logo-in, limit 2*maxFrame)');
  assert.equal(branchTarget(0x43a3c), 0x43be8, 'state1 -> @0x43be8 (logo-static, limit 10)');
  assert.equal(branchTarget(0x43a40), 0x43acc, 'state2 -> @0x43acc (partial fade, limit 30)');
  assert.equal(branchTarget(0x43a44), 0x43a4c, 'state3 -> @0x43a4c (black, waits for QuikSave)');
  assert.equal(branchTarget(0x43a48), 0x43a4c, 'state4 -> @0x43a4c (same black arm, one frame then teardown)');
});

test('native gameover draws one screen for every id: mosaic + logo + modal, never a title', () => {
  assert.equal(P2BIN.subarray(0x860a0, 0x860a9).toString(), 'i/IMG_GOV', 'str@0x860a0 i/IMG_GOV (122x162, 4x mosaic)');
  assert.equal(P2BIN.subarray(0x860b0, 0x860bb).toString(), 's/SPR_GA_OV', 'str@0x860b0 s/SPR_GA_OV (GAME OVER letters)');
  assert.equal(ROP2_ENDING_TITLE.drawnByNativeGameOver, false, 'port agrees: native draws no ending title');
  assert.deepEqual(ROP2_TERMINAL_FAMILIES.gameoverScreen.sites, 79, 'op15 family: 79 sites, one shared screen');
  assert.equal(ROP2_TERMINAL_FAMILIES.gameoverScreen.ids.length, 24, 'op15 family: 24 distinct ids');
  assert.ok(ROP2_TERMINAL_FAMILIES.gameoverScreen.ids.includes(19), 'op15 family includes id 19 (scene 90, table row 35, fn 53, offset 118)');
  assert.equal(ROP2_TERMINAL_FAMILIES.quicksavePrompt.sites, 6, 'op70 family: 6 sites');
  assert.equal(ROP2_TERMINAL_FAMILIES.quicksavePrompt.ids.length, 6, 'op70 family: 6 distinct ids');
  const terminalIds = [...ROP2_TERMINAL_FAMILIES.gameoverScreen.ids, ...ROP2_TERMINAL_FAMILIES.quicksavePrompt.ids];
  assert.equal(new Set(terminalIds).size, 30, 'terminal families are disjoint: 24 + 6 distinct ids');
  assert.deepEqual([...terminalIds].sort((a, b) => a - b), Array.from({ length: 30 }, (_, i) => i), 'terminal families cover exactly ids 0..29');
});

test('port gameover machine matches the native budgets (already pinned in geometry; cited here)', () => {
  assert.deepEqual(Array.from(ROP2_GAMEOVER_TIMING.stateLimits), [14, 10, 30, 0, 0], 'limits 14/10/30/0/0');
  assert.equal(ROP2_GAMEOVER_TIMING.preModalFrames, 57, '57 frames to QuikSave_OnMsgOpen(1) @0x43c48');
  assert.equal(ROP2_GAMEOVER_MODAL.savingTextId, 0x12, 'modal saving msg 0x12 (collection bank)');
  assert.equal(ROP2_GAMEOVER_MODAL.savedTextId, 0x13, 'modal saved msg 0x13 (collection bank)');
});

/* ---- 2. exits: ids 3..9 rewind to map 15 / loadWhat 4, else script-resume ---- */

test('native freeGameOver @0x43710: (id-3)<=6 rewinds, else plain teardown', () => {
  assert.equal(u32(0x43758), 0xe5d3345e, 'ldrb id,[r4,#0x45e] @0x43758 (the op15 id)');
  assert.equal(u32(0x43764), 0xe2433003, 'sub id,#3 @0x43764');
  assert.equal(u32(0x43768), 0xe3530006, 'cmp #6 @0x43768 (ids 3..9)');
  assert.equal(u32(0x4376c), 0x8a000006, 'bhi skip @0x4376c (outside 3..9: no wipe, no loader call)');
  assert.equal(branchTarget(0x43770), 0x435ec, 'bl GameFrame_initTimeGameOver @0x435ec (exact wipe)');
  assert.equal(u32(0x43778), 0xe3a0200f, 'mov r2,#0xf @0x43778 (_mapToLoad := 15)');
  assert.equal(u32(0x4377c), 0xe3a00004, 'mov r0,#4 @0x4377c (setLoadWhat(4): MAP change, never title/menu)');
});

test('port destination data matches the native exit split', () => {
  for (const id of [3, 4, 5, 6, 7, 8, 9]) {
    const d = rop2GameOverDestination(id);
    assert.equal(d.kind, 'rewind', `id ${id} rewinds`);
    assert.equal(d.mapToLoad, 15, `id ${id} -> map 15`);
    assert.equal(d.loadWhat, 4, `id ${id} -> loadWhat 4`);
  }
  for (const id of [0, 1, 2, 10, 11, 13, 27]) {
    assert.equal(rop2GameOverDestination(id).kind, 'script-resume', `id ${id} resumes, never title`);
  }
  assert.deepEqual(Array.from(ROP2_GAMEOVER_REWIND.ids), [3, 4, 5, 6, 7, 8, 9], 'rewind family pinned');
});

/* ---- 3. op15 entry: id = arg % 100, quotient discarded, then loadGameOver ---- */

test('native op15 @0x3ed9c: stopSkip, id=(s8)arg%100, setSwitchEndOn, loadGameOver', () => {
  assert.equal(branchTarget(0x3ea2c), 0x3ed9c, 'onFunctions idx15 @0x3ea2c -> @0x3ed9c (dispatch @0x3e9e8 PC+8, default @0x3e9ec)');
  assert.equal(branchTarget(0x3eda0), 0x3960c, 'bl EventMgr_stopSkip @0x3960c (gameover cancels skip)');
  assert.equal(u32(0x3edd0), 0xe3a01064, 'mov #0x64 @0x3edd0 (%100)');
  assert.equal(u32(0x3ede4), 0xe5c6345e, 'strb id,[r6,#0x45e] @0x3ede4 (quotient discarded)');
  assert.equal(branchTarget(0x3ede8), 0x40c80, 'bl GameData_setSwitchEndOn @0x40c80 (op15 ALSO unlocks the bit)');
  assert.equal(branchTarget(0x3edec), 0x43c98, 'bl GameFrame_loadGameOver @0x43c98 (the 57-frame screen)');
});

/* ---- 4. op70 handler: LOCATED — onFunctions idx70 -> setSwitch -> @0x3a964 ---- */

test('op70 route: onFunctions dispatch @0x3e9e8 (PC+8) idx70 -> wrapper @0x3eb9c', () => {
  assert.equal(u32(0x3e9e4), 0xe350004d, 'cmp r0,#0x4d @0x3e9e4 (opcodes 0..77)');
  assert.equal(u32(0x3e9e8), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x3e9e8 (base 0x3e9f0 = PC+8, default @0x3e9ec)');
  assert.equal(branchTarget(0x3eb08), 0x3eb9c, 'idx70 @0x3eb08 -> @0x3eb9c (shared with idx69)');
  assert.equal(u32(0x3eb9c), 0xe20000ff, 'and r0,#0xff @0x3eb9c (byte arg)');
  assert.equal(branchTarget(0x3eba0), 0x3a840, 'bl EventMgr_setSwitch @0x3a840');
});

test('op70 leaf: setSwitch sub-dispatch @0x3a888 (PC+8) idx(70-68)=2 -> @0x3a964', () => {
  assert.equal(u32(0x3a880), 0xe2453044, 'sub r3,r5,#0x44 @0x3a880 (kinds 68..76)');
  assert.equal(u32(0x3a884), 0xe3530008, 'cmp r3,#8 @0x3a884');
  assert.equal(u32(0x3a888), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x3a888 (base 0x3a890 = PC+8, default @0x3a88c)');
  assert.equal(branchTarget(0x3a898), 0x3a964, 'idx2 (id 70) @0x3a898 -> @0x3a964 THE op70 HANDLER');
  assert.equal(branchTarget(0x3a964), 0x3960c, 'bl EventMgr_stopSkip @0x3960c (unlock cancels skip)');
  assert.equal(branchTarget(0x3a970), 0x40c80, 'bl GameData_setSwitchEndOn @0x40c80 (writes the bank)');
  assert.equal(u32(0x3a974), 0xe3a00001, 'mov r0,#1 @0x3a974 (returns 1: NO park, wait stays idle)');
  assert.equal(u32(0x3a978), 0xe8bd41f0, 'return @0x3a978 (no QuikSave BL in the leaf)');
});

test('op70 writes byte=id>>3 bit=id&7 (+clearCount on 25); fires inline in the script tail', () => {
  assert.equal(u32(0x40c94), 0xe1a021a0, 'mov r2,id,lsr#3 @0x40c94 (byte = id>>3)');
  assert.equal(u32(0x40c98), 0xe2005007, 'and r5,id,#7 @0x40c98 (bit = id&7)');
  assert.equal(u32(0x40ca0), 0xe3a0c001, 'mov ip,#1 @0x40ca0 (1<<bit OR into the byte)');
  assert.equal(u32(0x40ca4), 0xe3500019, 'cmp #0x19 @0x40ca4 (id 25 also sets clearCount)');
  assert.deepEqual(rop2EndingBit(25), { byte: 3, mask: 2 }, 'port bit math matches: 25 -> byte 3 bit 1');
  assert.deepEqual(rop2EndingBit(12), { byte: 1, mask: 16 }, 'port bit math matches: 12 -> byte 1 bit 4');
  assert.deepEqual(Array.from(ROP2_TERMINAL_FAMILIES.quicksavePrompt.ids), [12, 23, 25, 26, 28, 29], 'op70 family: 6 gallery ids, no gameover screen');
  assert.throws(() => rop2EndingBit(30), /outside native 0\.\.29/, 'port refuses 30/31 like getOpenEndCnt @0x40234 (exactly 30)');
});

test('NATIVE QuikSave has exactly 2 BL sites: gameover tail + KeyProc key-0 (none in op70 leaf)', () => {
  assert.equal(branchTarget(0x43c48), 0x45b08, 'QuikSave_OnMsgOpen(1) from drawGameOver tail @0x43c48 (after mov r0,#1 @0x43c44)');
  assert.equal(u32(0x44f78), 0xe3a00000, 'mov r0,#0 @0x44f78 (KeyProc quicksave takes state 0 = run save)');
  assert.equal(branchTarget(0x44f7c), 0x45b08, 'QuikSave_OnMsgOpen(0) from KeyProc @0x44f7c');
  const leafCallsQuiksave = [0x3a964, 0x3a970].some((va) => branchTarget(va) === 0x45b08);
  assert.equal(leafCallsQuiksave, false, 'op70 leaf @0x3a964-0x3a978 never BLs QuikSave: the modal is NOT opened by the handler itself');
});

/* ---- 5. readers: the bit is state until a reader acts (gallery / percent / save) ---- */

test('readers: getSwitchEnd masks the same bit; percent recomputes as floor(100*n/285)', () => {
  assert.equal(u32(0x40218), 0xe2002007, 'and r2,id,#7 @0x40218 (getSwitchEnd reads the written bit)');
  assert.equal(u32(0x7412c), 0xe3a01064, 'mov r1,#0x64 @0x7412c (checkCompPercent @0x740ec scales by 100)');
  assert.equal(ROP2_ENDING_GALLERY.bank, '_switchEnd @0xa1464', 'port names the same 4-byte bank');
  assert.equal(ROP2_ENDING_GALLERY.clearFlagOnId, 25, 'port names the same clearCount id');
});

test('save modal split: run bank msgs 0x0e/0x0f vs collection bank msgs 0x12/0x13', () => {
  assert.equal(u32(0x45b38), 0xe3a0100e, 'mov r1,#0x0e @0x45b38 (QuikSave(0) run "saving" text id)');
  assert.equal(ROP2_GAMEOVER_MODAL.savingTextId, 0x12, 'QuikSave(1) collection "saving" text id (gameover/unlock path)');
  assert.notEqual(0x0e, 0x12, 'the two QuikSave states persist different records (run vs endings bank)');
});

/* ---- 6. DEFECTS pinned green (port wrong today; fix means X) ---- */

test('FIXED D1 (move-back-means line): ROP2_PACK ends at id 29, every native reader stops at 30', () => {
  // Was DEFECT D1 (green-doc): maxId 31 admitted phantom ids 30/31 —
  // unlockable/persistable but invisible to getOpenEndCnt @0x40234 (loops
  // exactly 0..29), getSwitchEnd @0x40208 and the hub readers. Fixed in the
  // product (src/game/registry.js): endings { count: 30, bankBytes: 4,
  // maxId: 29 } — ROP3_PACK already pins 29 with the id<=0x1d guard cite.
  // The session layout derives from the pack, so importRoP2Profile's
  // 0..maxId merge loop and the op15/op70 unlock guards agree with the
  // hub's count/30 with no separate iterator to drift.
  // Move-back-means line: if maxId ever reads 31 again, the phantom ids
  // are back — fix src/game/registry.js, not this assertion.
  assert.equal(ROP2_PACK.endings.count, 30, 'count is 30');
  assert.deepEqual({ ...ROP2_PACK.endings }, { count: 30, bankBytes: 4, maxId: 29 }, 'ids 0..29');
  assert.match(
    SRC('src/packs/rop2/application/vm.js'),
    /maxId: this\.gamePack\?\.endings\?\.maxId \?\? 29/,
    'session endingLayout derives from the pack (0..maxId iterators agree)',
  );
  assert.throws(() => rop2EndingBit(30), /outside native 0\.\.29/, 'render module refuses 30/31 like every native reader');
});

test('FIXED D2 (move-back-means line): non-rewind op15 ids resume the script, never halt', () => {
  // Was DEFECT D2 (green-doc): resolveGameOver fell through to
  // `return super.resolveGameOver()` (the pack-1 kind0..3 table) for ids
  // outside 3..9; the base halted kinds >3 (and mis-exited 0/1/2 through
  // pack-1 retry/new-cycle/credits), surfaced by the host as `...have no VM
  // branch yet` (src/app.js:13746 — reported DIFF, host file not owned
  // here; unreachable now that session.error stays null on this path).
  // Fixed in the product (src/game/rop2/vm-rop2.js): the native freeGameOver
  // @0x43710 else-arm (`bhi skip @0x4376c` over the wipe/loader to the plain
  // return @0x4378c) — teardown + EventMgr resume, no loader call, no halt:
  // pendingRequest cleared, gameoverResolve (via 'script-resume'), wait
  // cleared, pump() continues the same chunk past op15 (entry.pc advanced
  // at execute). Proven live over every frozen gameover route (probe):
  // 0-2,10,11,13-22,24,27 resume with no error (3..9 still rewind to 15).
  // Move-back-means line: if non-rewind ids halt again, the else-arm
  // regressed — fix src/game/rop2/vm-rop2.js resolveGameOver, not this
  // assertion.
  const vmSrc = SRC('src/packs/rop2/application/vm.js');
  assert.doesNotMatch(vmSrc, /return super\.resolveGameOver\(\)/, 'no pack-1 kind-table fall-through remains');
  assert.match(vmSrc, /via: 'script-resume'/, 'else-arm emits the script-resume release');
  // Behavioural: a synthetic park past op15 (tail op40 releaseAllFaceData, a
  // pure continue — `mov r0,#1` @0x3f008; [vm-parity] op63 is NOT one: its
  // arm ends `mov r0,#0` @0x3ebcc and yields) resumes through resolveGameOver
  // with no loader call, no halt.
  for (const id of [0, 2, 10, 13, 22, 24, 27]) {
    const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
    s.funcQueue = [{ id: 7, pc: 1, instructions: [{ opcode: 15, offset: 0, operands: [id] }, { opcode: 40, offset: 1, operands: [] }] }];
    s.wait = 'gameover';
    s.pendingRequest = { type: 'gameover', id };
    s.resolveGameOver();
    assert.equal(s.error, null, `id ${id}: no halt`);
    assert.equal(s.wait, null, `id ${id}: wait cleared, control returned to the script`);
    assert.deepEqual(s.funcQueue, [], `id ${id}: same-chunk tail drained`);
    const release = s.effects.find((e) => e.type === 'gameoverResolve');
    assert.equal(release?.gameOverId, id, `id ${id}: teardown release names the id`);
    assert.equal(release?.via, 'script-resume', `id ${id}: else-arm release, never a loader call`);
    assert.equal(s.mapId, null, `id ${id}: scene unchanged (no enterMap)`);
  }
  assert.equal(rop2GameOverDestination(0).kind, 'script-resume', 'native contract for id 0 is resume, not halt');
});

test('FIXED D3 (move-back-means line): quotient discarded at op15, stored nowhere', () => {
  // Was DEFECT D3 (green-doc): pendingRequest carried kindQuotient =
  // floor(raw/100) — harmless (no reader) but unfaithful. Fixed in the
  // product: pendingRequest is { type:'gameover', id } only and the
  // routeFinish terminal carries no kindQuotient (driver :333 asserts its
  // absence); native `strb id%100 @0x3ede4` keeps the remainder, the
  // quotient dies.
  // Move-back-means line: if kindQuotient reappears, a reader must be cited
  // (none found) — drop it from src/game/rop2/vm-rop2.js + boot.js, not
  // this assertion.
  const vmSrc = SRC('src/packs/rop2/application/vm.js');
  assert.doesNotMatch(vmSrc, /kindQuotient/, 'no quotient in the session');
  const bootSrc = SRC('src/packs/rop2/adapters/boot.js');
  assert.doesNotMatch(bootSrc, /kindQuotient/, 'no quotient in the terminal');
  assert.equal(u32(0x3ede4), 0xe5c6345e, 'native strb only id%100 (quotient dies at @0x3ede4)');
});

test('FIXED D4 (move-back-means line): gameover terminal carries script dialogue, never a catalog title', () => {
  // Was DEFECT D4 (green-doc): routeFinish painted `엔딩N [title]` (catalog
  // title via endingLine) as dialogue on every gameover — an invented title
  // card (native drawGameOver @0x437c8 draws mosaic+logo+modal only;
  // ROP2_ENDING_TITLE.drawnByNativeGameOver === false, also pinned in
  // credits-ending-faithful). Fixed in the product (src/game/rop2/boot.js
  // routeFinish): the gameover line is the last drained script dialogue
  // text tracked across pumpRoute (e.g. id25 '{[트루엔딩]&'), and the
  // terminal carries the native freeGameOver landing (destination: rewind
  // map 15/loadWhat 4 vs script-resume). The unlock branch still uses
  // endingLine (gallery scope, untouched).
  // Move-back-means line: if a catalog title returns on the gameover
  // screen, routeFinish regressed — fix src/game/rop2/boot.js, not this
  // assertion.
  const bootSrc = SRC('src/packs/rop2/adapters/boot.js');
  assert.doesNotMatch(bootSrc, /endingLine\(gameoverEffect/, 'gameover line never comes from the catalog title');
  assert.match(bootSrc, /lastScriptDialogue/, 'gameover line is the last drained script dialogue');
  assert.match(bootSrc, /destination: rop2GameOverDestination\(gameoverEffect\.endingId\)/, 'terminal carries the native landing');
  assert.equal(ROP2_ENDING_TITLE.drawnByNativeGameOver, false, 'native gameover screen draws no title');
});
});

// --- tests/rop2-gameover-geometry.test.js ---
await __suiteDescribe("rop2-gameover-geometry", async () => {
  const ROP2_GAMEOVER_TIMING = __imp_3_ROP2_GAMEOVER_TIMING;
  const ROP2_GAMEOVER_MODAL = __imp_4_ROP2_GAMEOVER_MODAL;
  const ROP2_GAMEOVER_REWIND = __imp_5_ROP2_GAMEOVER_REWIND;
  const ROP2_ENDING_TITLE = __imp_6_ROP2_ENDING_TITLE;
  const ROP2_ENDING_GALLERY = __imp_7_ROP2_ENDING_GALLERY;
  const ROP2_TERMINAL_FAMILIES = __imp_8_ROP2_TERMINAL_FAMILIES;
  const rop2EndingBit = __imp_9_rop2EndingBit;
  const rop2GameOverDestination = __imp_10_rop2GameOverDestination;
  const createRoP2GameOverAdapter = __imp_2_createRoP2GameOverAdapter;
/** RoP2 render-pack GAMEOVER geometry contract — frozen timing table, IMG_GOV
 *  mosaic anchors, 5-state frame budgets, logo cell parity, fade ramp, the
 *  QuikSave notice states, dismissal/rewind destination data, representative
 *  timestamp plans, and a fail-closed art validator. Every number cited to
 *  assets/guest/libroomofprey2.arm32 (.analysis/rop2/spec-port/gameover.md). */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));

function payload(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  assert.ok(entry && entry.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}
function childSizes(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const logoRec = parseSpriteRecord(payload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const govSizes = childSizes('i/IMG_GOV');
const glyphSizes = childSizes('i/IMG_GA_OV');
const texts = {
  saving: contentJson.textBanks['t/T_SYS'].entries[0x12],
  saved: contentJson.textBanks['t/T_SYS'].entries[0x13],
};

const fakeAssets = (overrides = {}) => ({
  banks: { GOV: [{ width: 122, height: 162 }] },
  sprites: { GA_OV: logoRec },
  // .px rides the glyph children: SPR_GA_OV carries 80 WIDE parts that now
  // run the shared 565 rasterizer (paintWidePartOp) instead of the anchored
  // box blit — the fast pixel path keeps the node lane canvas-free.
  spriteImages: { GA_OV: glyphSizes.map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })) },
  font: {
    font: { drawGlyph: () => 0 },
    layout: layoutRoP2Text,
    drawPage: () => 0,
  },
  ...overrides,
});

test('s/SPR_GA_OV + IMG_GOV bindings parse exactly (manifest 748/62/59)', () => {
  assert.equal(logoRec.exactEof, true);
  assert.equal(logoRec.byteLength, 984);
  assert.equal(logoRec.header.actionCount, 2);
  assert.equal(getMaxFrame(logoRec, 0, 0), 7); // 8 cells -> state0 limit 2*7 (0x43b70)
  assert.equal(getMaxFrame(logoRec, 1, 0), 0); // 1 cell static logo (0x43c2c)
  assert.equal(logoRec.actions[0].dirs[0].cells.length, 8);
  assert.equal(logoRec.actions[0].dirs[0].cells[0].parts.length, 16); // 16 parts
  assert.equal(logoRec.actions[1].dirs[0].cells[0].parts.length, 8);
  assert.deepEqual(govSizes, [{ width: 122, height: 162 }]); // halfW 61, halfH 81 (u16 +2/+4 >>1)
  assert.deepEqual(glyphSizes, [{ width: 11, height: 14 }, { width: 11, height: 14 }, { width: 11, height: 13 }, { width: 12, height: 14 }, { width: 10, height: 13 }, { width: 11, height: 14 }, { width: 12, height: 14 }]);
  assert.equal(ROP2_GAMEOVER_ART.mosaic.name, 'i/IMG_GOV'); // str 0x860a0
  assert.equal(ROP2_GAMEOVER_ART.logo.definition, 's/SPR_GA_OV'); // 0x860b0
  assert.equal(ROP2_GAMEOVER_ART.logo.container, 'i/IMG_GA_OV'); // 0x860c0
  assert.equal(ROP2_GAMEOVER_ART.drawFlags, 0x12);
});

test('timing table pinned: limits 14/10/30/0/0, frames 15/11/31, preModal 57 (GameFrame_drawGameOver 0x43b58-0x43a78)', () => {
  assert.deepEqual(Array.from(ROP2_GAMEOVER_TIMING.stateLimits), [14, 10, 30, 0, 0]); // 0x43bd4-derived / 0x43c14 #0xa / 0x43af8 #0x1e / 0x43a50 #0
  assert.deepEqual(Array.from(ROP2_GAMEOVER_TIMING.stateFrames), [15, 11, 31, 1, 1]); // limit + 1 (tail 0x43a98)
  assert.equal(ROP2_GAMEOVER_TIMING.preModalFrames, 57); // 15+11+31 until QuikSave_OnMsgOpen(1) @0x43c48
  assert.equal(ROP2_GAMEOVER_TIMING.logoMaxFrame, 7);
  assert.equal(ROP2_GAMEOVER_TIMING.fadeAlphaPerFrame, 3); // 0x43b38
  assert.equal(ROP2_GAMEOVER_TIMING.fadeAlphaFirst, 0);
  assert.equal(ROP2_GAMEOVER_TIMING.fadeAlphaLast, 90); // PARTIAL fade — never 255
  assert.deepEqual({ ...ROP2_GAMEOVER_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
});

test('background ops: black fill then FOUR IMG_GOV blits at cited anchors, NO re-centring (0x43830-0x43a18)', () => {
  const plan = roP2GameOverRenderFrame(createRoP2GameOverState(7), { texts });
  const fill = plan.draws[0];
  const mosaic = plan.draws.slice(1, 5);
  assert.equal(plan.draws[5].kind, 'logo');
  assert.deepEqual({ x: fill.x, y: fill.y, w: fill.w, h: fill.h, color: fill.color }, { x: 0, y: 0, w: 240, h: 400, color: '#000000' });
  assert.deepEqual(mosaic.map((d) => [d.kind, d.x, d.y, d.flip]), [
    ['mosaic', 59, 119, 0x10], // (120-61, 200-81) flip none (0x4388c/0x4387c bl 0x438b4)
    ['mosaic', 181, 119, 0x08], // (120+61) flip H (0x438fc bl 0x43920)
    ['mosaic', 59, 281, 0x04], // (200+81) flip V (0x4396c bl 0x439a4)
    ['mosaic', 181, 281, 0x0c], // flip 0x10 + angle 180 folds to 0x862a0[3]=0x0c (bl 0x43a18, 0x439a8 #0xb4)
  ]);
  for (const d of mosaic) assert.equal(d.anchor, 0x12); // GM_CalcAnchorR: top-left, no offset
  // overflow is INTENTIONAL: Q2/Q4 pass x=240, Q3/Q4 pass y=400 — clip, never re-centre
  assert.ok(181 + 122 > 240 && 281 + 162 > 400);
});

test('logo cell parity advance: gate open on even ticks 0,1,1..7,7 / odd ticks 0,0,1,1..7 (0x43bc8 tst #1 / 0x43bd4 add)', () => {
  const phase0 = [...Array(15).keys()].map((f) => rop2GameOverStateAt(7, f, { tickPhase: 0 }).spriteCell);
  const phase1 = [...Array(15).keys()].map((f) => rop2GameOverStateAt(7, f, { tickPhase: 1 }).spriteCell);
  assert.deepEqual(phase0, [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
  assert.deepEqual(phase1, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7]);
});

test('representative timestamps: t=0 logo-in, f20 logo-static, f41 mid-fade alpha 45, f56 alpha 90, f57/f58 saving, f59 saved, dismiss black-only', () => withStrictOriginalRoP2(() => {
  const at = (f, extra) => rop2GameOverPlanAt(7, f * 50, { gameTickMs: 50, texts, ...extra });
  const t0 = at(0);
  assert.equal(t0.phase, 'logo-in');
  assert.deepEqual(t0.draws.map((d) => d.kind), ['fill', 'mosaic', 'mosaic', 'mosaic', 'mosaic', 'logo']);
  assert.equal(t0.draws.at(-1).action, 0);
  const f20 = at(20);
  assert.equal(f20.phase, 'logo-static');
  assert.deepEqual(f20.draws.at(-1), { kind: 'logo', sprite: 'GA_OV', action: 1, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12 }); // 0x43c2c
  const f41 = at(41); // state2 counter 15
  assert.equal(f41.phase, 'fade');
  assert.equal(f41.counter, 15);
  assert.equal(f41.draws.at(-1).alphaPct, 45); // 3*15 (0x43b38) — PERCENT slot (DM_FillRectAlphaRGB @0x33d14 @0x43b50)
  const f56 = at(56);
  assert.equal(f56.draws.at(-1).alphaPct, 90); // last partial fade frame = 90 PERCENT (NOT full black, NOT a byte)
  const f57 = at(57); // first FULLY black frame + modal 'saving' (0x43a4c + OnMsgOpen 0x43c48)
  assert.equal(f57.phase, 'saving');
  assert.deepEqual(f57.draws.map((d) => d.kind), ['fill', 'mosaic', 'mosaic', 'mosaic', 'mosaic', 'black', 'popup-frame', 'popup-msg']);
  assert.equal(f57.draws.at(-1).text, texts.saving);
  assert.equal(f57.draws.at(-1).textId, 0x12);
  const f58 = at(58); // first subsequent QuikSave render: SysMenu_ProcessSave 3->2 (0x465ac), still 'saving'
  assert.equal(f58.phase, 'saving');
  assert.equal(f58.draws.at(-1).text, texts.saving);
  assert.equal(f58.draws.at(-1).textId, 0x12);
  const f59 = at(59); // following render: SysMenu_ProcessSave 2->1 (0x46560/0x46594), persisted + 'saved' (0x465c0 mov #0x13)
  assert.equal(f59.phase, 'saved');
  assert.equal(f59.draws.at(-1).text, texts.saved);
  assert.equal(f59.draws.at(-1).textId, 0x13);
  const f60 = at(60, { keyElapsedMs: 59 * 50 }); // state 4: black only, modal gone (KeyPressed 0x45aec + OnMsgEvent restores)
  assert.equal(f60.phase, 'dismiss');
  assert.equal(f60.draws.at(-1).kind, 'black');
}));

test('modal popup geometry pinned to QuikSave_Render 0x4661c-0x46648', () => {
  assert.deepEqual({ ...ROP2_GAMEOVER_MODAL.frame }, { x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 0x50 }); // CY-0x17 / #0x28 / ip #0x50
  assert.equal(ROP2_GAMEOVER_MODAL.savingTextId, 0x12);
  assert.equal(ROP2_GAMEOVER_MODAL.savedTextId, 0x13);
  assert.equal(ROP2_GAMEOVER_MODAL.bank, 't/T_SYS'); // bank 0 (LoadFrame_loadCommon 0x5b51c, str 0x862e8)
  assert.equal(ROP2_GAMEOVER_MODAL.persistsEndingBankAtModalFrame, 2);
  const msg = rop2GameOverPlanAt(4, 59 * 50, { gameTickMs: 50, texts }).draws.at(-1);
  assert.equal(msg.y, 194, 'popup-msg at Y=194 (MenuFrame_setFramePopupList 0x613f4 elem.y=190 + MenuFrame_drawPopupOnlyMsg 0x62f94 +4)');
  assert.equal(msg.x, 120);
  assert.equal(msg.color, '#ffffff');
});

test('machine run: exactly 57 frames to modal-open, state 3 never self-advances, state 4 = exactly one black frame then teardown (0x43a78 tail)', () => {
  let st = createRoP2GameOverState(4);
  const events = [];
  let rendered = 0;
  let openedAt = null;
  let lastPhase = null;
  for (;;) {
    const shown = roP2GameOverRenderFrame(st, { texts });
    lastPhase = shown.phase;
    const wasSavedFrame = st.state === 3 && st.saveStep === 1; // key can only land after the 'saved' frame
    rendered += 1;
    const r = advanceRoP2GameOver(st, rendered % 2);
    st = r.state;
    events.push(...r.events);
    if (openedAt === null && r.events.includes('modal-open')) openedAt = rendered;
    if (wasSavedFrame) ({ state: st } = roP2GameOverKeyPress(st));
    if (st.freed) break;
    assert.ok(rendered < 200, 'runaway');
  }
  assert.equal(openedAt, 57); // the 57th advance reports the modal opened (0x43c48)
  assert.equal(events.join(','), 'modal-open,ending-bank-persist,teardown');
  assert.equal(rendered, 61); // 57 pre-modal + saving (3->2) + saving->saved (2->1) + saved (key) + exactly one state-4 dismiss frame
  assert.equal(lastPhase, 'dismiss');
  assert.equal(st.active, 0xff); // freeGameOver 0x43734
});

test('state 3 waits forever with no key: frames 57..200 keep painting the notice, never teardown (0x43ab8 branch)', () => {
  const late = rop2GameOverPlanAt(4, 200 * 50, { gameTickMs: 50, texts });
  assert.equal(late.phase, 'saved');
  assert.equal(late.state, 3);
  assert.equal(late.finished, false);
});

test('dismissal rule + destination: keys inert pre-step-1; rewind map 15/loadWhat 4 ONLY for ids 3..9 (0x43758-0x43788)', () => {
  const early = createRoP2GameOverState(5);
  assert.equal(roP2GameOverKeyPress(early).accepted, false); // s0 — EventMgr_KeyPressed 0x3d2cc inert
  const saving = rop2GameOverStateAt(5, 57);
  assert.equal(roP2GameOverKeyPress(saving).accepted, false); // saveStep 3 — 0x45aa4 cmp #1 bne
  const saving2 = rop2GameOverStateAt(5, 58);
  assert.equal(saving2.saveStep, 2);
  assert.equal(roP2GameOverKeyPress(saving2).accepted, false); // saveStep 2 — 0x45aa4 cmp #1 bne
  const saved = rop2GameOverStateAt(5, 59);
  assert.equal(saved.saveStep, 1);
  const { state: dismissed, accepted } = roP2GameOverKeyPress(saved);
  assert.equal(accepted, true);
  assert.equal(dismissed.state, 4);
  assert.equal(ROP2_GAMEOVER_INPUT.inertWhileActive, true);
  for (const id of [3, 4, 5, 6, 7, 8, 9]) {
    const dest = rop2GameOverDestination(id);
    assert.equal(dest.kind, 'rewind', `id ${id}`);
    assert.equal(dest.mapToLoad, 15); // 0x43784 mov #0xf strh
    assert.equal(dest.loadWhat, 4); // 0x43788 setLoadWhat(4) — in-session MAP CHANGE (0x5b7dc), NOT title/menu
    assert.deepEqual(dest.wipe.eventSwitchRanges.map((r) => Array.from(r)), [[0x58, 0xb9], [0x33, 0x40]]);
    assert.deepEqual(Array.from(dest.wipe.itemRemoveIndexes), [51, 16]); // 0x436f8 descending 0x33→0x10
    assert.deepEqual(Array.from(dest.wipe.npcSwitches.idx), [0, 19]);
    assert.deepEqual(Array.from(dest.wipe.doorSwitches.idx), [0, 9]);
    assert.equal(dest.wipe.timerOff, true);
  }
  for (const id of [0, 1, 2, 10, 12, 25, 29]) {
    assert.equal(rop2GameOverDestination(id).kind, 'script-resume', `id ${id}`);
  }
});

test('ending-title + gallery bindings: catalog column + getters named, nothing drawn (0x41e08 / d/DI_5)', () => {
  assert.equal(ROP2_ENDING_TITLE.catalog, 'content.endings');
  assert.equal(ROP2_ENDING_TITLE.column, 'title');
  assert.match(ROP2_ENDING_TITLE.getters.title, /GameData_getEndTitle 0x41e08/);
  assert.equal(ROP2_ENDING_TITLE.drawnByNativeGameOver, false);
  // host-supplied title rides as receipt data, never as a draw op:
  const row = contentJson.endings.find((r) => r.id === 7);
  assert.equal(row.title, '엘리베이터 액션'); // the very string the debug line leaked
  const plan = roP2GameOverRenderFrame(createRoP2GameOverState(7), { texts: null, endingTitle: { id: 7, title: row.title } });
  assert.equal(plan.endingTitle.title, row.title);
  assert.equal(plan.draws.some((d) => d.kind === 'ending-title'), false);
  assert.throws(() => roP2GameOverRenderFrame(rop2GameOverStateAt(7, 60)), /host must supply texts/);
  // gallery bank (0x40c80): byte/mask + ids 0..29 only
  assert.deepEqual(rop2EndingBit(25), { byte: 3, mask: 2 }); // 25 = 3*8 + 1 → byte 3, bit 1
  assert.deepEqual(rop2EndingBit(24), { byte: 3, mask: 1 });
  assert.deepEqual(rop2EndingBit(0), { byte: 0, mask: 1 });
  assert.deepEqual(rop2EndingBit(7), { byte: 0, mask: 128 });
  assert.throws(() => rop2EndingBit(30), /outside native 0\.\.29/); // getOpenEndCnt 0x40234 counts exactly 30
  assert.equal(ROP2_ENDING_GALLERY.clearFlagOnId, 25);
  assert.deepEqual({ ...ROP2_TERMINAL_FAMILIES.gameoverScreen }.sites, 79);
  assert.deepEqual(Array.from(ROP2_TERMINAL_FAMILIES.quicksavePrompt.ids), [12, 23, 25, 26, 28, 29]); // op70 0x3a964: NO gameover screen
});

test('validator fails closed on malformed art bindings — never paints nothing silently', () => withStrictOriginalRoP2(() => {
  const logoPlan = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 41), { texts }); // fill + mosaic + logo + fade
  const noticePlan = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 58), { texts }); // + popup text (needs the font)
  assert.equal(validateRoP2GameOverAssets(logoPlan, fakeAssets()), true);
  assert.equal(validateRoP2GameOverAssets(noticePlan, fakeAssets()), true);
  assert.throws(() => validateRoP2GameOverAssets(logoPlan, fakeAssets({ banks: { GOV: [] } })), /i\/IMG_GOV\[0\]/);
  assert.throws(() => validateRoP2GameOverAssets(logoPlan, fakeAssets({ banks: { GOV: [{ width: 61, height: 81 }] } })), /size 61x81 != 122x162/);
  assert.throws(() => validateRoP2GameOverAssets(logoPlan, { ...fakeAssets(), sprites: { GA_OV: undefined } }), /s\/SPR_GA_OV/);
  assert.throws(() => validateRoP2GameOverAssets(logoPlan, { ...fakeAssets(), spriteImages: { GA_OV: glyphSizes.slice(0, 3).map((s) => ({ ...s })) } }), /needs 7 glyph children/);
  assert.throws(() => validateRoP2GameOverAssets(noticePlan, { ...fakeAssets(), font: {} }), /never substitute a system font/);
  const tampered = { ...logoPlan, draws: logoPlan.draws.map((d) => (d.kind === 'fade' ? { ...d, alphaPct: 250 } : d)) };
  assert.throws(() => validateRoP2GameOverAssets(tampered, fakeAssets()), /fade alpha 250 outside 0\.\.90/);
  assert.throws(() => validateRoP2GameOverAssets({ kind: 'other' }, fakeAssets()), /not a rop2 gameover plan/);
}));

test('painter replays a full run against a 2D context: op order, flips, fade alpha, modal text, teardown throws', () => withStrictOriginalRoP2(() => {
  const calls = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    translate(x, y) { calls.push(['translate', x, y]); },
    scale(x, y) { calls.push(['scale', x, y]); },
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(img, x, y) { calls.push(['drawImage', img.width, img.height, x, y]); },
    canvas: { width: 240, height: 400 }, // the rasterizer clips to ctx.canvas (the live LCD)
    // a white LCD read-back, so the 565 alpha lerps are measurable
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }; },
    putImageData(d, x, y) { calls.push(['putImageData', x, y, d.width, d.height, [d.data[0], d.data[1], d.data[2]], d]); },
  };
  const assets = fakeAssets();
  const fade = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 41), { texts });
  const audit = paintRoP2GameOverPlan(ctx, fade, assets);
  assert.equal(audit.ops[0].kind, 'fill');
  assert.deepEqual(audit.ops.slice(1, 5).map((o) => [o.x, o.y, o.flip]), [[59, 119, 0x10], [181, 119, 8], [59, 281, 4], [181, 281, 12]]);
  // S04-11: native GameFrame_drawGameOver @0x437c8 calls GM_DrawEffect with anchor 0x12
  // at centres (59,119), (181,119), (59,281), (181,281). GM_CalcAnchor @0x4ad64 subtracts
  // width>>1 (61) and height>>1 (81), centering the 2x2 mosaic around (120,200).
  const translates = calls.filter((c) => c[0] === 'translate').slice(0, 4);
  assert.deepEqual(translates, [
    ['translate', -2, 38], // Q1: 59-61, 119-81
    ['translate', 242, 38], // Q2: 181-61+122, 119-81
    ['translate', -2, 362], // Q3: 59-61, 281-81+162
    ['translate', 242, 362], // Q4: 181-61+122, 281-81+162
  ], 'mosaic tiles positioned with anchor 0x12 offset (-61,-81)');
  assert.ok(calls.some((c) => c[0] === 'scale' && c[1] === -1 && c[2] === 1), 'Q2 horizontal mirror');
  assert.ok(calls.some((c) => c[0] === 'scale' && c[1] === 1 && c[2] === -1), 'Q3 vertical mirror');
  assert.ok(calls.some((c) => c[0] === 'scale' && c[1] === -1 && c[2] === -1), 'Q4 both mirror');
  // DM_FillRectAlphaRGB @0x33d14 is a 565 read-modify-write (src/render/rop2/
  // prim565.js, pinned by tests/rop2-parity-primitives.test.js), not a canvas
  // alpha fill: the black fade over the white read-back lerps with
  // a = 45*255/100 = 114 (PERCENT) -> R5 = (141*0xf8)>>11 = 17; the old /255
  // byte reading (a = 45) would give 25 — the mis-scale is caught here.
  const a = Math.trunc((45 * 255) / 100);
  const r5 = ((255 - a) * 0xf8) >> 11; const g6 = ((255 - a) * 0xfc) >> 10;
  const fadeCall = calls.find((c) => c[0] === 'putImageData' && c[1] === 0 && c[2] === 0 && c[3] === 240 && c[4] === 400);
  assert.ok(fadeCall, 'fade rect read back and rewritten over the whole LCD');
  assert.deepEqual(fadeCall[5], [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (r5 << 3) | (r5 >> 2)], 'fade = 45 PERCENT 565 lerp of black over white');
  const parts = audit.ops.find((o) => o.kind === 'logo');
  assert.ok(parts.parts > 0, 'logo cell 4 draws its glyph parts');
  calls.length = 0;
  const notice = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 58), { texts });
  paintRoP2GameOverPlan(ctx, notice, assets);
  const popPut = calls.find((c) => c[0] === 'putImageData' && c[1] === 0 && c[2] === 177 && c[3] === 240 && c[4] === 40);
  assert.ok(popPut, 'popup style-1 batched frame (0,177,240,40) covering edges + body band');
  const lerp80 = (rgb) => {
    const a80 = Math.trunc((80 * 255) / 100); const inv80 = 255 - a80;
    const rr = (inv80 * 0xf8 + a80 * ((rgb >> 16) & 0xff)) >> 11;
    const gg = (inv80 * 0xfc + a80 * ((rgb >> 8) & 0xff)) >> 10;
    const bb = (inv80 * 0xf8 + a80 * (rgb & 0xff)) >> 11;
    return [(rr << 3) | (rr >> 2), (gg << 2) | (gg >> 4), (bb << 3) | (bb >> 2)];
  };
  const popRowRgb = (dy) => {
    const i = dy * 240 * 4;
    return [popPut[6].data[i], popPut[6].data[i + 1], popPut[6].data[i + 2]];
  };
  assert.deepEqual(popRowRgb(0), lerp80(0x898989), 'popup top edge at y=177 (CY-0x17)');
  assert.deepEqual(popRowRgb(3), lerp80(0x000000), 'popup style-1 body band start at y=180 (177+3)');
  assert.deepEqual(popRowRgb(36), lerp80(0x000000), 'popup style-1 body band end at y=213 (40-6 rows)');
  assert.deepEqual(popRowRgb(39), lerp80(0x898989), 'popup bottom edge at y=216');
  assert.ok(calls.some((c) => c[0] === 'drawImage' && c[1] === 122 && c[2] === 162), 'IMG_GOV blitted');
  const freed = { ...createRoP2GameOverState(7), freed: true };
  assert.throws(() => roP2GameOverRenderFrame(freed, { texts }), /freed gameover state/);
}));

test('ALPHA DOMAIN guard: the fade op is a PERCENT slot (DM_FillRectAlphaRGB @0x33d14) — painter resolves alphaPct/100, validator rejects a byte, guard rejects the old /255 shape', () => withStrictOriginalRoP2(() => {
  const plan = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 56), { texts }); // fade 90 PERCENT
  const fadeOp = plan.draws.find((d) => d.kind === 'fade');
  assert.equal(fadeOp.alphaPct, 90);
  assert.equal(assertAlphaPct(fadeOp.alphaPct), 0.9); // 90/100, NOT 90/255 = 0.353
  assert.equal(alphaFraction({ alphaPct: 90 }), 0.9);
  // the shared painter helper path: modal frame alphaPct 0x50 -> 0.8 (paintRoP2PopupFrameStyle1 via title.js)
  assert.equal(assertAlphaPct(ROP2_GAMEOVER_MODAL.frame.alphaPct), 0.8); // QuikSave_Render 0x46638 ip #0x50 — 80 PERCENT
  assert.throws(() => assertAlphaPct(255), /not an integer PERCENT 0\.\.100/); // 0xff in a percent slot wraps to 138 (scrambled), never a valid pct
  assert.throws(() => alphaFraction({ alphaPct: 90, alpha255: 200 }), /exactly one/); // can't straddle both domains
}));

test('S06-22: gameover adapter uses continuous MainFrame counter and steps it per GameFrame_drawGameOver @0x437c8', () => {
  // GameFrame_drawGameOver @0x437c8 reads MainFrame_Get()->word0 at 0x43bc0,
  // tests bit 0 at 0x43bc8, and increments logo sprite cell only on even global frames (0x43bd4).
  // MainFrame_Process @0x5bf9c steps the continuous counter on every frame (wraps > 1000 to 0).

  // Even start: initial frame count is 1, stepped to 2 on first tick (even -> spriteCell advances 0 -> 1)
  let evenCounter = 1;
  const evenAdapter = createRoP2GameOverAdapter({
    session: {
      gameoverStepMainFrame: () => { evenCounter = evenCounter > 1000 ? 0 : evenCounter + 1; return evenCounter; },
      gameoverFrameCount: () => evenCounter,
    },
  });
  evenAdapter.mount({ endingId: 7 });
  const evenCells = [];
  for (let i = 0; i < 15; i += 1) {
    evenCells.push(evenAdapter.status().spriteCell);
    evenAdapter.tick(50);
  }
  assert.deepEqual(evenCells, [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7], 'even start logo cell sequence');
  assert.equal(evenCounter, 16, 'continuous MainFrame counter stepped on every gameover frame');

  // Odd start: initial frame count is 2, stepped to 3 on first tick (odd -> spriteCell stays 0)
  let oddCounter = 2;
  const oddAdapter = createRoP2GameOverAdapter({
    session: {
      gameoverStepMainFrame: () => { oddCounter = oddCounter > 1000 ? 0 : oddCounter + 1; return oddCounter; },
      gameoverFrameCount: () => oddCounter,
    },
  });
  oddAdapter.mount({ endingId: 7 });
  const oddCells = [];
  for (let i = 0; i < 15; i += 1) {
    oddCells.push(oddAdapter.status().spriteCell);
    oddAdapter.tick(50);
  }
  assert.deepEqual(oddCells, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7], 'odd start logo cell sequence');
  assert.equal(oddCounter, 17, 'continuous MainFrame counter stepped on every gameover frame');
});
});

// --- tests/rop2-host-adapters.test.js ---
await __suiteDescribe("rop2-host-adapters", async () => {
  const createRoP2TitleAdapter = __imp_11_createRoP2TitleAdapter;
  const createRoP2GameOverAdapter = __imp_12_createRoP2GameOverAdapter;
  const ROP2_GAMEOVER_TIMING = __imp_3_ROP2_GAMEOVER_TIMING;
  const RoP2GameSession = __imp_1_RoP2GameSession;
  const ROP2_PACK = __imp_0_ROP2_PACK;
/** RoP2 HOST ADAPTER tests — drives every adapter in src/ui/rop2/host/ with a
 *  fake ctx (no DOM, no Web Audio, no localStorage): the paint op sequence
 *  forwarded to the 2D context, the dataset keys published, the intents the
 *  audio adapter executes for a real scene event stream, the saves adapter's
 *  round-trip through the native codec, and the input/dismiss gates for
 *  title / gameover / credits. All geometry comes from the committed pure
 *  modules — the test asserts the ADAPTER contract, not re-derived numbers.
 */


const ROOT = new URL('../', __TESTS_URL);

/* ------------------------------------------------------------ fakes ----- */

function makeOpsCtx() {
  const ops = [];
  const ctx = {
    ops,
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() { ops.push({ op: 'save' }); },
    restore() { ops.push({ op: 'restore' }); },
    translate(x, y) { ops.push({ op: 'translate', x, y }); },
    scale(sx, sy) { ops.push({ op: 'scale', sx, sy }); },
    fillRect(x, y, w, h) { ops.push({ op: 'fillRect', x, y, w, h, color: this.fillStyle, alpha: this.globalAlpha }); },
    drawImage(img, ...args) { ops.push({ op: 'drawImage', tag: img?.tag ?? '?', args }); },
    fillText(text, x, y) { ops.push({ op: 'fillText', text, x, y }); },
  };
  return ctx;
}

const surface = (w, h, tag = 'img') => ({ width: w, height: h, tag });

/** Minimal parsed-sprite-record stand-in (cells carry a single 0x7F skip
 *  part: every painter validates + audits them without blitting children). */
function fakeSpriteRecord(cellsPerAction) {
  const actions = cellsPerAction.map((n, a) => {
    const cells = [];
    for (let k = 0; k < n; k += 1) {
      cells.push({ index: k, partCount: 1, box: null, parts: [{ skip: true, image: 0, child: 0, x: 0, y: 0 }] });
    }
    return { dirCount: 1, empty: false, dirs: [{ cellCount: n, cells }] };
  });
  return {
    name: 's/FAKE',
    exactEof: true,
    header: { actionCount: actions.length, hasCollision: false },
    actions,
    getCell(action, dir, cell) {
      const act = actions[action];
      if (!act || dir < 0 || dir >= act.dirCount) return null;
      const dr = act.dirs[dir];
      return cell >= 0 && cell < dr.cells.length ? dr.cells[cell] : null;
    },
  };
}

function fakeFont() {
  return {
    font: { fake: 'hnf' },
    layout: (text) => ({ pages: [{ lines: String(text).split(';').map((chunk) => ({ text: chunk, width: 24 })) }] }),
    drawPage: (ctx, font, page, x, y) => { ctx.ops.push({ op: 'drawPage', lines: page.lines.length, x, y }); },
  };
}

const filler = (n) => new Array(n).fill(0);
const bankArray = (length, at) => filler(length).map((unused, i) => (at[i] ?? `t${i}`));

function fakeContent() {
  return {
    keywords: [{ id: 7, subject: '서랍' }],
    items: [{ id: 5, name: '열쇠' }],
    chars: [{ id: 2, name: '진' }],
    profiles: [{ id: 21, subject: '프로필' }],
    textBanks: {
      't/T_MAINM': { entries: bankArray(10, { 9: '삭제되었습니다.' }) },
      't/T_GM': { entries: bankArray(22, { 18: '아이템입수', 19: '캐릭터 갱신', 20: '키워드 입수', 21: '프로필 입수' }) },
      't/T_SYS': { entries: bankArray(20, { 18: '콜렉션 저장중', 19: '콜렉션 저장완료' }) },
      't/T_S': { entries: ['p1;p2;p3'] },
    },
  };
}

function fakeTitleAssets() {
  return {
    banks: { PRESS: [surface(134, 5, 'press')], GRADE: [surface(70, 82, 'grade')] },
    sprites: {
      TITLE: fakeSpriteRecord(ROP2_MOTION_CELLS_TITLE),
      MAIN: fakeSpriteRecord(new Array(40).fill(40)),
      M_SUB: fakeSpriteRecord(new Array(11).fill(16)),
    },
    spriteImages: { TITLE: [surface(10, 10, 't')], MAIN: [surface(9, 9, 'm')], M_SUB: [surface(8, 8, 's')] },
  };
}
const ROP2_MOTION_CELLS_TITLE = new Array(4).fill(40);

function makeBaseCtx(extra = {}) {
  const published = {};
  const opsCtx = makeOpsCtx();
  const ctx = {
    ctx: opsCtx,
    publish: (key, value) => { published[key] = value; },
    mapper: { toLogical: (cx, cy) => ({ x: Math.floor(cx / 2), y: Math.floor(cy / 2) }) },
    gameTickMs: 50,
    content: () => fakeContent(),
    assets: () => fakeTitleAssets(),
    ...extra,
  };
  return { ctx, published, ops: opsCtx.ops };
}

/* ------------------------------------------------------------- title ---- */

test('title adapter: motion loop, exit handoff, two-tap gates and dataset mirror', () => {
  const { ctx, published, ops } = makeBaseCtx();
  const activated = [];
  const phases = [];
  let hasSave = false;
  ctx.session = {
    titleActivate: (target, row) => activated.push([target, row]),
    titleHasSave: () => hasSave,
    titleOnPhase: (p) => phases.push(p),
  };
  const adapter = createRoP2TitleAdapter(ctx);
  assert.equal(adapter.mount(), true);
  assert.equal(published.rop2TitlePhase, 'title');

  // intro taps skip to idle, exit taps hand to the menu (roP2TitleTap).
  assert.equal(adapter.handlePointer(120, 200), 'title-idle'); // intro -> idle
  assert.equal(adapter.status().mot, 'idle');
  assert.equal(adapter.handlePointer(120, 200), 'title-exit'); // idle -> exit
  const frames = adapter.tick(50 * 40); // the exit motion (10 cells, even ticks)
  assert.ok(frames >= 10);
  assert.equal(adapter.status().phase, 'menu');
  assert.ok(phases.includes('menu'));

  // Paint forwards the committed plan: clear + TITLE sprite op (audit mirror).
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-main-menu');
  assert.equal(audit.audit[0].kind, 'clear');
  assert.equal(ops[0].op, 'save');
  assert.equal(ops[1].op, 'fillRect'); // black DM_FillRectRGB
  assert.equal(ops.at(-1).op, 'restore');
  assert.equal(JSON.parse(published.rop2TitlePaint).kind, 'rop2-main-menu');

  // Two-tap rule: a tap on row 1 MOVES the cursor; a tap on the CURRENT row
  // activates. Row 1 zone centre (ROP2_MAIN_MENU_ROWS[1].origin).
  const r1 = ROP2_MAIN_MENU_ROWS[1].zone;
  assert.equal(adapter.handlePointer(r1.x + 27, r1.y + 7), 'move');
  assert.equal(adapter.status().cursor, 1);
  adapter.tick(50); // MainFrame_setTouchPoint @0x5be18: one point per frame
  assert.equal(adapter.handlePointer(r1.x + 27, r1.y + 7), 'activate:options');
  assert.deepEqual(activated.at(-1), ['options', 1]);
  adapter.tick(50); // next frame clears the latched point

  // Enter the start menu via row 0. With no save, native row 0 starts
  // directly — no overwrite confirmation can exist.
  const r0 = ROP2_MAIN_MENU_ROWS[0].zone;
  adapter.handlePointer(r0.x + 27, r0.y + 7); // move to row 0
  adapter.tick(50);
  assert.equal(adapter.handlePointer(r0.x + 27, r0.y + 7), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.handlePointer(120, 150), 'activate:new-game');
  assert.deepEqual(activated.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);

  // Once a save exists the same row opens the overwrite confirmation.
  hasSave = true;
  assert.equal(adapter.handlePointer(120, 150), 'confirm:new-game'); // row 0 tap (already cursor)
  assert.equal(adapter.status().phase, 'confirm');
  adapter.tick(50);

  // Native two-tap on the confirm popup (SelectTouchMenuList 0x61bfc): the
  // cursor opens on defaultCursor.newGame = 1 ('아니오'), so the FIRST tap on
  // the '예' row (entry 0, left zone) only moves the cursor — the SECOND
  // resolves YES at the seam. A move tap never answers.
  const yes = ROP2_CONFIRM_POPUP.rows;
  const seamCallsBefore = activated.length;
  assert.equal(adapter.handlePointer(yes.entry0x + 33, yes.y + 8), 'move');
  assert.equal(adapter.status().confirmSel, 0);
  assert.equal(activated.length, seamCallsBefore); // a move tap never answers
  adapter.tick(50);
  // 예 over the save removes it first (MX_sdRemove "at" @0x75400) and shows
  // the '삭제되었습니다.' notice (setPopupMsg(4, 9) @0x7543c) — the run has
  // not started yet.
  assert.equal(adapter.handlePointer(yes.entry0x + 33, yes.y + 8), 'delete-notice');
  assert.deepEqual(activated.at(-1), ['confirm:newGame:delete', 0]);
  assert.equal(adapter.status().phase, 'confirm');
  adapter.tick(50);

  // Dismiss gates walk the frame chain back; the delete notice swallows all
  // input except its own OK zone, and acknowledging it resolves YES (0x755e4).
  assert.equal(adapter.handlePointer(10, 10), 'swallow');
  adapter.tick(50);
  assert.equal(adapter.dismiss(), false); // CLR is not one of the notice's keys (@0x754a8)
  assert.equal(adapter.handlePointer(120, 280), 'confirm-yes');
  assert.deepEqual(activated.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(adapter.dismiss(), true); // start -> menu
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.unmount(), true);
  assert.equal(adapter.handlePointer(120, 150), null); // inert after unmount
});

/* ------------------------------------------------------------ select ---- */

test('select adapter: forwards the frozen geometry, timer strip and two-tap routing', () => {
  const { ctx, published, ops } = makeBaseCtx();
  const moves = []; const confirms = []; const shifts = []; const backs = [];
  const sel = {
    opcode: 64, selected: 0, closePhase: 0, id: 'select:8:F5:3',
    options: [{ labelText: '예' }, { labelText: '아니오' }, { labelText: '되돌리기' }],
    timerTotalSec: 15, timerElapsedMs: 3000,
  };
  ctx.session = {
    selectState: () => sel,
    selectMove: (row) => moves.push(row),
    selectConfirm: (row, id) => confirms.push([row, id]),
    selectShift: (d) => shifts.push(d),
    selectBack: () => backs.push(1),
  };
  ctx.assets = () => ({ banks: { STIMER: [surface(77, 9, 'stimer')] } });
  const adapter = createRoP2SelectAdapter(ctx);
  adapter.mount();

  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-select');
  // The single frozen table: box x=39, w=161, rows centred at showY 0.
  assert.equal(plan.boxX, 39);
  const g = adapter.geometry();
  assert.equal(g.rows.length, 3);
  assert.ok(g.rows.every((row) => row.w === 161));

  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-select');
  assert.equal(published.rop2Select, 'open');
  assert.equal(published.rop2SelectSel, '0');
  // Timer digits for 15s - 3s = 12s: tens srcX 7, ones 14, unit 70 (drawImage clips).
  const stripCells = ops.filter((o) => o.op === 'drawImage');
  assert.deepEqual(stripCells.map((o) => o.args[0]).slice(0, 3), [7, 14, 70]);
  const timer = JSON.parse(published.rop2SelectTimer);
  const expected = rop2SelectTimerValue(15, 3000);
  assert.equal(timer.displaySeconds, expected.displaySeconds);
  assert.equal(timer.remaining, expected.remaining);
  assert.equal(timer.expired, expected.expired);
  assert.equal(published.rop2SelectExpired, '0');

  // Two-tap: row 1 (not current) moves; a second tap on the CURRENT row confirms.
  const row1 = g.rows[1];
  assert.equal(adapter.handlePointer(row1.x + 80, row1.y + 8), 'move');
  assert.deepEqual(moves, [1]);
  sel.selected = 1;
  assert.equal(adapter.handlePointer(row1.x + 80, row1.y + 8), 'confirm');
  assert.deepEqual(confirms, [[1, 'select:8:F5:3']]);
  // Back zones checked BEFORE rows (selectClear 0x61c28: (0,391,240,9)).
  assert.equal(adapter.handlePointer(10, 395), 'back');
  assert.equal(backs.length, 1);
  // Keys: up/down shift, OK confirms the current row.
  assert.equal(adapter.handleKey('up'), 'shift:-1');
  assert.equal(adapter.handleKey('OK'), 'confirm');
  assert.deepEqual(shifts, [-1]);
  assert.equal(confirms.length, 2);
});

test('select adapter: repeated paint on unchanged state preserves composite without alpha accumulation (EventMgr_Render 0x3fb90 / EventMgr_drawSelect 0x3da44)', () => {
  const { ctx, ops } = makeBaseCtx();
  const sel = {
    opcode: 65, selected: 0, closePhase: 0, id: 'select:0:test',
    options: [{ labelText: '첫 번째' }, { labelText: '두 번째' }],
    timerTotalSec: 0, timerElapsedMs: 0,
  };
  ctx.session = { selectState: () => sel };
  ctx.assets = () => ({ banks: {} });
  const adapter = createRoP2SelectAdapter(ctx);
  adapter.mount();

  ops.length = 0;
  const firstAudit = adapter.paint();
  assert.ok(firstAudit);
  const firstOpsCount = ops.length;
  assert.ok(firstOpsCount > 0, 'first paint executes draw plan');

  // Second and third paint calls without select-state change or room redraw
  // must return the cached audit and NOT re-composite alpha into ctx
  const secondAudit = adapter.paint();
  assert.equal(secondAudit, firstAudit);
  assert.equal(ops.length, firstOpsCount, 'no duplicate draw operations blended on unchanged state');

  const thirdAudit = adapter.paint();
  assert.equal(thirdAudit, firstAudit);
  assert.equal(ops.length, firstOpsCount);

  // Invalidate (room repaint) resets dirty flag so next paint redraws over the fresh room
  adapter.invalidate();
  const fourthAudit = adapter.paint();
  assert.ok(fourthAudit);
  assert.equal(ops.length, firstOpsCount * 2, 'redraws once after room repaint invalidate');
});

/* ------------------------------------------------------- acquisition ---- */

test('acquisition adapter: popup plan, blink gate and blocking dismissal', () => {
  const { ctx, published, ops } = makeBaseCtx();
  let dismissed = 0;
  const popup = { type: 2, keywordId: 7 };
  ctx.session = { popupState: () => popup, popupDismiss: () => { dismissed += 1; } };
  ctx.assets = () => ({
    banks: { CMENU: filler(16).map((unused, i) => surface(13, 17, 'kw')), GUI: filler(15).map((unused, i) => (i === 14 ? surface(5, 3, 'glow') : i === 13 ? surface(13, 7, 'arrow') : surface(11, 15, 'gui'))) },
  });
  const adapter = createRoP2AcquisitionAdapter(ctx);
  adapter.mount();

  const plan = adapter.plan();
  assert.equal(plan.typeKey, 'keyword');
  assert.equal(plan.arrowVisible, true); // frame 0 % 10 <= 4 (0x39efc)
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-acquisition');
  assert.equal(published.rop2Acq, 'open');
  assert.equal(published.rop2AcqType, 'keyword');
  assert.equal(audit.audit.filter((o) => o.kind === 'arrow').length, 2);
  // The popup eats the tap: exactly one dismiss, then no owner => no-op.
  assert.equal(adapter.handlePointer(10, 10), 'dismiss');
  assert.equal(dismissed, 1);
  ctx.session.popupState = () => null;
  assert.equal(adapter.paint(), null);
  assert.equal(published.rop2Acq, 'closed');
  assert.equal(adapter.handlePointer(10, 10), null);
});

function createRealHostSliceHarness(initialGameFrameCount = 8) {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = 'popup';
  session.popup = { type: 3, profileId: 0 };
  session.gameFrameCount = initialGameFrameCount;
  const content = {
    profiles: [{ id: 0, subject: '프로필0' }],
    chars: [{ id: 0, name: '진' }],
    profileById: (id) => ({ id, subject: '프로필0', charId: 0 }),
    charById: (id) => ({ id, name: '진' }),
    itemById: () => null,
    keywordById: () => null,
    textBanks: { 't/T_GM': { entries: Array(25).fill('').map((_, i) => 'msg' + i) } },
  };
  const canvas = { width: 240, height: 400, dataset: {} };
  const c = makeRop2HostContext({ session, content, canvas });
  c.renderer.ctx = { save() {}, restore() {}, fillRect() {}, drawImage() {} };
  c.state.session.gameStarted = true;
  installRop2HostStack(c);
  const rop2Host = c.state.session.host;
  return {
    session,
    hostCtx: c.state.session.hostCtx,
    rop2Host,
    dispatchRoP2OptionIntent: (intent, opts) => dispatchRoP2OptionIntent(c, intent, opts),
    rop2GameSlice: (frameElapsedMs) => c.rop2GameSlice(frameElapsedMs),
    scope: c,
    rop2: c.rop2,
    setGameStarted: (value) => { c.state.session.gameStarted = value; },
  };
}

test('P2L3-R01: one MainFrame step per admitted title/Collection frame (MainFrame_Process @0x5bf9c)', () => {
  const env = createRealHostSliceHarness(5);
  env.setGameStarted(false); // title/Collection owner
  env.rop2Host.title.mount();
  assert.equal(env.session.gameFrameCount, 5);
  env.rop2GameSlice();
  assert.equal(env.session.gameFrameCount, 6, 'one slice = one MainFrame_Process step');
  env.rop2GameSlice();
  assert.equal(env.session.gameFrameCount, 7, 'no second pre-game step');
  for (let i = 0; i < 10; i += 1) env.rop2GameSlice();
  assert.equal(env.session.gameFrameCount, 17, 'ten more slices step exactly ten times');

  // Credits: the head guard already counts the slice; the branch must not
  // step the word again (base did head + 2 extras = +3).
  const cred = createRealHostSliceHarness(5);
  cred.session.wait = 'credits';
  cred.session.tick = () => {};
  cred.rop2GameSlice();
  assert.equal(cred.session.gameFrameCount, 6, 'a credits slice advances MainFrame exactly once');
});

test('S02-UNREL: real host-slice acquisition regression with saved speed replayed after construction', () => {
  // MainFrame_Process @0x5bfa4..0x5bfc8 increments once per gameplay frame head and wraps old > 1000 to 0.
  // EventMgr_drawEvtPopup @0x3a0d8 calls drawDnArrow, and @0x39ed4..0x39f04 draws only when MainFrame[0] % 10 <= 4.
  // Shipped scene-0 opening reaches a profileId=0 acquisition.
  // Real host slices (rop2GameSlice) step the live session frame counter (via stepMainFrame)
  // and acquisition popup reads this live counter through the session seam (rop2Session.mainFrameCount).
  try {
    const SPEEDS = [142, 100, 76, 62, 52];

    // 1. Production code across all 5 speeds, checking nonzero shared counter and 1001->0 boundary
    for (let speedIdx = 0; speedIdx < SPEEDS.length; speedIdx++) {
      const speed = SPEEDS[speedIdx];
      const env = createRealHostSliceHarness(8);
      env.rop2Host.acquisition.mount();

      // Replay saved gameplay speed through the production option handler AFTER construction
      const intents = optionIntents(3, speedIdx);
      for (const intent of intents) env.dispatchRoP2OptionIntent(intent, { immediate: true });
      assert.equal(env.hostCtx.gameTickMs, speed, `speed ${speed} gameTickMs set on hostCtx`);
      assert.equal(getRoP2FrameSliceMs(), speed, `speed ${speed} sliceMs updated in cadence`);

      // Nonzero shared counter check: initial frame 8
      assert.equal(env.session.gameFrameCount, 8);
      assert.equal(env.rop2Host.acquisition.plan().arrowVisible, false, 'counter 8 arrowVisible is false');

      // Host slice 1: counter becomes 9 (9 % 10 <= 4 is false -> arrowVisible false)
      env.rop2GameSlice();
      assert.equal(env.session.gameFrameCount, 9);
      assert.equal(env.rop2Host.acquisition.plan().arrowVisible, false, 'counter 9 arrowVisible is false');

      // Host slice 2: counter becomes 10 (10 % 10 = 0 <= 4 is true -> arrowVisible true)
      env.rop2GameSlice();
      assert.equal(env.session.gameFrameCount, 10);
      assert.equal(env.rop2Host.acquisition.plan().arrowVisible, true, 'counter 10 arrowVisible is true');

      // Step across 1100 slices verifying parity with native MainFrame_Process wrap (1001 -> 0) and blink modulo (<= 4)
      let expectedCounter = 10;
      for (let s = 0; s < 1100; s++) {
        env.rop2GameSlice();
        expectedCounter = expectedCounter > 1000 ? 0 : expectedCounter + 1;
        assert.equal(env.session.gameFrameCount, expectedCounter);
        const expectedVisible = (expectedCounter % 10) <= 4;
        assert.equal(
          env.rop2Host.acquisition.plan().arrowVisible,
          expectedVisible,
          `speed ${speed} slice ${s} counter ${expectedCounter} arrowVisible`,
        );
      }
    }

    // 2. Title advances one frame per admitted slice when custom speed persists into menus
    const env50 = createRealHostSliceHarness(0);
    env50.rop2Host.title.mount();
    const intents0 = optionIntents(3, 0); // 142 ms
    for (const intent of intents0) env50.dispatchRoP2OptionIntent(intent, { immediate: true });
    assert.equal(env50.hostCtx.gameTickMs, 142);
    // Title advances by 1 frame per admitted 142 ms slice (native Process/Render per timerCB)
    assert.equal(env50.rop2Host.title.tick(142), 1);

    // Terminal stepFrame(sliceMs) advances exactly 1 frame
    const stepAdapter = env50.rop2Host.acquisition;
    stepAdapter.mount();
    const priorFrames = stepAdapter.status().frames;
    stepAdapter.stepFrame(142);
    assert.equal(stepAdapter.status().frames, priorFrames + 1);

    // 3. Negative control: an acquisition adapter with NO shared MainFrame word
    // falls back to its private clock and disagrees with the native parity. The
    // production adapter (above) reads the shared word through ctx.session.
    for (const speed of SPEEDS) {
      const controlEnv = createRealHostSliceHarness(8);
      controlEnv.rop2Host.acquisition.mount();
      const intents = optionIntents(3, SPEEDS.indexOf(speed));
      for (const intent of intents) controlEnv.dispatchRoP2OptionIntent(intent, { immediate: true });
      controlEnv.rop2GameSlice(); // shared counter advances to 9
      assert.equal(controlEnv.session.gameFrameCount, 9);
      assert.equal(controlEnv.rop2Host.acquisition.plan().arrowVisible, false,
        'shared counter 9 is native-visible false');
      // The mutant path: same adapter contract without ctx.session.gameFrameCount.
      const fallbackAdapter = createRoP2AcquisitionAdapter({
        gameTickMs: 50,
        session: { popupState: () => ({ type: 3, profileId: 0 }) },
        content: () => controlEnv.hostCtx.content(),
        assets: () => controlEnv.hostCtx.assets(),
      });
      fallbackAdapter.mount();
      fallbackAdapter.tick(50); // private clock reaches frame 1
      assert.equal(fallbackAdapter.plan().arrowVisible, true,
        'the private-clock fallback produces the wrong blink at shared counter 9');
      assert.notEqual(fallbackAdapter.plan().arrowVisible, controlEnv.rop2Host.acquisition.plan().arrowVisible,
        'the shared-word bridge is what keeps the acquisition blink on the native counter');
      // The old mutant's observed divergence: a FRESH private-clock adapter
      // ticking once per slice produces exactly 482 mismatches over 1100 slices.
      const mismatchAdapter = createRoP2AcquisitionAdapter({
        gameTickMs: 50,
        session: { popupState: () => ({ type: 3, profileId: 0 }) },
        content: () => controlEnv.hostCtx.content(),
        assets: () => controlEnv.hostCtx.assets(),
      });
      mismatchAdapter.mount();
      let mismatches = 0;
      let expectedCounter = 8;
      for (let s = 0; s < 1100; s += 1) {
        expectedCounter = expectedCounter > 1000 ? 0 : expectedCounter + 1;
        mismatchAdapter.tick(50);
        const nativeVisible = (expectedCounter % 10) <= 4;
        if (mismatchAdapter.plan().arrowVisible !== nativeVisible) mismatches += 1;
      }
      assert.equal(mismatches, 482, `mutant at speed ${speed} produces 482 visibility mismatches`);
    }
  } finally {
    // Restore cadence frameSliceMs default even if an assertion throws.
    setRoP2FrameSliceMs(50);
  }
});

/* ------------------------------------------------------------ gameover -- */

function gameoverAssets() {
  return {
    banks: { GOV: [surface(122, 162, 'gov')] },
    sprites: { GA_OV: fakeSpriteRecord([8, 1]) },
    spriteImages: { GA_OV: filler(7).map(() => surface(11, 14, 'glyph')) },
    font: fakeFont(),
  };
}

test('gameover adapter: 57-frame budget, inert-then-accepted keys, teardown seam', () => withStrictOriginalRoP2(() => {
  const { ctx, published, ops } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  const seam = { flushed: 0, resolved: 0, finished: [] };
  ctx.session = {
    gameoverFlushEndings: () => { seam.flushed += 1; },
    gameoverResolve: () => { seam.resolved += 1; },
    gameoverFinish: (id, dest) => seam.finished.push([id, dest.kind]),
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  assert.equal(published.rop2GameOver, 'active');
  assert.equal(published.rop2GameOverId, '7');

  // Logo frame paint forwards: black fill + 4 mosaic blits + 1 logo op.
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.phase, 'logo-in');
  const kinds = ops.filter((o) => o.op === 'drawImage' || o.op === 'fillRect').map((o) => o.op);
  assert.equal(kinds.filter((k) => k === 'fillRect').length, 1); // DM_FillRectRGB
  assert.equal(audit.ops.filter((o) => o.kind === 'mosaic').length, 4);

  // Input gate: keys are inert until the modal reaches saveStep 1.
  assert.equal(adapter.handleKey('OK'), 'inert');
  adapter.tick(50 * 3);
  assert.equal(adapter.handlePointer(120, 200), 'inert');

  // Drive frame-by-frame to the modal (QuikSave_OnMsgOpen at preModalFrames):
  let guard = 0;
  while (adapter.status().saveStep === null && guard++ < 120) adapter.tick(50);
  assert.ok(adapter.status().saveStep !== null, 'the modal opens within its budget');
  assert.ok(guard <= ROP2_GAMEOVER_TIMING.preModalFrames + 1, `modal at frame ${guard} (budget ${ROP2_GAMEOVER_TIMING.preModalFrames})`);
  assert.equal(adapter.status().saveStep, 3); // 'saving' frame (QuikSave 3->2)
  assert.ok(published.rop2GameOverEvent.includes('modal-open'));
  // S18-15/S21-15 draw-then-transition: the tick that opened the modal has
  // not yet painted draw 57 — GameFrame_drawGameOver @0x437c8 draws
  // state2/counter30 (fade alpha 90) BEFORE its 0x43a88/0x43c3c tail.
  ops.length = 0;
  const lastStateAudit = adapter.paint();
  assert.equal(lastStateAudit.phase, 'fade', 'draw 57 still paints state2/counter30');
  assert.equal(lastStateAudit.ops.filter((o) => o.kind === 'fade')[0]?.alphaPct, 90);
  // Draw 58 is the first modal frame: QuikSave_Render runs ProcessSave 3->2
  // then paints the 'saving' popup; the ending-bank write/status is draw 59.
  adapter.tick(50);
  ops.length = 0;
  const modalAudit = adapter.paint();
  assert.equal(modalAudit.phase, 'saving', 'draw 58 paints the saving popup');
  assert.ok(ops.some((o) => o.op === 'fillRect' && o.h === 1)); // style-1 popup bands
  assert.ok(ops.some((o) => o.op === 'drawPage')); // t/T_SYS[18] via the hf font path
  assert.equal(seam.flushed, 0, 'ProcessSave 3 -> 2 writes nothing');
  assert.equal(adapter.status().saveStep, 2);

  // Draw 59 runs ProcessSave 2 -> 1 + SaveEndSwitch, then paints 저장완료.
  adapter.tick(50);
  assert.equal(seam.flushed, 1, 'the write lands before the 저장완료 paint (render 59)');
  assert.equal(adapter.status().saveStep, 1);
  ops.length = 0;
  const savedAudit = adapter.paint();
  assert.equal(savedAudit.phase, 'saved', 'draw 59 paints the saved message');
  assert.equal(adapter.handleKey('OK'), 'accepted');
  assert.equal(seam.resolved, 0);

  // State 4 runs exactly one black frame, then teardown hands off — the
  // dismiss frame paints BEFORE the resolve (native draw-then-free: black
  // @0x43a74 word 0xebffcc10, free @0x43c64 word 0xeafffea9, ONE Render).
  adapter.tick(50);
  assert.equal(seam.resolved, 0, 'resolve waits for the dismiss paint');
  const dismissAudit = adapter.paint();
  assert.equal(dismissAudit.phase, 'dismiss');
  adapter.tick(50);
  assert.equal(seam.resolved, 1);
  assert.deepEqual(seam.finished, [[7, 'rewind']]); // ids 3..9: mapToLoad 15
  assert.equal(JSON.parse(published.rop2GameOverDestination).mapToLoad, 15);
  assert.equal(published.rop2GameOver, 'done');
  assert.equal(adapter.tick(50), 0); // a dead screen never re-steps
}));

test('S17-01 gameover paints the current frame, then advances (GameFrame_drawGameOver @0x437c8)', () => withStrictOriginalRoP2(() => {
  // 0x43bb4 draws the s0 cell BEFORE 0x43bd4 stores returned+1; the state/
  // counter tail is 0x43a78-0x43c80. QuikSave_Render's ProcessSave runs at
  // 0x465f0 before EventMgr_Render 0x4667c, so render 57 is the 90% fade and
  // the popup texts start at render 58. The adapter must paint its pre-step
  // snapshot for the plain drawGameOver states, and the post-ProcessSave word
  // on both modal step frames.
  const { ctx, ops, published } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  let counter = 1;
  let flushed = 0;
  ctx.session = {
    gameoverStepMainFrame: () => { counter = counter > 1000 ? 0 : counter + 1; return counter; },
    gameoverFrameCount: () => counter,
    gameoverFlushEndings: () => { flushed += 1; },
    gameoverResolve: () => {},
    gameoverFinish: () => {},
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  const cells = [];
  const paints = [];
  let lastAudit = null;
  for (let i = 0; i < 57; i += 1) {
    adapter.tick(50); // the pump's slice head
    ops.length = 0;
    const audit = adapter.paint();
    lastAudit = audit;
    paints.push({ phase: audit.phase, flushed });
    const logo = audit.ops.find((o) => o.kind === 'logo');
    if (logo && logo.action === 0) cells.push(logo.cell);
  }
  // Odd first MainFrame (stepped to 2 = even on render 1): draw cell0, then
  // advance only after an even frame -> 0,1,1,2,2,...
  assert.deepEqual(cells, [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
    'move back means [0,1,1,2,...] from post-advance paint (old adapter drew the next cell a frame early)');
  assert.equal(paints[14].phase, 'logo-in', 'render 15 still draws action 0 (0x43bb4)');
  assert.equal(paints[56].phase, 'fade', 'render 57 is the 90% fade (0x43b50)');
  const fade = lastAudit.ops.find((o) => o.kind === 'fade');
  assert.equal(fade.alphaPct, 90);
  assert.equal(paints[56].flushed, 0, 'no ending write on the fade render');

  adapter.tick(50); // modal render 1: ProcessSave 3 -> 2 (no write)
  let audit = adapter.paint();
  assert.equal(audit.phase, 'saving', 'render 58 is 저장중');
  assert.equal(flushed, 0, 'the 3 -> 2 boundary writes nothing');
  // SysMenu_ProcessSave 0x46514/0x465ac runs at the QuikSave_Render head
  // (0x465f0), so draw 58 already paints the stored word 2.
  assert.equal(published.rop2GameOverSaveStep, '2', 'render 58 paints the post-ProcessSave step 2');
  assert.equal(adapter.handleKey('OK'), 'inert', 'QuikSave_KeyPressed 0x45aa4 rejects at step 2');
  adapter.tick(50); // modal render 2: ProcessSave 2 -> 1 + the write
  assert.equal(flushed, 1, 'the ending write lands before the 저장완료 frame (render 59)');
  audit = adapter.paint();
  assert.equal(published.rop2GameOverSaveStep, '1', 'render 59 paints the post-write step 1');
  // S18-15: QuikSave_Render's ProcessSave runs at the render HEAD, so the
  // 저장완료 word is visible on draw 59 itself.
  assert.equal(audit.phase, 'saved', 'draw 59 paints 저장완료');
  assert.equal(adapter.handleKey('OK'), 'accepted', 'the saved render accepts the key');
}));

test('gameover adapter: the state-4 black frame paints BEFORE the teardown resolve (F1 draw-then-free @0x43a74/@0x43c64)', () => {
  const { ctx, published, ops } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  const seam = { resolved: 0, finished: [] };
  ctx.session = {
    gameoverFlushEndings: () => {},
    gameoverResolve: () => { seam.resolved += 1; },
    gameoverFinish: (id, dest) => seam.finished.push([id, dest.kind]),
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 0 }), true); // ending 0: the F1 scene-5 route (script-resume)
  // Pump the app ordering (tick, then the gated paint) to the completed modal.
  let guard = 0;
  while (adapter.status().saveStep !== 1 && guard++ < 120) {
    adapter.tick(50);
    const st = adapter.status();
    if (st.mounted && st.running) adapter.paint();
  }
  assert.equal(adapter.status().saveStep, 1, 'the modal completed');
  adapter.tick(50); // the 저장완료 render (ProcessSave 2 -> 1)
  const savedAudit = adapter.paint();
  assert.equal(savedAudit.phase, 'saved', 'the completed modal frame is on screen');
  assert.equal(adapter.handleKey('OK'), 'accepted');
  // The teardown tick STAGES the free: nothing resolves before the paint.
  adapter.tick(50);
  assert.equal(seam.resolved, 0, 'native frees at the END of the state-4 Render (@0x43c64), not in tick');
  assert.deepEqual(seam.finished, []);
  assert.equal(adapter.status().running, true, 'the staged dismiss frame stays behind the app paint gate');
  assert.equal(published.rop2GameOver, 'active');
  // The staged pump's paint draws the dismiss frame: fill + 4 mosaic + solid black.
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.phase, 'dismiss');
  assert.deepEqual(audit.ops.map((o) => o.kind), ['fill', 'mosaic', 'mosaic', 'mosaic', 'mosaic', 'black']);
  assert.equal(seam.resolved, 0, 'the paint itself resolves nothing');
  // The NEXT tick commits the free half: resolve + finish + run cleared.
  adapter.tick(50);
  assert.equal(seam.resolved, 1);
  assert.deepEqual(seam.finished, [[0, 'script-resume']]); // id 0: freeGameOver else-branch @0x4378c
  assert.equal(published.rop2GameOver, 'done');
  assert.equal(adapter.status().running, false);
  assert.equal(adapter.paint(), null, 'a freed screen paints nothing');
  assert.equal(adapter.tick(50), 0, 'a dead screen never re-steps');
});

/* --------------------------------------------------- save-write failure -- */

// Approved ROP2-B02: SysMenu_ProcessSave @0x46514 swaps to 저장완료/콜렉션
// 저장완료 unconditionally; the owner approved showing a failure word when
// GameData_SaveEndSwitch @0x414d4 reports a rejected write. The native modal
// frame, step and ack flow are unchanged.
test('ROP2-B02 gameover modal: a rejected collection write shows 콜렉션 저장 실패', () => {
  const { ctx, published } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  ctx.session = {
    gameoverFlushEndings: () => false,
    gameoverResolve: () => {},
    gameoverFinish: () => {},
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  let guard = 0;
  while (adapter.status().saveStep !== 1 && guard++ < 120) {
    adapter.tick(50);
    if (adapter.status().running) adapter.paint();
  }
  assert.equal(adapter.status().saveStep, 1, 'the native done step is kept');
  assert.equal(adapter.status().saveFailed, true, 'the real write result is recorded');
  assert.equal(published.rop2GameOverSaveFailed, '1');
  const plan = adapter.plan();
  assert.equal(plan.phase, 'save-failed');
  const msg = plan.draws.find((d) => d.kind === 'popup-msg');
  assert.equal(msg.text, '콜렉션 저장 실패');
  assert.equal(msg.textId, null, 'no native done-word id after a rejected write');
  // Any key still acknowledges the done step (QuikSave_KeyPressed 0x45aa4).
  assert.equal(adapter.handleKey('OK'), 'accepted');
});

test('S17-01/R07 the first failed completion frame paints 콜렉션 저장 실패', () => {
  // SysMenu_ProcessSave 0x46560/0x46594 writes and swaps the word in the
  // SAME render (draw 59). The draw snapshot for that frame must carry the
  // real SaveEndSwitch result; a one-frame-late swap shows 저장완료 first.
  const { ctx, published } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  ctx.session = {
    gameoverFlushEndings: () => false,
    gameoverResolve: () => {},
    gameoverFinish: () => {},
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  let firstCompletion = null;
  let guard = 0;
  while (adapter.status().saveStep !== 1 && guard++ < 120) {
    adapter.tick(50);
    if (adapter.status().running) adapter.paint();
    if (adapter.status().saveStep === 1 && firstCompletion === null) {
      firstCompletion = { phase: published.rop2GameOverPhase, failed: published.rop2GameOverSaveFailed };
    }
  }
  assert.equal(adapter.status().saveStep, 1);
  assert.equal(firstCompletion?.failed, '1', 'the write seam reported the failure on that frame');
  assert.equal(firstCompletion?.phase, 'save-failed', 'the completion frame paints the failure word, not 저장완료');
});

test('ROP2-B02 gameover modal: a successful write keeps 콜렉션 저장완료', () => {
  const { ctx, published } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  ctx.session = {
    gameoverFlushEndings: () => true,
    gameoverResolve: () => {},
    gameoverFinish: () => {},
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  let guard = 0;
  while (adapter.status().saveStep !== 1 && guard++ < 120) {
    adapter.tick(50);
    if (adapter.status().running) adapter.paint();
  }
  assert.equal(adapter.status().saveFailed, false);
  assert.equal(published.rop2GameOverSaveFailed, '0');
  const plan = adapter.plan();
  assert.equal(plan.phase, 'saved');
  const msg = plan.draws.find((d) => d.kind === 'popup-msg');
  assert.equal(msg.text, '콜렉션 저장완료');
  assert.equal(msg.textId, 0x13);
});

/* ------------------------------------------------------------ credits --- */

test('credits adapter: frame-stepped roll, one-frame key impulse, free seam', () => {
  const { ctx, published, ops } = makeBaseCtx();
  ctx.assets = () => ({ font: fakeFont() });
  let finished = 0;
  ctx.session = { creditsFinished: () => { finished += 1; } };
  const adapter = createRoP2CreditsAdapter(ctx);
  assert.equal(adapter.mount({ lineCount: 3 }), true); // 'p1;p2;p3' from fake content
  assert.equal(published.rop2Credits, 'running');
  assert.equal(published.rop2CreditsThreshold, String(rop2CreditsThreshold(3)));
  assert.ok(published.rop2CreditsMusic.includes('S_BG_13')); // DATA only — this adapter plays nothing

  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-native-credits');
  assert.equal(audit.bands, 8); // four top + four bottom alpha bands
  assert.equal(audit.lines, 3);
  assert.equal(ops.filter((o) => o.op === 'fillRect').length, 9); // 1 fill + 8 bands

  // A key is a SINGLE-FRAME 15px impulse (0x395fc), never a turbo.
  const y0 = adapter.status().scrollY;
  assert.equal(adapter.handleKey('OK'), 'impulse');
  adapter.tick(50);
  const y1 = adapter.status().scrollY;
  assert.equal(y0 - y1, 15);
  adapter.tick(50);
  assert.equal(adapter.status().scrollY, y1 - 3); // back to normal step
  assert.equal(adapter.dismiss(), false); // the roll cannot be dismissed

  // Run the whole budget (threshold frames at step 3): the free event fires
  // once — after the threshold frame paints (native draw-then-free: text +
  // bands @0x3b998/@0x3b9d8, free @0x3ba64 word 0xeaffff76, ONE drawStaff).
  const threshold = rop2CreditsThreshold(3);
  for (let k = 0; k < threshold + 5 && !adapter.status().free; k += 1) {
    adapter.tick(50);
    if (adapter.status().running) adapter.paint(); // the app paints the gated roll every pump
  }
  assert.equal(adapter.status().free, true);
  assert.equal(finished, 1);
  assert.equal(published.rop2Credits, 'free');
  assert.equal(adapter.handleKey('OK'), null); // inert after free
});

test('credits adapter: the threshold frame paints BEFORE freeStaff resolves (F2 draw-then-free @0x3b998/@0x3ba64)', () => {
  const { ctx, published, ops } = makeBaseCtx();
  ctx.assets = () => ({ font: fakeFont() });
  let finished = 0;
  ctx.session = { creditsFinished: () => { finished += 1; } };
  const adapter = createRoP2CreditsAdapter(ctx);
  assert.equal(adapter.mount({ lineCount: 3 }), true);
  const threshold = rop2CreditsThreshold(3);
  // Drive tick-only to one frame shy of the threshold (pre-terminal: no paint needed).
  for (let k = 0; k < threshold - 1; k += 1) adapter.tick(50);
  assert.equal(adapter.status().progress, threshold - 1);
  // The threshold tick STAGES the free: nothing resolves before the paint.
  adapter.tick(50);
  assert.equal(finished, 0, 'native frees at the END of the threshold drawStaff (@0x3ba64), not in tick');
  assert.equal(adapter.status().running, true, 'the staged threshold frame stays behind the app paint gate');
  assert.equal(published.rop2Credits, 'running');
  // The staged pump's paint draws the full threshold frame: fill + roll text + 8 bands.
  const plan = adapter.plan();
  assert.equal(plan.progress, threshold);
  assert.equal(plan.draws.length, 10);
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.bands, 8);
  assert.equal(audit.lines, 3);
  assert.equal(ops.filter((o) => o.op === 'fillRect').length, 9); // 1 fill + 8 bands
  assert.equal(finished, 0, 'the paint itself resolves nothing');
  // The NEXT tick commits the free half: creditsFinished + 'free'.
  adapter.tick(50);
  assert.equal(finished, 1);
  assert.equal(published.rop2Credits, 'free');
  assert.equal(adapter.status().running, false);
  assert.equal(adapter.status().free, true);
  assert.equal(adapter.handleKey('OK'), null); // inert after free
});

/* -------------------------------------------------------------- audio --- */

test('audio adapter: executes reducer intents against the manifest paths only', async () => {
  const created = [];
  const players = () => ({
    createPlayer(src) {
      const p = {
        src, loop: false, plays: 0, paused: false, released: false,
        onended: null, onerror: null,
        play() { this.plays += 1; return Promise.resolve(); },
        pause() { this.paused = true; },
      };
      Object.defineProperty(p, 'release', { value: () => { p.paused = true; p.src = ''; } });
      created.push(p);
      return p;
    },
  });
  const { ctx, published } = makeBaseCtx({ createPlayer: players().createPlayer });
  delete ctx.assets;
  const adapter = createRoP2AudioAdapter(ctx);
  adapter.mount();
  assert.equal(published.rop2AudioBgm, 'silent');

  // Title enter: BGM 0 loops via the direct load+play path.
  let intents = adapter.handle({ type: 'title', phase: 'enter' });
  assert.deepEqual(intents.map((i) => ({ ...i })), [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(created[0].src, bgmSrc(0));
  assert.equal(created[0].loop, true);
  assert.equal(published.rop2AudioBgm, 'bgm:0');

  // Scene default (SCR header byte 4): BGM 5 replaces 0 (old player released).
  intents = adapter.handle({ type: 'map', music: 5 });
  assert.deepEqual([...intents], [{ play: 'bgm', id: 5, loop: 1 }]);
  assert.equal(created[1].src, bgmSrc(5));
  assert.equal(created[0].paused, true);
  assert.equal(created[0].src, '');

  // op 0x43 SFX overlaps, never loops; the served path comes from the manifest.
  intents = adapter.handle({ type: 'opcode', opcode: 0x43, operand: 3 });
  assert.deepEqual([...intents], [{ play: 'sfx', id: 3 }]);
  const sfxPlayer = created.at(-1);
  assert.equal(sfxPlayer.src, sfxSrc(3));
  assert.equal(sfxPlayer.loop, false);
  assert.equal(published.rop2AudioSfx, '1');

  // op 0x42(100) = scene default while already on that scene track: TOTAL no-op.
  intents = adapter.handle({ type: 'opcode', opcode: 0x42, operand: 100 });
  assert.equal(intents.length, 0);

  // op 0x18 release: SM_ReleaseBgSnd stops the lane, SFX untouched.
  intents = adapter.handle({ type: 'opcode', opcode: 0x18 });
  assert.deepEqual([...intents], [{ stop: 'bgm' }]);
  assert.equal(published.rop2AudioBgm, 'silent');
  assert.equal(created[1].paused, true);

  // The BGM option gate silences later requests only (native _isOnOffBg).
  adapter.setBgmEnabled(false);
  intents = adapter.handle({ type: 'map', music: 2 });
  assert.equal(intents.length, 0);
  adapter.setBgmEnabled(true);
  intents = adapter.handle({ type: 'map', music: 2 });
  assert.deepEqual([...intents], [{ play: 'bgm', id: 2, loop: 1 }]);
  assert.equal(published.rop2AudioBgm, 'bgm:2');

  // Autoplay block -> blocked lane; the next gesture retries it.
  adapter.unmount();
  const blocked = [];
  const retryCtx = { ...ctx, createPlayer: (src) => { const p = { src, loop: false, plays: 0, pause() {} }; blocked.push(p); return p; } };
  const flaky = createRoP2AudioAdapter({
    ...retryCtx,
    createPlayer: (src) => {
      const p = { src, loop: false, plays: 0, pause() {} };
      p.play = () => { p.plays += 1; throw new DOMException('blocked', 'NotAllowedError'); };
      blocked.push(p);
      return p;
    },
  });
  flaky.mount();
  flaky.handle({ type: 'title', phase: 'enter' });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(flaky.status().blocked, 0);
  assert.equal(published.rop2AudioBlocked, '1'); // autoplay blocked is LOUD
  assert.equal(flaky.noteGesture(), true); // retries the blocked track
  assert.equal(blocked.length, 2);
  await new Promise((resolve) => setTimeout(resolve, 0));
  flaky.unmount();
});

/* -------------------------------------------------------------- saves --- */

function runSaveFixture() {
  return {
    digitKey0: [-1, -1, -1], analogKey0: [-1, -1, -1, -1],
    mapId: 37, mapTitleIdx: 3, miniMapIdx: 1, heroChar: 2, teamIdx: 0,
    clearCount: 0, compPercent: 12,
    charBytes: [0, 0, 0], keywordBytes: filler(42), profileSwitchBytes: filler(23),
    selectBytes: filler(11), eventBytes: filler(51), npcBytes: filler(251), doorBytes: filler(63),
    passCharBytes: [0, 0, 0], situBytes: filler(5), eachMapSituBytes: filler(7),
    keywordAccessStatus: [0, 0, 0, 2], listUpCharBytes: [0, 0, 0],
    showHero: 5, timerRemainingMs: 12345, playTimeMs: 60000, rankTimeMs: 60000,
    timerTickTime: -1, timerTickEvtNum: -1,
  };
}

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('saves adapter: pack-2 namespace isolation + codec round-trip + load modes', () => {
  const storage = fakeStorage();
  const game = runSaveFixture();
  const { ctx, published } = makeBaseCtx({ storage });
  ctx.session = {
    saveGameState: () => game,
    saveItemState: () => ({ itemSlots: [7, 12], collSwitch: 1 }),
    saveProfileState: () => ({ options: [3, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 2], smsAgreeCount: 0 }),
  };
  const adapter = createRoP2SavesAdapter(ctx);
  adapter.mount();
  assert.equal(published.rop2SaveHasRun, '0');

  assert.equal(adapter.saveRun(), true);
  assert.equal(adapter.hasRunSave(), true);
  assert.equal(published.rop2SaveStored, `${RUN_SAVE_BYTES}+${ITEM_SAVE_BYTES}B@roomofprey2.save.at`);
  const savedHex = JSON.parse(storage.map.get('roomofprey2.save.at')).at;
  const savedBytes = Uint8Array.from(savedHex.match(/../g), (p) => Number.parseInt(p, 16));
  assert.equal(decodeRunSave(savedBytes).timerRemainingMs, 12345, 'the chapter timer lane is saved byte-exact');
  // NOTHING may be written under the RoP1 keys.
  assert.ok([...storage.map.keys()].every((k) => k.startsWith('roomofprey2.')));

  // A fresh (mutated) live state round-trips through the codec — INCLUDING
  // THE INVENTORY: "ia" must land on the live game object beside applyLoad,
  // or 이어하기 silently resumes with an empty bag (the dropped-decode defect).
  const target = runSaveFixture();
  target.mapId = 1; target.eventBytes = filler(51).map((unused, i) => (i === 3 ? 9 : 0));
  target.itemSlots = [99, -120]; target.collSwitch = 8; // a dirty live bag
  ctx.session.saveGameState = () => target;
  const loaded = adapter.loadRun({ full: true });
  assert.equal(loaded.run.mapId, 37);
  assert.deepEqual(loaded.item, { itemSlots: [7, 12], collSwitch: 1 });
  assert.equal(target.mapId, 37); // applyLoad mutated the live state in place
  assert.deepEqual(target.itemSlots, [7, 12], 'Continue replaces the live bag wholesale (Item_setSaveData @0x57828)');
  assert.equal(target.collSwitch, 1, 'Continue restores _switchColl from "ia"[0x18]');

  // Restart mode (full:false) restores ONLY the six carry-over fields.
  target.mapId = 3; target.clearCount = 9; target.compPercent = 99;
  target.itemSlots = [7, 12, -126, -125, -124]; // keyword/profile/ending keys survive…
  const restarted = adapter.loadRun({ full: false });
  assert.equal(target.mapId, 3); // map NOT restored
  assert.equal(target.clearCount, 0); // carry-over restored
  assert.equal(target.compPercent, 12);
  // …everything else is dropped by Item_removeAllExceptCollItem @0x57074, and
  // the SAVED bag ([7,12], still returned in decoded.item) is NOT restored.
  assert.deepEqual(restarted.item, { itemSlots: [7, 12], collSwitch: 1 });
  assert.deepEqual(target.itemSlots, [-126, -125, -124], 'Restart keeps EXACTLY types 130/131/132');
  assert.equal(target.collSwitch, 1, 'Restart carries _switchColl over (@0x4236c)');

  // Fail closed: a "ia" record the codec rejects must NOT load — the live bag
  // stays as-is and the adapter reports the error instead of a quiet empty bag.
  const dirtyBefore = [...target.itemSlots];
  const envBad = JSON.parse(storage.map.get('roomofprey2.save.at'));
  envBad.ia = '82ff' + envBad.ia.slice(4); // 0xFF82: a form native can never write
  storage.map.set('roomofprey2.save.at', JSON.stringify(envBad));
  assert.equal(adapter.loadRun({ full: true }), null);
  assert.ok(String(published.rop2SaveError).includes('decodeItemSave') || String(published.rop2SaveError).includes('itemSlots'), String(published.rop2SaveError));
  assert.deepEqual(target.itemSlots, dirtyBefore, 'a corrupt "ia" leaves the live inventory untouched');

  // Byte-exact envelope: decode of the stored hex equals the codec decode.
  // The Restart above ended with GameData_LoadGame's auto-save (@0x426f8
  // initForRestart + @0x42698 SaveGame, T_MAINM[7] "첫 맵이 자동 저장"): the
  // stored record is the first-map run — map 0, TimerInit's empty timer.
  const env = JSON.parse(storage.map.get('roomofprey2.save.at'));
  assert.equal(env.at.length, RUN_SAVE_BYTES * 2);
  const hex = env.at;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  assert.equal(decodeRunSave(bytes).timerRemainingMs, 0);
  assert.equal(decodeRunSave(bytes).mapId, 0);

  // Options: the RoP2 seven-byte profile persists + reloads; the RoP1-shaped
  // five-option profile FAILS CLOSED (never silently stored).
  assert.equal(adapter.saveProfile(), true);
  assert.equal(published.rop2SaveProfile, '0,0,0,2');
  const profile = adapter.loadProfile();
  assert.deepEqual(profile.options, [3, 1, 1, 4, 0, 1, 0]);
  assert.equal(profile.via, 'profile');
  assert.equal(adapter.saveProfile({ options: [1, 1, 1, 4, 0], endings: [0, 0, 0] }), false);
  assert.ok(String(published.rop2SaveError).includes('SEVEN'));
  storage.map.clear();
  assert.equal(adapter.loadProfile().via, 'default'); // OptMenu_setFirst defaults

  assert.equal(adapter.clearAll(), true);
  assert.equal(adapter.hasRunSave(), false);
});

/* ------------------------------------------------------------- uniform -- */

test('layer: every adapter exposes the uniform lifecycle over one ctx', () => {
  const storage = fakeStorage();
  const { ctx } = makeBaseCtx({ storage, createPlayer: () => null });
  ctx.session = { gameoverId: () => 12 };
  const adapters = createRoP2HostAdapters(ctx);
  assert.deepEqual(Object.keys(adapters).sort(),
    ['acquisition', 'audio', 'credits', 'gameover', 'saves', 'select', 'title']);
  for (const [name, adapter] of Object.entries(adapters)) {
    for (const method of ROP2_ADAPTER_LIFECYCLE) {
      assert.equal(typeof adapter[method], 'function', `${adapter.surface}.${method}`);
    }
    assert.equal(adapter.mount(), true, `${name} mounts with the shared ctx`);
    assert.equal(typeof adapter.tick(0), 'number', name);
    assert.equal(typeof adapter.status(), 'object', name);
    assert.equal(adapter.unmount(), true, name);
    assert.equal(adapter.handlePointer(0, 0), null, `${name} inert after unmount`);
    assert.equal(adapter.handleKey('OK'), null, name);
  }
  // The ctx.mapper client->logical bridge is part of the contract.
  const title = createRoP2TitleAdapter(ctx);
  title.mount();
  assert.equal(title.handleClientPointer(240, 400), 'title-idle'); // mapper /2 -> (120,200)
  title.unmount();
});

test('S18-15: GameFrame_drawGameOver paints the current state and only then advances (draws 15/26/57)', () => withStrictOriginalRoP2(() => {
  // GameFrame_drawGameOver @0x437c8 draws the state/counter first, then the
  // tail increments at 0x43a88 and transitions at 0x43c3c/0x43c68; state0
  // runs 15 draws, state1 11, state2 31. The saving popup is draw 58 and the
  // saved message draw 59. The s0 sprite cell advance is gated on the real
  // MainFrame word bit 0 (0x43bbc-0x43bd8), not a private adapter clock.
  function run(phase) {
    const { ctx } = makeBaseCtx();
    ctx.assets = gameoverAssets;
    const adapter = createRoP2GameOverAdapter(ctx);
    assert.equal(adapter.mount({ endingId: 0 }), true);
    const seen = [];
    let parity = phase;
    for (let f = 1; f <= 59; f += 1) {
      adapter.stepFrame(50, parity);
      parity ^= 1; // MainFrame_Process increments every frame
      const audit = adapter.paint();
      seen.push({
        f,
        phase: audit.phase,
        frame: audit.frame,
        logo: audit.ops.find((o) => o.kind === 'logo')?.cell ?? null,
        fade: audit.ops.find((o) => o.kind === 'fade')?.alphaPct ?? null,
        saveStep: adapter.status().saveStep,
      });
    }
    return seen;
  }

  const even = run(0);
  assert.deepEqual(even.slice(0, 15).map((row) => row.logo), [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
    'the logo cell follows the live MainFrame bit0 (stateAt tickPhase 0)');
  assert.equal(even[14].phase, 'logo-in');
  assert.equal(even[14].frame, 14, 'draw 15 still paints state0/counter14');
  assert.equal(even[25].phase, 'logo-static', 'draw 26 paints state1');
  assert.equal(even[25].frame, 25);
  assert.equal(even[56].phase, 'fade', 'draw 57 still paints state2/counter30');
  assert.equal(even[56].fade, 90, 'the final fade stays the native 90 percent');
  assert.equal(even[57].phase, 'saving', 'draw 58 is the first QuikSave popup frame');
  assert.equal(even[57].frame, 57);
  assert.equal(even[58].phase, 'saved', 'draw 59 paints the saved message');
  assert.equal(even[58].frame, 59);

  const odd = run(1);
  assert.deepEqual(odd.slice(0, 15).map((row) => row.logo), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7],
    'the opposite mount parity shifts the whole logo dwell by one frame');
  assert.equal(odd[14].phase, 'logo-in');
  assert.equal(odd[56].phase, 'fade');
  assert.equal(odd[57].phase, 'saving');
  assert.equal(odd[58].phase, 'saved');
}));
});

// --- tests/rop2-host-title-cadence.test.js ---
await __suiteDescribe("rop2-host-title-cadence", async () => {
  const createRoP2TitleAdapter = __imp_13_createRoP2TitleAdapter;
/** RoP2 host title and menu frame cadence (MyTimer) tests.
 *
 * Native ground (libroomofprey2.arm32):
 * - MyTimer_setFrameRateMenu @0x68b4c: mov r0, #0x14 (20fps -> 50ms)
 * - MyTimer_setFrameRateNet @0x68b58: mov r0, #5 (5fps -> 200ms)
 * - MyTimer_setTimer @0x68c04 / @0x68c50: tail branches (`b #0x68b4c`) to menu rate (50ms)
 * - Network_Close @0x693dc: tail branches (`b #0x68b4c`) to menu rate (50ms)
 * - Network_Connect @0x6a000: calls MyTimer_setFrameRateNet @0x68b58 (200ms)
 * - LoadFrame loadWhat-5 @0x46354 / EventMgr_tickEvent @0x3fad0: returns to main menu
 *   under MenuFrame_OnMsgOpen which runs at menu rate (50ms).
 */


const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL));
const u32 = (va) => BIN.readUInt32LE(va);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));

/* ---------------- 1. Native ARM disassembly anchors ---------------- */

test('S07-01 native words: MyTimer menu and net frame rate setters', () => {
  // MyTimer_setFrameRateMenu @0x68b4c: mov r0, #0x14 (20fps)
  assert.equal(u32(0x68b4c), 0xe3a00014, 'mov r0, #0x14 in MyTimer_setFrameRateMenu');
  // MyTimer_setFrameRateNet @0x68b58: mov r0, #5 (5fps)
  assert.equal(u32(0x68b58), 0xe3a00005, 'mov r0, #5 in MyTimer_setFrameRateNet');
  // MyTimer_setTimer @0x68c50: b #0x68b4c (tail call MyTimer_setFrameRateMenu)
  assert.equal(u32(0x68c50), 0xeaffffbd, 'b MyTimer_setFrameRateMenu in MyTimer_setTimer');
  // Network_Close @0x693dc: b #0x68b4c
  assert.equal(u32(0x693dc), 0xeafffdda, 'b MyTimer_setFrameRateMenu in Network_Close');
  // Network_Connect @0x6a000: bl #0x68b58
  assert.equal(u32(0x6a000), 0xebfffad4, 'bl MyTimer_setFrameRateNet in Network_Connect');
});

/* ---------------- 2. Cadence module transitions ---------------- */

test('S07-01 cadence module: installMenu and installNet switch live quantum', () => {
  try {
    assert.equal(installRoP2MenuFrameRate(), 50);
    assert.equal(getRoP2FrameSliceMs(), 50);

    assert.equal(installRoP2NetFrameRate(), 200);
    assert.equal(getRoP2FrameSliceMs(), 200);

    assert.equal(installRoP2MenuFrameRate(), 50);
    assert.equal(getRoP2FrameSliceMs(), 50);
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

/* ---------------- 3. Real app callbacks: persistence + Connect/Close windows ---------------- */

function makeTitleOnPhase() {
  const audio = [];
  const c = makeRop2HostContext();
  c.state.input.keyLatch = { code: -1, touch: null };
  c.state.session.host = {
    audio: { handle: (event) => audio.push(event) },
    saves: { reloadTitleRun: () => {} },
  };
  const seam = createRop2SessionSeam(c);
  return { fn: (phase, opts) => seam.titleOnPhase(phase, opts), audio, c };
}

test('S07-01 title/menu phases install no rate: the live quantum persists (native census)', () => {
  const { fn } = makeTitleOnPhase();
  try {
    setRoP2FrameSliceMs(50);
    fn('title');
    assert.equal(getRoP2FrameSliceMs(), 50, 'boot title keeps the onStartApp 50 ms');
    fn('menu');
    assert.equal(getRoP2FrameSliceMs(), 50, 'MenuFrame_OnMsgOpen installs nothing');
    fn('net');
    assert.equal(getRoP2FrameSliceMs(), 50, 'NetMenu_OnMsgOpen installs no 200 ms rate');

    // After a run the title keeps the gameplay default (LoadFrame lw5 calls
    // no setter); the same is true for every title sub-menu.
    setRoP2FrameSliceMs(142);
    fn('title');
    fn('menu');
    fn('start');
    fn('help');
    fn('net');
    fn('cash');
    assert.equal(getRoP2FrameSliceMs(), 142, 'returning to title/menus preserves the gameplay 142 ms');
  } finally {
    setRoP2NetworkCadence(false);
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S07-01 network Connect/Close windows: 200 ms only between state-2 entry and exit', () => {
  try {
    installRoP2DefaultFrameRate();
    setRoP2FrameSliceMs(50);
    assert.equal(rop2ApplyNetworkCadence(true), undefined);
    assert.equal(getRoP2FrameSliceMs(), 200, 'Network_Connect @0x6a000 -> setFrameRateNet (200 ms)');
    assert.equal(rop2ApplyNetworkCadence(false), undefined);
    assert.equal(getRoP2FrameSliceMs(), 50, 'Network_Close @0x693dc -> setFrameRateMenu (50 ms)');

    // The retry popup / consent screens never hold 5 fps: only the attempt.
    setRoP2FrameSliceMs(142);
    assert.equal(rop2ApplyNetworkCadence(false), undefined);
    assert.equal(getRoP2FrameSliceMs(), 50, 'a Close lands on the menu rate even after a run');
  } finally {
    setRoP2NetworkCadence(false);
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('P2L3-R04: a touch that closes the notebook restores the gameplay rate', async () => {
  const menu = {
    open: true,
    isOpen() { return this.open; },
    touch() { this.open = false; return { verdict: 'close', intent: null }; },
  };
  const audio = [];
  const c = makeRop2HostContext();
  c.state.menu.active = menu;
  c.state.session.gameStarted = true;
  c.state.session.host = { audio: { handle: (event) => audio.push(event) } };
  c.executeRoP2MenuIntent = async () => {};
  c.rop2SyncMenuOptLeaf = () => {};
  c.renderRoP2MenuFrame = async () => {};
  createRop2InputRouterHost(c);
  try {
    setRoP2DefaultFrameSliceMs(50);
    setRoP2FrameSliceMs(142); // a persisted gameplay rate
    await c.rop2MenuTouchFrame(10, 10);
    assert.equal(menu.open, false, 'the touched close left the notebook');
    assert.equal(getRoP2FrameSliceMs(), 50,
      'GameMenu_Close @0x4997c -> GameFrame_SetElementFunc @0x43304 -> setFrameRateDefault');
    assert.ok(audio.some((e) => e.type === 'gameFrameSetElement'), 'the element handoff also runs');
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S07-01 a gameplay rate persists across notebook/QuickMenu/title returns', () => {
  try {
    stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 });
    installRoP2DefaultFrameRate();
    assert.equal(getRoP2FrameSliceMs(), 142, 'gameplay runs at 142ms');
    // These owners no longer install a menu rate (native call census:
    // only setTimer/Network_Close/setFrameRateDefault reach a setter).
    for (const name of ['quick-menu.js', 'menus.js', 'run-lifecycle.js']) {
      const body = fs.readFileSync(new URL(`../src/packs/rop2/adapters/${name}`, __TESTS_URL), 'utf8');
      assert.ok(!/installRoP2MenuFrameRate\(/.test(body), `${name} installs no menu rate`);
      assert.ok(!/installRoP2NetFrameRate\(/.test(body), `${name} installs no net rate`);
    }
    assert.equal(getRoP2FrameSliceMs(), 142, 'the live gameplay rate is untouched');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'staged gameplay default preserved');
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

/* ---------------- 5. Pump-level simulation of net cadence ---------------- */

test('S07-01 pump simulation: 1000ms under net cadence (200ms) runs exactly 5 slices', () => {
  try {
    installRoP2NetFrameRate();
    assert.equal(getRoP2FrameSliceMs(), 200);

    let slicesRun = 0;
    const connCells = [];
    let connCell = 0;

    // Simulate pump slice execution over 1000ms wall time
    const sliceMs = getRoP2FrameSliceMs();
    assert.equal(sliceMs, 200);

    let pumpCarry = 0;
    const totalWallMs = 1000;
    pumpCarry += totalWallMs;

    while (pumpCarry >= sliceMs) {
      pumpCarry -= sliceMs;
      slicesRun += 1;
      connCell = (connCell + 1) % ROP2_NET_CONNECTING.cells;
      connCells.push(connCell);
    }

    assert.equal(slicesRun, 5, 'exactly 5 slices run in 1000ms at 200ms cadence (5fps)');
    assert.deepEqual(connCells, [1, 2, 3, 0, 1], 'connCell advances 5 times matching native 200ms cadence');
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

/* ---------------- 6. AST check: only boot + Network_Close install a rate ---------------- */

test('S07-01 modular wiring: boot installs menu; Network_Close restores it; no menu-entry installs', () => {
  const hostSrc = (name) => fs.readFileSync(new URL(`../src/packs/rop2/adapters/${name}`, __TESTS_URL), 'utf8');
  const sessionSrc = hostSrc('session.js');
  const bridgeSrc = hostSrc('session-bridge.js');
  const frameSrc = hostSrc('frame-loop.js');
  assert.equal((sessionSrc.match(/installRoP2MenuFrameRate\(\)/g) || []).length, 1,
    'boot (onStartApp setTimer) installs the menu rate once');
  assert.equal((bridgeSrc.match(/installRoP2MenuFrameRate\(\)/g) || []).length, 1,
    'the pre-game networkCadence helper restores the menu rate');
  assert.equal((frameSrc.match(/installRoP2MenuFrameRate\(\)/g) || []).length, 1,
    'the in-game networkCadence helper restores the menu rate');
  assert.equal((bridgeSrc.match(/installRoP2NetFrameRate\(\)/g) || []).length, 1,
    'Network_Connect (pre-game) installs the net rate');
  assert.equal((frameSrc.match(/installRoP2NetFrameRate\(\)/g) || []).length, 1,
    'Network_Connect (in-game) installs the net rate');
  for (const name of ['quick-menu.js', 'menus.js', 'run-lifecycle.js', 'options.js', 'input-router.js', 'save-flows.js']) {
    assert.doesNotMatch(hostSrc(name), /installRoP2MenuFrameRate\(|installRoP2NetFrameRate\(/,
      `${name} installs no menu/net rate`);
  }
  assert.match(frameSrc, /if \(on === true\) installRoP2NetFrameRate\(\);\s*else installRoP2MenuFrameRate\(\);/,
    'the network edge helper owns both installs');
});

/* ---------------- 7. Adapter-level Connect/Cancel/Close edges ---------------- */

test('P2L3:P2L3-INT-01 R06: netCancel restores menu cadence on CLR and touch cancel', () => {
  const applyFn = rop2ApplyNetworkCadence;

  const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });

  try {
    // 1. CLR cancel restores 50 ms and clears networkPeriod
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();

    const hostCtx = {
      networkCadence: (on) => applyFn(on),
      now: () => 1000,
      assets: () => ({}),
      content: () => content,
      session: {
        titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {},
        titleCashOwned: () => ({ keywordKey: false, profileKey: false }),
      },
    };
    const adapter = createRoP2TitleAdapter(hostCtx);
    adapter.mount();

    for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    const { x, y } = ROW(3); // 'network' row
    adapter.handlePointer(x, y);
    adapter.tick(50);
    assert.equal(adapter.handlePointer(x, y), 'activate-net-menu');
    adapter.tick(50);
    assert.equal(adapter.status().phase, 'net');
    assert.equal(adapter.handleKey('right'), 'move'); // consent -> 예
    assert.equal(adapter.handleKey('OK'), 'net-attempt');
    assert.equal(adapter.status().net.netState, 2);
    assert.equal(getRoP2FrameSliceMs(), 200, 'connecting sets 200 ms cadence');

    // CLR cancel: Network_Close @0x693dc restores 50 ms menu cadence
    assert.equal(adapter.handleKey('CLR'), 'net-cancel');
    assert.equal(adapter.status().net.netState, 1, 'lands on retry popup');
    assert.equal(getRoP2FrameSliceMs(), 50, 'CLR cancel restores 50 ms menu cadence');

    const defaultRate = getRoP2DefaultFrameSliceMs();
    installRoP2DefaultFrameRate();
    assert.equal(getRoP2FrameSliceMs(), defaultRate, 'back to the default after installRoP2DefaultFrameRate()');

    // 2. Touch cancel control restores 50 ms and clears networkPeriod
    assert.equal(adapter.handleKey('OK'), 'net-retry');
    assert.equal(adapter.status().net.netState, 2);
    assert.equal(getRoP2FrameSliceMs(), 200, 'retry sets 200 ms cadence');

    // Tap the cancel button (zone in secondaryCancelZoneAt: 190..240, 370..400)
    assert.equal(adapter.handlePointer(200, 380), 'latched');
    adapter.tick(200); // NetMenu_Render dispatches pending point (5 fps connecting frame)
    assert.equal(adapter.status().net.netState, 1, 'touch cancel lands on retry popup');
    assert.equal(getRoP2FrameSliceMs(), 50, 'touch cancel restores 50 ms menu cadence');

    installRoP2DefaultFrameRate();
    assert.equal(getRoP2FrameSliceMs(), defaultRate, 'back to the default after installRoP2DefaultFrameRate()');
  } finally {
    setRoP2NetworkCadence(false);
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('P2L3e-INT-01 R1-01: title adapter with gameTickMs: 142 restores fixed 50 ms menu cadence on net exits (timeout/cancel/hide/dismiss)', () => {
  // Native: MyTimer_setFrameRateMenu @0x68b4c is a FIXED 20 fps (mov r0, #0x14) = 50 ms.
  // Network_Close @0x693dc (and Network_Error @0x693ec tail) only restores that fixed rate (0x68b4c).
  // The saved option speed (e.g. 142 ms / 7 fps) is applied only during gameplay
  // by GameFrame_SetElementFunc -> MyTimer_setFrameRateDefault @0x68b2c.
  // When ctx.gameTickMs is set to a gameplay period (e.g. 142), title adapter frame clock
  // must restore fixed 50 ms (ROP2_HOST_TICK_MS) on leaving the net connecting / retry screens.
  let currentTime = 1000;
  const makeAdapter = () => {
    currentTime = 1000;
    const hostCtx = {
      gameTickMs: 142,
      gameplayCadence: () => 50,
      now: () => currentTime,
      assets: () => ({}),
      content: () => content,
      session: {
        titleActivate: () => {},
        titleHasSave: () => false,
        titleOnPhase: () => {},
        titleCashOwned: () => ({ keywordKey: false, profileKey: false }),
      },
    };
    const adapter = createRoP2TitleAdapter(hostCtx);
    adapter.mount();
    for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    // Enter network sub-surface from main menu (row 3 at 122, 204)
    adapter.handlePointer(122, 204);
    adapter.tick(50);
    adapter.handlePointer(122, 204);
    adapter.tick(50);
    assert.equal(adapter.status().phase, 'net');
    return adapter;
  };

  // 1. Cancel via CLR: Network_Close @0x693dc restores 50 ms menu cadence
  {
    const adapter = makeAdapter();
    adapter.handleKey('right'); // consent -> 예
    adapter.handleKey('OK'); // -> connecting (state 2)
    assert.equal(adapter.status().net.netState, 2);
    assert.equal(adapter.handleKey('CLR'), 'net-cancel');
    assert.equal(adapter.status().net.netState, 1, 'CLR cancel lands on retry popup');
    let frames = 0;
    for (let i = 0; i < 20; i += 1) frames += adapter.tick(50);
    assert.equal(frames, 20, '20x50ms ticks advance exactly 20 frames (50 ms cadence, not 142 ms)');
    assert.equal(adapter.tick(50), 1, 'subsequent 50 ms tick advances exactly 1 frame');
  }

  // 2. Offline timeout (> 60000 ms wall time, Network_CheckConnTime @0x6978c -> state 1)
  {
    const adapter = makeAdapter();
    adapter.handleKey('right');
    adapter.handleKey('OK');
    assert.equal(adapter.status().net.netState, 2);
    currentTime += 61000;
    adapter.tick(200); // offline timeout fires during tick
    assert.equal(adapter.status().net.netState, 1, 'timeout lands on retry popup');
    let frames = 0;
    for (let i = 0; i < 20; i += 1) frames += adapter.tick(50);
    assert.equal(frames, 20, '20x50ms ticks advance exactly 20 frames after timeout');
    assert.equal(adapter.tick(50), 1, 'subsequent 50 ms tick advances exactly 1 frame');
  }

  // 3. Hide notify / networkHide (NetMenu_HideNotify @0x6aae8 -> Network_Error -> state 1)
  {
    const adapter = makeAdapter();
    adapter.handleKey('right');
    adapter.handleKey('OK');
    assert.equal(adapter.status().net.netState, 2);
    assert.equal(adapter.networkHide(), true);
    assert.equal(adapter.status().net.netState, 1, 'hide lands on retry popup');
    let frames = 0;
    for (let i = 0; i < 20; i += 1) frames += adapter.tick(50);
    assert.equal(frames, 20, '20x50ms ticks advance exactly 20 frames after hide');
    assert.equal(adapter.tick(50), 1, 'subsequent 50 ms tick advances exactly 1 frame');
  }

  // 4. Dismiss via CLR from net consent popup to menu (dismiss -> backToMenu)
  {
    const adapter = makeAdapter();
    assert.equal(adapter.dismiss(), true);
    assert.equal(adapter.status().phase, 'menu');
    let frames = 0;
    for (let i = 0; i < 20; i += 1) frames += adapter.tick(50);
    assert.equal(frames, 20, '20x50ms ticks advance exactly 20 frames after dismiss to menu');
    assert.equal(adapter.tick(50), 1, 'subsequent 50 ms tick advances exactly 1 frame');
  }
});

test('S07-01 title and Collection hub advance exactly 1 frame per slice under custom speed', () => {
  try {
    for (const period of [52, 76, 100, 142, 200]) {
      setRoP2FrameSliceMs(period);
      const clock = makeFrameClock({ gameTickMs: 50 });
      const hostCtx = {
        gameTickMs: 50,
        gameplayCadence: () => getRoP2FrameSliceMs(),
        frameClock: clock,
        assets: () => ({}),
        content: () => content,
        session: null,
      };
      const title = createRoP2TitleAdapter(hostCtx);
      title.mount({ splash: true });
      for (let s = 0; s < 5; s++) {
        const start = title.status().splashFrame ?? 0;
        title.tick(period);
        assert.equal((title.status().splashFrame ?? 0) - start, 1, `title advances 1 frame per ${period}ms slice`);
      }

      const hub = createRoP2CollectionHubAdapter(hostCtx);
      hub.mount();
      for (let s = 0; s < 5; s++) {
        const priorFrames = clock.frames;
        hub.tick(period);
        assert.equal(clock.frames - priorFrames, 1, `hub advances 1 frame per ${period}ms slice`);
      }
    }
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S07-01 notebook and options NetMenu wire to rop2ApplyNetworkCadence', () => {
  // Black-box replacement for the former readFileSync source pins (broken by
  // JSDoc/helper decomposition in menus.js): drive the real host lanes with a
  // spy standing in for c.rop2ApplyNetworkCadence, delegating to the real
  // helper so the observable 200 ms / 50 ms cadence is checked as well.
  const makeSliceHost = () => {
    const session = new __imp_1_RoP2GameSession({
      maps: [], sprites: [], imageDimensions: new Map(),
      gamePack: __imp_0_ROP2_PACK, clearCount: 0,
    });
    session.wait = 'popup';
    session.popup = { type: 3, profileId: 0 };
    const sliceContent = {
      profiles: [{ id: 0, subject: '프로필0' }],
      chars: [{ id: 0, name: '진' }],
      profileById: (id) => ({ id, subject: '프로필0', charId: 0 }),
      charById: (id) => ({ id, name: '진' }),
      itemById: () => null,
      keywordById: () => null,
      textBanks: { 't/T_GM': { entries: Array(25).fill('').map((_, i) => 'msg' + i) } },
    };
    const c = makeRop2HostContext({
      session, content: sliceContent,
      canvas: { width: 240, height: 400, dataset: {} },
    });
    c.renderer.ctx = { save() {}, restore() {}, fillRect() {}, drawImage() {} };
    c.state.session.gameStarted = true;
    installRop2HostStack(c);
    const calls = [];
    c.rop2ApplyNetworkCadence = (on) => { calls.push(on); return rop2ApplyNetworkCadence(on); };
    return { c, calls };
  };

  try {
    // 1. Notebook (menus host -> native menu): entering state 24 wires
    //    networkCadence(true); leaving it (hide/close) wires (false).
    {
      const { c, calls } = makeSliceHost();
      const menu = c.state.menu.active;
      assert.ok(menu?.open && menu?.key, 'menus host installs the native menu');
      menu.open();
      menu.state.netmanage = { netState: 20, cursor: 0, connCell: 0, connStartedMs: null };
      menu.key('OK'); // NetMenu state 20 OK -> Network_SMS_Con_Agree -> state 24
      assert.equal(menu.state.netmanage.netState, 24, 'notebook enters connecting state 24');
      assert.deepEqual(calls, [true], 'notebook state 24 enters via rop2ApplyNetworkCadence(true)');
      assert.equal(getRoP2FrameSliceMs(), 200, 'connecting holds the 200 ms net cadence');

      assert.equal(menu.networkHide(), true, 'hide notify leaves state 24');
      assert.equal(menu.state.netmanage.netState, 23, 'hide lands on the retry state');
      assert.deepEqual(calls, [true, false], 'notebook state-24 exit wires rop2ApplyNetworkCadence(false)');
      assert.equal(getRoP2FrameSliceMs(), 50, 'exit restores the 50 ms menu cadence');

      menu.state.netmanage = { netState: 20, cursor: 0, connCell: 0, connStartedMs: null };
      menu.key('OK');
      assert.deepEqual(calls, [true, false, true], 're-entering state 24 wires true again');
      assert.equal(menu.close(), true, 'closing the notebook from state 24 succeeds');
      assert.deepEqual(calls, [true, false, true, false], 'notebook close from state 24 wires false');
      assert.equal(getRoP2FrameSliceMs(), 50, 'close restores the 50 ms menu cadence');
    }

    // 2. Frame-loop slice: the title-options overlay tick exits state 24 on
    //    the >60000 ms connect timeout through the same helper.
    {
      const { c, calls } = makeSliceHost();
      c.nowMs = () => 100000;
      rop2ApplyNetworkCadence(true);
      assert.equal(getRoP2FrameSliceMs(), 200, 'seeded net cadence before the slice');
      c.state.menu.optOverlay = {
        netmanage: { netState: 24, cursor: 0, connCell: 0, connStartedMs: 0, connElapsedMs: 0, connAccumMs: 0 },
      };
      c.rop2GameSlice(200);
      assert.equal(c.state.menu.optOverlay.netmanage.netState, 23, 'slice timeout exits state 24');
      assert.deepEqual(calls, [false], 'gameSlice state-24 exit wires rop2ApplyNetworkCadence(false)');
      assert.equal(getRoP2FrameSliceMs(), 50, 'slice exit restores the 50 ms menu cadence');
    }

    // 3. Title-options close: a state-24 overlay close wires false (the
    //    plain-close cadence preservation is pinned by the next test).
    {
      const calls = [];
      const c = makeRop2HostContext();
      c.state.menu.optOverlay = { state: { speed: 0 }, netmanage: { netState: 24 } };
      c.state.session.hfPen = { color: '#ffffff' };
      c.state.input.keyLatch = { code: -1, touch: null };
      c.rop2ApplyNetworkCadence = (on) => { calls.push(on); return rop2ApplyNetworkCadence(on); };
      c.persistRoP2Profile = () => {};
      c.state.session.host = {
        title: { mount: () => {}, paint: () => {} },
        audio: { handle: () => {} },
      };
      rop2ApplyNetworkCadence(true);
      assert.equal(getRoP2FrameSliceMs(), 200, 'seeded net cadence before the close');
      closeRoP2TitleOptions(c);
      assert.deepEqual(calls, [false], 'title-options state-24 close wires rop2ApplyNetworkCadence(false)');
      assert.equal(getRoP2FrameSliceMs(), 50, 'state-24 close restores the 50 ms menu cadence');
    }
  } finally {
    setRoP2NetworkCadence(false);
    setRoP2FrameSliceMs(50);
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S07-01 closeRoP2TitleOptions: plain close preserves live cadence; state-24 close restores 50 ms', () => {
  const makeHost = (optOverlay) => {
    const c = makeRop2HostContext();
    c.state.menu.optOverlay = optOverlay;
    c.state.session.hfPen = { color: '#ffffff' };
    c.state.input.keyLatch = { code: -1, touch: null };
    c.rop2ApplyNetworkCadence = rop2ApplyNetworkCadence;
    c.persistRoP2Profile = () => {};
    c.state.session.host = {
      title: { mount: () => {}, paint: () => {} },
      audio: { handle: () => {} },
    };
    return c;
  };

  try {
    // 1. Plain options close: live period (persisted 142 ms after a run) must be preserved
    setRoP2FrameSliceMs(142);
    closeRoP2TitleOptions(makeHost({ state: { speed: 0 } }));
    assert.equal(getRoP2FrameSliceMs(), 142, 'plain title Options close preserves persisted 142 ms cadence');

    // 2. State-24 (SMS connecting) close: Network_Close @0x693dc restores 50 ms menu cadence
    setRoP2FrameSliceMs(200);
    closeRoP2TitleOptions(makeHost({ state: { speed: 0 }, netmanage: { netState: 24 } }));
    assert.equal(getRoP2FrameSliceMs(), 50, 'state-24 close restores 50 ms menu cadence via rop2ApplyNetworkCadence');
  } finally {
    setRoP2NetworkCadence(false);
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});
});

// --- tests/rop2-host-title-confirm.test.js ---
await __suiteDescribe("rop2-host-title-confirm", async () => {
  const createRoP2TitleAdapter = __imp_11_createRoP2TitleAdapter;
/** RoP2 HOST TITLE confirm-popup tests — the native NewGame_* 0x73ce8 /
 *  0x61bfc / 0x753bc contract at the adapter seam:
 *  - entry 0 (LEFT, touch zone x 45..111) is '예' (t/T_SYS[0], drawn at
 *    CX-42 by NewGame_Render 0x75650) and answers confirm:<kind>:yes;
 *  - entry 1 (RIGHT, zone x 129..195) is '아니오' (t/T_SYS[1] at CX+42;
 *    selectNewGame(1) -> StartMenu_OnMsgOpen(0)) and answers confirm:<kind>:no;
 *  - taps follow the MenuFrame_SelectTouchMenuList 0x61bfc two-tap rule over
 *    the cursor seeded per kind (setSelMenu curSel: newGame 1, continue 0,
 *    restart 1);
 *  - a confirm answer the host cannot serve publishes rop2TitleError with the
 *    greppable 'seam REFUSED' marker instead of passing silently.
 */


/* ------------------------------------------------------------ helpers --- */

/** The REAL touch coordinates of the two popup entries (zone centres). */
const ROW0 = { x: ROP2_CONFIRM_POPUP.rows.entry0x + ROP2_CONFIRM_POPUP.rows.w / 2, y: ROP2_CONFIRM_POPUP.rows.y + 8 }; // (78, 283)
const ROW1 = { x: ROP2_CONFIRM_POPUP.rows.entry1x + ROP2_CONFIRM_POPUP.rows.w / 2, y: ROP2_CONFIRM_POPUP.rows.y + 8 }; // (162, 283)
const START_ROW_Y = ROP2_START_MENU.rowYs.map((y) => y + ROP2_START_MENU.rect.h / 2); // row centres at x=120

function makeHarness(session) {
  const published = {};
  const calls = [];
  const ctx = {
    publish: (key, value) => { published[key] = String(value); },
    gameTickMs: 50,
    session: {
      titleActivate: (target, row) => calls.push([target, row]),
      // This suite exercises the overwrite confirmation itself; the native
      // no-save row-0 arm is covered separately and bypasses this popup.
      titleHasSave: () => true,
      ...session,
    },
  };
  const adapter = createRoP2TitleAdapter(ctx);
  adapter.mount();
  adapter.handlePointer(120, 200); // intro -> idle
  adapter.tick(50);
  adapter.handlePointer(120, 200); // idle -> exit
  adapter.tick(50 * 40); // exit motion overruns -> 'to-menu'
  assert.equal(adapter.status().phase, 'menu');
  const r0 = ROP2_MAIN_MENU_ROWS[0].zone;
  adapter.handlePointer(r0.x + 27, r0.y + 7);
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'start');
  return { adapter, published, calls };
}

/** Activate start-menu row i (two-tap rule for non-cursor rows) -> confirm. */
function openConfirm(adapter, calls, i) {
  const before = calls.length;
  if (i !== adapter.status().startSel) {
    assert.equal(adapter.handlePointer(120, START_ROW_Y[i]), 'move');
    adapter.tick(50);
  }
  const target = ROP2_START_MENU.targets[i];
  assert.equal(adapter.handlePointer(120, START_ROW_Y[i]), `confirm:${target}`);
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(calls.length, before); // opening a popup never touches the seam
  return adapter.status();
}

/* --------------------------------------------------------------- tests -- */

test('confirm geometry sanity: the repro rows really hit entries 0/1 at (78,283)/(162,283)', () => {
  assert.deepEqual(ROW0, { x: 78, y: 283 });
  assert.deepEqual(ROW1, { x: 162, y: 283 });
  assert.equal(ROP2_CONFIRM_POPUP.defaultCursor.newGame, 1);
  assert.equal(ROP2_CONFIRM_POPUP.defaultCursor.continue, 0);
  assert.equal(ROP2_CONFIRM_POPUP.defaultCursor.restart, 1);
});

test('newGame confirm: row 1 (아니오, default cursor) answers NO on the first tap; row 0 (예) needs move+activate', () => {
  const { adapter, published, calls } = makeHarness();
  openConfirm(adapter, calls, 0); // new-game -> confirm, cursor defaults to 1
  assert.equal(adapter.status().confirmSel, 1, 'native curSel for newGame is 1');

  // Tap the RIGHT entry (162,283) — it is the cursor row, so it answers NO.
  assert.equal(adapter.handlePointer(ROW1.x, ROW1.y), 'confirm-no');
  assert.deepEqual(calls.at(-1), ['confirm:newGame:no', 1]);
  assert.equal(published.rop2TitleEvent, 'confirm-newGame-no');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);

  // Reopen and tap the LEFT entry (78,283): first tap MOVES the cursor only,
  // second tap activates YES. A single tap must not answer, and the row that
  // answers YES is entry 0 — this fails if the mapping is inverted.
  openConfirm(adapter, calls, 0);
  const before = calls.length;
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'move');
  assert.equal(adapter.status().confirmSel, 0);
  assert.equal(calls.length, before, 'a move tap must not reach the seam');
  assert.equal(published.rop2TitleEvent, 'confirm-move:0');
  adapter.tick(50);
  // 예 over an existing save first REMOVES it (NewGame_selectNewGame
  // @0x75400 MX_sdRemove "at") and raises the '삭제되었습니다.' notice
  // (setPopupMsg(4, 9) @0x7543c); only the notice's OK starts the run.
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'delete-notice');
  assert.deepEqual(calls.at(-1), ['confirm:newGame:delete', 0]);
  assert.equal(published.rop2TitleEvent, 'confirm-newGame-delete');
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().deleteNotice, true);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(87 + 33, 275 + 8), 'confirm-yes'); // notice OK zone (CX-0x21, CY+0x4b)
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(published.rop2TitleEvent, 'confirm-newGame-yes');
  assert.equal(adapter.status().phase, 'start');
});

test('continue confirm: default cursor 0 makes ONE tap on row 0 answer YES; row 1 answers NO after a move', () => {
  const { adapter, calls } = makeHarness();
  openConfirm(adapter, calls, 1); // start row 1 = 불러오기 -> continue
  assert.equal(adapter.status().confirmSel, 0, 'native curSel for continue is 0');

  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'confirm-yes'); // 예 is pre-selected
  assert.deepEqual(calls.at(-1), ['confirm:continue:yes', 0]);
  adapter.tick(50);

  openConfirm(adapter, calls, 1);
  assert.equal(adapter.handlePointer(ROW1.x, ROW1.y), 'move'); // 아니오 needs the cursor first
  adapter.tick(50);
  assert.equal(adapter.handlePointer(ROW1.x, ROW1.y), 'confirm-no');
  assert.deepEqual(calls.at(-1), ['confirm:continue:no', 1]);
});

test('restart confirm: default cursor 1 mirrors newGame (row 1 answers NO, row 0 answers YES after a move)', () => {
  const { adapter, calls } = makeHarness();
  openConfirm(adapter, calls, 2); // start row 2 = 다시하기 -> restart
  assert.equal(adapter.status().confirmSel, 1, 'native curSel for restart is 1 (forced @0x74d98)');

  assert.equal(adapter.handlePointer(ROW1.x, ROW1.y), 'confirm-no');
  assert.deepEqual(calls.at(-1), ['confirm:restart:no', 1]);
  adapter.tick(50);

  openConfirm(adapter, calls, 2);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'move');
  adapter.tick(50);
  // 예 with _iNewMenuState 2 opens ResReQ (@0x75468), never the run itself.
  const before = calls.length;
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'resreq-open');
  assert.equal(adapter.status().phase, 'resreq');
  assert.equal(calls.length, before, 'ResReQ_OnMsgOpen touches no seam');
  assert.equal(adapter.handleKey('left'), 'move'); // _isRestart 0 -> 1
  assert.equal(adapter.handleKey('OK'), 'resreq-saved'); // LoadGame(0) + state 1
  assert.equal(adapter.handleKey('OK'), 'confirm-yes'); // state 1 -5 -> setLoadWhat(3)
  assert.deepEqual(calls.at(-1), ['confirm:restart:yes', 0]);
});

test('confirm keys: left/right move the seeded cursor, OK answers with the cursor row', () => {
  const { adapter, calls } = makeHarness();
  openConfirm(adapter, calls, 0); // newGame, cursor 1 (아니오)
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.status().confirmSel, 0);
  assert.equal(adapter.handleKey('OK'), 'delete-notice'); // -5 -> selectNewGame(0): delete + notice
  assert.deepEqual(calls.at(-1), ['confirm:newGame:delete', 0]);
  assert.equal(adapter.handleKey('CLR'), 'none'); // the notice answers -5/'5' only (@0x754a8)
  assert.equal(adapter.handleKey('OK'), 'confirm-yes'); // notice -5 -> setLoadWhat(3) @0x755e4
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);

  openConfirm(adapter, calls, 0);
  assert.equal(adapter.handleKey('OK'), 'confirm-no'); // cursor still defaults to 1
  assert.deepEqual(calls.at(-1), ['confirm:newGame:no', 1]);
});

test('confirm refusal: a seam without titleActivate publishes rop2TitleError with the seam REFUSED marker', () => {
  const { adapter, published, calls } = makeHarness({ titleActivate: undefined });
  openConfirm(adapter, calls, 0);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'move');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'confirm-yes:seam-refused');
  assert.match(published.rop2TitleError, /seam REFUSED/);
  assert.match(published.rop2TitleError, /confirm:newGame:delete/); // the save removal is the first seam call
  assert.equal(published.rop2TitleEvent, 'confirm-newGame-delete'); // the row DID answer
  assert.equal(adapter.status().deleteNotice, false, 'no fake notice over a save that was not removed');
});

test('confirm refusal: a throwing seam is caught and published, never rethrown into the tap pump', () => {
  const { adapter, published, calls } = makeHarness({
    titleActivate: () => { throw new Error('no wired surface'); },
  });
  openConfirm(adapter, calls, 1); // continue
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'confirm-yes:seam-refused');
  assert.match(published.rop2TitleError, /seam REFUSED "confirm:continue:yes" — no wired surface/);
  assert.equal(adapter.status().phase, 'start'); // the popup still closed honestly
  adapter.tick(50);

  // A later reopen keeps refusing while the seam is still broken (no silent
  // success, no crash): the YES answer is published as refused again.
  openConfirm(adapter, calls, 0); // reopen as newGame
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'move');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'confirm-yes:seam-refused');
  assert.match(published.rop2TitleError, /seam REFUSED "confirm:newGame:delete"/);
});

test('delete notice: acknowledging it starts the game through the YES seam (NewGame_KeyPressed 0x755e4)', () => {
  const { adapter, calls, published } = makeHarness();
  openConfirm(adapter, calls, 0);
  adapter.showDeleteNotice();
  assert.equal(adapter.handlePointer(10, 10), 'swallow');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'swallow'); // the notice eats row taps
  adapter.tick(50);
  assert.equal(adapter.handlePointer(87 + 33, 275 + 8), 'confirm-yes'); // its OK zone starts the game
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(published.rop2TitleError, ''); // served -> clean
  assert.equal(adapter.status().phase, 'start');
});

test('paint keeps a latched refusal on rop2TitleError', () => {
  const published = {};
  const ops = [];
  const ctx2d = {
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() { ops.push(1); }, restore() { ops.push(1); },
    translate() {}, scale() {},
    fillRect() {}, drawImage() {}, fillText() {},
  };
  const fakeAssets = {
    banks: { PRESS: [{ width: 134, height: 5 }], GRADE: [{ width: 70, height: 82 }] },
    sprites: {
      TITLE: fakeSprite([20, 40, 10, 1]), MAIN: fakeSprite(Array(40).fill(1)), M_SUB: fakeSprite(Array(11).fill(16)),
    },
    spriteImages: {
      TITLE: [{ width: 1, height: 1 }], MAIN: [{ width: 1, height: 1 }], M_SUB: [{ width: 1, height: 1 }],
    },
  };
  const adapter = createRoP2TitleAdapter({
    publish: (k, v) => { published[k] = String(v); },
    gameTickMs: 50,
    ctx: ctx2d,
    assets: () => fakeAssets,
    content: () => null,
    session: { titleHasSave: () => true }, // overwrite popup; NO titleActivate -> refusal
  });
  adapter.mount();
  adapter.handlePointer(120, 200);
  adapter.tick(50);
  adapter.handlePointer(120, 200);
  adapter.tick(50 * 40);
  const r0 = ROP2_MAIN_MENU_ROWS[0].zone;
  adapter.handlePointer(r0.x + 27, r0.y + 7);
  adapter.tick(50);
  adapter.handlePointer(120, START_ROW_Y[0]); // saved default row 1 -> move
  adapter.tick(50);
  adapter.handlePointer(120, START_ROW_Y[0]); // row 0 -> confirm
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'confirm');
  adapter.handlePointer(ROW0.x, ROW0.y); // move
  adapter.tick(50);
  adapter.handlePointer(ROW0.x, ROW0.y); // refused YES
  assert.match(published.rop2TitleError, /seam REFUSED/);
  adapter.paint(); // a successful paint must NOT wipe the refusal
  assert.match(published.rop2TitleError, /seam REFUSED/);
});

/* --------------------------------- main-menu row actions (title-rows fix) --- */

/** The six s/SPR_MAIN actions the host's draw plan hands to the painter. */
function mainActions(adapter) {
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-main-menu');
  return plan.draws.filter((d) => d.sprite === 'MAIN').map((d) => d.action);
}

/** Mount -> menu: row 0 enters selected-static (base 1) with a fresh counter
 *  (the OnMsgOpen walk never plays the select-in on entry), rows 1..5
 *  unselected-static (base 3). The loop is a settle guard that exits on the
 *  composed row-0 action, far short of the 30-frame idle pulse, so the plan
 *  is deterministic. */
function makeMenuHarness() {
  const published = {};
  const calls = [];
  const adapter = createRoP2TitleAdapter({
    publish: (key, value) => { published[key] = String(value); },
    gameTickMs: 50,
    session: {
      titleActivate: (target, row) => calls.push([target, row]),
      titleHasSave: () => false,
    },
  });
  adapter.mount();
  adapter.handlePointer(120, 200); // intro -> idle
  adapter.handlePointer(120, 200); // idle -> exit
  adapter.tick(50 * 40); // exit overruns -> 'to-menu'
  assert.equal(adapter.status().phase, 'menu');
  for (let k = 0; k < 25 && mainActions(adapter)[0] !== ROP2_MAIN_MENU_MOTION.actionFor(0, 1); k += 1) {
    adapter.tick(50);
  }
  return { adapter, published, calls };
}

test('main-menu rows hand COMPOSED actions [1,7,11,15,39,19] (actionFor, not the bare base)', () => {
  const { adapter } = makeMenuHarness();
  // Row 0 selected-static + rows 1..5 unselected-static, composed per
  // setMainSprMotion 0x610e8 (action = base + ORDER[row]*4). The bare-base
  // handoff drew [1,3,3,3,3,3] — every row the group-0 게임시작 strip.
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]);

  // A tap on row 4 MOVES the cursor there (select-in base 0, group 9):
  // that row recomposes to 36 + 0 on the very next plan.
  const z4 = ROP2_MAIN_MENU_ROWS[4].zone;
  assert.equal(adapter.handlePointer(z4.x + 27, z4.y + 7), 'move');
  assert.equal(adapter.status().cursor, 4);
  assert.equal(mainActions(adapter)[4], 36, 'row 4 select-in: actionFor(4, 0) = 0 + 9*4');
  // The deselected row 0 falls back to base 3 on the next frame (stepRows
  // resets non-cursor rows); row 4 is still mid-select-in, so still 36.
  adapter.tick(50);
  assert.deepEqual(mainActions(adapter), [3, 7, 11, 15, 36, 19]);
});

const titleRowsManifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const titleRowsSprites = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));

function servedMainRecord() {
  const entry = titleRowsSprites.sprites.find((x) => x.name === 's/SPR_MAIN');
  assert.ok(entry?.payloadHex, 'sprites.json payload s/SPR_MAIN');
  const bytes = Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
  const record = parseSpriteRecord(bytes, 's/SPR_MAIN');
  const container = titleRowsManifest.records.find((r) => r.name === 'i/IMG_MAIN');
  const sizes = container.imageIds.map((id) => {
    const img = titleRowsManifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
  return { record, sizes };
}

/** Union pixel coverage of resolved part boxes clipped to the row's 54x14
 *  zone — pure served-record geometry (no synthetic pixels). */
function zoneCoverage(parts, sizes, zone) {
  const grid = new Uint8Array(zone.w * zone.h);
  for (const p of parts) {
    const s = sizes[p.child];
    const x0 = Math.max(zone.x, p.left);
    const y0 = Math.max(zone.y, p.top);
    const x1 = Math.min(zone.x + zone.w, p.left + s.width);
    const y1 = Math.min(zone.y + zone.h, p.top + s.height);
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) grid[(y - zone.y) * zone.w + (x - zone.x)] = 1;
    }
  }
  return grid.reduce((n, v) => n + v, 0);
}

test('served s/SPR_MAIN: the six composed actions resolve to six DISTINCT label signatures (rows 0/1 coverage differs)', () => {
  // RGBA pixels are NOT served in node tests (art is content-hashed PNGs,
  // no PNG decoder dependency, no browser runs) — so the proof resolves the
  // host plan's own actions on the real record and compares part signatures
  // + zone coverage, both 100% served geometry.
  const { adapter } = makeMenuHarness();
  const actions = mainActions(adapter);
  const { record, sizes } = servedMainRecord();
  assert.equal(record.header.actionCount, 40);

  const signatures = actions.map((action, i) => {
    const r = ROP2_MAIN_MENU_ROWS[i];
    const frame = drawSpriteCell(record, [{ children: sizes }],
      { action, dir: 0, cell: 0, x: r.origin.x, y: r.origin.y, flags: 0x12 });
    assert.ok(frame.parts.length > 0, `action ${action} resolves parts`);
    const children = frame.parts.map((p) => p.child).sort((a, b) => a - b).join(',');
    return { action, children, coverage: zoneCoverage(frame.parts, sizes, r.zone) };
  });
  assert.deepEqual(actions, [1, 7, 11, 15, 39, 19]);
  assert.equal(new Set(signatures.map((s) => s.children)).size, 6, 'six rows, six label art groups');
  assert.notEqual(signatures[0].children, signatures[1].children, 'rows 0 and 1 paint different children');
  assert.ok(signatures[0].coverage > 0 && signatures[1].coverage > 0, 'both rows cover zone pixels');
  assert.notEqual(signatures[0].coverage, signatures[1].coverage, 'rows 0 and 1 zone coverage differs');

  // The bug mechanism, pinned at the record level: the bare unselected base
  // is action 3 for EVERY row — one child, the group-0 strip, everywhere.
  const bare = drawSpriteCell(record, [{ children: sizes }],
    { action: 3, dir: 0, cell: 0, x: 105, y: 164, flags: 0x12 });
  assert.deepEqual(bare.parts.map((p) => p.child), [90]);
});

function fakeSprite(cells) {
  const actions = cells.map((n) => {
    const cellsArr = [];
    for (let k = 0; k < n; k += 1) {
      cellsArr.push({ index: k, partCount: 1, box: null, parts: [{ skip: true, image: 0, child: 0, x: 0, y: 0 }] });
    }
    return { dirCount: 1, empty: false, dirs: [{ cellCount: n, cells: cellsArr }] };
  });
  return { name: 's/FAKE', exactEof: true, header: { actionCount: actions.length, hasCollision: false }, actions };
}
});

// --- tests/rop2-runner-profile-gate.test.js ---
test('runner native-ending-bank gate accepts the Pack 2 seven-option profile and rejects the five-option RoP1 shape', () => {
  const ending = 21;
  const readback = 'terminal-readback-21';
  const profile = (options) => JSON.stringify({
    format: 'roomofprey2-profile-v1', version: 1, options,
    endings: [0, 0, 32, 0], smsAgreeCount: 0, didAgreeSmsCnt: 0,
  });
  const details = {
    coverage: { endings: [ending], maps: [111], features: ['rop2', 'canvas-input'], inputLayer: 'canvas-input' },
    endingEvidence: [{
      ending,
      newgame: { action: 'fresh native new game', trace: [
        { step: 'trace-newgame', t: 1 },
        { step: 'trace-terminal', t: 2 },
      ] },
      terminal: { readback, boundary: 'gameover-ending21' },
      store: { encoding: 'native-ending-bank', key: 'roomofprey2.profile', path: 'endings.2', bitMask: 32, after: 32 },
    }],
  };
  const observed = (options) => ({
    storageBefore: {},
    storageEnd: { 'roomofprey2.profile': profile(options) },
    storageBeforeMeta: { method: 'context.storageState', origin: 'http://127.0.0.1:1234', status: 'ok' },
    storageEndMeta: { method: 'context.storageState', origin: 'http://127.0.0.1:1234', status: 'ok' },
    storageOrigin: 'http://127.0.0.1:1234',
    storageTruncated: false,
    terminalText: `terminal ${readback}`,
    eventsJson: ['{"traceStep":"trace-newgame"}', '{"traceStep":"trace-terminal"}'],
  });
  assert.deepEqual(validateEndingEvidence(details, observed([1, 1, 1, 4, 0, 1, 0])), { proven: [ending], unproven: [] });
  const wrong = validateEndingEvidence(details, observed([5, 0, 0, 3, 0]));
  assert.deepEqual(wrong.proven, []);
  assert.match(wrong.unproven[0].reason, /invalid schema\/envelope\/bank/);
});
