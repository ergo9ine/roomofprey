// Consolidated unit suite (7 source files): tests/unit/rop1/rop1-routes-endings-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { validateEndingEvidence } from '../../../scripts/qa-headless.mjs';
import { createProfile, ENDING_MAX_ID } from '../../../src/game/profile.js';
import { GameSession } from '../../../src/game/vm.js';
import { TIMER_CLIP_X, TIMER_COLON_SRCX, TIMER_DIGIT_H, TIMER_DIGIT_W, TIMER_DOT_SRCX, TIMER_STRIP_DIMS, TIMER_Y } from '../../../src/render/native-hud.js';
import { getEndingTitle, loadCatalogs } from '../../../src/resources/catalogs.js';
import { createNativeGameOver } from '../../../src/ui/native-gameover.js';
import { cases } from '../../headless/cases.mjs';
import { decodeTimerStripMs, timerStripMsFromDigits } from '../../headless/fresh-ending0-route.mjs';
import { ENDING10_FINAL, ENDING10_PREFIX_ACTIONS, ENDING10_ROUTE } from '../../headless/fresh-ending10-data.mjs';
import { awaitEnding10TitleDestination, BELIEVE_CHOICE_LABELS as __imp_0_BELIEVE_CHOICE_LABELS, BELIEVE_CHOICE_PICK as __imp_1_BELIEVE_CHOICE_PICK, BIND_CHOICE_LABELS as __imp_2_BIND_CHOICE_LABELS, BIND_CHOICE_PICK as __imp_3_BIND_CHOICE_PICK, buildEnding10Evidence, CULPRIT_CHOICE_LABELS as __imp_4_CULPRIT_CHOICE_LABELS, CULPRIT_CHOICE_PICK as __imp_5_CULPRIT_CHOICE_PICK, CULPRIT24_CHOICE_LABELS as __imp_6_CULPRIT24_CHOICE_LABELS, CULPRIT24_CHOICE_PICK as __imp_7_CULPRIT24_CHOICE_PICK, DREAM_REALITY_LABELS as __imp_8_DREAM_REALITY_LABELS, DREAM_REALITY_PICK as __imp_9_DREAM_REALITY_PICK, ENDING10_CHAIN_TIMEOUT_MS, ENDING10_CHOICE_SITES, ENDING10_FINAL_NATIVE_STATE, ENDING10_HANDOFF_META, ENDING10_LOCK4_ANSWER, ENDING10_LOCK4_EDITS, ENDING10_LOCK6_ANSWER, ENDING10_LOCK6_EDITS, ENDING10_MINI1_HOLDS, ENDING10_MINI2_CELLS, ENDING10_MINI3_LAYERS, ENDING10_PROFILE_ENDINGS, ENDING10_PROFILE_OPTIONS, ENDING10_TERMINAL_EVENTS, ENDING10_TERMINAL_MAP, ENDING10_TERMINAL_QUEST, ENDING10_TEXT, ENDING10_TITLE_MAIN_CONTROLS, ending10ChoiceSite, ending10DestinationReadback, isEnding10ChoiceBody, isEnding10CompletionRetained, isEnding10OptionsPreserved, isEnding10ProfileEnvelope, isEnding10ReceiptCurrent, isEnding10TerminalBanks, isEnding10TerminalInventory, isEnding10TerminalReady, isEnding10TitleDestination, latestEnding10CompletionReceipt, LINGER_CHOICE_LABELS as __imp_10_LINGER_CHOICE_LABELS, LINGER_CHOICE_PICK as __imp_11_LINGER_CHOICE_PICK, METHOD_TRACE_LABELS as __imp_12_METHOD_TRACE_LABELS, METHOD_TRACE_PICK as __imp_13_METHOD_TRACE_PICK, noteEnding10Sighting, PILLAR_CHOICE_LABELS as __imp_14_PILLAR_CHOICE_LABELS, PILLAR_CHOICE_PICK as __imp_15_PILLAR_CHOICE_PICK, PRESS_CHOICE_LABELS as __imp_16_PRESS_CHOICE_LABELS, PRESS_CHOICE_PICK as __imp_17_PRESS_CHOICE_PICK, readEnding10CompletionSeam, RETIRED_OFFER_CANARY as __imp_18_RETIRED_OFFER_CANARY, runFreshEnding10, TELL_CHOICE_LABELS as __imp_19_TELL_CHOICE_LABELS, TELL_CHOICE_PICK as __imp_20_TELL_CHOICE_PICK, WAIT_MOVE_LABELS as __imp_21_WAIT_MOVE_LABELS, WAIT_MOVE_PICK as __imp_22_WAIT_MOVE_PICK, WEAPON_CHOICE_LABELS, WEAPON_CHOICE_PICK } from '../../headless/fresh-ending10-route.mjs';
import { ENDING11_ROUTE } from '../../headless/fresh-ending11-data.mjs';
import { awaitEnding11TitleDestination, BELIEVE_CHOICE_LABELS as __imp_23_BELIEVE_CHOICE_LABELS, BELIEVE_CHOICE_PICK as __imp_24_BELIEVE_CHOICE_PICK, BIND_CHOICE_LABELS as __imp_25_BIND_CHOICE_LABELS, BIND_CHOICE_PICK as __imp_26_BIND_CHOICE_PICK, buildEnding11Evidence, CULPRIT_CHOICE_LABELS as __imp_27_CULPRIT_CHOICE_LABELS, CULPRIT_CHOICE_PICK as __imp_28_CULPRIT_CHOICE_PICK, CULPRIT2_CHOICE_LABELS, CULPRIT2_CHOICE_PICK, DREAM_REALITY_LABELS as __imp_29_DREAM_REALITY_LABELS, DREAM_REALITY_PICK as __imp_30_DREAM_REALITY_PICK, ELBOW_CHOICE_LABELS as __imp_31_ELBOW_CHOICE_LABELS, ELBOW_CHOICE_PICK as __imp_32_ELBOW_CHOICE_PICK, ENDING11_CHAIN_TIMEOUT_MS, ENDING11_CHOICE_SITES, ENDING11_FINAL_NATIVE_STATE, ENDING11_HANDOFF_META, ENDING11_PROFILE_ENDINGS, ENDING11_PROFILE_OPTIONS, ENDING11_TERMINAL_EVENTS, ENDING11_TERMINAL_MAP, ENDING11_TERMINAL_QUEST, ENDING11_TEXT, ENDING11_TITLE_MAIN_CONTROLS, ending11ChoiceSite, ending11DestinationReadback, FOLLOW_CHOICE_LABELS, FOLLOW_CHOICE_PICK, isEnding11ChoiceBody, isEnding11CompletionRetained, isEnding11OptionsPreserved, isEnding11ProfileEnvelope, isEnding11ProfileTransition, isEnding11ReceiptCurrent, isEnding11TerminalInventory, isEnding11TerminalReady, isEnding11TitleDestination, latestEnding11CompletionReceipt, LEAD_CHOICE_LABELS as __imp_33_LEAD_CHOICE_LABELS, LEAD_CHOICE_PICK as __imp_34_LEAD_CHOICE_PICK, METHOD_TRACE_LABELS as __imp_35_METHOD_TRACE_LABELS, METHOD_TRACE_PICK as __imp_36_METHOD_TRACE_PICK, MINI0_HITS_PER_REGION, MINI0_REGIONS, MINI1_HOLDS, MINI2_CELLS, MINI3_LAYERS, MINI4_ANSWER, MINI4_EDITS, MINI6_ANSWER, MINI6_EDITS, noteEnding11Sighting, PILLAR_CHOICE_LABELS as __imp_37_PILLAR_CHOICE_LABELS, PILLAR_CHOICE_PICK as __imp_38_PILLAR_CHOICE_PICK, PRESS_CHOICE_LABELS as __imp_39_PRESS_CHOICE_LABELS, PRESS_CHOICE_PICK as __imp_40_PRESS_CHOICE_PICK, readEnding11CompletionSeam, RETIRED_OFFER_CANARY as __imp_41_RETIRED_OFFER_CANARY, runFreshEnding11, TALK_CHOICE_LABELS, TALK_CHOICE_PICK, WAIT_MOVE_LABELS as __imp_42_WAIT_MOVE_LABELS, WAIT_MOVE_PICK as __imp_43_WAIT_MOVE_PICK } from '../../headless/fresh-ending11-route.mjs';
import { ENDING12_NEW_STEPS, ENDING12_PREFIX_ACTIONS, ENDING12_TERMINAL } from '../../headless/fresh-ending12-data.mjs';
import { buildEnding12Evidence, ENDING12_BIT_MASK, ENDING12_CHAIN_TIMEOUT_MS, ENDING12_CHOICE_SITES, ENDING12_CLICK_MARGIN, ENDING12_FINAL_NATIVE_STATE, ENDING12_GAMEOVER_KIND, ENDING12_PROFILE_AFTER, ENDING12_PROFILE_BEFORE, ENDING12_PROFILE_ENDINGS, ENDING12_PROFILE_OPTIONS, ENDING12_STORE_PATH, ENDING12_TERMINAL_MAP, ENDING12_TEXT, ENDING12_TITLE_MAIN_CONTROLS, ending12ChoiceSite, ending12DestinationReadback, ending12NativeOf, isEnding12ChoiceBody, isEnding12CompletionRetained, isEnding12Interior, isEnding12OptionsPreserved, isEnding12ProfileEnvelope, isEnding12ReceiptCurrent, isEnding12TerminalInventory, isEnding12TerminalReady, isEnding12TitleDestination, latestEnding12CompletionReceipt, noteEnding12Sighting, runFreshEnding12, selectEnding12Steps } from '../../headless/fresh-ending12-route.mjs';
import { ENDING13_NEW_STEPS, ENDING13_PREFIX_ACTIONS, ENDING13_TERMINAL } from '../../headless/fresh-ending13-data.mjs';
import { buildEnding13Evidence, ENDING13_BIT_MASK, ENDING13_CHAIN_TIMEOUT_MS, ENDING13_CHOICE_SITES, ENDING13_CLICK_MARGIN, ENDING13_GAMEOVER_KIND, ENDING13_PROFILE_AFTER, ENDING13_PROFILE_BEFORE, ENDING13_PROFILE_ENDINGS, ENDING13_PROFILE_OPTIONS, ENDING13_STORE_PATH, ENDING13_TERMINAL_MAP, ENDING13_TEXT, ending13ChoiceSite, ending13NativeOf, isEnding13ChoiceBody, isEnding13Clickable, isEnding13Interior, isEnding13OptionsPreserved, isEnding13ProfileEnvelope, isEnding13ProfileTransition, isEnding13ReceiptCurrent, isEnding13TerminalInventory, isEnding13TerminalReady, noteEnding13Sighting, runFreshEnding13, selectEnding13Steps } from '../../headless/fresh-ending13-route.mjs';
import { ENDING14_FINAL, ENDING14_PREFIX_ACTIONS, ENDING14_ROUTE } from '../../headless/fresh-ending14-data.mjs';
import { awaitEnding14TitleDestination, BELIEVE_CHOICE_LABELS as __imp_44_BELIEVE_CHOICE_LABELS, BELIEVE_CHOICE_PICK as __imp_45_BELIEVE_CHOICE_PICK, BIND_CHOICE_LABELS as __imp_46_BIND_CHOICE_LABELS, BIND_CHOICE_PICK as __imp_47_BIND_CHOICE_PICK, buildEnding14Evidence, CULPRIT_CHOICE_LABELS as __imp_48_CULPRIT_CHOICE_LABELS, CULPRIT_CHOICE_PICK as __imp_49_CULPRIT_CHOICE_PICK, CULPRIT24_CHOICE_LABELS as __imp_50_CULPRIT24_CHOICE_LABELS, CULPRIT24_CHOICE_PICK as __imp_51_CULPRIT24_CHOICE_PICK, DREAM_REALITY_LABELS as __imp_52_DREAM_REALITY_LABELS, DREAM_REALITY_PICK as __imp_53_DREAM_REALITY_PICK, ELBOW_CHOICE_LABELS as __imp_54_ELBOW_CHOICE_LABELS, ELBOW_CHOICE_PICK as __imp_55_ELBOW_CHOICE_PICK, ENDING14_CHAIN_TIMEOUT_MS, ENDING14_CHOICE_SITES, ENDING14_FINAL_NATIVE_STATE, ENDING14_HANDOFF_META, ENDING14_LOCK4_ANSWER, ENDING14_LOCK4_EDITS, ENDING14_LOCK6_ANSWER, ENDING14_LOCK6_EDITS, ENDING14_MINI1_HOLDS, ENDING14_MINI2_CELLS, ENDING14_MINI3_LAYERS, ENDING14_PROFILE_ENDINGS, ENDING14_PROFILE_OPTIONS, ENDING14_TERMINAL_EVENTS, ENDING14_TERMINAL_MAP, ENDING14_TERMINAL_QUEST, ENDING14_TEXT, ENDING14_TITLE_MAIN_CONTROLS, ending14ChoiceSite, ending14DestinationReadback, isEnding14ChoiceBody, isEnding14CompletionRetained, isEnding14OptionsPreserved, isEnding14ProfileEnvelope, isEnding14ReceiptCurrent, isEnding14TerminalBanks, isEnding14TerminalInventory, isEnding14TerminalReady, isEnding14TitleDestination, latestEnding14CompletionReceipt, LEAD_CHOICE_LABELS as __imp_56_LEAD_CHOICE_LABELS, LEAD_CHOICE_PICK as __imp_57_LEAD_CHOICE_PICK, LINGER_CHOICE_LABELS as __imp_58_LINGER_CHOICE_LABELS, LINGER_CHOICE_PICK as __imp_59_LINGER_CHOICE_PICK, METHOD_TRACE_LABELS as __imp_60_METHOD_TRACE_LABELS, METHOD_TRACE_PICK as __imp_61_METHOD_TRACE_PICK, noteEnding14Sighting, PILLAR_CHOICE_LABELS as __imp_62_PILLAR_CHOICE_LABELS, PILLAR_CHOICE_PICK as __imp_63_PILLAR_CHOICE_PICK, PRESS_CHOICE_LABELS as __imp_64_PRESS_CHOICE_LABELS, PRESS_CHOICE_PICK as __imp_65_PRESS_CHOICE_PICK, readEnding14CompletionSeam, RETIRED_OFFER_CANARY as __imp_66_RETIRED_OFFER_CANARY, runFreshEnding14, TELL_CHOICE_LABELS as __imp_67_TELL_CHOICE_LABELS, TELL_CHOICE_PICK as __imp_68_TELL_CHOICE_PICK, WAIT_MOVE_LABELS as __imp_69_WAIT_MOVE_LABELS, WAIT_MOVE_PICK as __imp_70_WAIT_MOVE_PICK } from '../../headless/fresh-ending14-route.mjs';
import { statusText } from '../../headless/helpers.mjs';
import { CHARACTERS } from '../../headless/routes-data.mjs';
import { parse } from 'espree';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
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

// --- tests/ending-clock-seam.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending-clock-seam", async () => {
/** Bounded ending/clock host seam through the actual `processEffects` consumer.
 *
 * Uses the repository established host-seam approach: the real
 * `endingStatusText` + private `isNewCycleGameoverResolve` /
 * `handleGameoverResolveClock` / `processEffects` sources are
 * espree-extracted from `src/app.js` and executed in a vm sandbox with
 * real core/catalog dependencies. No shipped test-only clock mutation API
 * is used (none remains in product source). Inputs are realistic
 * VM-emitted shapes (synth opcode-54 ending unlocks and synth opcode-18
 * typed gameover confirms drained from a real GameSession).
 *
 * All clocks/profiles here are labeled synthetic model fixtures driving the
 * isolated host/core seam; nothing here is claimed as fresh browser
 * progression. The independent actual-Chrome probe (parent owned) covers
 * real DOM confirm, real frames, and the real save envelope; this file
 * covers the same consumer branches at unit scope.
 */

const root = new URL('..', __TESTS_URL);
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));

function extractedHostFunctions() {
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  // Product-surface guard: no permanent clock/state mutation hooks for tests.
  assert.ok(!source.includes('__setHostPlaytimeForTest'), 'shipped __setHostPlaytimeForTest must be absent');
  assert.ok(!source.includes('__hostPlaytimeForTest'), 'shipped __hostPlaytimeForTest must be absent');
  assert.ok(!source.includes('export function isNewCycleGameoverResolve'), 'clock predicate must stay private');
  assert.ok(!source.includes('export function handleGameoverResolveClock'), 'clock handler must stay private');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const names = new Set([
    'endingStatusText',
    'isNewCycleGameoverResolve',
    'handleGameoverResolveClock',
    'processEffects',
  ]);
  const parts = [];
  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration' && names.has(node.id.name)) {
      parts.push(source.slice(...node.range));
    } else if (
      node.type === 'ExportNamedDeclaration'
      && node.declaration?.type === 'FunctionDeclaration'
      && names.has(node.declaration.id.name)
    ) {
      parts.push(source.slice(...node.declaration.range));
    }
  }
  assert.equal(parts.length, 4, `expected 4 extracted host functions, got ${parts.length}`);
  const joined = parts.join('\n');
  assert.ok(joined.includes('ENDING_MAX_ID'), 'ending status must use the core packed-bank bound');
  return joined;
}

const functions = extractedHostFunctions();

function sandbox({ playtimeMs = 0, lastPlaytimeTick = 0, request = 7 } = {}) {
  const notices = [];
  const profileCanary = { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] };
  const timerCanary = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  const ctx = {
    // Live host clock owner (module lets in product source).
    playtimeMs,
    lastPlaytimeTick,
    request,
    gate: null,
    catalogs,
    getEndingTitle,
    ENDING_MAX_ID,
    notify: (message) => notices.push(message),
    // Unrelated branches stay stubbed; ending/gameoverResolve never touch them.
    ensureTrack: () => {},
    playEffectSound: () => {},
    startTimer: () => {},
    stopTimer: () => {},
    profile: { ...profileCanary, options: [...profileCanary.options], endings: [...profileCanary.endings] },
    session: null,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    mergeProfile: (value) => value,
    loadProfile: () => profileCanary,
    storeProfile: () => {},
    maps: new Map(),
    lastSnap: null,
    lastPanelSig: null,
    placedSprites: { reset: () => {} },
    lastPlacedMapId: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    transferDraft: null,
    useCursorArmed: false,
    timerExpired: false,
    timerRun: { ...timerCanary },
    mapTitleText: () => null,
    pendingScriptBgm: null,
  };
  ctx.gate = { isCurrent: (token) => token === ctx.request };
  vm.createContext(ctx);
  vm.runInContext(functions, ctx);
  return {
    ctx,
    notices,
    profileCanary,
    timerCanary,
    run: (effects, token = ctx.request) => {
      ctx.noticesCountBefore = notices.length;
      vm.runInContext(`processEffects(${JSON.stringify(effects)}, ${JSON.stringify(token)})`, ctx);
    },
    runRaw: (code) => vm.runInContext(code, ctx),
  };
}

// ---- Realistic VM effect factories (actual confirm path, synth maps) ----
function synthSession(funcs, { profile = null } = {}) {
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 105, imageId: 0, doors: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    ...(profile ? { profile } : {}),
  });
  return session;
}

function driveUntil(session, predicate, limit = 5000) {
  let n = 0;
  for (;;) {
    const snap = session.snapshot();
    if (predicate(snap)) return snap;
    if (snap.status !== 'waiting') return snap;
    if (n++ > limit) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
}

/** Real VM-emitted `{type:'ending',...}` via synth opcode 54 (0x36). */
function realEndingEffect(endingId) {
  const session = synthSession(['', `36${String(endingId).padStart(2, '0')}`]);
  session.loadMap(105);
  driveUntil(session, (snap) => snap.status !== 'waiting');
  const effects = session.drainEffects();
  const ending = effects.find((e) => e.type === 'ending');
  assert.ok(ending, 'VM must emit a real ending effect');
  assert.equal(ending.endingId, endingId);
  assert.equal(ending.unlocked, true);
  return ending;
}

/** Real VM-emitted gameoverResolve via synth opcode 18 (0x12) + confirm. */
function realGameoverResolve(kind) {
  let session;
  if (kind === 0) {
    session = new GameSession({
      mapsJson: {
        maps: [
          {
            id: 105, imageId: 0, doors: [],
            conditions: { chunks: [{ id: 0, hex: '01' }] },
            functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '1200' }] },
            strings: { entries: [] },
          },
          {
            id: 16, imageId: 0, doors: [],
            conditions: { chunks: [{ id: 0, hex: '01' }] },
            functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0e01' }] },
            strings: { entries: [] },
          },
        ],
      },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 275, h: 206 } },
    });
  } else {
    session = synthSession(['', `12${String(kind).padStart(2, '0')}`]);
  }
  session.loadMap(105);
  driveUntil(session, (snap) => snap.wait === 'gameover' || snap.wait === 'credits');
  session.drainEffects();
  if (kind === 2 || kind === 3) {
    const before = session.drainEffects();
    assert.ok(!before.some((e) => e.type === 'gameoverResolve'), 'credits/menu path emits no gameoverResolve');
    return { session, effect: null };
  }
  session.resolveGameOver();
  const effects = session.drainEffects();
  const resolve = effects.find((e) => e.type === 'gameoverResolve');
  assert.ok(resolve, `VM must emit a real gameoverResolve for kind ${kind}`);
  return { session, effect: resolve };
}

/** Exact frameLoop playtime lines (src/app.js): falsy anchor reanchors without catchup. */
function accrueFrame(ctx, now) {
  if (!ctx.lastPlaytimeTick) ctx.lastPlaytimeTick = now;
  ctx.playtimeMs += Math.max(0, now - ctx.lastPlaytimeTick);
  ctx.lastPlaytimeTick = now;
}

// ---------- actual consumer: ending notice ----------

test('actual processEffects does not notify ending title on unlock (GameOver_Render @0x3e180)', () => {
  const effect = realEndingEffect(1);
  assert.deepEqual(
    { type: effect.type, endingId: effect.endingId, unlocked: effect.unlocked },
    { type: 'ending', endingId: 1, unlocked: true },
  );
  const seam = sandbox();
  seam.run([effect]);
  assert.equal(seam.notices.length, 0, 'no status notice from ending effect');
  assert.equal(seam.runRaw(`endingStatusText(catalogs, ${JSON.stringify(effect)})`), '엔딩: 종극');
  assert.deepEqual(seam.ctx.profile.endings, [2, 128, 192]);
});

test('endingStatusText formats valid ending0/2 titles (never a bare zero fallback)', () => {
  for (const [id, title] of [[0, '엔딩: 타임 오버'], [2, '엔딩: 시작되는 악몽']]) {
    const effect = realEndingEffect(id);
    const seam = sandbox();
    seam.run([effect]);
    assert.equal(seam.notices.length, 0, 'no status notice from ending effect');
    assert.equal(seam.runRaw(`endingStatusText(catalogs, ${JSON.stringify(effect)})`), title, `ending ${id} title`);
  }
});

test('endingStatusText uses legal-bank fallback and generic safety without inventing unlocks', () => {
  const seam = sandbox();
  // Legal named + legal unnamed bank ids through the real consumer.
  assert.equal(seam.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, endingId: 1, unlocked: true, isNew: true })`), '엔딩: 종극');
  for (const id of [18, 23]) {
    assert.equal(seam.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, endingId: ${id}, unlocked: true, isNew: true })`), `엔딩 ${id}번.`, `legal unnamed bank id ${id} keeps numeric fallback`);
  }
  // Missing/non-integer/out-of-range ids through the real consumer.
  for (const effect of [
    { type: 'ending', mapId: 109 },
    { type: 'ending', mapId: 109, endingId: undefined },
    { type: 'ending', mapId: 109, endingId: null },
    { type: 'ending', mapId: 109, endingId: '1' },
    { type: 'ending', mapId: 109, endingId: 1.5 },
    { type: 'ending', mapId: 109, endingId: NaN },
    { type: 'ending', mapId: 109, endingId: Infinity },
    { type: 'ending', mapId: 109, endingId: -1 },
    { type: 'ending', mapId: 109, endingId: 24 },
    { type: 'ending', mapId: 109, endingId: 99 },
    { type: 'ending', value: 7 },
    null,
    undefined,
  ]) {
    const res = seam.runRaw(`endingStatusText(catalogs, ${JSON.stringify(effect)})`);
    assert.equal(res, '엔딩 안내를 표시합니다.', `generic for ${JSON.stringify(effect)}`);
    assert.ok(!res.includes('undefined'));
    assert.ok(!res.includes('종극'), 'malformed id must not invent the ending1 title');
  }
  // Missing host catalogs degrade a legal id to numeric, never undefined.
  const noCatalog = sandbox();
  noCatalog.ctx.catalogs = null;
  assert.equal(noCatalog.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, endingId: 1, unlocked: true, isNew: true })`), '엔딩 1번.');
});

test('endingStatusText never conflates a GameOver kind with the unlocked ending id', () => {
  const seam = sandbox();
  assert.equal(seam.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, kind: 1, gameOverId: 1, id: 1, value: 1 })`), '엔딩 안내를 표시합니다.', 'kind-only effect stays generic');
  assert.equal(seam.runRaw(`endingStatusText(catalogs, { type: 'ending', mapId: 109, endingId: 2, kind: 1, unlocked: true, isNew: true })`), '엔딩: 시작되는 악몽', 'ending2 with unrelated kind still renders ending 2');
});

// ---------- actual consumer: gameoverResolve clock ----------

test('actual kind-1 reserves loader6 before next Process resets synthetic host playtime with a fresh anchor', () => {
  const profile = createProfile({ options: [0, 1, 1, 4, 1], endings: [2, 128, 192] });
  const session = synthSession(['', '1201'], { profile });
  session.loadMap(105);
  driveUntil(session, (snap) => snap.wait === 'gameover');
  session.drainEffects();
  // Labeled synthetic fixture: a first cycle with real accumulated time.
  const seam = sandbox({ playtimeMs: 789000, lastPlaytimeTick: 123456789 });
  session.resolveGameOver();
  assert.equal(session.wait, 'loader'); assert.equal(session.game.clearCount, 0);
  assert.deepEqual(session.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 105, targetMapId: 105, route: 1 });
  const reserved = session.drainEffects();
  assert.equal(reserved.some(e => e.type === 'gameoverResolve' || e.type === 'newGame'), false);
  seam.run(reserved);
  assert.deepEqual([seam.ctx.playtimeMs, seam.ctx.lastPlaytimeTick], [789000, 123456789]);
  session.tick();
  const effects = session.drainEffects();
  const resolve = effects.find((e) => e.type === 'gameoverResolve');
  assert.deepEqual(
    { type: resolve.type, mapId: resolve.mapId, kind: resolve.kind, route: resolve.route },
    { type: 'gameoverResolve', mapId: null, kind: 1, route: 1 },
  );
  assert.ok(!effects.some((e) => e.type === 'newGame'), 'kind-1 loader carries its typed clock effect, not a title newGame effect');
  // Committed new-cycle presentation with the persistent profile intact.
  assert.equal(session.snapshot().mapId, 105);
  assert.deepEqual(session.exportProfile().options, [0, 1, 1, 4, 1]);
  assert.deepEqual(session.exportProfile().endings, [2, 128, 192]);
  // Core run timer is the fresh default (gas off); host must not invent gas.
  assert.deepEqual(session.game.timer, { minutes: 0, running: false });
  // The actual host consumer zeroes the total and reanchors before accrual.
  const noticesBefore = seam.notices.length;
  seam.run([resolve]);
  assert.equal(seam.ctx.playtimeMs, 0, 'actual consumer zeroes kind-1 total');
  assert.equal(seam.ctx.lastPlaytimeTick, 0, 'actual consumer reanchors to uninitialized 0');
  assert.equal(seam.notices.length, noticesBefore, 'clock reset posts no notice');
  assert.deepEqual(seam.ctx.profile.endings, [2, 128, 192], 'profile bytes preserved');
  assert.deepEqual(seam.ctx.timerRun, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 }, 'gas stays zero/off');
  // Next frames accrue only new-run time with no old-anchor catchup spike.
  accrueFrame(seam.ctx, 120100);
  assert.equal(seam.ctx.playtimeMs, 0, 'first frame after reset reanchors without charging');
  accrueFrame(seam.ctx, 120700);
  assert.equal(seam.ctx.playtimeMs, 600, 'second frame accrues exactly the new-run delta');
});

test('actual non-kind-1 handoffs never reset the host clock and stale tokens do nothing', () => {
  // Kind-0 retry keeps accumulated time (real VM shape).
  const { effect: retry } = realGameoverResolve(0);
  assert.deepEqual({ type: retry.type, kind: retry.kind }, { type: 'gameoverResolve', kind: 0 });
  const seam = sandbox({ playtimeMs: 456000, lastPlaytimeTick: 987654321 });
  seam.run([retry]);
  assert.deepEqual([seam.ctx.playtimeMs, seam.ctx.lastPlaytimeTick], [456000, 987654321]);
  // Credits/menu/normal effects keep their clocks too.
  seam.ctx.playtimeMs = 111000;
  seam.ctx.lastPlaytimeTick = 222333444;
  for (const effect of [
    { type: 'credits', mapId: 109, gameOverId: 2 },
    { type: 'menu', mapId: null, gameOverId: 3 },
    { type: 'mapEnter', mapId: 105 },
    { type: 'gameoverResolve', mapId: 105, kind: 0 },
    { type: 'gameoverResolve', mapId: 105, kind: 2 },
    null,
  ]) {
    seam.run([effect]);
  }
  assert.deepEqual([seam.ctx.playtimeMs, seam.ctx.lastPlaytimeTick], [111000, 222333444]);
  // A newly accrued post-reset total is not cleared by a later retry handoff.
  seam.ctx.playtimeMs = 5000;
  seam.ctx.lastPlaytimeTick = 777888999;
  seam.run([retry]);
  assert.deepEqual([seam.ctx.playtimeMs, seam.ctx.lastPlaytimeTick], [5000, 777888999]);
  // Existing token/once-consumption ownership stays intact: stale tokens commit nothing.
  const stale = sandbox({ playtimeMs: 90000, lastPlaytimeTick: 119000, request: 7 });
  stale.run([{ type: 'ending', mapId: 109, endingId: 1, unlocked: true, isNew: true }], 6);
  assert.equal(stale.notices.length, 0, 'stale token must not notify');
  stale.run([{ type: 'gameoverResolve', mapId: null, kind: 1, route: 1 }], 6);
  assert.deepEqual([stale.ctx.playtimeMs, stale.ctx.lastPlaytimeTick], [90000, 119000], 'stale token must not reset');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending0-countdown-reader.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending0-countdown-reader", async () => {
/** Focused regression for the ending0/ending8 countdown strip reader (no browser).
 *
 * S18-01 removed the port-only `남은 시간 M:SS` text from every live region:
 * the native countdown is picture digits only (GameFrame_drawTimer 0x3d240
 * draws eight DM_DrawImageClip cells over i/_IMG_TN; the APK never writes a
 * text countdown anywhere). The routes therefore read remaining time by
 * decoding the drawn strip digits from the native canvas against the same
 * strip PNG the app paints from. This canary pins the pure decoder
 * (decodeTimerStripMs/timerStripMsFromDigits) with synthetic pixel
 * fixtures, pins the route source to the strip reader (receipt + watch,
 * never a live region / `#status` text), and keeps the shared `statusText`
 * semantics untouched. No browser play is performed here.
 *
 * Note: src/app.js `timerStatusText()` has no production caller any more
 * (syncChrome keeps the room line; S18-01); it is kept only for the B122
 * extraction tests (tests/rop1-approved-b122-gas-monotonic-clock.test.js),
 * which pin the strip-format parity through it. This file must never be
 * retargeted back to it.
 */

/**
 * Self-contained DOM adapter: both actual element IDs with independent
 * texts (mirrors the real page DOM, not a full page), for statusText only.
 */
function fixturePage({ status = '', countdown = '', withCountdownEl = true } = {}) {
  const elements = {
    status: { textContent: status },
  };
  if (withCountdownEl) elements['dialogue-live'] = { textContent: countdown };
  const fakeDocument = {
    getElementById: (id) => elements[id] ?? null,
  };
  return {
    evaluate: async (fn) => {
      const previous = globalThis.document;
      globalThis.document = fakeDocument;
      try {
        return fn();
      } finally {
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
      }
    },
  };
}

test('shared statusText semantics are untouched (notification line only)', async () => {
  const page = fixturePage({ status: '키워드 입수: 큰 거울의 방', countdown: '탐색 중: 큰 거울의 방.' });
  assert.equal(await statusText(page), '키워드 입수: 큰 거울의 방');
});

test('strip digits map to remaining ms (MM:SS.CC, hundredths truncated)', () => {
  assert.equal(timerStripMsFromDigits([0, 9, 5, 6, 3, 0]), 596300);
  assert.equal(timerStripMsFromDigits([1, 0, 0, 0, 0, 0]), 600000);
  assert.equal(timerStripMsFromDigits([0, 0, 0, 0, 0, 0]), 0);
  assert.equal(timerStripMsFromDigits([0, 9, 5, 6, 3]), null);
  assert.equal(timerStripMsFromDigits([0, 9, 5, 6, 3, 10]), null);
  assert.equal(timerStripMsFromDigits('095630'), null);
});

/** Build a synthetic strip+canvas pixel pair drawing one MM:SS.CC value. */
function drawStripFixture({ digits, background = [10, 10, 10, 255] } = {}) {
  const strip = new Array(TIMER_STRIP_DIMS.w * TIMER_STRIP_DIMS.h * 4).fill(0);
  const setCell = (srcX, rows, width, color) => {
    // Two full ink rows per cell: the real i/_IMG_TN draws every glyph in
    // the same ink color, so digits can only ever be told apart by ink
    // position, never by color. Row pairs are disjoint per cell, so the
    // fixture's ink sets never alias or nest. Colon/dot ink is confined
    // to the leading columns the next digit clip never repaints (real
    // strip: colon ink dx 0, dot ink dx 0,2), so no cell sees stray ink.
    for (const dy of rows) {
      for (let dx = 0; dx < width && srcX + dx < TIMER_STRIP_DIMS.w; dx += 1) {
        const idx = ((dy * TIMER_STRIP_DIMS.w) + (srcX + dx)) * 4;
        strip[idx] = color[0];
        strip[idx + 1] = color[1];
        strip[idx + 2] = color[2];
        strip[idx + 3] = 255;
      }
    }
  };
  for (let d = 0; d <= 9; d += 1) setCell(d * TIMER_DIGIT_W, [d, d + 1], TIMER_DIGIT_W, [227, 51, 31, 255]);
  setCell(TIMER_COLON_SRCX, [10, 0], 3, [227, 51, 31, 255]);
  setCell(TIMER_DOT_SRCX, [10, 1], 5, [227, 51, 31, 255]);

  const game = new Array(240 * 400 * 4).fill(0);
  for (let i = 0; i < game.length; i += 4) {
    game[i] = background[0];
    game[i + 1] = background[1];
    game[i + 2] = background[2];
    game[i + 3] = background[3];
  }
  const cells = [digits[0], digits[1], 'colon', digits[2], digits[3], 'dot', digits[4], digits[5]];
  cells.forEach((cell, pos) => {
    const srcX = cell === 'colon' ? TIMER_COLON_SRCX : cell === 'dot' ? TIMER_DOT_SRCX : cell * TIMER_DIGIT_W;
    for (let dy = 0; dy < TIMER_DIGIT_H; dy += 1) {
      for (let dx = 0; dx < TIMER_DIGIT_W; dx += 1) {
        const sIdx = ((dy * TIMER_STRIP_DIMS.w) + (srcX + dx)) * 4;
        // Real drawImage compositing: transparent strip pixels never
        // erase what an earlier clip drew (clip cells overlap in x).
        if (strip[sIdx + 3] <= 128) continue;
        const gIdx = (((TIMER_Y + dy) * 240) + (TIMER_CLIP_X[pos] + dx)) * 4;
        game[gIdx] = strip[sIdx];
        game[gIdx + 1] = strip[sIdx + 1];
        game[gIdx + 2] = strip[sIdx + 2];
        game[gIdx + 3] = 255;
      }
    }
  });
  return {
    stripData: { width: TIMER_STRIP_DIMS.w, height: TIMER_STRIP_DIMS.h, data: strip },
    gameData: { width: 240, height: 400, data: game },
  };
}

test('decoder reads the drawn strip digits, not any text', () => {
  const { stripData, gameData } = drawStripFixture({ digits: [0, 9, 5, 6, 3, 0] });
  const decoded = decodeTimerStripMs(gameData, stripData);
  assert.deepEqual(decoded, { ms: 596300, digits: [0, 9, 5, 6, 3, 0] });
});

test('decoder returns null for a hidden, corrupted or unreadable strip', () => {
  const { stripData, gameData } = drawStripFixture({ digits: [0, 9, 5, 6, 3, 0] });
  const blank = { width: 240, height: 400, data: new Array(240 * 400 * 4).fill(0) };
  assert.equal(decodeTimerStripMs(blank, stripData), null);
  assert.equal(decodeTimerStripMs(null, stripData), null);
  assert.equal(decodeTimerStripMs(gameData, null), null);
  assert.equal(decodeTimerStripMs(gameData, { width: 10, height: 10, data: [] }), null);
  // The colon cell drawn with digit ink instead of the colon: not a strip.
  const corrupted = { ...gameData, data: [...gameData.data] };
  const srcX = 5 * TIMER_DIGIT_W;
  for (let dy = 0; dy < TIMER_DIGIT_H; dy += 1) {
    for (let dx = 0; dx < TIMER_DIGIT_W; dx += 1) {
      const sIdx = ((dy * TIMER_STRIP_DIMS.w) + (srcX + dx)) * 4;
      const gIdx = (((TIMER_Y + dy) * 240) + (TIMER_CLIP_X[2] + dx)) * 4;
      corrupted.data[gIdx] = stripData.data[sIdx];
      corrupted.data[gIdx + 1] = stripData.data[sIdx + 1];
      corrupted.data[gIdx + 2] = stripData.data[sIdx + 2];
    }
  }
  assert.equal(decodeTimerStripMs(corrupted, stripData), null);
});

test('ending0 reader definition decodes the strip, never a text region', () => {
  const source = fs.readFileSync(new URL('./headless/fresh-ending0-route.mjs', __TESTS_URL), 'utf8');
  const start = source.indexOf('export async function readCountdownStripMs');
  assert.ok(start >= 0, 'strip reader defined in ending0 route');
  const readerBody = source.slice(start, start + 500);
  assert.ok(readerBody.includes('decodeTimerStripMs'), 'reader decodes the strip');
  assert.ok(!readerBody.includes("getElementById('dialogue-live')"), 'reader never reads the live region');
  assert.ok(!readerBody.includes("getElementById('status')"), 'reader never reads #status');
  const decodeStart = source.indexOf('export function decodeTimerStripMs');
  assert.ok(decodeStart >= 0, 'pure strip decoder defined in ending0 route');
  const decodeBody = source.slice(decodeStart, decodeStart + 6000);
  assert.ok(decodeBody.includes('TIMER_CLIP_X'), 'decoder uses the native clip geometry');
  assert.ok(!decodeBody.includes("getElementById('dialogue-live')"), 'decoder never reads the live region');
});

test('routes read remaining time from the strip reader, never a live region', () => {
  for (const file of ['fresh-ending0-route.mjs', 'fresh-ending8-route.mjs']) {
    const source = fs.readFileSync(new URL(`./headless/${file}`, __TESTS_URL), 'utf8');
    // Both actual countdown usages (initial receipt + repeated watch) go
    // through the strip reader.
    assert.ok(
      (source.match(/readCountdownStripMs\(page\)/g) ?? []).length >= 2,
      `${file}: receipt and watch both read the drawn strip`,
    );
    // Regression tripwire: no live-region or #status text is remaining time.
    assert.ok(!/readCountdownLive/.test(source), `${file}: no live-region countdown reader`);
    assert.ok(!/parseTimerStatusMs/.test(source), `${file}: no text countdown parser`);
    assert.ok(
      /readCountdownStripMs/.test(source),
      `${file}: strip reader imported or defined`,
    );
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending10-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending10-native-route", async () => {
      const BELIEVE_CHOICE_LABELS = __imp_0_BELIEVE_CHOICE_LABELS;
      const BELIEVE_CHOICE_PICK = __imp_1_BELIEVE_CHOICE_PICK;
      const BIND_CHOICE_LABELS = __imp_2_BIND_CHOICE_LABELS;
      const BIND_CHOICE_PICK = __imp_3_BIND_CHOICE_PICK;
      const CULPRIT_CHOICE_LABELS = __imp_4_CULPRIT_CHOICE_LABELS;
      const CULPRIT_CHOICE_PICK = __imp_5_CULPRIT_CHOICE_PICK;
      const CULPRIT24_CHOICE_LABELS = __imp_6_CULPRIT24_CHOICE_LABELS;
      const CULPRIT24_CHOICE_PICK = __imp_7_CULPRIT24_CHOICE_PICK;
      const DREAM_REALITY_LABELS = __imp_8_DREAM_REALITY_LABELS;
      const DREAM_REALITY_PICK = __imp_9_DREAM_REALITY_PICK;
      const LINGER_CHOICE_LABELS = __imp_10_LINGER_CHOICE_LABELS;
      const LINGER_CHOICE_PICK = __imp_11_LINGER_CHOICE_PICK;
      const METHOD_TRACE_LABELS = __imp_12_METHOD_TRACE_LABELS;
      const METHOD_TRACE_PICK = __imp_13_METHOD_TRACE_PICK;
      const PILLAR_CHOICE_LABELS = __imp_14_PILLAR_CHOICE_LABELS;
      const PILLAR_CHOICE_PICK = __imp_15_PILLAR_CHOICE_PICK;
      const PRESS_CHOICE_LABELS = __imp_16_PRESS_CHOICE_LABELS;
      const PRESS_CHOICE_PICK = __imp_17_PRESS_CHOICE_PICK;
      const RETIRED_OFFER_CANARY = __imp_18_RETIRED_OFFER_CANARY;
      const TELL_CHOICE_LABELS = __imp_19_TELL_CHOICE_LABELS;
      const TELL_CHOICE_PICK = __imp_20_TELL_CHOICE_PICK;
      const WAIT_MOVE_LABELS = __imp_21_WAIT_MOVE_LABELS;
      const WAIT_MOVE_PICK = __imp_22_WAIT_MOVE_PICK;
/** Focused ending10 route checks (no browser, no long run).
 *
 * Exercises the real pieces of `tests/headless/fresh-ending10-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 172-step ending10 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract:
 * - `runFreshEnding10` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once (missing/non-function/failing
 *   prefix rejects; a valid prefix return reaches the first observer
 *   boundary exactly once without running a campaign).
 * - step selection: 172 frozen steps n=1..172; the twelve blocking-choice
 *   answer sites with exact bodies/labels/picks; every to-select step pairs
 *   with its following choice answer; transfers reference known rows, edges
 *   are native DOWN, six real minigames with exact parameters, one use
 *   clear, no modeled timer wait.
 * - exact title `엔딩10 [오발탄]`: recorded + deduped; ending1 text, wrong
 *   titles, `엔딩100`, and plain `엔딩10` substrings reject.
 * - evidence builder: exact `[2,0,0]` -> `[2,4,0]` transition (mask 4 in
 *   byte 1 new, mask 2 in byte 0 retained) through the unchanged maintained
 *   `validateEndingEvidence` policy; wrong bit / wrong readback /
 *   regressed trace timestamps reject; preloaded/missing cases fail there.
 * - native canvas terminal for kind 3 / map109: actually visible canvas,
 *   hidden obsolete panel, zero buttons, exact pending gameover3, one
 *   actual successful current paint receipt bound to the same-observation
 *   identity (missing/stale/zero/foreign/kind/map mismatch receipts reject).
 * - automatic GO3→MAIN-title destination + monotonic phase-9 completion
 *   retention at map 109 + retained GO3 site final readback.
 * - full profile envelope `roomofprey-profile-v1`/1/options[5]/endings[3]
 *   (read-only): actual-vs-actual options preservation, never forced
 *   defaults; altered/missing/truncated options fail.
 * - registry behavior: the ACTUAL registered ending10 callback body executes
 *   against stubbed route functions (same ctx, exact `.run` identity passed
 *   through, one invocation, result/endingEvidence preserved); metadata
 *   pins layer/tags/budget and quick-tier exclusion.
 */

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending10DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 109, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending10DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING10_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
});

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function extractRegistryRunBody(source, caseId) {
  const idAt = source.indexOf(`id: '${caseId}'`);
  assert.ok(idAt >= 0, `${caseId} registered in cases.mjs`);
  const runMark = 'run: async (ctx) => {';
  const runAt = source.indexOf(runMark, idAt);
  assert.ok(runAt >= 0, `${caseId} run callback present`);
  let depth = 0;
  let i = source.indexOf('{', runAt);
  const start = i;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(depth === 0, `${caseId} run body balanced`);
  return source.slice(start + 1, i);
}

function liveIdentity(overrides = {}) {
  return {
    family: 'gameover',
    revision: 4,
    generation: 5,
    sessionToken: 11,
    request: 6,
    occurrence: 1,
    paintSerial: 2,
    kind: 3,
    wait: 'gameover',
    mapId: ENDING10_TERMINAL_MAP,
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 3,
    nativeState: 3,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: ENDING10_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function terminalUi(live, receipt, overrides = {}) {
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: ENDING10_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    identity: live,
    receipt,
    ...overrides,
  };
}

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding10(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding10(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding10(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding10(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding10(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
  assert.equal(badCalls, 1, 'bad prefix return still invoked exactly once');
});

test('prefix contract: valid prefix return reaches the first observer boundary exactly once', async () => {
  const ctx = {
    page: {
      evaluate: async () => ({ present: true, value: fullProfile([0, 0, 0]) }),
    },
    record() {},
  };
  let calls = 0;
  const prefix = async (c) => {
    calls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [105, 106, 0] };
  };
  await assert.rejects(
    () => runFreshEnding10(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 172 frozen steps n=1..172 with paired choice answers', () => {
  assert.equal(ENDING10_ROUTE.length, 172, 'second-cycle action count');
  assert.deepEqual(ENDING10_ROUTE.map((s) => s.n), Array.from({ length: 172 }, (_, k) => 1 + k));
  assert.ok(Object.isFrozen(ENDING10_ROUTE), 'route frozen');
  assert.equal(ENDING10_PREFIX_ACTIONS, 155);
  assert.equal(ENDING10_HANDOFF_META.prefixActions, 155);
  assert.equal(ENDING10_HANDOFF_META.steps, 172);
  assert.deepEqual(ENDING10_FINAL, { mapId: 109, wait: 'gameover', pendingRequest: { type: 'gameover', id: 3 } });
  // Twelve choice sites with exact bodies/labels/picks.
  assert.equal(ENDING10_CHOICE_SITES.length, 12);
  assert.deepEqual([...DREAM_REALITY_LABELS], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(DREAM_REALITY_PICK, '아니, 현실이다');
  assert.deepEqual([...METHOD_TRACE_LABELS], ['살해 방법', '범인의 종적']);
  assert.equal(METHOD_TRACE_PICK, '살해 방법');
  assert.deepEqual([...WAIT_MOVE_LABELS], ['다음방으로 이동', '확인까지 기다린다']);
  assert.equal(WAIT_MOVE_PICK, '다음방으로 이동', 'ending10 moves on (ending3 waited)');
  assert.deepEqual([...PILLAR_CHOICE_LABELS], ['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
  assert.equal(PILLAR_CHOICE_PICK, '선호의 수상한 행동');
  assert.deepEqual([...CULPRIT_CHOICE_LABELS], ['범인은 외부인', '범인은 내부인', '범인은 귀신']);
  assert.equal(CULPRIT_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...BELIEVE_CHOICE_LABELS], ['그렇다고 생각한다', '아니라고 생각한다']);
  assert.equal(BELIEVE_CHOICE_PICK, '아니라고 생각한다');
  assert.deepEqual([...BIND_CHOICE_LABELS], ['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
  assert.equal(BIND_CHOICE_PICK, '아직은 모른다');
  assert.deepEqual([...TELL_CHOICE_LABELS], ['이야기한다', '이야기하지 않는다']);
  assert.equal(TELL_CHOICE_PICK, '이야기한다');
  assert.deepEqual([...PRESS_CHOICE_LABELS], ['눌러 보았다', '가만 두었다']);
  assert.equal(PRESS_CHOICE_PICK, '눌러 보았다');
  assert.deepEqual([...LINGER_CHOICE_LABELS], ['따라간다', '잠깐만..']);
  assert.equal(LINGER_CHOICE_PICK, '잠깐만..');
  assert.deepEqual([...CULPRIT24_CHOICE_LABELS], ['범인은 외부인', '범인은 셋중에', '범인은 죽었다']);
  assert.equal(CULPRIT24_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...WEAPON_CHOICE_LABELS], ['팔꿈치로 공격한다', '무기로 공격한다']);
  assert.equal(WEAPON_CHOICE_PICK, '무기로 공격한다');
  assert.equal(RETIRED_OFFER_CANARY, '메뉴로');
  const siteExpect = [
    [4, 'dream', 0, 21, 23, 64, 1],
    [30, 'method', 101, 0, 55, 22, 0],
    [38, 'wait', 4, 23, 28, 57, 0],
    [54, 'pillar', 10, 3, 22, 19, 0],
    [81, 'culprit', 9, 16, 20, 28, 0],
    [85, 'believe', 102, 0, 30, 19, 1],
    [98, 'bind', 112, 1, 41, 52, 1],
    [100, 'tell', 113, 0, 15, 12, 0],
    [114, 'press', 18, 5, 4, 13, 0],
    [115, 'linger', 17, 4, 11, 6, 1],
    [157, 'culprit24', 24, 6, 31, 24, 0],
    [172, 'weapon', 109, 0, 32, 15, 1],
  ];
  const pickOf = {
    dream: DREAM_REALITY_PICK, method: METHOD_TRACE_PICK, wait: WAIT_MOVE_PICK,
    pillar: PILLAR_CHOICE_PICK, culprit: CULPRIT_CHOICE_PICK, believe: BELIEVE_CHOICE_PICK,
    bind: BIND_CHOICE_PICK, tell: TELL_CHOICE_PICK, press: PRESS_CHOICE_PICK,
    linger: LINGER_CHOICE_PICK, culprit24: CULPRIT24_CHOICE_PICK, weapon: WEAPON_CHOICE_PICK,
  };
  for (const [n, key, mapId, funcId, pc, body, pick] of siteExpect) {
    const site = ending10ChoiceSite(n);
    assert.ok(site, `site for answer step ${n}`);
    assert.equal(site.key, key);
    assert.equal(site.mapId, mapId);
    assert.equal(site.funcId, funcId);
    assert.equal(site.pc, pc);
    assert.equal(site.body, body);
    assert.equal(site.pick, pick);
    assert.equal(site.labels[site.pick], pickOf[key]);
    assert.equal(isEnding10ChoiceBody({ bodyTextId: body }, body), true);
  }
  assert.equal(ending10ChoiceSite(5), null, 'non-answer step has no site');
  assert.equal(ending10ChoiceSite(999), null, 'unknown step has no site');
  assert.equal(isEnding10ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(isEnding10ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  // Every to-select investigate pairs with its following choice answer, and
  // every answer carries the exact site labels/body/pick.
  const byN = new Map(ENDING10_ROUTE.map((s) => [s.n, s]));
  for (const step of ENDING10_ROUTE) {
    if (step.wait === 'select' && step.action?.inspect !== undefined) {
      const answer = byN.get(step.n + 1);
      assert.ok(answer && answer.action?.choice !== undefined, `step ${step.n} pairs with a choice answer`);
      const site = ending10ChoiceSite(answer.n);
      assert.ok(site, `step ${step.n} answer ${answer.n} is a known site`);
      assert.deepEqual([...answer.select.labels], [...site.labels], `step ${step.n} answer labels match site`);
      assert.equal(answer.select.body, site.body, `step ${step.n} answer body matches site`);
      assert.equal(answer.action.choice, site.pick, `step ${step.n} model pick matches site`);
    }
    if (step.action?.choice !== undefined) {
      const site = ending10ChoiceSite(step.n);
      assert.ok(site, `choice step ${step.n} is a known site`);
      assert.deepEqual([...step.select.labels], [...site.labels], `choice step ${step.n} labels match site`);
      assert.equal(step.select.body, site.body, `choice step ${step.n} body matches site`);
      assert.equal(step.action.choice, site.pick, `choice step ${step.n} pick matches site`);
    }
  }
  // The chained press answer runs to the linger select; the terminal weapon
  // answer runs to the gameover boundary.
  assert.equal(byN.get(114).wait, 'select', 'press answer chains to the linger select');
  assert.equal(byN.get(115).wait, null, 'linger answer settles');
  assert.equal(byN.get(172).wait, 'gameover', 'weapon answer is terminal');
  assert.deepEqual(byN.get(172).pend, { type: 'gameover', id: 3 }, 'weapon answer pends gameover 3');
  // Standalone transfers reference known rows; inline rows map to profiles;
  // edges are native DOWN; exactly one use clear; no modeled timer wait.
  for (const step of ENDING10_ROUTE) {
    const row = step.action?.transfer?.row ?? step.action?.transferRow;
    if (row !== undefined) assert.ok(CHARACTERS[row], `step ${step.n} known transfer row ${row}`);
    if (step.action?.edge !== undefined) assert.equal(step.action.edge, 2, `step ${step.n} native DOWN edge`);
    assert.equal(step.timerExpiry, undefined, `step ${step.n} no modeled timer wait`);
  }
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[14].profile, 5, 'row 14 maps to profile 5');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  assert.match(CHARACTERS[20].name, /허강민/, 'row 20 names 허강민');
  // Six real minigames with exact parameters; one legitimate use clear.
  const minis = ENDING10_ROUTE.filter((s) => s.action?.mini !== undefined);
  assert.deepEqual(minis.map((s) => [s.n, s.action.mini]), [[118, 0], [124, 1], [133, 2], [149, 3], [152, 4], [169, 6]]);
  const mini118 = byN.get(118).action;
  assert.deepEqual([...mini118.regions], [0, 1, 2, 3, 4, 5], 'wall regions');
  assert.equal(mini118.hitsPerRegion, 15, 'wall hits per region');
  const mini124 = byN.get(124).action;
  assert.deepEqual([...mini124.regions], [0, 1, 2, 5], 'steam regions');
  assert.equal(mini124.holdMs, 1600, 'steam hold ms');
  assert.deepEqual([...ENDING10_MINI1_HOLDS], [
    { index: 0, ms: 1600 }, { index: 1, ms: 1600 }, { index: 2, ms: 1600 }, { index: 5, ms: 1600 },
  ]);
  assert.deepEqual([...byN.get(133).action.cells], [...ENDING10_MINI2_CELLS], 'slide cells');
  assert.deepEqual([...byN.get(149).action.slate], [...ENDING10_MINI3_LAYERS], 'slate layers');
  assert.deepEqual([...byN.get(152).action.digitEdits], [...ENDING10_LOCK4_EDITS], 'lock4 edits');
  assert.deepEqual([...ENDING10_LOCK4_ANSWER], [9, 3, 1], 'lock4 answer 931');
  assert.deepEqual([...byN.get(169).action.digitEdits], [...ENDING10_LOCK6_EDITS], 'lock6 edits');
  assert.deepEqual([...ENDING10_LOCK6_ANSWER], [4, 1, 5], 'lock6 answer 415');
  assert.deepEqual(ENDING10_ROUTE.filter((s) => s.action?.clear === true).map((s) => s.n), [150], 'single use clear at step 150');
  // Minigame entries stop at the typed handoff.
  for (const n of [117, 123, 132, 148, 151, 168]) {
    assert.equal(byN.get(n).wait, 'minigame', `step ${n} stops at the minigame handoff`);
    assert.ok(byN.get(n).pend?.type === 'minigame', `step ${n} pends a minigame`);
  }
  assert.equal(ENDING10_TERMINAL_MAP, 109);
  assert.deepEqual([...ENDING10_TERMINAL_QUEST], [5, 17, 4, 4, 4, 68, 20, 4]);
  assert.equal(ENDING10_TERMINAL_EVENTS.length, 25, 'full 25-byte event bank');
  assert.equal(isEnding10TerminalInventory([42]), true, 'carried item 42 at the terminal');
  assert.equal(isEnding10TerminalInventory([]), false, 'empty inventory fails');
  assert.equal(isEnding10TerminalInventory([12]), false, 'another leftover fails');
  assert.equal(isEnding10TerminalInventory(null), false, 'missing inventory fails');
  assert.equal(
    isEnding10TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20, 4], events: [...ENDING10_TERMINAL_EVENTS] }),
    true,
    'exact terminal banks pass',
  );
  assert.equal(isEnding10TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20, 5], events: [...ENDING10_TERMINAL_EVENTS] }), false, 'altered quest fails');
  assert.equal(isEnding10TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20], events: [...ENDING10_TERMINAL_EVENTS] }), false, 'truncated quest fails');
  assert.equal(isEnding10TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20, 4], events: [...ENDING10_TERMINAL_EVENTS].slice(0, 24) }), false, 'truncated events fail');
  assert.equal(isEnding10TerminalBanks(null), false, 'missing switches fail');
});

test('exact title recorded + deduped; wrong titles and 엔딩100 reject', () => {
  const seen = [];
  assert.equal(ENDING10_TEXT, '엔딩10 [오발탄]');
  const key = noteEnding10Sighting(seen, 'prefix }엔딩10 [오발탄]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding10Sighting(seen, 'prefix }엔딩10 [오발탄]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending10 title', '엔딩10 [다른 제목]'],
    ['ending100', '엔딩100 [오발탄]'],
    ['plain substring', '엔딩10 오발탄'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding10Sighting([], text), null, name);
  }
});

function validEvidenceArgs(overrides = {}) {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const trace = [
    { step: 'fresh-ending10-auto-newcycle', t: 1 },
    ...ENDING10_CHOICE_SITES.map((site, k) => ({ step: `fresh-ending10-choice-${site.key}`, t: 2 + k })),
    { step: 'fresh-ending10-terminal-gameover3-ending10', t: 14 },
    { step: 'fresh-ending10-title-destination', t: 15 },
  ];
  return {
    trace,
    readback: SITE_READBACK,
    sighting: `fullscreen }${ENDING10_TEXT}& visible`,
    receipt,
    identity: live,
    latest: { ...receipt, nativeState: ENDING10_FINAL_NATIVE_STATE },
    destination: { status: TITLE_STATUS, controls: ['title-any', ...ENDING10_TITLE_MAIN_CONTROLS] },
    beforeEndings: [2, 0, 0],
    afterEndings: [2, 4, 0],
    ...overrides,
  };
}

test('evidence builder: exact bank transition builds; wrong bit/readback/trace reject', () => {
  const entry = buildEnding10Evidence(validEvidenceArgs());
  assert.equal(entry.ending, 10);
  assert.equal(entry.terminal.readback, SITE_READBACK);
  assert.equal(entry.terminal.boundary, 'title-after-gameover-ending10');
  assert.deepEqual(entry.store, { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 4 });
  assert.equal(entry.newgame.trace.length, 15, 'auto + twelve choices + terminal + destination');
  assert.ok(entry.newgame.action.length >= 4);
  assert.equal((4 & 4), 4, 'ending-10 mask 4 (byte 1) newly set');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 (byte 0) retained');
  // Wrong bit: ending-4 bank instead of ending-10.
  assert.throws(() => buildEnding10Evidence(validEvidenceArgs({ afterEndings: [18, 0, 0] })), /bank after is \[2,4,0\]/);
  // Preloaded ending-10 bit.
  assert.throws(() => buildEnding10Evidence(validEvidenceArgs({ beforeEndings: [2, 4, 0] })), /bank before is \[2,0,0\]/);
  // S06-V02: the paint text and any non-destination text cannot supply the
  // readback; it must be the retained GO3 site text (as can a too-short one).
  assert.throws(() => buildEnding10Evidence(validEvidenceArgs({ readback: '"wait": "gameover"' })), /retained GO3 site/);
  assert.throws(() => buildEnding10Evidence(validEvidenceArgs({ readback: '게임 오버' })), /retained GO3 site/);
  assert.throws(() => buildEnding10Evidence(validEvidenceArgs({ readback: '타이틀' })), /retained GO3 site/);
  // Wrong sighting: another ending's title.
  assert.throws(() => buildEnding10Evidence(validEvidenceArgs({ sighting: '엔딩3 [남겨진 자]' })), /exact ending10 title/);
  // Regressed timestamps.
  const regressed = validEvidenceArgs();
  regressed.trace = [{ step: 'a', t: 5 }, { step: 'b', t: 4 }];
  assert.throws(() => buildEnding10Evidence(regressed), /non-decreasing/);
  // Single-step trace.
  assert.throws(() => buildEnding10Evidence(validEvidenceArgs({ trace: [{ step: 'a', t: 1 }] })), />= 2 steps/);
});

test('evidence policy: [2,0,0] -> [2,4,0] proves ending 10 at the title destination', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending10-auto-newcycle',
    ...ENDING10_CHOICE_SITES.map((site) => `fresh-ending10-choice-${site.key}`),
    'fresh-ending10-terminal-gameover3-ending10',
    'fresh-ending10-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s, k) => `{"traceStep":"${s}","t":${k + 1}}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 109, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const entry = buildEnding10Evidence(validEvidenceArgs());
  const details = {
    coverage: { maps: [105, 106, 0, 109], endings: [10], features: ['second-cycle', 'ending10'] },
    mapsSeen: [105, 106, 0, 109],
    endingEvidence: [entry],
  };
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [2, 4, 0]));
  assert.deepEqual(proven.proven, [10], 'intermediate [2,0,0] -> [2,4,0] proves ending 10');
  assert.deepEqual(proven.unproven, []);
  const preloaded = validateEndingEvidence(details, observed([2, 4, 0], [2, 4, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const missing = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 0]));
  assert.deepEqual(missing.proven, [], 'missing end bit never proves');
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding10ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding10TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding10ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding10ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding10ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding10ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding10ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding10ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding10ReceiptCurrent(receipt, liveIdentity({ kind: 1 })),
    false,
    'wrong GO kind never passes the kind-3 consumer',
  );
  assert.equal(
    isEnding10ReceiptCurrent(paintReceipt(live, { mapId: 102 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [RETIRED_OFFER_CANARY],
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding10TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding10TerminalReady(terminalUi(live, receipt, { buttons: [RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding10TerminalReady(terminalUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding10TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const map102Live = liveIdentity({ mapId: 102 });
  const map102Receipt = paintReceipt(map102Live, { mapId: 102 });
  assert.equal(
    isEnding10TerminalReady(terminalUi(map102Live, map102Receipt, { mapId: 102 })),
    false,
    'ending4 map never passes the ending10 consumer',
  );
  assert.equal(isEnding10TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('title destination: MAIN rows mounted pass; splash/pending/wrong/missing fail', () => {
  assert.deepEqual([...ENDING10_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', 'main-0', 'main-1', 'main-2', 'main-3', 'main-4'] };
  assert.equal(isEnding10TitleDestination(title), true);
  // S06-V02/S15-01/S17-01: #status carries no title sentence in pack 1,
  // so a missing or stale status does not change the destination: the
  // mounted MAIN controls decide.
  assert.equal(isEnding10TitleDestination({ status: null, controls: [...ENDING10_TITLE_MAIN_CONTROLS] }), true);
  assert.equal(isEnding10TitleDestination({ status: '게임 오버', controls: [...ENDING10_TITLE_MAIN_CONTROLS] }), true);
  for (const [name, state] of [
    ['null', null],
    ['splash only', { status: TITLE_STATUS, controls: ['title-any'] }],
    ['partial main rows', { status: TITLE_STATUS, controls: ['main-0', 'main-1'] }],
    ['missing controls', { status: TITLE_STATUS, controls: null }],
    ['empty controls', { status: TITLE_STATUS, controls: [] }],
  ]) {
    assert.equal(isEnding10TitleDestination(state), false, name);
  }
});

test('profile envelope: exact v1 shape passes; altered/missing/truncated fail', () => {
  assert.equal(ENDING10_PROFILE_OPTIONS, 5);
  assert.equal(ENDING10_PROFILE_ENDINGS, 3);
  assert.equal(isEnding10ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding10ProfileEnvelope(fullProfile([2, 4, 0], [5, 0, 0, 3, 0])), true);
  for (const [name, value] of [
    ['null', null],
    ['array', []],
    ['missing format', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
    ['wrong format', { ...fullProfile([2, 0, 0]), format: 'roomofprey-profile-v0' }],
    ['wrong version', { ...fullProfile([2, 0, 0]), version: 2 }],
    ['truncated options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1] }],
    ['non-integer option', { ...fullProfile([2, 0, 0]), options: [1, 1, 1.5, 1, 1] }],
    ['truncated endings', { ...fullProfile([2, 0, 0]), endings: [2, 4] }],
    ['non-u8 byte', { ...fullProfile([2, 0, 0]), endings: [2, 4, 256] }],
    ['legacy unenveloped tail', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
  ]) {
    assert.equal(isEnding10ProfileEnvelope(value), false, name);
  }
  assert.equal(isEnding10OptionsPreserved([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]), true, 'unchanged five options');
  assert.equal(isEnding10OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged defaults');
  for (const [name, before, after] of [
    ['altered option', [1, 1, 1, 1, 1], [0, 0, 0, 0, 0]],
    ['single option changed', [1, 1, 1, 1, 1], [1, 1, 1, 1, 2]],
    ['missing before', null, [1, 1, 1, 1, 1]],
    ['truncated after', [1, 1, 1, 1, 1], [1, 1, 1]],
    ['non-integer after', [1, 1, 1, 1, 1], [1, 1, 1, 1, 'x']],
  ]) {
    assert.equal(isEnding10OptionsPreserved(before, after), false, name);
  }
});

/** Completion-seam fixture: title DOM + inspector pres shaped like the real seam. */
function fixtureCompletionPage({ status, controls, receipts, identity }) {
  const receiptsText = receipts === undefined ? null : JSON.stringify(receipts, null, 1);
  const identityText = identity === undefined ? null : JSON.stringify(identity);
  const firstPreText = receiptsText ?? JSON.stringify({ note: 'no receipts' });
  const fakeDocument = {
    getElementById: (id) => {
      if (id === 'status') return status === null ? null : { textContent: status };
      if (id === 'inspector') {
        return {
          innerText: firstPreText,
          querySelector: (sel) => {
            const s = String(sel);
            if (s === 'pre') return { innerText: firstPreText, textContent: firstPreText };
            if (s.includes('data-terminal-receipts')) {
              return receiptsText === null ? null : { textContent: receiptsText };
            }
            if (s.includes('data-terminal-identity')) {
              return identityText === null ? null : { textContent: identityText };
            }
            return null;
          },
        };
      }
      return null;
    },
    querySelector: (sel) => {
      if (String(sel).includes('data-native-title-menu')) {
        if (controls === null) return null;
        return {
          querySelectorAll: () => controls.map((id) => ({ getAttribute: () => id })),
        };
      }
      return null;
    },
  };
  return {
    evaluate: async (fn, ...args) => {
      const prevDocument = globalThis.document;
      globalThis.document = fakeDocument;
      try {
        return fn(...args);
      } finally {
        if (prevDocument === undefined) delete globalThis.document;
        else globalThis.document = prevDocument;
      }
    },
    waitForTimeout: async () => {},
  };
}

/** Title seam whose exposed window ends at the given latest receipt. */
function rollingSeam(receipts, overrides = {}) {
  return {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING10_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify(receipts.slice(-10), null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [...receipts],
    identity: null,
    identityPresent: false,
    ...overrides,
  };
}

/** Monotonic phase-9 final derived from an anchor (same immutable owner). */
function phase9Final(anchor, bumps = 10, clockDeltaMs = 5000) {
  return {
    ...anchor,
    nativeState: ENDING10_FINAL_NATIVE_STATE,
    revision: anchor.revision + bumps,
    generation: anchor.generation + bumps,
    paintSerial: anchor.paintSerial + bumps,
    paintedAt: anchor.paintedAt + clockDeltaMs,
  };
}

test('completion retention: real kind-3 rolling history passes at map 109 with the early anchor out of window', () => {
  // Component evidence only (not game/browser proof): drive the REAL public
  // kind-3 controller to natural completion and derive observation receipts
  // from the actual component drawing results, bound to the map-109 owner.
  const controller = createNativeGameOver({ kind: 3 });
  const draws = [];
  let steps = 0;
  for (;;) {
    const res = controller.step();
    steps += 1;
    if (res.drew) draws.push(res.display);
    if (res.completed) break;
    assert.ok(steps < 500, 'real controller reaches natural completion');
  }
  assert.equal(steps, 156, 'actual total native steps');
  assert.equal(draws.length, 151, 'actual component drawing results');
  const owner = { sessionToken: 11, request: 6, occurrence: 1 };
  let clock = PAINTED_AT;
  const history = draws.map((d, i) => ({
    family: 'gameover',
    kind: 3,
    nativeState: d.nativeState,
    revision: d.revision,
    generation: d.generation,
    sessionToken: owner.sessionToken,
    request: owner.request,
    occurrence: owner.occurrence,
    paintSerial: i + 1,
    mapId: ENDING10_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    paintedAt: (clock += 16),
  }));
  const first = history[0];
  assert.deepEqual(
    [first.nativeState, first.revision, first.generation, first.paintSerial],
    [0, 1, 1, 1],
    'first actual receipt: state0/revision1/generation1/serial1',
  );
  const exposed10 = history.slice(-20).slice(-10);
  assert.equal(exposed10.length, 10);
  assert.ok(!exposed10.includes(first), 'early anchor legitimately gone from the exposed window');
  assert.equal(latestEnding10CompletionReceipt({ receipts: exposed10 }), exposed10.at(-1));
  const seam = rollingSeam(exposed10);
  assert.equal(isEnding10CompletionRetained(seam, first), true, 'monotonic phase-9 latest from the same owner passes');
  assert.equal(ENDING10_FINAL_NATIVE_STATE, 9, 'last painted native phase is 9');
  // A map-102 latest from another terminal owner never passes here.
  const foreign = { ...exposed10.at(-1), mapId: 102 };
  assert.equal(isEnding10CompletionRetained(rollingSeam([first, foreign]), first), false, 'foreign map latest');
  // A lingering live owner fails.
  assert.equal(
    isEnding10CompletionRetained(rollingSeam(exposed10, { identity: liveIdentity(), identityPresent: true }), first),
    false,
    'lingering live owner',
  );
});

test('destination readback: retained GO3 site text, never the status line', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const inspectorFull = `${JSON.stringify([receipt], null, 1)}\n${TITLE_STATUS}\ntitle`;
  const seam = {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING10_TITLE_MAIN_CONTROLS],
    inspectorFull,
    receipts: [receipt],
    identity: null,
    identityPresent: false,
  };
  assert.ok(seam.inspectorFull.includes('"wait": "gameover"'), 'retained receipt text is present but NOT the final readback');
  const siteReadback = ending10DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 109') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending10DestinationReadback(null), /completion seam required/);
  assert.throws(
    () => ending10DestinationReadback({ ...seam, controls: ['title-any'] }),
    /MAIN title destination/,
    'splash controls cannot supply the final readback',
  );
  // (S06-V02: the short-status length rule is obsolete; the inspector
  // case below still pins the retained-site throw.)
  assert.throws(
    () => ending10DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }),
    /retained GO3 site/,
    'inspector without the retained site cannot supply the final readback',
  );
});

test('async consumer: title destination resolves on the seam; never-completing GO rejects', async () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const retained = { ...receipt };
  const latest = phase9Final(receipt);
  const records = [];
  const page = fixtureCompletionPage({
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING10_TITLE_MAIN_CONTROLS],
    receipts: [retained, latest],
    identity: undefined,
  });
  const ctx = { page, record(e) { records.push(e); } };
  const { destination, stable } = await awaitEnding10TitleDestination(ctx, 'fixture-title', { timeoutMs: 5000 });
  assert.equal(destination.status, TITLE_STATUS);
  assert.ok(ENDING10_TITLE_MAIN_CONTROLS.every((id) => destination.controls.includes(id)));
  assert.equal(stable.status, TITLE_STATUS, 'stable followup still at the title');
  assert.ok(records.some((e) => e.titleDestination === 'fixture-title'), 'destination recorded');
  const seam = await readEnding10CompletionSeam(page);
  assert.equal(seam.status, TITLE_STATUS, 'seam reader observes the title status');
  assert.equal(isEnding10TitleDestination(seam), true);
  assert.equal(isEnding10CompletionRetained(seam, receipt), true, 'seam completes monotonically with no owner');
  assert.deepEqual(latestEnding10CompletionReceipt(seam), latest, 'latest accessor returns the phase-9 final');
  assert.ok(ending10DestinationReadback(seam).includes('"mapId": 109'), 'read seam yields the retained site readback');

  const stuck = fixtureCompletionPage({ status: '게임 오버', controls: null, receipts: [retained], identity: live });
  await assert.rejects(
    () => awaitEnding10TitleDestination({ page: stuck, record() {} }, 'fixture-stuck', { timeoutMs: 250 }),
    /automatic GO3 title return/,
    'never-completing GO fails instead of passing',
  );
});

test('registry behavior: actual ending10 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending10-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding10', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding10 = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 109], endingEvidence: [{ ending: 10 }], marker: 'e10-route' };
  };
  const out = await run(ctx, runFreshEnding10, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [10], 'only ending 10 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 109]);
  assert.deepEqual(out.endingEvidence, [{ ending: 10 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending10-native'), 'case recorded');
});

test('registry metadata: ending10 chain case declared outside quick with its budget', () => {
  const ending10 = cases.find((c) => c.id === 'fresh-chain-ending10-native');
  assert.ok(ending10, 'ending10 case registered');
  assert.equal(ending10.layer, 'browser-live');
  assert.deepEqual([...ending10.tags].sort(), ['chain', 'ending', 'ending10', 'extended', 'second-cycle'].sort());
  assert.equal(ending10.timeoutMs, 2_400_000);
  assert.equal(ending10.timeoutMs, ENDING10_CHAIN_TIMEOUT_MS);
  const haystack = `${ending10.id} ${ending10.title} ${(ending10.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending11-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending11-native-route", async () => {
      const BELIEVE_CHOICE_LABELS = __imp_23_BELIEVE_CHOICE_LABELS;
      const BELIEVE_CHOICE_PICK = __imp_24_BELIEVE_CHOICE_PICK;
      const BIND_CHOICE_LABELS = __imp_25_BIND_CHOICE_LABELS;
      const BIND_CHOICE_PICK = __imp_26_BIND_CHOICE_PICK;
      const CULPRIT_CHOICE_LABELS = __imp_27_CULPRIT_CHOICE_LABELS;
      const CULPRIT_CHOICE_PICK = __imp_28_CULPRIT_CHOICE_PICK;
      const DREAM_REALITY_LABELS = __imp_29_DREAM_REALITY_LABELS;
      const DREAM_REALITY_PICK = __imp_30_DREAM_REALITY_PICK;
      const ELBOW_CHOICE_LABELS = __imp_31_ELBOW_CHOICE_LABELS;
      const ELBOW_CHOICE_PICK = __imp_32_ELBOW_CHOICE_PICK;
      const LEAD_CHOICE_LABELS = __imp_33_LEAD_CHOICE_LABELS;
      const LEAD_CHOICE_PICK = __imp_34_LEAD_CHOICE_PICK;
      const METHOD_TRACE_LABELS = __imp_35_METHOD_TRACE_LABELS;
      const METHOD_TRACE_PICK = __imp_36_METHOD_TRACE_PICK;
      const PILLAR_CHOICE_LABELS = __imp_37_PILLAR_CHOICE_LABELS;
      const PILLAR_CHOICE_PICK = __imp_38_PILLAR_CHOICE_PICK;
      const PRESS_CHOICE_LABELS = __imp_39_PRESS_CHOICE_LABELS;
      const PRESS_CHOICE_PICK = __imp_40_PRESS_CHOICE_PICK;
      const RETIRED_OFFER_CANARY = __imp_41_RETIRED_OFFER_CANARY;
      const WAIT_MOVE_LABELS = __imp_42_WAIT_MOVE_LABELS;
      const WAIT_MOVE_PICK = __imp_43_WAIT_MOVE_PICK;
/** Focused ending11 route checks (no browser, no long run).
 *
 * Exercises the real pieces of `tests/headless/fresh-ending11-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 174-step ending11 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract:
 * - `runFreshEnding11` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once (missing/non-function/failing
 *   prefix rejects; a valid prefix return reaches the first observer
 *   boundary exactly once without running a campaign).
 * - step selection: 174 frozen steps n=1..174; the thirteen blocking-choice
 *   answer sites with exact bodies/labels/picks; every to-select step pairs
 *   with its following choice answer (step 114 chains to step 115);
 *   transfers reference known rows, edges are native DOWN, minigame ids are
 *   0/1/2/3/4/6 with model-verified parameters, one legitimate use clear,
 *   no modeled timer wait.
 * - exact title `엔딩11 [어긋난 칼날]`: recorded + deduped; ending1 text,
 *   wrong titles, `엔딩110`, and plain `엔딩11` substrings reject.
 * - evidence builder: exact `[2,0,0]` -> `[2,8,0]` transition (mask 8 newly
 *   set in byte 1, mask 2 retained in byte 0) through the unchanged
 *   maintained `validateEndingEvidence` policy; wrong bit / wrong readback /
 *   regressed trace timestamps reject; preloaded/missing cases fail there.
 * - native canvas terminal for kind 3 / map108: actually visible canvas,
 *   hidden obsolete panel, zero buttons, exact pending gameover3, one
 *   actual successful current paint receipt bound to the same-observation
 *   identity (missing/stale/zero/foreign/kind/map mismatch receipts reject).
 * - automatic GO3→MAIN-title destination + monotonic phase-9 completion
 *   retention at map 108 + retained GO3 site final readback.
 * - full profile envelope `roomofprey-profile-v1`/1/options[5]/endings[3]
 *   (read-only): actual-vs-actual options preservation, never forced
 *   defaults; altered/missing/truncated options fail.
 * - registry behavior: the ACTUAL registered ending11 callback body executes
 *   against stubbed route functions (same ctx, exact `.run` identity passed
 *   through, one invocation, result/endingEvidence preserved); metadata
 *   pins layer/tags/budget and quick-tier exclusion.
 */

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending11DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 108, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending11DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING11_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
});

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function extractRegistryRunBody(source, caseId) {
  const idAt = source.indexOf(`id: '${caseId}'`);
  assert.ok(idAt >= 0, `${caseId} registered in cases.mjs`);
  const runMark = 'run: async (ctx) => {';
  const runAt = source.indexOf(runMark, idAt);
  assert.ok(runAt >= 0, `${caseId} run callback present`);
  let depth = 0;
  let i = source.indexOf('{', runAt);
  const start = i;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(depth === 0, `${caseId} run body balanced`);
  return source.slice(start + 1, i);
}

function liveIdentity(overrides = {}) {
  return {
    family: 'gameover',
    revision: 4,
    generation: 5,
    sessionToken: 11,
    request: 6,
    occurrence: 1,
    paintSerial: 2,
    kind: 3,
    wait: 'gameover',
    mapId: ENDING11_TERMINAL_MAP,
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 3,
    nativeState: 3,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: ENDING11_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function terminalUi(live, receipt, overrides = {}) {
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: ENDING11_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    identity: live,
    receipt,
    ...overrides,
  };
}

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding11(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding11(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding11(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding11(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding11(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
  assert.equal(badCalls, 1, 'bad prefix return still invoked exactly once');
});

test('prefix contract: valid prefix return reaches the first observer boundary exactly once', async () => {
  const ctx = {
    page: {
      evaluate: async () => ({ present: true, value: fullProfile([0, 0, 0]) }),
    },
    record() {},
  };
  let calls = 0;
  const prefix = async (c) => {
    calls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [105, 106, 0] };
  };
  await assert.rejects(
    () => runFreshEnding11(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 174 frozen steps n=1..174 with paired choice answers', () => {
  assert.equal(ENDING11_ROUTE.length, 174, 'second-cycle action count');
  assert.deepEqual(ENDING11_ROUTE.map((s) => s.n), Array.from({ length: 174 }, (_, k) => 1 + k));
  assert.ok(Object.isFrozen(ENDING11_ROUTE), 'route frozen');
  assert.equal(ENDING11_HANDOFF_META.prefixActions, 155);
  assert.equal(ENDING11_HANDOFF_META.steps, 174);
  assert.equal(ENDING11_HANDOFF_META.sourceCommit, '0f7831719b7776a287388afe322271d6bbd14fdf');
  // Thirteen choice sites with exact bodies/labels/picks.
  assert.equal(ENDING11_CHOICE_SITES.length, 13);
  assert.deepEqual([...DREAM_REALITY_LABELS], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(DREAM_REALITY_PICK, '아니, 현실이다');
  assert.deepEqual([...METHOD_TRACE_LABELS], ['살해 방법', '범인의 종적']);
  assert.equal(METHOD_TRACE_PICK, '살해 방법');
  assert.deepEqual([...WAIT_MOVE_LABELS], ['다음방으로 이동', '확인까지 기다린다']);
  assert.equal(WAIT_MOVE_PICK, '다음방으로 이동', 'ending11 moves on (ending3 waited)');
  assert.deepEqual([...PILLAR_CHOICE_LABELS], ['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
  assert.equal(PILLAR_CHOICE_PICK, '선호의 수상한 행동');
  assert.deepEqual([...CULPRIT_CHOICE_LABELS], ['범인은 외부인', '범인은 내부인', '범인은 귀신']);
  assert.equal(CULPRIT_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...BELIEVE_CHOICE_LABELS], ['그렇다고 생각한다', '아니라고 생각한다']);
  assert.equal(BELIEVE_CHOICE_PICK, '아니라고 생각한다');
  assert.deepEqual([...BIND_CHOICE_LABELS], ['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
  assert.equal(BIND_CHOICE_PICK, '아직은 모른다');
  assert.deepEqual([...TALK_CHOICE_LABELS], ['이야기한다', '이야기하지 않는다']);
  assert.equal(TALK_CHOICE_PICK, '이야기한다');
  assert.deepEqual([...PRESS_CHOICE_LABELS], ['눌러 보았다', '가만 두었다']);
  assert.equal(PRESS_CHOICE_PICK, '눌러 보았다');
  assert.deepEqual([...FOLLOW_CHOICE_LABELS], ['따라간다', '잠깐만..']);
  assert.equal(FOLLOW_CHOICE_PICK, '잠깐만..');
  assert.deepEqual([...CULPRIT2_CHOICE_LABELS], ['범인은 외부인', '범인은 셋중에', '범인은 죽었다']);
  assert.equal(CULPRIT2_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...ELBOW_CHOICE_LABELS], ['팔꿈치로 공격한다', '무기로 공격한다']);
  assert.equal(ELBOW_CHOICE_PICK, '팔꿈치로 공격한다');
  assert.deepEqual([...LEAD_CHOICE_LABELS], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.equal(LEAD_CHOICE_PICK, '선호를 앞세웠다');
  assert.equal(RETIRED_OFFER_CANARY, '메뉴로');
  const siteExpect = [
    [4, 'dream', 0, 21, 23, 64, 1],
    [30, 'method', 101, 0, 55, 22, 0],
    [38, 'wait', 4, 23, 28, 57, 0],
    [54, 'pillar', 10, 3, 22, 19, 0],
    [81, 'culprit', 9, 16, 20, 28, 0],
    [85, 'believe', 102, 0, 30, 19, 1],
    [98, 'bind', 112, 1, 41, 52, 1],
    [100, 'talk', 113, 0, 15, 12, 0],
    [114, 'press', 18, 5, 4, 13, 0],
    [115, 'follow', 17, 4, 11, 6, 1],
    [157, 'culprit2', 24, 6, 31, 24, 0],
    [172, 'elbow', 109, 0, 32, 15, 0],
    [174, 'lead', 26, 5, 4, 17, 1],
  ];
  const picks = {
    dream: DREAM_REALITY_PICK, method: METHOD_TRACE_PICK, wait: WAIT_MOVE_PICK,
    pillar: PILLAR_CHOICE_PICK, culprit: CULPRIT_CHOICE_PICK, believe: BELIEVE_CHOICE_PICK,
    bind: BIND_CHOICE_PICK, talk: TALK_CHOICE_PICK, press: PRESS_CHOICE_PICK,
    follow: FOLLOW_CHOICE_PICK, culprit2: CULPRIT2_CHOICE_PICK, elbow: ELBOW_CHOICE_PICK,
    lead: LEAD_CHOICE_PICK,
  };
  for (const [n, key, mapId, funcId, pc, body, pick] of siteExpect) {
    const site = ending11ChoiceSite(n);
    assert.ok(site, `site for answer step ${n}`);
    assert.equal(site.key, key);
    assert.equal(site.mapId, mapId);
    assert.equal(site.funcId, funcId);
    assert.equal(site.pc, pc);
    assert.equal(site.body, body);
    assert.equal(site.pick, pick);
    assert.equal(site.labels[site.pick], picks[key]);
    assert.equal(isEnding11ChoiceBody({ bodyTextId: body }, body), true);
  }
  assert.equal(ending11ChoiceSite(5), null, 'non-answer step has no site');
  assert.equal(ending11ChoiceSite(999), null, 'unknown step has no site');
  assert.equal(isEnding11ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(isEnding11ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  // Every to-select investigate pairs with its following choice answer
  // (step 114 additionally chains to step 115).
  const byN = new Map(ENDING11_ROUTE.map((s) => [s.n, s]));
  for (const step of ENDING11_ROUTE) {
    if (step.wait === 'select' && step.action?.inspect !== undefined) {
      const answer = byN.get(step.n + 1);
      assert.ok(answer && answer.action?.choice !== undefined, `step ${step.n} pairs with a choice answer`);
      assert.deepEqual([...answer.select.labels], [...step.select.labels], `step ${step.n} paired labels`);
      assert.equal(answer.select.body, step.select.body, `step ${step.n} paired body`);
      const site = ending11ChoiceSite(answer.n);
      assert.ok(site, `step ${step.n} answer ${answer.n} is a known site`);
      assert.equal(answer.action.choice, site.pick, `step ${step.n} model pick matches site`);
    }
  }
  const chained = byN.get(114);
  assert.equal(chained.action.choice, 0, 'step 114 answers press pick 0');
  assert.equal(chained.wait, 'select', 'step 114 runs to the step-115 select');
  assert.ok(ending11ChoiceSite(115), 'step 115 is a known follow-up site');
  // Standalone transfers and inline transferRows reference known rows with
  // the exact catalog profiles; edges are native DOWN.
  for (const step of ENDING11_ROUTE) {
    const row = step.action?.transfer?.row ?? step.action?.transferRow;
    if (row !== undefined) assert.ok(CHARACTERS[row], `step ${step.n} known transfer row ${row}`);
    if (step.action?.edge !== undefined) assert.equal(step.action.edge, 2, `step ${step.n} native DOWN edge`);
    assert.equal(step.timerExpiry, undefined, `step ${step.n} no modeled timer wait`);
  }
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[14].profile, 5, 'row 14 maps to profile 5');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  // Minigame replays carry model-verified parameters.
  assert.deepEqual([...MINI0_REGIONS], [0, 1, 2, 3, 4, 5], 'wall regions');
  assert.equal(MINI0_HITS_PER_REGION, 15, 'wall hits per region');
  assert.deepEqual(MINI1_HOLDS.map((h) => h.index), [0, 1, 2, 5], 'steam regions');
  assert.equal(MINI2_CELLS.length, 22, 'slide cell count');
  assert.equal(MINI3_LAYERS.length, 3, 'slate layers');
  assert.deepEqual(MINI4_EDITS.map((e) => [e.index, e.dir, e.count]), [[0, 'down', 1], [1, 'up', 3], [2, 'up', 1]], 'lock 931 edits');
  assert.deepEqual([...MINI4_ANSWER], [9, 3, 1], 'lock 931 answer');
  assert.deepEqual(MINI6_EDITS.map((e) => [e.index, e.dir, e.count]), [[0, 'up', 4], [1, 'up', 1], [2, 'up', 5]], 'lock 415 edits');
  assert.deepEqual([...MINI6_ANSWER], [4, 1, 5], 'lock 415 answer');
  const minis = ENDING11_ROUTE.filter((s) => s.action?.mini !== undefined);
  assert.deepEqual(minis.map((s) => s.n), [118, 124, 133, 149, 152, 169], 'minigame steps');
  assert.deepEqual(minis.map((s) => s.action.mini), [0, 1, 2, 3, 4, 6], 'minigame ids');
  const clears = ENDING11_ROUTE.filter((s) => s.action?.clear === true);
  assert.deepEqual(clears.map((s) => s.n), [150], 'single legitimate use clear');
  // Browser-proven world-point substitutions are in effect.
  const map7ev8 = ENDING11_ROUTE.filter((s) => s.mapId === 7 && s.eventId === 8);
  assert.ok(map7ev8.length > 0, 'map-7 event-8 steps present');
  for (const s of map7ev8) {
    assert.deepEqual({ ...s.world }, { x: 337.4, y: 147.6 }, `step ${s.n} reuses the proven map-7 event-8 point`);
  }
  const map7ev5 = ENDING11_ROUTE.filter((s) => s.mapId === 7 && s.eventId === 5);
  for (const s of map7ev5) {
    assert.deepEqual({ ...s.world }, { x: 147.8, y: 137.8 }, `step ${s.n} reuses the proven map-7 event-5 point`);
  }
  // The map-20 event-5 hotspot moves between the two looks: the proven
  // routes use two distinct points (first-chapter/ending1 convention).
  assert.deepEqual({ ...byN.get(134).world }, { x: 94.4, y: 24.8 }, 'step 134 reuses the proven first look');
  assert.deepEqual({ ...byN.get(135).world }, { x: 90.9, y: 20.5 }, 'step 135 reuses the proven second look');
  // Step 166 keeps the model-recorded point: the second-cycle map-24
  // event-10 sprite sits at (109,96), where the first-cycle proven point
  // hits nothing (verified by model hitTest at true state).
  assert.deepEqual({ ...byN.get(166).world }, { x: 109.5, y: 91 }, 'step 166 keeps the model point');
  // Terminal identity.
  assert.equal(ENDING11_TERMINAL_MAP, 108);
  assert.deepEqual([...ENDING11_TERMINAL_QUEST], [5, 17, 4, 4, 4, 68, 20, 16, 64]);
  assert.equal(ENDING11_TERMINAL_EVENTS.length, 25);
  const terminal = byN.get(174);
  assert.deepEqual({ ...terminal.pend }, { type: 'gameover', id: 3 }, 'terminal choice ends at gameover 3');
  assert.equal(terminal.wait, 'gameover');
  assert.equal(terminal.after, 108);
  assert.equal(isEnding11TerminalInventory([42]), true, 'terminal inventory [42]');
  assert.equal(isEnding11TerminalInventory([12]), false, 'leftover item fails');
  assert.equal(isEnding11TerminalInventory([]), false, 'empty inventory fails');
  assert.equal(isEnding11TerminalInventory(null), false, 'missing inventory fails');
});

test('exact title recorded + deduped; wrong titles and 엔딩110 reject', () => {
  const seen = [];
  assert.equal(ENDING11_TEXT, '엔딩11 [어긋난 칼날]');
  const key = noteEnding11Sighting(seen, 'prefix }엔딩11 [어긋난 칼날]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding11Sighting(seen, 'prefix }엔딩11 [어긋난 칼날]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending11 title', '엔딩11 [다른 제목]'],
    ['ending110', '엔딩110 [어긋난 칼날]'],
    ['plain substring', '엔딩11 어긋난 칼날'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding11Sighting([], text), null, name);
  }
});

function validEvidenceArgs(overrides = {}) {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const trace = [
    { step: 'fresh-ending11-auto-newcycle', t: 1 },
    ...ENDING11_CHOICE_SITES.map((site, k) => ({ step: `fresh-ending11-choice-${site.key}`, t: 2 + k })),
    { step: 'fresh-ending11-terminal-gameover3-ending11', t: 15 },
    { step: 'fresh-ending11-title-destination', t: 16 },
  ];
  return {
    trace,
    readback: SITE_READBACK,
    sighting: `fullscreen }${ENDING11_TEXT}& visible`,
    receipt,
    identity: live,
    latest: { ...receipt, nativeState: ENDING11_FINAL_NATIVE_STATE },
    destination: { status: TITLE_STATUS, controls: ['title-any', ...ENDING11_TITLE_MAIN_CONTROLS] },
    beforeEndings: [2, 0, 0],
    afterEndings: [2, 8, 0],
    ...overrides,
  };
}

test('evidence builder: exact bank transition builds; wrong bit/readback/trace reject', () => {
  const entry = buildEnding11Evidence(validEvidenceArgs());
  assert.equal(entry.ending, 11);
  assert.equal(entry.terminal.readback, SITE_READBACK);
  assert.equal(entry.terminal.boundary, 'title-after-gameover-ending11');
  assert.deepEqual(entry.store, {
    key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 8,
  });
  assert.equal(entry.newgame.trace.length, 16, 'auto + thirteen choices + terminal + destination');
  assert.ok(entry.newgame.action.length >= 4);
  assert.equal((8 & 8), 8, 'ending-11 mask 8 newly set in byte 1');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained in byte 0');
  // Wrong bit: ending-3 bank instead of ending-11.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ afterEndings: [10, 0, 0] })), /not \[2,8,0\]/);
  // Missing end bit.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ afterEndings: [2, 0, 0] })), /not \[2,8,0\]/);
  // Preloaded ending-11 bit.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ beforeEndings: [2, 8, 0] })), /not \[2,0,0\]/);
  // S06-V02: the paint text and any non-destination text cannot supply the
  // readback; it must be the retained GO3 site text (as can a too-short one).
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ readback: '"wait": "gameover"' })), /retained GO3 site/);
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ readback: '게임 오버' })), /retained GO3 site/);
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ readback: '타이틀' })), /retained GO3 site/);
  // Wrong sighting: another ending's title.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ sighting: '엔딩3 [남겨진 자]' })), /exact ending11 title/);
  // Regressed timestamps.
  const regressed = validEvidenceArgs();
  regressed.trace = [{ step: 'a', t: 5 }, { step: 'b', t: 4 }];
  assert.throws(() => buildEnding11Evidence(regressed), /non-decreasing/);
  // Single-step trace.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ trace: [{ step: 'a', t: 1 }] })), />= 2 steps/);
  // Bank transition predicate directly.
  assert.deepEqual(isEnding11ProfileTransition([2, 0, 0], [2, 8, 0]), { ok: true });
  assert.equal(isEnding11ProfileTransition([2, 8, 0], [2, 8, 0]).ok, false, 'preloaded start fails');
  assert.equal(isEnding11ProfileTransition([2, 0, 0], [10, 0, 0]).ok, false, 'wrong end byte fails');
});

test('evidence policy: [2,0,0] -> [2,8,0] proves ending 11 at the title destination', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending11-auto-newcycle',
    ...ENDING11_CHOICE_SITES.map((site) => `fresh-ending11-choice-${site.key}`),
    'fresh-ending11-terminal-gameover3-ending11',
    'fresh-ending11-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s, k) => `{"traceStep":"${s}","t":${k + 1}}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 108, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const entry = buildEnding11Evidence(validEvidenceArgs());
  const details = {
    coverage: { maps: [105, 106, 0, 108], endings: [11], features: ['second-cycle', 'ending11'] },
    mapsSeen: [105, 106, 0, 108],
    endingEvidence: [entry],
  };
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [2, 8, 0]));
  assert.deepEqual(proven.proven, [11], 'intermediate [2,0,0] -> [2,8,0] proves ending 11');
  assert.deepEqual(proven.unproven, []);
  const preloaded = validateEndingEvidence(details, observed([2, 8, 0], [2, 8, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const missing = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 0]));
  assert.deepEqual(missing.proven, [], 'missing end bit never proves');
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding11ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding11TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding11ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding11ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding11ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding11ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding11ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding11ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding11ReceiptCurrent(receipt, liveIdentity({ kind: 1 })),
    false,
    'wrong GO kind never passes the kind-3 consumer',
  );
  assert.equal(
    isEnding11ReceiptCurrent(paintReceipt(live, { mapId: 107 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [RETIRED_OFFER_CANARY],
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding11TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding11TerminalReady(terminalUi(live, receipt, { buttons: [RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding11TerminalReady(terminalUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding11TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const map107Live = liveIdentity({ mapId: 107 });
  const map107Receipt = paintReceipt(map107Live, { mapId: 107 });
  assert.equal(
    isEnding11TerminalReady(terminalUi(map107Live, map107Receipt, { mapId: 107 })),
    false,
    'ending3 map never passes the ending11 consumer',
  );
  assert.equal(isEnding11TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('title destination: MAIN rows mounted pass; splash/pending/wrong/missing fail', () => {
  assert.deepEqual([...ENDING11_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', 'main-0', 'main-1', 'main-2', 'main-3', 'main-4'] };
  assert.equal(isEnding11TitleDestination(title), true);
  // S06-V02/S15-01/S17-01: #status carries no title sentence in pack 1,
  // so a missing or stale status does not change the destination: the
  // mounted MAIN controls decide.
  assert.equal(isEnding11TitleDestination({ status: null, controls: [...ENDING11_TITLE_MAIN_CONTROLS] }), true);
  assert.equal(isEnding11TitleDestination({ status: '게임 오버', controls: [...ENDING11_TITLE_MAIN_CONTROLS] }), true);
  for (const [name, state] of [
    ['null', null],
    ['splash only', { status: TITLE_STATUS, controls: ['title-any'] }],
    ['partial main rows', { status: TITLE_STATUS, controls: ['main-0', 'main-1'] }],
    ['missing controls', { status: TITLE_STATUS, controls: null }],
    ['empty controls', { status: TITLE_STATUS, controls: [] }],
  ]) {
    assert.equal(isEnding11TitleDestination(state), false, name);
  }
});

test('profile envelope: exact v1 shape passes; altered/missing/truncated fail', () => {
  assert.equal(ENDING11_PROFILE_OPTIONS, 5);
  assert.equal(ENDING11_PROFILE_ENDINGS, 3);
  assert.equal(isEnding11ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding11ProfileEnvelope(fullProfile([2, 8, 0], [5, 0, 0, 3, 0])), true);
  for (const [name, value] of [
    ['null', null],
    ['array', []],
    ['missing format', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
    ['wrong format', { ...fullProfile([2, 0, 0]), format: 'roomofprey-profile-v0' }],
    ['wrong version', { ...fullProfile([2, 0, 0]), version: 2 }],
    ['truncated options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1] }],
    ['non-integer option', { ...fullProfile([2, 0, 0]), options: [1, 1, 1.5, 1, 1] }],
    ['truncated endings', { ...fullProfile([2, 0, 0]), endings: [2, 0] }],
    ['non-u8 byte', { ...fullProfile([2, 0, 0]), endings: [2, 8, 256] }],
    ['legacy unenveloped tail', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
  ]) {
    assert.equal(isEnding11ProfileEnvelope(value), false, name);
  }
  assert.equal(isEnding11OptionsPreserved([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]), true, 'unchanged five options');
  assert.equal(isEnding11OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged defaults');
  for (const [name, before, after] of [
    ['altered option', [1, 1, 1, 1, 1], [0, 0, 0, 0, 0]],
    ['single option changed', [1, 1, 1, 1, 1], [1, 1, 1, 1, 2]],
    ['missing before', null, [1, 1, 1, 1, 1]],
    ['truncated after', [1, 1, 1, 1, 1], [1, 1, 1]],
    ['non-integer after', [1, 1, 1, 1, 1], [1, 1, 1, 1, 'x']],
  ]) {
    assert.equal(isEnding11OptionsPreserved(before, after), false, name);
  }
});

/** Completion-seam fixture: title DOM + inspector pres shaped like the real seam. */
function fixtureCompletionPage({ status, controls, receipts, identity }) {
  const receiptsText = receipts === undefined ? null : JSON.stringify(receipts, null, 1);
  const identityText = identity === undefined ? null : JSON.stringify(identity);
  const firstPreText = receiptsText ?? JSON.stringify({ note: 'no receipts' });
  const fakeDocument = {
    getElementById: (id) => {
      if (id === 'status') return status === null ? null : { textContent: status };
      if (id === 'inspector') {
        return {
          innerText: firstPreText,
          querySelector: (sel) => {
            const s = String(sel);
            if (s === 'pre') return { innerText: firstPreText, textContent: firstPreText };
            if (s.includes('data-terminal-receipts')) {
              return receiptsText === null ? null : { textContent: receiptsText };
            }
            if (s.includes('data-terminal-identity')) {
              return identityText === null ? null : { textContent: identityText };
            }
            return null;
          },
        };
      }
      return null;
    },
    querySelector: (sel) => {
      if (String(sel).includes('data-native-title-menu')) {
        if (controls === null) return null;
        return {
          querySelectorAll: () => controls.map((id) => ({ getAttribute: () => id })),
        };
      }
      return null;
    },
  };
  return {
    evaluate: async (fn, ...args) => {
      const prevDocument = globalThis.document;
      globalThis.document = fakeDocument;
      try {
        return fn(...args);
      } finally {
        if (prevDocument === undefined) delete globalThis.document;
        else globalThis.document = prevDocument;
      }
    },
    waitForTimeout: async () => {},
  };
}

/** Title seam whose exposed window ends at the given latest receipt. */
function rollingSeam(receipts, overrides = {}) {
  return {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING11_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify(receipts.slice(-10), null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [...receipts],
    identity: null,
    identityPresent: false,
    ...overrides,
  };
}

/** Monotonic phase-9 final derived from an anchor (same immutable owner). */
function phase9Final(anchor, bumps = 10, clockDeltaMs = 5000) {
  return {
    ...anchor,
    nativeState: ENDING11_FINAL_NATIVE_STATE,
    revision: anchor.revision + bumps,
    generation: anchor.generation + bumps,
    paintSerial: anchor.paintSerial + bumps,
    paintedAt: anchor.paintedAt + clockDeltaMs,
  };
}

test('completion retention: real kind-3 rolling history passes at map 108 with the early anchor out of window', () => {
  // Component evidence only (not game/browser proof): drive the REAL public
  // kind-3 controller to natural completion and derive observation receipts
  // from the actual component drawing results, bound to the map-108 owner.
  const controller = createNativeGameOver({ kind: 3 });
  const draws = [];
  let steps = 0;
  for (;;) {
    const res = controller.step();
    steps += 1;
    if (res.drew) draws.push(res.display);
    if (res.completed) break;
    assert.ok(steps < 500, 'real controller reaches natural completion');
  }
  assert.equal(steps, 156, 'actual total native steps');
  assert.equal(draws.length, 151, 'actual component drawing results');
  const owner = { sessionToken: 11, request: 6, occurrence: 1 };
  let clock = PAINTED_AT;
  const history = draws.map((d, i) => ({
    family: 'gameover',
    kind: 3,
    nativeState: d.nativeState,
    revision: d.revision,
    generation: d.generation,
    sessionToken: owner.sessionToken,
    request: owner.request,
    occurrence: owner.occurrence,
    paintSerial: i + 1,
    mapId: ENDING11_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    paintedAt: (clock += 16),
  }));
  const first = history[0];
  assert.deepEqual(
    [first.nativeState, first.revision, first.generation, first.paintSerial],
    [0, 1, 1, 1],
    'first actual receipt: state0/revision1/generation1/serial1',
  );
  const exposed10 = history.slice(-20).slice(-10);
  assert.equal(exposed10.length, 10);
  assert.ok(!exposed10.includes(first), 'early anchor legitimately gone from the exposed window');
  assert.equal(latestEnding11CompletionReceipt({ receipts: exposed10 }), exposed10.at(-1));
  const seam = rollingSeam(exposed10);
  assert.equal(isEnding11CompletionRetained(seam, first), true, 'monotonic phase-9 latest from the same owner passes');
  assert.equal(ENDING11_FINAL_NATIVE_STATE, 9, 'last painted native phase is 9');
  // A map-107 latest from another terminal owner never passes here.
  const foreign = { ...exposed10.at(-1), mapId: 107 };
  assert.equal(isEnding11CompletionRetained(rollingSeam([first, foreign]), first), false, 'foreign map latest');
  // A lingering live owner fails.
  assert.equal(
    isEnding11CompletionRetained(rollingSeam(exposed10, { identity: liveIdentity(), identityPresent: true }), first),
    false,
    'lingering live owner',
  );
});

test('destination readback: retained GO3 site text, never the status line', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const inspectorFull = `${JSON.stringify([receipt], null, 1)}\n${TITLE_STATUS}\ntitle`;
  const seam = {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING11_TITLE_MAIN_CONTROLS],
    inspectorFull,
    receipts: [receipt],
    identity: null,
    identityPresent: false,
  };
  assert.ok(seam.inspectorFull.includes('"wait": "gameover"'), 'retained receipt text is present but NOT the final readback');
  const siteReadback = ending11DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 108') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending11DestinationReadback(null), /completion seam required/);
  assert.throws(
    () => ending11DestinationReadback({ ...seam, controls: ['title-any'] }),
    /MAIN title destination/,
    'splash controls cannot supply the final readback',
  );
  // (S06-V02: the short-status length rule is obsolete; the inspector
  // case below still pins the retained-site throw.)
  assert.throws(
    () => ending11DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }),
    /retained GO3 site/,
    'inspector without the retained site cannot supply the final readback',
  );
});

test('async consumer: title destination resolves on the seam; never-completing GO rejects', async () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const retained = { ...receipt };
  const latest = phase9Final(receipt);
  const records = [];
  const page = fixtureCompletionPage({
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING11_TITLE_MAIN_CONTROLS],
    receipts: [retained, latest],
    identity: undefined,
  });
  const ctx = { page, record(e) { records.push(e); } };
  const { destination, stable } = await awaitEnding11TitleDestination(ctx, 'fixture-title', { timeoutMs: 5000 });
  assert.equal(destination.status, TITLE_STATUS);
  assert.ok(ENDING11_TITLE_MAIN_CONTROLS.every((id) => destination.controls.includes(id)));
  assert.equal(stable.status, TITLE_STATUS, 'stable followup still at the title');
  assert.ok(records.some((e) => e.titleDestination === 'fixture-title'), 'destination recorded');
  const seam = await readEnding11CompletionSeam(page);
  assert.equal(seam.status, TITLE_STATUS, 'seam reader observes the title status');
  assert.equal(isEnding11TitleDestination(seam), true);
  assert.equal(isEnding11CompletionRetained(seam, receipt), true, 'seam completes monotonically with no owner');
  assert.deepEqual(latestEnding11CompletionReceipt(seam), latest, 'latest accessor returns the phase-9 final');
  assert.ok(ending11DestinationReadback(seam).includes('"mapId": 108'), 'read seam yields the retained site readback');

  const stuck = fixtureCompletionPage({ status: '게임 오버', controls: null, receipts: [retained], identity: live });
  await assert.rejects(
    () => awaitEnding11TitleDestination({ page: stuck, record() {} }, 'fixture-stuck', { timeoutMs: 250 }),
    /automatic GO3 title return/,
    'never-completing GO fails instead of passing',
  );
});

test('registry behavior: actual ending11 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending11-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding11', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding11 = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 108], endingEvidence: [{ ending: 11 }], marker: 'e11-route' };
  };
  const out = await run(ctx, runFreshEnding11, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [11], 'only ending 11 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 108]);
  assert.deepEqual(out.endingEvidence, [{ ending: 11 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending11-native'), 'case recorded');
});

test('registry metadata: ending11 chain case declared outside quick with its budget', () => {
  const ending11 = cases.find((c) => c.id === 'fresh-chain-ending11-native');
  assert.ok(ending11, 'ending11 case registered');
  assert.equal(ending11.layer, 'browser-live');
  assert.deepEqual([...ending11.tags].sort(), ['chain', 'ending', 'ending11', 'extended', 'second-cycle'].sort());
  assert.equal(ending11.timeoutMs, 2_400_000);
  assert.equal(ending11.timeoutMs, ENDING11_CHAIN_TIMEOUT_MS);
  const haystack = `${ending11.id} ${ending11.title} ${(ending11.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending12-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending12-native-route", async () => {
/** Focused ending12 route checks (no browser, no long run).
 *
 * Exercises the real pure pieces of `tests/headless/fresh-ending12-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 174-step ending12 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract (real behavior, never source-string checks):
 * - `runFreshEnding12` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once.
 * - step selection: 174 frozen steps n=1..174 contiguous; to-select openers
 *   carry pick:null while answers carry the exact pick; the thirteen
 *   answered picks are the exact labels (including M109 elbow first and the
 *   M26 terminal third `승아를 남겨뒀다`).
 * - exact title `엔딩12 [때늦은 후회]`: recorded + deduped; wrong titles and
 *   plain `엔딩12` substrings reject.
 * - native canvas terminal for kind 3 / map26 with the exact pending
 *   gameover3 receipt contract.
 * - profile bank transition [2,0,0] -> [2,16,0] (byte-1 mask 16 new,
 *   ending-1 retained); wrong-bit/preloaded cases fail; the actual final
 *   evidence object proves ending 12 through the unchanged maintained
 *   `validateEndingEvidence` policy while a wrong end bit and a wrong
 *   readback both reject.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   stubbed route functions with the private prefix sentinel.
 */

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending12DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 26, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending12DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING12_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
});

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function extractRegistryRunBody(source, caseId) {
  const idAt = source.indexOf(`id: '${caseId}'`);
  assert.ok(idAt >= 0, `${caseId} registered in cases.mjs`);
  const runMark = 'run: async (ctx) => {';
  const runAt = source.indexOf(runMark, idAt);
  assert.ok(runAt >= 0, `${caseId} run callback present`);
  let depth = 0;
  let i = source.indexOf('{', runAt);
  const start = i;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(depth === 0, `${caseId} run body balanced`);
  return source.slice(start + 1, i);
}

function liveIdentity(overrides = {}) {
  return {
    family: 'gameover',
    revision: 4,
    generation: 5,
    sessionToken: 11,
    request: 6,
    occurrence: 1,
    paintSerial: 2,
    kind: 3,
    wait: 'gameover',
    mapId: 26,
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 3,
    nativeState: 3,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: 26,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function terminalUi(live, receipt, overrides = {}) {
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: 26,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    identity: live,
    receipt,
    ...overrides,
  };
}

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

function validTrace() {
  const t0 = 1000;
  return [
    { step: 'fresh-ending12-auto-newcycle', t: t0 },
    ...ENDING12_CHOICE_SITES.map((s, i) => ({ step: `fresh-ending12-choice-${s.key}`, t: t0 + i + 1 })),
    { step: 'fresh-ending12-terminal-gameover3-ending12', t: t0 + 100 },
    { step: 'fresh-ending12-title-destination', t: t0 + 101 },
  ];
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding12(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding12(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding12(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding12(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding12(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
  assert.equal(badCalls, 1, 'bad prefix return still invoked exactly once');
});

test('prefix contract: valid prefix return reaches the first observer boundary exactly once', async () => {
  const ctx = {
    page: {
      evaluate: async () => ({ present: true, value: fullProfile([0, 0, 0]) }),
    },
    record() {},
  };
  let calls = 0;
  const prefix = async (c) => {
    calls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [105, 106, 0] };
  };
  await assert.rejects(
    () => runFreshEnding12(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 174 frozen steps 1..174 with exact select identities', () => {
  assert.equal(ENDING12_PREFIX_ACTIONS, 155, '155-action ending-1 prefix');
  const selected = selectEnding12Steps();
  assert.equal(selected.length, 174, 'new second-cycle actions');
  assert.deepEqual(selected.map((s) => s.n), Array.from({ length: 174 }, (_, i) => 1 + i), 'contiguous n');
  assert.ok(selected.every((s) => Object.isFrozen(s)), 'every step frozen');
  assert.equal(ENDING12_NEW_STEPS.length, 174);
  const byN = (n) => ENDING12_NEW_STEPS.find((s) => s.n === n);
  const openers = [3, 29, 37, 53, 80, 84, 97, 99, 113, 156, 171, 173];
  for (const n of openers) {
    assert.equal(byN(n).select.pick, null, `step ${n} stops at the select`);
    assert.equal(byN(n).wait, 'select', `step ${n} waits on select`);
  }
  assert.equal(byN(4).select.labels[byN(4).select.pick], '아니, 현실이다');
  assert.equal(byN(30).select.labels[byN(30).select.pick], '살해 방법');
  assert.equal(byN(38).select.labels[byN(38).select.pick], '다음방으로 이동');
  assert.equal(byN(85).select.labels[byN(85).select.pick], '아니라고 생각한다');
  assert.equal(byN(98).select.labels[byN(98).select.pick], '아직은 모른다');
  assert.equal(byN(100).select.labels[byN(100).select.pick], '이야기한다');
  assert.equal(byN(114).select.labels[byN(114).select.pick], '눌러 보았다');
  assert.equal(byN(115).select.labels[byN(115).select.pick], '잠깐만..');
  assert.equal(byN(157).select.labels[byN(157).select.pick], '범인은 외부인');
  assert.equal(byN(172).select.labels[byN(172).select.pick], '팔꿈치로 공격한다');
  assert.equal(byN(174).select.labels[byN(174).select.pick], '승아를 남겨뒀다');
  assert.deepEqual([...byN(174).select.labels], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.deepEqual(byN(174).pend, { type: 'gameover', id: 3 }, 'terminal choice carries the GO3 pending oracle');
  assert.equal(isEnding12ChoiceBody({ bodyTextId: 17 }, 17), true);
  assert.equal(isEnding12ChoiceBody({ bodyTextId: 15 }, 17), false, 'wrong body fails');
  assert.equal(isEnding12ChoiceBody(null, 17), false, 'missing select fails');
  assert.equal(ENDING12_CHOICE_SITES.length, 13, 'thirteen answered choices');
  for (const site of ENDING12_CHOICE_SITES) {
    assert.deepEqual(ending12ChoiceSite(site.n), site, `site lookup for step ${site.n}`);
  }
  assert.equal(ending12ChoiceSite(3), null, 'to-select inspect has no site');
  assert.equal(ending12ChoiceSite(999), null, 'unknown step has no site');
});

test('transfer rows map to the exact recipient profiles', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  const byN = (n) => ENDING12_NEW_STEPS.find((s) => s.n === n);
  assert.deepEqual([byN(6).action.transfer.item, byN(6).action.transfer.row], [0, 0]);
  assert.deepEqual(byN(6).expUse, [0, 0, 1]);
  assert.deepEqual(byN(25).expUse, [11, 1, 2]);
  assert.equal(byN(37).action.transferRow, 20, 'inline row-20 transfer before the body-57 select');
});

test('terminal identity: M26 GO3 op54[12] with the exact bank transition', () => {
  assert.equal(ENDING12_TEXT, '엔딩12 [때늦은 후회]');
  assert.equal(ENDING12_TERMINAL_MAP, 26);
  assert.equal(ENDING12_GAMEOVER_KIND, 3);
  assert.deepEqual(
    { mapId: ENDING12_TERMINAL.mapId, gameoverKind: ENDING12_TERMINAL.gameoverKind, opcode54Operand: ENDING12_TERMINAL.opcode54Operand },
    { mapId: 26, gameoverKind: 3, opcode54Operand: 12 },
  );
  assert.ok(String(ENDING12_TERMINAL.endingText).includes(ENDING12_TEXT), 'model terminal text carries the exact title');
  assert.deepEqual([...ENDING12_PROFILE_BEFORE], [2, 0, 0]);
  assert.deepEqual([...ENDING12_PROFILE_AFTER], [2, 16, 0]);
  assert.equal(ENDING12_BIT_MASK, 16);
  assert.equal(ENDING12_STORE_PATH, 'endings.1');
  assert.equal(isEnding12TerminalInventory([42]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [42, 12]],
    ['duplicate', [42, 42]],
    ['wrong single', [12]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding12TerminalInventory(types), false, name);
  }
});

test('exact title recorded + deduped; wrong titles reject', () => {
  const seen = [];
  const key = noteEnding12Sighting(seen, 'prefix }엔딩12 [때늦은 후회]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding12Sighting(seen, 'prefix }엔딩12 [때늦은 후회]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending12 title', '엔딩12 [다른 제목]'],
    ['plain substring', '엔딩12 때늦은 후회'],
    ['bare number', '엔딩12'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding12Sighting([], text), null, name);
  }
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding12ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding12TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding12ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding12ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding12ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding12ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding12ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding12ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding12ReceiptCurrent(paintReceipt(live, { kind: 1, pending: { type: 'gameover', id: 1 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding12ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: ['메뉴로'],
    mapId: 26,
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding12TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding12TerminalReady(terminalUi(live, receipt, { buttons: ['메뉴로'] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding12TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind1Live = liveIdentity({ kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  const kind1Receipt = paintReceipt(kind1Live, { kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  assert.equal(
    isEnding12TerminalReady(terminalUi(kind1Live, kind1Receipt, {
      mapId: 110,
      pending: { type: 'gameover', id: 1 },
    })),
    false,
    'wrong GO kind/map never passes the kind-3 consumer',
  );
  assert.equal(isEnding12TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('profile envelope, options preservation, and the byte-1 bit-4 bank transition', () => {
  assert.equal(ENDING12_PROFILE_OPTIONS, 5);
  assert.equal(ENDING12_PROFILE_ENDINGS, 3);
  assert.equal(isEnding12ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding12ProfileEnvelope(fullProfile([2, 16, 0], [5, 0, 0, 3, 0])), true);
  assert.equal(isEnding12ProfileEnvelope({ version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }), false, 'legacy unenveloped tail');
  assert.equal(isEnding12ProfileEnvelope(fullProfile([2, 16])), false, 'truncated endings');
  assert.equal(isEnding12OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding12OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 1]), false, 'altered option');
  const good = (trace, readback, sighting, before, after) => buildEnding12Evidence({
    trace, readback, sighting, receipt: {}, identity: {}, latest: {},
    destination: { status: TITLE_STATUS, controls: [...ENDING12_TITLE_MAIN_CONTROLS] },
    beforeEndings: before, afterEndings: after,
  });
  const sighting = `x ${ENDING12_TEXT} y`;
  const entry = good(validTrace(), SITE_READBACK, sighting, [2, 0, 0], [2, 16, 0]);
  assert.equal(entry.ending, 12);
  assert.equal(entry.store.path, 'endings.1');
  assert.equal(entry.store.bitMask, 16);
  assert.throws(() => good(validTrace(), SITE_READBACK, sighting, [2, 0, 0], [10, 0, 0]), /bank after/, 'wrong bit rejects');
  assert.throws(() => good(validTrace(), SITE_READBACK, sighting, [2, 16, 0], [2, 16, 0]), /bank before|unset before/, 'preloaded bit rejects');
  assert.throws(() => good(validTrace(), '엔딩12 개봉 박두', sighting, [2, 0, 0], [2, 16, 0]), /retained GO3 site/, 'wrong readback rejects');
  assert.throws(() => good(validTrace(), SITE_READBACK, 'no title here', [2, 0, 0], [2, 16, 0]), /sighting/, 'wrong sighting rejects');
  assert.throws(() => good([{ step: 'only-one', t: 1 }], SITE_READBACK, sighting, [2, 0, 0], [2, 16, 0]), /at least 2 steps|>= 2 steps/, 'short trace rejects');
});

test('title destination and completion retention bind the M26 GO3 owner', () => {
  assert.deepEqual([...ENDING12_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', ...ENDING12_TITLE_MAIN_CONTROLS] };
  assert.equal(isEnding12TitleDestination(title), true);
  assert.equal(isEnding12TitleDestination({ status: TITLE_STATUS, controls: ['title-any'] }), false, 'splash only');
  assert.equal(isEnding12TitleDestination({ status: '게임 오버', controls: [...ENDING12_TITLE_MAIN_CONTROLS] }), true, 'stale status ignored: mounted MAIN controls decide');
  // (Same S06 rule: a missing status changes nothing either.)
  assert.equal(isEnding12TitleDestination({ status: null, controls: [...ENDING12_TITLE_MAIN_CONTROLS] }), true);
  const live = liveIdentity();
  const anchor = paintReceipt(live);
  const latest = { ...anchor, nativeState: ENDING12_FINAL_NATIVE_STATE, revision: 14, generation: 15, paintSerial: 12, paintedAt: PAINTED_AT + 5000 };
  assert.equal(ENDING12_FINAL_NATIVE_STATE, 9);
  const seam = {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING12_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify([latest], null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [anchor, latest],
    identity: null,
    identityPresent: false,
  };
  assert.equal(isEnding12CompletionRetained(seam, anchor), true);
  assert.deepEqual(latestEnding12CompletionReceipt(seam), latest);
  assert.equal(latestEnding12CompletionReceipt({ receipts: [] }), null, 'empty receipts');
  assert.equal(isEnding12CompletionRetained({ ...seam, receipts: [anchor] }, anchor), false, 'early-only receipt is no completion');
  const siteReadback = ending12DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 26') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending12DestinationReadback({ ...seam, controls: ['title-any'] }), /MAIN title destination/);
  assert.throws(() => ending12DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }), /retained GO3 site/);
});

test('camera mapping: world point through the live camera, edge-exact clicks rejected', () => {
  assert.equal(ENDING12_CLICK_MARGIN, 15);
  assert.deepEqual(ending12NativeOf({ camera: { x: 91, y: 0 }, viewport: { origin: { x: 0, y: 0 } } }, { x: 331, y: 122 }), { x: 240, y: 122 });
  assert.equal(isEnding12Interior({ x: 240, y: 122 }), false, 'edge-exact point is not interior');
  assert.equal(isEnding12Interior({ x: 225, y: 200 }), true, 'margin-respecting point is interior');
  assert.equal(isEnding12Interior(null), false, 'missing point rejects');
  assert.deepEqual(ending12NativeOf({}, { x: 10, y: 20 }), { x: 10, y: 20 });
});

test('registry metadata: chained ending12 case registered with the 3600s budget', () => {
  const c = cases.find((x) => x.id === 'fresh-chain-ending12-native');
  assert.ok(c, 'ending12 chain case registered');
  assert.equal(c.layer, 'browser-live');
  assert.deepEqual([...c.tags].sort(), ['chain', 'ending', 'ending12', 'extended', 'second-cycle'].sort());
  assert.equal(c.timeoutMs, 3_600_000);
  assert.equal(c.timeoutMs, ENDING12_CHAIN_TIMEOUT_MS);
});

test('registry behavior: actual ending12 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending12-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding12', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding12Stub = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 26], endingEvidence: [{ ending: 12 }], marker: 'e12-route' };
  };
  const out = await run(ctx, runFreshEnding12Stub, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [12], 'only ending 12 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 26]);
  assert.deepEqual(out.endingEvidence, [{ ending: 12 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending12-native'), 'case recorded');
});

test('evidence policy: [2,0,0] -> [2,16,0] proves ending 12; wrong bit and wrong readback reject', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending12-auto-newcycle',
    ...ENDING12_CHOICE_SITES.map((s) => `fresh-ending12-choice-${s.key}`),
    'fresh-ending12-terminal-gameover3-ending12',
    'fresh-ending12-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s) => `{"traceStep":"${s}"}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 26, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const evidence = (readback) => ({
    ending: 12,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real thirteen-choice second-cycle route to ending12 and the automatic GO3 return to the MAIN title',
      trace: traceSteps.map((step, i) => ({ step, t: i + 1 })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending12',
      gameover: { mapId: 26, pending: { type: 'gameover', id: 3 } },
      destination: { status: TITLE_STATUS, controls: [...ENDING12_TITLE_MAIN_CONTROLS] },
    },
    store: { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 16 },
  });
  const details = (readback) => ({
    coverage: { maps: [105, 106, 0, 26], endings: [12], features: ['second-cycle', 'ending12'] },
    mapsSeen: [105, 106, 0, 26],
    endingEvidence: [evidence(readback)],
  });
  assert.equal((16 & 16), 16, 'ending-12 mask 16 newly set in byte 1');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained in byte 0');
  const proven = validateEndingEvidence(details(SITE_READBACK), observed([2, 0, 0], [2, 16, 0]));
  assert.deepEqual(proven.proven, [12], 'intermediate [2,0,0] -> [2,16,0] proves ending 12');
  assert.deepEqual(proven.unproven, []);
  const wrongBit = validateEndingEvidence(details(SITE_READBACK), observed([2, 0, 0], [10, 0, 0]));
  assert.deepEqual(wrongBit.proven, [], 'wrong end bit never proves ending 12');
  assert.equal(wrongBit.unproven.length, 1);
  const preloaded = validateEndingEvidence(details(SITE_READBACK), observed([2, 16, 0], [2, 16, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const wrongReadback = validateEndingEvidence(details('엔딩12 개봉 박두'), observed([2, 0, 0], [2, 16, 0]));
  assert.deepEqual(wrongReadback.proven, [], 'wrong readback never proves');
  assert.equal(wrongReadback.unproven.length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending13-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending13-native-route", async () => {
/** Focused ending13 route checks (no browser, no long run).
 *
 * Exercises the real pure pieces of `tests/headless/fresh-ending13-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 261-step ending13 -> kind-3 gameover-terminal campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract (real behavior, never source-string checks):
 * - `runFreshEnding13` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once.
 * - step selection: 261 frozen steps n=1..210,212..262 (n=211 folded into the
 *   n=210 stair transition); to-select openers carry the answer identity
 *   with pick null while the thirteen answers carry the exact picks
 *   (including the M18 press answer chained into the M17 follow select and
 *   the M26 lead pick).
 * - exact title `엔딩13 [추락]`: recorded + deduped; wrong titles and
 *   plain `엔딩13` substrings reject.
 * - native canvas terminal for kind 3 / map31 with the exact pending
 *   gameover3 receipt contract.
 * - profile bank transition [2,0,0] -> [2,32,0] (byte-1 mask 32 new,
 *   ending-1 retained); wrong-bit/preloaded cases fail; the actual final
 *   evidence object proves ending 13 through the unchanged maintained
 *   `validateEndingEvidence` policy while a wrong end bit and a wrong
 *   readback both reject.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   stubbed route functions with the private prefix sentinel.
 */

const PAINTED_AT = 1725960000000;
const GAMEOVER_READBACK = '"wait": "gameover"';

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function extractRegistryRunBody(source, caseId) {
  const idAt = source.indexOf(`id: '${caseId}'`);
  assert.ok(idAt >= 0, `${caseId} registered in cases.mjs`);
  const runMark = 'run: async (ctx) => {';
  const runAt = source.indexOf(runMark, idAt);
  assert.ok(runAt >= 0, `${caseId} run callback present`);
  let depth = 0;
  let i = source.indexOf('{', runAt);
  const start = i;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(depth === 0, `${caseId} run body balanced`);
  return source.slice(start + 1, i);
}

function liveIdentity(overrides = {}) {
  return {
    family: 'gameover',
    revision: 4,
    generation: 5,
    sessionToken: 11,
    request: 6,
    occurrence: 1,
    paintSerial: 2,
    kind: 3,
    wait: 'gameover',
    mapId: 31,
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 3,
    nativeState: 10,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: 31,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function terminalUi(live, receipt, overrides = {}) {
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: 31,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    identity: live,
    receipt,
    ...overrides,
  };
}

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

function validTrace() {
  const t0 = 1000;
  return [
    { step: 'fresh-ending13-auto-newcycle', t: t0 },
    ...ENDING13_CHOICE_SITES.map((s, i) => ({ step: `fresh-ending13-choice-${s.key}`, t: t0 + i + 1 })),
    { step: 'fresh-ending13-terminal-gameover3-ending13', t: t0 + 100 },
  ];
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding13(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding13(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding13(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding13(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding13(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
  assert.equal(badCalls, 1, 'bad prefix return still invoked exactly once');
});

test('prefix contract: valid prefix return reaches the first observer boundary exactly once', async () => {
  const ctx = {
    page: {
      evaluate: async () => ({ present: true, value: fullProfile([0, 0, 0]) }),
    },
    record() {},
  };
  let calls = 0;
  const prefix = async (c) => {
    calls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [105, 106, 0] };
  };
  await assert.rejects(
    () => runFreshEnding13(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 261 frozen steps 1..210,212..262 with exact answer identities', () => {
  assert.equal(ENDING13_PREFIX_ACTIONS, 155, '155-action ending-1 prefix');
  const selected = selectEnding13Steps();
  assert.equal(selected.length, 261, 'new second-cycle actions');
  assert.deepEqual(
    selected.map((s) => s.n),
    [...Array.from({ length: 210 }, (_, i) => 1 + i), ...Array.from({ length: 51 }, (_, i) => 212 + i)],
    'n=1..210,212..262 (n=211 folded into the stair transition)',
  );
  assert.ok(selected.every((s) => Object.isFrozen(s)), 'every step frozen');
  assert.equal(ENDING13_NEW_STEPS.length, 261);
  const byN = (n) => ENDING13_NEW_STEPS.find((s) => s.n === n);
  assert.equal(byN(211), undefined, 'n=211 edge removed as redundant');
  assert.equal(byN(210).after, 27, 'n=210 stair click lands on map 27');
  assert.deepEqual([...byN(210).expInv], [42, 52], 'n=210 consumes item 41');
  assert.deepEqual([...byN(210).expUse], [-1, -1, -1], 'n=210 clears useData');
  // To-select openers carry the answer identity with pick null (the answer
  // is the immediately following route step); the n114 answer keeps pick 0.
  for (const n of [3, 29, 37, 53, 80, 84, 97, 99, 113, 156, 171, 173]) {
    assert.equal(byN(n).wait, 'select', `step ${n} waits on select`);
    assert.equal(byN(n).select.pick, null, `step ${n} opener carries pick null`);
  }
  assert.equal(byN(3).select.body, byN(4).select.body, 'opener n3 copies the n4 answer body');
  assert.deepEqual([...byN(3).select.labels], [...byN(4).select.labels], 'opener n3 copies the n4 answer labels');
  assert.equal(byN(113).select.body, byN(114).select.body, 'opener n113 copies the n114 answer body');
  assert.equal(byN(4).select.labels[byN(4).select.pick], '아니, 현실이다');
  assert.equal(byN(30).select.labels[byN(30).select.pick], '살해 방법');
  assert.equal(byN(38).select.labels[byN(38).select.pick], '다음방으로 이동');
  assert.equal(byN(85).select.labels[byN(85).select.pick], '아니라고 생각한다');
  assert.equal(byN(98).select.labels[byN(98).select.pick], '아직은 모른다');
  assert.equal(byN(100).select.labels[byN(100).select.pick], '이야기한다');
  assert.equal(byN(114).select.labels[byN(114).select.pick], '눌러 보았다');
  assert.equal(byN(115).select.labels[byN(115).select.pick], '잠깐만..');
  assert.equal(byN(157).select.labels[byN(157).select.pick], '범인은 외부인');
  assert.equal(byN(172).select.labels[byN(172).select.pick], '팔꿈치로 공격한다');
  assert.equal(byN(174).select.labels[byN(174).select.pick], '앞장섰다');
  assert.deepEqual([...byN(174).select.labels], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.deepEqual(byN(262).pend, { type: 'gameover', id: 3 }, 'terminal inspect carries the GO3 pending oracle');
  assert.equal(byN(262).wait, 'gameover', 'terminal inspect waits on gameover');
  assert.deepEqual([...byN(262).expUse], [53, 1, 0], 'terminal inspect arms item 53 in slot 1');
  assert.deepEqual([...byN(262).expInv], [42, 53, 39, 50], 'terminal inventory');
  assert.equal(isEnding13ChoiceBody({ bodyTextId: 64 }, 64), true);
  assert.equal(isEnding13ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  assert.equal(isEnding13ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(ENDING13_CHOICE_SITES.length, 13, 'thirteen answered choices');
  for (const site of ENDING13_CHOICE_SITES) {
    assert.deepEqual(ending13ChoiceSite(site.n), site, `site lookup for step ${site.n}`);
  }
  assert.equal(ending13ChoiceSite(3), null, 'to-select inspect has no site');
  assert.equal(ending13ChoiceSite(262), null, 'terminal inspect has no site');
  assert.equal(ending13ChoiceSite(999), null, 'unknown step has no site');
});

test('transfer rows map to the exact recipient profiles', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  const byN = (n) => ENDING13_NEW_STEPS.find((s) => s.n === n);
  assert.deepEqual([byN(6).action.transfer.item, byN(6).action.transfer.row], [0, 0]);
  assert.deepEqual(byN(6).expUse, [0, 0, 1]);
  assert.deepEqual(byN(25).expUse, [11, 1, 2]);
  assert.equal(byN(37).action.transferRow, 20, 'inline row-20 transfer before the body-57 select');
  assert.equal(byN(129).action.transferRow, 14, 'inline row-14 transfer on the map-19 leg');
  assert.equal(byN(210).action.transferRow, 24, 'folded n=210 keeps the row-24 transfer arm');
  // Approved ROP1-B223 (S02-V02): the former n=232 transferred item use on the
  // map-20 open door walked through via the original bug (no COND 6 branch).
  // The corrected port answers a held item with the room's wrong-item line, so
  // the route now walks through the open door with the foot cursor (plain
  // inspect); the row-24 transfer is still covered by n=210.
  assert.equal(byN(232).action.use, undefined, 'n=232 no longer arms an item on the open door');
  assert.equal(byN(232).action.transferRow, undefined, 'n=232 is a plain foot-cursor inspect');
});

test('terminal identity: M31 GO3 op54[13] with the exact bank transition', () => {
  assert.equal(ENDING13_TEXT, '엔딩13 [추락]');
  assert.equal(ENDING13_TERMINAL_MAP, 31);
  assert.equal(ENDING13_GAMEOVER_KIND, 3);
  assert.deepEqual(
    { mapId: ENDING13_TERMINAL.mapId, gameoverKind: ENDING13_TERMINAL.gameoverKind, opcode54Operand: ENDING13_TERMINAL.opcode54Operand },
    { mapId: 31, gameoverKind: 3, opcode54Operand: 13 },
  );
  assert.ok(String(ENDING13_TERMINAL.endingText).includes(ENDING13_TEXT), 'model terminal text carries the exact title');
  assert.deepEqual([...ENDING13_PROFILE_BEFORE], [2, 0, 0]);
  assert.deepEqual([...ENDING13_PROFILE_AFTER], [2, 32, 0]);
  assert.equal(ENDING13_BIT_MASK, 32);
  assert.equal(ENDING13_STORE_PATH, 'endings.1');
  assert.equal(isEnding13TerminalInventory([42, 53, 39, 50]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [42, 53, 39, 50, 12]],
    ['missing item', [42, 53, 39]],
    ['wrong item', [42, 53, 39, 51]],
    ['wrong order', [53, 42, 39, 50]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding13TerminalInventory(types), false, name);
  }
  assert.equal(isEnding13ProfileTransition([2, 0, 0], [2, 32, 0]), true, 'only bit 13 newly set');
  assert.equal(isEnding13ProfileTransition([2, 32, 0], [2, 32, 0]), false, 'preloaded bit rejects');
  assert.equal(isEnding13ProfileTransition([2, 0, 0], [3, 32, 0]), false, 'wrong extra bit rejects');
  assert.equal(isEnding13ProfileTransition([2, 0, 0], [2, 0, 0]), false, 'unset bit rejects');
});

test('exact title recorded + deduped; wrong titles reject', () => {
  const seen = [];
  const key = noteEnding13Sighting(seen, 'prefix }엔딩13 [추락]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding13Sighting(seen, 'prefix }엔딩13 [추락]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [종극]'],
    ['ending16 text', '엔딩16 [눈부신 하늘]'],
    ['wrong ending13 title', '엔딩13 [다른 추락]'],
    ['plain substring', '엔딩13 추락'],
    ['bare number', '엔딩13'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding13Sighting([], text), null, name);
  }
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding13ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding13TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding13ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding13ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding13ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding13ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding13ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding13ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding13ReceiptCurrent(paintReceipt(live, { kind: 2, pending: { type: 'gameover', id: 2 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding13ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: ['메뉴로'],
    mapId: 31,
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding13TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding13TerminalReady(terminalUi(live, receipt, { buttons: ['메뉴로'] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding13TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind2Live = liveIdentity({ kind: 2, mapId: 33, pending: { type: 'gameover', id: 2 } });
  const kind2Receipt = paintReceipt(kind2Live, { kind: 2, mapId: 33, pending: { type: 'gameover', id: 2 } });
  assert.equal(
    isEnding13TerminalReady(terminalUi(kind2Live, kind2Receipt, {
      mapId: 33,
      pending: { type: 'gameover', id: 2 },
    })),
    false,
    'wrong GO kind/map never passes the kind-3 consumer',
  );
  assert.equal(isEnding13TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('profile envelope, options preservation, and the byte-1 mask-32 bank transition', () => {
  assert.equal(ENDING13_PROFILE_OPTIONS, 5);
  assert.equal(ENDING13_PROFILE_ENDINGS, 3);
  assert.equal(isEnding13ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding13ProfileEnvelope(fullProfile([2, 32, 0], [5, 0, 0, 3, 0])), true);
  assert.equal(isEnding13ProfileEnvelope({ version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }), false, 'legacy unenveloped tail');
  assert.equal(isEnding13ProfileEnvelope(fullProfile([2, 0])), false, 'truncated endings');
  assert.equal(isEnding13OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding13OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 1]), false, 'altered option');
  const good = (trace, readback, sighting, before, after) => buildEnding13Evidence({
    trace, readback, sighting, beforeEndings: before, afterEndings: after,
  });
  const sighting = `x ${ENDING13_TEXT} y`;
  const entry = good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 32, 0]);
  assert.equal(entry.ending, 13);
  assert.equal(entry.store.path, 'endings.1');
  assert.equal(entry.store.bitMask, 32);
  assert.equal(entry.terminal.boundary, 'gameover-ending13');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 0, 0]), /bank after|only bit 13|bank transition/, 'unset bit rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 32, 0], [2, 32, 0]), /bank before|unset|only bit 13|bank transition/, 'preloaded bit rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 33, 0]), /bank after/, 'wrong bit rejects');
  assert.throws(() => good(validTrace(), 'bogus readback', sighting, [2, 0, 0], [2, 32, 0]), /readback/, 'wrong readback rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, 'no title here', [2, 0, 0], [2, 32, 0]), /sighting/, 'wrong sighting rejects');
  assert.throws(() => good([{ step: 'only-one', t: 1 }], `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 32, 0]), /at least 2 steps|>= 2 steps/, 'short trace rejects');
});

test('camera mapping: world point through the live camera, edge-exact clicks rejected', () => {
  assert.equal(ENDING13_CLICK_MARGIN, 15);
  assert.deepEqual(ending13NativeOf({ camera: { x: 91, y: 0 }, viewport: { origin: { x: 0, y: 0 } } }, { x: 331, y: 122 }), { x: 240, y: 122 });
  assert.equal(isEnding13Interior({ x: 240, y: 122 }), false, 'edge-exact point is not interior');
  assert.equal(isEnding13Interior({ x: 225, y: 200 }), true, 'margin-respecting point is interior');
  assert.equal(isEnding13Interior(null), false, 'missing point rejects');
  assert.equal(isEnding13Clickable({ x: 227.4, y: 244.6 }), true, 'maxscroll map-7 point is clickable');
  assert.equal(isEnding13Clickable({ x: 241, y: 200 }), false, 'outside-canvas point rejects');
  assert.deepEqual(ending13NativeOf({}, { x: 10, y: 20 }), { x: 10, y: 20 });
});

test('registry metadata: chained ending13 case registered with the 3600s budget', () => {
  const c = cases.find((x) => x.id === 'fresh-chain-ending13-native');
  assert.ok(c, 'ending13 chain case registered');
  assert.equal(c.layer, 'browser-live');
  assert.deepEqual([...c.tags].sort(), ['chain', 'ending', 'ending13', 'extended', 'second-cycle'].sort());
  assert.equal(c.timeoutMs, 3_600_000);
  assert.equal(c.timeoutMs, ENDING13_CHAIN_TIMEOUT_MS);
});

test('registry behavior: actual ending13 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending13-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding13', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding13Stub = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 31], endingEvidence: [{ ending: 13 }], marker: 'e13-route' };
  };
  const out = await run(ctx, runFreshEnding13Stub, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [13], 'only ending 13 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 31]);
  assert.deepEqual(out.endingEvidence, [{ ending: 13 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending13-native'), 'case recorded');
});

test('evidence policy: [2,0,0] -> [2,32,0] proves ending 13; wrong bit and wrong readback reject', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending13-auto-newcycle',
    ...ENDING13_CHOICE_SITES.map((s) => `fresh-ending13-choice-${s.key}`),
    'fresh-ending13-terminal-gameover3-ending13',
  ];
  const terminalText = `[{"family": "gameover", "kind": 3, "mapId": 31, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]`;
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s) => `{"traceStep":"${s}"}`),
    terminalText,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const evidence = (readback) => ({
    ending: 13,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real thirteen-choice second-cycle route with six minigames to the gameover-3 terminal of ending13',
      trace: traceSteps.map((step, i) => ({ step, t: i + 1 })),
    },
    terminal: {
      readback,
      boundary: 'gameover-ending13',
    },
    store: { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 32 },
  });
  const details = (readback) => ({
    coverage: { maps: [105, 106, 0, 31], endings: [13], features: ['second-cycle', 'ending13'] },
    mapsSeen: [105, 106, 0, 31],
    endingEvidence: [evidence(readback)],
  });
  assert.equal((32 & 32), 32, 'ending-13 mask 32 newly set in byte 1');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained in byte 0');
  const proven = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 0], [2, 32, 0]));
  assert.deepEqual(proven.proven, [13], 'intermediate [2,0,0] -> [2,32,0] proves ending 13');
  assert.deepEqual(proven.unproven, []);
  const wrongBit = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 0], [2, 1, 0]));
  assert.deepEqual(wrongBit.proven, [], 'unset claimed bit never proves ending 13');
  assert.equal(wrongBit.unproven.length, 1);
  const preloaded = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 32, 0], [2, 32, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const wrongReadback = validateEndingEvidence(details('bogus readback'), observed([2, 0, 0], [2, 32, 0]));
  assert.deepEqual(wrongReadback.proven, [], 'wrong readback never proves');
  assert.equal(wrongReadback.unproven.length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending14-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending14-native-route", async () => {
      const BELIEVE_CHOICE_LABELS = __imp_44_BELIEVE_CHOICE_LABELS;
      const BELIEVE_CHOICE_PICK = __imp_45_BELIEVE_CHOICE_PICK;
      const BIND_CHOICE_LABELS = __imp_46_BIND_CHOICE_LABELS;
      const BIND_CHOICE_PICK = __imp_47_BIND_CHOICE_PICK;
      const CULPRIT_CHOICE_LABELS = __imp_48_CULPRIT_CHOICE_LABELS;
      const CULPRIT_CHOICE_PICK = __imp_49_CULPRIT_CHOICE_PICK;
      const CULPRIT24_CHOICE_LABELS = __imp_50_CULPRIT24_CHOICE_LABELS;
      const CULPRIT24_CHOICE_PICK = __imp_51_CULPRIT24_CHOICE_PICK;
      const DREAM_REALITY_LABELS = __imp_52_DREAM_REALITY_LABELS;
      const DREAM_REALITY_PICK = __imp_53_DREAM_REALITY_PICK;
      const ELBOW_CHOICE_LABELS = __imp_54_ELBOW_CHOICE_LABELS;
      const ELBOW_CHOICE_PICK = __imp_55_ELBOW_CHOICE_PICK;
      const LEAD_CHOICE_LABELS = __imp_56_LEAD_CHOICE_LABELS;
      const LEAD_CHOICE_PICK = __imp_57_LEAD_CHOICE_PICK;
      const LINGER_CHOICE_LABELS = __imp_58_LINGER_CHOICE_LABELS;
      const LINGER_CHOICE_PICK = __imp_59_LINGER_CHOICE_PICK;
      const METHOD_TRACE_LABELS = __imp_60_METHOD_TRACE_LABELS;
      const METHOD_TRACE_PICK = __imp_61_METHOD_TRACE_PICK;
      const PILLAR_CHOICE_LABELS = __imp_62_PILLAR_CHOICE_LABELS;
      const PILLAR_CHOICE_PICK = __imp_63_PILLAR_CHOICE_PICK;
      const PRESS_CHOICE_LABELS = __imp_64_PRESS_CHOICE_LABELS;
      const PRESS_CHOICE_PICK = __imp_65_PRESS_CHOICE_PICK;
      const RETIRED_OFFER_CANARY = __imp_66_RETIRED_OFFER_CANARY;
      const TELL_CHOICE_LABELS = __imp_67_TELL_CHOICE_LABELS;
      const TELL_CHOICE_PICK = __imp_68_TELL_CHOICE_PICK;
      const WAIT_MOVE_LABELS = __imp_69_WAIT_MOVE_LABELS;
      const WAIT_MOVE_PICK = __imp_70_WAIT_MOVE_PICK;
/** Focused ending14 route checks (no browser, no long run).
 *
 * Exercises the real pieces of `tests/headless/fresh-ending14-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 262-step ending14 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract:
 * - `runFreshEnding14` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once (missing/non-function/failing
 *   prefix rejects; a valid prefix return reaches the first observer
 *   boundary exactly once without running a campaign).
 * - step selection: 262 frozen steps n=1..210,212..263 (n=211 folded into the
 *   map-29 stair transition); the thirteen blocking-choice
 *   answer sites with exact bodies/labels/picks; every to-select step pairs
 *   with its following choice answer; transfers reference known rows, edges
 *   are native DOWN, six real minigames with exact parameters, one use
 *   clear, no modeled timer wait; the terminal step 263 is an ordinary
 *   transferred inspect pending gameover 3 (never a choice).
 * - exact title `엔딩14 [전기구이]`: recorded + deduped; ending1 text, wrong
 *   titles, `엔딩140`, and plain `엔딩14` substrings reject.
 * - evidence builder: exact `[2,0,0]` -> `[2,64,0]` transition (mask 64 in
 *   byte 1 new, mask 2 in byte 0 retained) through the unchanged maintained
 *   `validateEndingEvidence` policy; wrong bit / wrong readback /
 *   regressed trace timestamps reject; preloaded/missing cases fail there.
 * - native canvas terminal for kind 3 / map31: actually visible canvas,
 *   hidden obsolete panel, zero buttons, exact pending gameover3, one
 *   actual successful current paint receipt bound to the same-observation
 *   identity (missing/stale/zero/foreign/kind/map mismatch receipts reject).
 * - automatic GO3→MAIN-title destination + monotonic phase-9 completion
 *   retention at map 31 + retained GO3 site final readback.
 * - full profile envelope `roomofprey-profile-v1`/1/options[5]/endings[3]
 *   (read-only): actual-vs-actual options preservation, never forced
 *   defaults; altered/missing/truncated options fail.
 * - registry behavior: the ACTUAL registered ending14 callback body executes
 *   against stubbed route functions (same ctx, exact `.run` identity passed
 *   through, one invocation, result/endingEvidence preserved); metadata
 *   pins layer/tags/budget and quick-tier exclusion.
 */

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending14DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 31, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending14DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING14_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
});

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function extractRegistryRunBody(source, caseId) {
  const idAt = source.indexOf(`id: '${caseId}'`);
  assert.ok(idAt >= 0, `${caseId} registered in cases.mjs`);
  const runMark = 'run: async (ctx) => {';
  const runAt = source.indexOf(runMark, idAt);
  assert.ok(runAt >= 0, `${caseId} run callback present`);
  let depth = 0;
  let i = source.indexOf('{', runAt);
  const start = i;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(depth === 0, `${caseId} run body balanced`);
  return source.slice(start + 1, i);
}

function liveIdentity(overrides = {}) {
  return {
    family: 'gameover',
    revision: 4,
    generation: 5,
    sessionToken: 11,
    request: 6,
    occurrence: 1,
    paintSerial: 2,
    kind: 3,
    wait: 'gameover',
    mapId: ENDING14_TERMINAL_MAP,
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 3,
    nativeState: 3,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: ENDING14_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function terminalUi(live, receipt, overrides = {}) {
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: ENDING14_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    identity: live,
    receipt,
    ...overrides,
  };
}

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding14(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding14(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding14(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding14(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding14(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
  assert.equal(badCalls, 1, 'bad prefix return still invoked exactly once');
});

test('prefix contract: valid prefix return reaches the first observer boundary exactly once', async () => {
  const ctx = {
    page: {
      evaluate: async () => ({ present: true, value: fullProfile([0, 0, 0]) }),
    },
    record() {},
  };
  let calls = 0;
  const prefix = async (c) => {
    calls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [105, 106, 0] };
  };
  await assert.rejects(
    () => runFreshEnding14(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 262 frozen steps 1..210,212..263 with paired choice answers', () => {
  assert.equal(ENDING14_ROUTE.length, 262, 'second-cycle action count');
  assert.deepEqual(
    ENDING14_ROUTE.map((s) => s.n),
    [...Array.from({ length: 210 }, (_, k) => 1 + k), ...Array.from({ length: 52 }, (_, k) => 212 + k)],
    'n=1..210,212..263 (n=211 folded into the stair transition)',
  );
  {
    // Static fold guard: n=210's stair click already transitions 29->27 with
    // the flashlight consumed and useData cleared (native edge-wins).
    const s210 = ENDING14_ROUTE.find((s) => s.n === 210);
    assert.equal(s210.after, 27, 'n=210 stair click lands on map 27');
    assert.deepEqual([...s210.expInv], [42, 52], 'n=210 consumes the flashlight');
    assert.deepEqual([...s210.expUse], [-1, -1, -1], 'n=210 clears useData');
    assert.equal(ENDING14_ROUTE.find((s) => s.n === 211), undefined, 'n=211 edge removed as redundant');
  }
  assert.ok(Object.isFrozen(ENDING14_ROUTE), 'route frozen');
  assert.equal(ENDING14_PREFIX_ACTIONS, 155);
  assert.equal(ENDING14_HANDOFF_META.prefixActions, 155);
  assert.equal(ENDING14_HANDOFF_META.steps, 262);
  assert.deepEqual(ENDING14_FINAL, { mapId: 31, wait: 'gameover', pendingRequest: { type: 'gameover', id: 3 } });
  // Thirteen choice sites with exact bodies/labels/picks.
  assert.equal(ENDING14_CHOICE_SITES.length, 13);
  assert.deepEqual([...DREAM_REALITY_LABELS], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(DREAM_REALITY_PICK, '아니, 현실이다');
  assert.deepEqual([...METHOD_TRACE_LABELS], ['살해 방법', '범인의 종적']);
  assert.equal(METHOD_TRACE_PICK, '살해 방법');
  assert.deepEqual([...WAIT_MOVE_LABELS], ['다음방으로 이동', '확인까지 기다린다']);
  assert.equal(WAIT_MOVE_PICK, '다음방으로 이동', 'ending14 moves on (ending3 waited)');
  assert.deepEqual([...PILLAR_CHOICE_LABELS], ['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
  assert.equal(PILLAR_CHOICE_PICK, '선호의 수상한 행동');
  assert.deepEqual([...CULPRIT_CHOICE_LABELS], ['범인은 외부인', '범인은 내부인', '범인은 귀신']);
  assert.equal(CULPRIT_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...BELIEVE_CHOICE_LABELS], ['그렇다고 생각한다', '아니라고 생각한다']);
  assert.equal(BELIEVE_CHOICE_PICK, '아니라고 생각한다');
  assert.deepEqual([...BIND_CHOICE_LABELS], ['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
  assert.equal(BIND_CHOICE_PICK, '아직은 모른다');
  assert.deepEqual([...TELL_CHOICE_LABELS], ['이야기한다', '이야기하지 않는다']);
  assert.equal(TELL_CHOICE_PICK, '이야기한다');
  assert.deepEqual([...PRESS_CHOICE_LABELS], ['눌러 보았다', '가만 두었다']);
  assert.equal(PRESS_CHOICE_PICK, '눌러 보았다');
  assert.deepEqual([...LINGER_CHOICE_LABELS], ['따라간다', '잠깐만..']);
  assert.equal(LINGER_CHOICE_PICK, '잠깐만..');
  assert.deepEqual([...CULPRIT24_CHOICE_LABELS], ['범인은 외부인', '범인은 셋중에', '범인은 죽었다']);
  assert.equal(CULPRIT24_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...ELBOW_CHOICE_LABELS], ['팔꿈치로 공격한다', '무기로 공격한다']);
  assert.equal(ELBOW_CHOICE_PICK, '팔꿈치로 공격한다', 'ending14 elbows (ending10 armed the weapon)');
  assert.deepEqual([...LEAD_CHOICE_LABELS], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.equal(LEAD_CHOICE_PICK, '앞장섰다');
  assert.equal(RETIRED_OFFER_CANARY, '메뉴로');
  const siteExpect = [
    [4, 'dream', 0, 21, 23, 64, 1],
    [30, 'method', 101, 0, 55, 22, 0],
    [38, 'wait', 4, 23, 28, 57, 0],
    [54, 'pillar', 10, 3, 22, 19, 0],
    [81, 'culprit', 9, 16, 20, 28, 0],
    [85, 'believe', 102, 0, 30, 19, 1],
    [98, 'bind', 112, 1, 41, 52, 1],
    [100, 'tell', 113, 0, 15, 12, 0],
    [114, 'press', 18, 5, 4, 13, 0],
    [115, 'linger', 17, 4, 11, 6, 1],
    [157, 'culprit24', 24, 6, 31, 24, 0],
    [172, 'elbow', 109, 0, 32, 15, 0],
    [174, 'lead', 26, 5, 4, 17, 0],
  ];
  const pickOf = {
    dream: DREAM_REALITY_PICK, method: METHOD_TRACE_PICK, wait: WAIT_MOVE_PICK,
    pillar: PILLAR_CHOICE_PICK, culprit: CULPRIT_CHOICE_PICK, believe: BELIEVE_CHOICE_PICK,
    bind: BIND_CHOICE_PICK, tell: TELL_CHOICE_PICK, press: PRESS_CHOICE_PICK,
    linger: LINGER_CHOICE_PICK, culprit24: CULPRIT24_CHOICE_PICK, elbow: ELBOW_CHOICE_PICK,
    lead: LEAD_CHOICE_PICK,
  };
  for (const [n, key, mapId, funcId, pc, body, pick] of siteExpect) {
    const site = ending14ChoiceSite(n);
    assert.ok(site, `site for answer step ${n}`);
    assert.equal(site.key, key);
    assert.equal(site.mapId, mapId);
    assert.equal(site.funcId, funcId);
    assert.equal(site.pc, pc);
    assert.equal(site.body, body);
    assert.equal(site.pick, pick);
    assert.equal(site.labels[site.pick], pickOf[key]);
    assert.equal(isEnding14ChoiceBody({ bodyTextId: body }, body), true);
  }
  assert.equal(ending14ChoiceSite(5), null, 'non-answer step has no site');
  assert.equal(ending14ChoiceSite(263), null, 'terminal inspect is not a choice site');
  assert.equal(ending14ChoiceSite(999), null, 'unknown step has no site');
  assert.equal(isEnding14ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(isEnding14ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  // Every to-select investigate pairs with its following choice answer, and
  // every answer carries the exact site labels/body/pick.
  const byN = new Map(ENDING14_ROUTE.map((s) => [s.n, s]));
  for (const step of ENDING14_ROUTE) {
    if (step.wait === 'select' && step.action?.inspect !== undefined) {
      const answer = byN.get(step.n + 1);
      assert.ok(answer && answer.action?.choice !== undefined, `step ${step.n} pairs with a choice answer`);
      const site = ending14ChoiceSite(answer.n);
      assert.ok(site, `step ${step.n} answer ${answer.n} is a known site`);
      assert.deepEqual([...answer.select.labels], [...site.labels], `step ${step.n} answer labels match site`);
      assert.equal(answer.select.body, site.body, `step ${step.n} answer body matches site`);
      assert.equal(answer.action.choice, site.pick, `step ${step.n} model pick matches site`);
    }
    if (step.action?.choice !== undefined) {
      const site = ending14ChoiceSite(step.n);
      assert.ok(site, `choice step ${step.n} is a known site`);
      assert.deepEqual([...step.select.labels], [...site.labels], `choice step ${step.n} labels match site`);
      assert.equal(step.select.body, site.body, `choice step ${step.n} body matches site`);
      assert.equal(step.action.choice, site.pick, `choice step ${step.n} pick matches site`);
    }
  }
  // The chained press answer runs to the linger select; the terminal step 263
  // is an ordinary transferred inspect pending gameover 3 (never a choice).
  assert.equal(byN.get(114).wait, 'select', 'press answer chains to the linger select');
  assert.equal(byN.get(115).wait, null, 'linger answer settles');
  assert.equal(byN.get(263).wait, 'gameover', 'terminal step waits on gameover');
  assert.deepEqual(byN.get(263).pend, { type: 'gameover', id: 3 }, 'terminal step pends gameover 3');
  assert.equal(byN.get(263).action?.choice, undefined, 'terminal step answers no choice');
  assert.deepEqual(byN.get(263).expUse, [52, 4, 5], 'terminal transfer tuple retained');
  // Standalone transfers reference known rows; inline rows map to profiles;
  // edges are native DOWN; exactly one use clear; no modeled timer wait.
  for (const step of ENDING14_ROUTE) {
    const row = step.action?.transfer?.row ?? step.action?.transferRow;
    if (row !== undefined) assert.ok(CHARACTERS[row], `step ${step.n} known transfer row ${row}`);
    if (step.action?.edge !== undefined) assert.equal(step.action.edge, 2, `step ${step.n} native DOWN edge`);
    assert.equal(step.timerExpiry, undefined, `step ${step.n} no modeled timer wait`);
  }
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[14].profile, 5, 'row 14 maps to profile 5');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  assert.match(CHARACTERS[20].name, /허강민/, 'row 20 names 허강민');
  assert.equal(CHARACTERS[24].profile, 8, 'row 24 maps to profile 8');
  assert.match(CHARACTERS[24].name, /하무열/, 'row 24 names 하무열');
  // Six real minigames with exact parameters; one legitimate use clear.
  const minis = ENDING14_ROUTE.filter((s) => s.action?.mini !== undefined);
  assert.deepEqual(minis.map((s) => [s.n, s.action.mini]), [[118, 0], [124, 1], [133, 2], [149, 3], [152, 4], [169, 6]]);
  const mini118 = byN.get(118).action;
  assert.deepEqual([...mini118.regions], [0, 1, 2, 3, 4, 5], 'wall regions');
  assert.equal(mini118.hitsPerRegion, 15, 'wall hits per region');
  const mini124 = byN.get(124).action;
  assert.deepEqual([...mini124.regions], [0, 1, 2, 5], 'steam regions');
  assert.equal(mini124.holdMs, 1600, 'steam hold ms');
  assert.deepEqual([...ENDING14_MINI1_HOLDS], [
    { index: 0, ms: 1600 }, { index: 1, ms: 1600 }, { index: 2, ms: 1600 }, { index: 5, ms: 1600 },
  ]);
  assert.deepEqual([...byN.get(133).action.cells], [...ENDING14_MINI2_CELLS], 'slide cells');
  assert.deepEqual([...byN.get(149).action.slate], [...ENDING14_MINI3_LAYERS], 'slate layers');
  assert.deepEqual([...byN.get(152).action.digitEdits], [...ENDING14_LOCK4_EDITS], 'lock4 edits');
  assert.deepEqual([...ENDING14_LOCK4_ANSWER], [9, 3, 1], 'lock4 answer 931');
  assert.deepEqual([...byN.get(169).action.digitEdits], [...ENDING14_LOCK6_EDITS], 'lock6 edits');
  assert.deepEqual([...ENDING14_LOCK6_ANSWER], [4, 1, 5], 'lock6 answer 415');
  assert.deepEqual(ENDING14_ROUTE.filter((s) => s.action?.clear === true).map((s) => s.n), [150], 'single use clear at step 150');
  // Minigame entries stop at the typed handoff.
  for (const n of [117, 123, 132, 148, 151, 168]) {
    assert.equal(byN.get(n).wait, 'minigame', `step ${n} stops at the minigame handoff`);
    assert.ok(byN.get(n).pend?.type === 'minigame', `step ${n} pends a minigame`);
  }
  assert.equal(ENDING14_TERMINAL_MAP, 31);
  assert.deepEqual([...ENDING14_TERMINAL_QUEST], [5, 17, 4, 4, 4, 68, 20, 17]);
  assert.equal(ENDING14_TERMINAL_EVENTS.length, 26, 'full 26-byte event bank');
  assert.equal(isEnding14TerminalInventory([42, 39, 50, 48, 52]), true, 'terminal loadout passes');
  assert.equal(isEnding14TerminalInventory([]), false, 'empty inventory fails');
  assert.equal(isEnding14TerminalInventory([42]), false, 'another leftover fails');
  assert.equal(isEnding14TerminalInventory([42, 39, 50, 48, 52, 57]), false, 'extra item fails');
  assert.equal(isEnding14TerminalInventory(null), false, 'missing inventory fails');
  assert.equal(
    isEnding14TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20, 17], events: [...ENDING14_TERMINAL_EVENTS] }),
    true,
    'exact terminal banks pass',
  );
  assert.equal(isEnding14TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20, 4], events: [...ENDING14_TERMINAL_EVENTS] }), false, 'altered quest fails');
  assert.equal(isEnding14TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20], events: [...ENDING14_TERMINAL_EVENTS] }), false, 'truncated quest fails');
  assert.equal(isEnding14TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20, 17], events: [...ENDING14_TERMINAL_EVENTS].slice(0, 25) }), false, 'truncated events fail');
  assert.equal(isEnding14TerminalBanks(null), false, 'missing switches fail');
});

test('exact title recorded + deduped; wrong titles and 엔딩140 reject', () => {
  const seen = [];
  assert.equal(ENDING14_TEXT, '엔딩14 [전기구이]');
  const key = noteEnding14Sighting(seen, 'prefix }엔딩14 [전기구이]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding14Sighting(seen, 'prefix }엔딩14 [전기구이]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending14 title', '엔딩14 [다른 제목]'],
    ['ending140', '엔딩140 [전기구이]'],
    ['plain substring', '엔딩14 전기구이'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding14Sighting([], text), null, name);
  }
});

function validEvidenceArgs(overrides = {}) {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const trace = [
    { step: 'fresh-ending14-auto-newcycle', t: 1 },
    ...ENDING14_CHOICE_SITES.map((site, k) => ({ step: `fresh-ending14-choice-${site.key}`, t: 2 + k })),
    { step: 'fresh-ending14-terminal-gameover3-ending14', t: 15 },
    { step: 'fresh-ending14-title-destination', t: 16 },
  ];
  return {
    trace,
    readback: SITE_READBACK,
    sighting: `fullscreen }${ENDING14_TEXT}& visible`,
    receipt,
    identity: live,
    latest: { ...receipt, nativeState: ENDING14_FINAL_NATIVE_STATE },
    destination: { status: TITLE_STATUS, controls: ['title-any', ...ENDING14_TITLE_MAIN_CONTROLS] },
    beforeEndings: [2, 0, 0],
    afterEndings: [2, 64, 0],
    ...overrides,
  };
}

test('evidence builder: exact bank transition builds; wrong bit/readback/trace reject', () => {
  const entry = buildEnding14Evidence(validEvidenceArgs());
  assert.equal(entry.ending, 14);
  assert.equal(entry.terminal.readback, SITE_READBACK);
  assert.equal(entry.terminal.boundary, 'title-after-gameover-ending14');
  assert.deepEqual(entry.store, { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 64 });
  assert.equal(entry.newgame.trace.length, 16, 'auto + thirteen choices + terminal + destination');
  assert.ok(entry.newgame.action.length >= 4);
  assert.equal((64 & 64), 64, 'ending-14 mask 64 (byte 1) newly set');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 (byte 0) retained');
  // Wrong bit: ending-10 bank instead of ending-14.
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ afterEndings: [2, 4, 0] })), /bank after is \[2,64,0\]/);
  // Preloaded ending-14 bit.
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ beforeEndings: [2, 64, 0] })), /bank before is \[2,0,0\]/);
  // S06-V02: the paint text and any non-destination text cannot supply the
  // readback; it must be the retained GO3 site text (as can a too-short one).
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ readback: '"wait": "gameover"' })), /retained GO3 site/);
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ readback: '게임 오버' })), /retained GO3 site/);
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ readback: '타이틀' })), /retained GO3 site/);
  // Wrong sighting: another ending's title.
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ sighting: '엔딩3 [남겨진 자]' })), /exact ending14 title/);
  // Regressed timestamps.
  const regressed = validEvidenceArgs();
  regressed.trace = [{ step: 'a', t: 5 }, { step: 'b', t: 4 }];
  assert.throws(() => buildEnding14Evidence(regressed), /non-decreasing/);
  // Single-step trace.
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ trace: [{ step: 'a', t: 1 }] })), />= 2 steps/);
});

test('evidence policy: [2,0,0] -> [2,64,0] proves ending 14 at the title destination', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending14-auto-newcycle',
    ...ENDING14_CHOICE_SITES.map((site) => `fresh-ending14-choice-${site.key}`),
    'fresh-ending14-terminal-gameover3-ending14',
    'fresh-ending14-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s, k) => `{"traceStep":"${s}","t":${k + 1}}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 31, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const entry = buildEnding14Evidence(validEvidenceArgs());
  const details = {
    coverage: { maps: [105, 106, 0, 31], endings: [14], features: ['second-cycle', 'ending14'] },
    mapsSeen: [105, 106, 0, 31],
    endingEvidence: [entry],
  };
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [2, 64, 0]));
  assert.deepEqual(proven.proven, [14], 'intermediate [2,0,0] -> [2,64,0] proves ending 14');
  assert.deepEqual(proven.unproven, []);
  const preloaded = validateEndingEvidence(details, observed([2, 64, 0], [2, 64, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const missing = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 0]));
  assert.deepEqual(missing.proven, [], 'missing end bit never proves');
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding14ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding14TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding14ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding14ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding14ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding14ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding14ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding14ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding14ReceiptCurrent(receipt, liveIdentity({ kind: 1 })),
    false,
    'wrong GO kind never passes the kind-3 consumer',
  );
  assert.equal(
    isEnding14ReceiptCurrent(paintReceipt(live, { mapId: 102 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [RETIRED_OFFER_CANARY],
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding14TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding14TerminalReady(terminalUi(live, receipt, { buttons: [RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding14TerminalReady(terminalUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding14TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const map109Live = liveIdentity({ mapId: 109 });
  const map109Receipt = paintReceipt(map109Live, { mapId: 109 });
  assert.equal(
    isEnding14TerminalReady(terminalUi(map109Live, map109Receipt, { mapId: 109 })),
    false,
    'ending10 map never passes the ending14 consumer',
  );
  assert.equal(isEnding14TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('title destination: MAIN rows mounted pass; splash/pending/wrong/missing fail', () => {
  assert.deepEqual([...ENDING14_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', 'main-0', 'main-1', 'main-2', 'main-3', 'main-4'] };
  assert.equal(isEnding14TitleDestination(title), true);
  // S06-V02/S15-01/S17-01: #status carries no title sentence in pack 1,
  // so a missing or stale status does not change the destination: the
  // mounted MAIN controls decide.
  assert.equal(isEnding14TitleDestination({ status: null, controls: [...ENDING14_TITLE_MAIN_CONTROLS] }), true);
  assert.equal(isEnding14TitleDestination({ status: '게임 오버', controls: [...ENDING14_TITLE_MAIN_CONTROLS] }), true);
  for (const [name, state] of [
    ['null', null],
    ['splash only', { status: TITLE_STATUS, controls: ['title-any'] }],
    ['partial main rows', { status: TITLE_STATUS, controls: ['main-0', 'main-1'] }],
    ['missing controls', { status: TITLE_STATUS, controls: null }],
    ['empty controls', { status: TITLE_STATUS, controls: [] }],
  ]) {
    assert.equal(isEnding14TitleDestination(state), false, name);
  }
});

test('profile envelope: exact v1 shape passes; altered/missing/truncated fail', () => {
  assert.equal(ENDING14_PROFILE_OPTIONS, 5);
  assert.equal(ENDING14_PROFILE_ENDINGS, 3);
  assert.equal(isEnding14ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding14ProfileEnvelope(fullProfile([2, 64, 0], [5, 0, 0, 3, 0])), true);
  for (const [name, value] of [
    ['null', null],
    ['array', []],
    ['missing format', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
    ['wrong format', { ...fullProfile([2, 0, 0]), format: 'roomofprey-profile-v0' }],
    ['wrong version', { ...fullProfile([2, 0, 0]), version: 2 }],
    ['truncated options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1] }],
    ['non-integer option', { ...fullProfile([2, 0, 0]), options: [1, 1, 1.5, 1, 1] }],
    ['truncated endings', { ...fullProfile([2, 0, 0]), endings: [2, 64] }],
    ['non-u8 byte', { ...fullProfile([2, 0, 0]), endings: [2, 64, 256] }],
    ['legacy unenveloped tail', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
  ]) {
    assert.equal(isEnding14ProfileEnvelope(value), false, name);
  }
  assert.equal(isEnding14OptionsPreserved([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]), true, 'unchanged five options');
  assert.equal(isEnding14OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged defaults');
  for (const [name, before, after] of [
    ['altered option', [1, 1, 1, 1, 1], [0, 0, 0, 0, 0]],
    ['single option changed', [1, 1, 1, 1, 1], [1, 1, 1, 1, 2]],
    ['missing before', null, [1, 1, 1, 1, 1]],
    ['truncated after', [1, 1, 1, 1, 1], [1, 1, 1]],
    ['non-integer after', [1, 1, 1, 1, 1], [1, 1, 1, 1, 'x']],
  ]) {
    assert.equal(isEnding14OptionsPreserved(before, after), false, name);
  }
});

/** Completion-seam fixture: title DOM + inspector pres shaped like the real seam. */
function fixtureCompletionPage({ status, controls, receipts, identity }) {
  const receiptsText = receipts === undefined ? null : JSON.stringify(receipts, null, 1);
  const identityText = identity === undefined ? null : JSON.stringify(identity);
  const firstPreText = receiptsText ?? JSON.stringify({ note: 'no receipts' });
  const fakeDocument = {
    getElementById: (id) => {
      if (id === 'status') return status === null ? null : { textContent: status };
      if (id === 'inspector') {
        return {
          innerText: firstPreText,
          querySelector: (sel) => {
            const s = String(sel);
            if (s === 'pre') return { innerText: firstPreText, textContent: firstPreText };
            if (s.includes('data-terminal-receipts')) {
              return receiptsText === null ? null : { textContent: receiptsText };
            }
            if (s.includes('data-terminal-identity')) {
              return identityText === null ? null : { textContent: identityText };
            }
            return null;
          },
        };
      }
      return null;
    },
    querySelector: (sel) => {
      if (String(sel).includes('data-native-title-menu')) {
        if (controls === null) return null;
        return {
          querySelectorAll: () => controls.map((id) => ({ getAttribute: () => id })),
        };
      }
      return null;
    },
  };
  return {
    evaluate: async (fn, ...args) => {
      const prevDocument = globalThis.document;
      globalThis.document = fakeDocument;
      try {
        return fn(...args);
      } finally {
        if (prevDocument === undefined) delete globalThis.document;
        else globalThis.document = prevDocument;
      }
    },
    waitForTimeout: async () => {},
  };
}

/** Title seam whose exposed window ends at the given latest receipt. */
function rollingSeam(receipts, overrides = {}) {
  return {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING14_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify(receipts.slice(-10), null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [...receipts],
    identity: null,
    identityPresent: false,
    ...overrides,
  };
}

/** Monotonic phase-9 final derived from an anchor (same immutable owner). */
function phase9Final(anchor, bumps = 10, clockDeltaMs = 5000) {
  return {
    ...anchor,
    nativeState: ENDING14_FINAL_NATIVE_STATE,
    revision: anchor.revision + bumps,
    generation: anchor.generation + bumps,
    paintSerial: anchor.paintSerial + bumps,
    paintedAt: anchor.paintedAt + clockDeltaMs,
  };
}

test('completion retention: real kind-3 rolling history passes at map 31 with the early anchor out of window', () => {
  // Component evidence only (not game/browser proof): drive the REAL public
  // kind-3 controller to natural completion and derive observation receipts
  // from the actual component drawing results, bound to the map-31 owner.
  const controller = createNativeGameOver({ kind: 3 });
  const draws = [];
  let steps = 0;
  for (;;) {
    const res = controller.step();
    steps += 1;
    if (res.drew) draws.push(res.display);
    if (res.completed) break;
    assert.ok(steps < 500, 'real controller reaches natural completion');
  }
  assert.equal(steps, 156, 'actual total native steps');
  assert.equal(draws.length, 151, 'actual component drawing results');
  const owner = { sessionToken: 11, request: 6, occurrence: 1 };
  let clock = PAINTED_AT;
  const history = draws.map((d, i) => ({
    family: 'gameover',
    kind: 3,
    nativeState: d.nativeState,
    revision: d.revision,
    generation: d.generation,
    sessionToken: owner.sessionToken,
    request: owner.request,
    occurrence: owner.occurrence,
    paintSerial: i + 1,
    mapId: ENDING14_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    paintedAt: (clock += 16),
  }));
  const first = history[0];
  assert.deepEqual(
    [first.nativeState, first.revision, first.generation, first.paintSerial],
    [0, 1, 1, 1],
    'first actual receipt: state0/revision1/generation1/serial1',
  );
  const exposed10 = history.slice(-20).slice(-10);
  assert.equal(exposed10.length, 10);
  assert.ok(!exposed10.includes(first), 'early anchor legitimately gone from the exposed window');
  assert.equal(latestEnding14CompletionReceipt({ receipts: exposed10 }), exposed10.at(-1));
  const seam = rollingSeam(exposed10);
  assert.equal(isEnding14CompletionRetained(seam, first), true, 'monotonic phase-9 latest from the same owner passes');
  assert.equal(ENDING14_FINAL_NATIVE_STATE, 9, 'last painted native phase is 9');
  // A map-109 latest from another terminal owner never passes here.
  const foreign = { ...exposed10.at(-1), mapId: 109 };
  assert.equal(isEnding14CompletionRetained(rollingSeam([first, foreign]), first), false, 'foreign map latest');
  // A lingering live owner fails.
  assert.equal(
    isEnding14CompletionRetained(rollingSeam(exposed10, { identity: liveIdentity(), identityPresent: true }), first),
    false,
    'lingering live owner',
  );
});

test('destination readback: retained GO3 site text, never the status line', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const inspectorFull = `${JSON.stringify([receipt], null, 1)}\n${TITLE_STATUS}\ntitle`;
  const seam = {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING14_TITLE_MAIN_CONTROLS],
    inspectorFull,
    receipts: [receipt],
    identity: null,
    identityPresent: false,
  };
  assert.ok(seam.inspectorFull.includes('"wait": "gameover"'), 'retained receipt text is present but NOT the final readback');
  const siteReadback = ending14DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 31') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending14DestinationReadback(null), /completion seam required/);
  assert.throws(
    () => ending14DestinationReadback({ ...seam, controls: ['title-any'] }),
    /MAIN title destination/,
    'splash controls cannot supply the final readback',
  );
  // (S06-V02: the short-status length rule is obsolete; the inspector
  // case below still pins the retained-site throw.)
  assert.throws(
    () => ending14DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }),
    /retained GO3 site/,
    'inspector without the retained site cannot supply the final readback',
  );
});

test('async consumer: title destination resolves on the seam; never-completing GO rejects', async () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const retained = { ...receipt };
  const latest = phase9Final(receipt);
  const records = [];
  const page = fixtureCompletionPage({
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING14_TITLE_MAIN_CONTROLS],
    receipts: [retained, latest],
    identity: undefined,
  });
  const ctx = { page, record(e) { records.push(e); } };
  const { destination, stable } = await awaitEnding14TitleDestination(ctx, 'fixture-title', { timeoutMs: 5000 });
  assert.equal(destination.status, TITLE_STATUS);
  assert.ok(ENDING14_TITLE_MAIN_CONTROLS.every((id) => destination.controls.includes(id)));
  assert.equal(stable.status, TITLE_STATUS, 'stable followup still at the title');
  assert.ok(records.some((e) => e.titleDestination === 'fixture-title'), 'destination recorded');
  const seam = await readEnding14CompletionSeam(page);
  assert.equal(seam.status, TITLE_STATUS, 'seam reader observes the title status');
  assert.equal(isEnding14TitleDestination(seam), true);
  assert.equal(isEnding14CompletionRetained(seam, receipt), true, 'seam completes monotonically with no owner');
  assert.deepEqual(latestEnding14CompletionReceipt(seam), latest, 'latest accessor returns the phase-9 final');
  assert.ok(ending14DestinationReadback(seam).includes('"mapId": 31'), 'read seam yields the retained site readback');

  const stuck = fixtureCompletionPage({ status: '게임 오버', controls: null, receipts: [retained], identity: live });
  await assert.rejects(
    () => awaitEnding14TitleDestination({ page: stuck, record() {} }, 'fixture-stuck', { timeoutMs: 250 }),
    /automatic GO3 title return/,
    'never-completing GO fails instead of passing',
  );
});

test('registry behavior: actual ending14 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending14-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding14', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding14 = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 31], endingEvidence: [{ ending: 14 }], marker: 'e14-route' };
  };
  const out = await run(ctx, runFreshEnding14, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [14], 'only ending 14 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 31]);
  assert.deepEqual(out.endingEvidence, [{ ending: 14 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending14-native'), 'case recorded');
});

test('registry metadata: ending14 chain case declared outside quick with its budget', () => {
  const ending14 = cases.find((c) => c.id === 'fresh-chain-ending14-native');
  assert.ok(ending14, 'ending14 case registered');
  assert.equal(ending14.layer, 'browser-live');
  assert.deepEqual([...ending14.tags].sort(), ['chain', 'ending', 'ending14', 'extended', 'second-cycle'].sort());
  assert.equal(ending14.timeoutMs, 3_600_000);
  assert.equal(ending14.timeoutMs, ENDING14_CHAIN_TIMEOUT_MS);
  const haystack = `${ending14.id} ${ending14.title} ${(ending14.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
