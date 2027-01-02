/** Fresh chained ending17 route (SCENARIOS owner, tracked).
 *
 * Second-cycle continuation after the caller's earned fresh-ending1 prefix:
 * 316 authored MODEL actions (steps 1..206,208..317 of
 * `.analysis/claude/routes/ending-17.json` folded to n=1..316, mechanically
 * transcribed frozen into
 * `tests/headless/fresh-ending17-data.mjs`; no runtime `.analysis` read; replay
 * `node .analysis/claude/routes/replay-ending-17.mjs` exits 0 with 316 steps)
 * through maps 0..50 (plus 101/102/112/113/116), with six real minigames
 * (wall mini0, steam mini1, slide mini2, slate mini3 exit, lock mini4 931,
 * lock mini6 415) and eighteen exact choices, ending at the typed gameover-3
 * terminal on map 50 with the exact visible `엔딩17 [까만 방]` sighting and
 * profile `[2,0,0]` -> `[2,0,2]` (bit 17 = byte 2 mask 2).
 *
 * Terminal site (model-verified): M50/F9 byte 80 op54[17], game-over kind 3.
 * The terminal is a CHOICE (not an inspect): the n=313 investigate opens the
 * select on map 50, chained answers n=314 (pick 0) and n=315 (pick 2) stay in
 * the select, and the n=316 pick (option 1, body 104) fires gameover-3. The
 * route answers the terminal choice with a real option pick, then drains
 * DIRECTLY into the typed gameover-3 boundary on map 50 (never acknowledges
 * past it before evidence capture) and proves ending 17 with boundary
 * `gameover-ending17` and the gameover readback, exactly as the runner
 * ending-evidence contract allows. No title-return observation: the route
 * stops at the GO3 boundary like the proven fresh-ending2-native choice
 * terminal, so the GO3 title-destination helpers from the ending-16 template
 * are dropped here (that template left them unused too).
 *
 * Steps 1..173 are action-identical to the browser-proven ending12 steps, so
 * their world points are reused verbatim from fresh-ending12-data.mjs
 * (notably map 7 event 8 -> (337.4,147.6), event 5 -> (147.8,137.8)); steps
 * 174..316 keep the model points behind the stall-accepting
 * ensureInteriorViewport camera nudge (copied verbatim from
 * fresh-ending6-route.mjs), except the 8-step audit applying browser-proven
 * first-chapter/fresh-ending1 points for unambiguous (map,event) keys:
 * n177/183/221 (26,2), n182/209/220 (25,3), n218 (22,2), n219 (24,2).
 * The n=206 stair carries the replay-only `edgeWin` marker from the data
 * module. Browser-live hardening (2026-12-03) delivers it through the native
 * DOWN edge: contact the stair, hand off the flashlight to row 24/profile 8,
 * then one real Numpad5 confirm crosses 29->27 with the flashlight consumed.
 * Every late item step passes slotIndexOf(step.inv, id) as the slot hint
 * (duplicate `칩` names). The wall minigame uses the shared native
 * breakWallMini0 key path; ensureInteriorViewport waits for camera/input
 * settle, and the map-7 door aligns the native contact before confirm.
 *
 * Rules honored here: node assert + Playwright page API via existing helpers
 * only; every gameplay step is browser-live via real DOM/canvas input;
 * ?inspect=1 snapshots are observation only; no seed / checkpoint / profile
 * writes, no flag / map / inventory writes, no VM / session API calls, no
 * injected state, no fake timer / minigame success, no direct game API /
 * event dispatch, no hidden legacy controls. The caller passes the current
 * native prefix as `runFreshEnding1`.
 */


import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkNativeCursorContact,
  hitTest,
  NativeCursorInput,
} from '../../src/packs/rop1/application/player-actions.js';
import {
  checkpointShot,
  eventBit,
  inventoryTypes,
  needSnapshot,
  poll,
  snapshotIdle,
  snapKey,
  statusText,
  switch2bit,
} from './helpers.mjs';
import {
  armItemUse,
  awaitMinigameClose,
  awaitTerminalGameoverKindUi,
  breakWallMini0,
  chooseExactOption,
  clearUseViaEscape,
  clickPopupControl,
  combinePair,
  confirmTransferByRow,
  disassembleByName,
  driveEdgeToMap,
  driveLockDigits,
  driveMini1Steam,
  driveMini2Slide,
  driveMini3Slate,
  driveToGameoverBoundary,
  driveToIdle,
  focusGame,
  investigateWorldLegal,
  investigateWorldToSelect,
  isTerminalGameoverKindReady,
  minigameConfirm,
  minigameText,
  noteTerminalSighting,
  openTransfer,
  popupControls,
  requireMinigamePanel,
  slotIndexOf,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING17_NEW_STEPS, ENDING17_PREFIX_ACTIONS } from './fresh-ending17-data.mjs';
import { APPROVED_CHOICE_LABEL_CORRECTIONS } from '../../src/packs/rop1/application/vm.js';

/** Declared approved label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS in src/game/vm.js): shipped -> served; labels without a declared correction stay verbatim. */
function servedChoiceLabels(mapId, shippedLabels) {
  return shippedLabels.map((label) => {
    const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.find(
      (c) => c.mapId === mapId && c.shipped === label,
    );
    return declared ? declared.served : label;
  });
}

/** Exact ending17 fullscreen text (`}엔딩17 [까만 방]&`). */
export const ENDING17_TEXT = '엔딩17 [까만 방]';

/** Terminal map for ending 17 (kind-3 GO site). */
export const ENDING17_TERMINAL_MAP = 50;

/** Terminal gameover kind for ending 17. */
export const ENDING17_GAMEOVER_KIND = 3;

/** Profile bank transition for ending 17 (bit 17 = byte 2 mask 2). */
export const ENDING17_PROFILE_BEFORE = Object.freeze([2, 0, 0]);
export const ENDING17_PROFILE_AFTER = Object.freeze([2, 0, 2]);
export const ENDING17_BIT_MASK = 2;
export const ENDING17_STORE_PATH = 'endings.2';

/** Declared chained-route default run budget: the full ending1 prefix
 * (~15-30min) plus the real automatic next-cycle entry and the 316-step
 * ending17 second-cycle route (six real minigames, eighteen exact choices,
 * maps 0..50 plus 101/102/112/113/116) — 250+ browser actions after the
 * prefix, the longest second-cycle route on this branch, so 3_600_000
 * (written reason: this second-cycle route has 250+ actions after the
 * ~15-minute ending-1 prefix, instead of the usual 2_400_000). */
export const ENDING17_CHAIN_TIMEOUT_MS = 3_600_000;

/** Terminal quest/event banks (model-verified raw arrays). */
export const ENDING17_TERMINAL_QUEST = Object.freeze([0, 0, 0, 0, 0, 68, 0, 17, 1, 4]);
export const ENDING17_TERMINAL_EVENTS = Object.freeze([0, 0, 0, 0, 0, 254, 79, 255, 243, 255, 255, 255, 255, 160, 255, 33, 178, 191, 31, 192, 127, 2, 1, 128, 250, 1]);

/**
 * The eighteen blocking-choice answer sites (transcribed from the `select`
 * identities in .analysis/claude/routes/ending-17.json; no runtime
 * `.analysis` dependency). `n` is the ANSWER step; the matching to-select
 * investigate is the immediately preceding route step (except chained
 * answers: n114 answers the map-18 select and stays in the map-17 select
 * answered by n115; n251 answers the map-31 select and stays in the select
 * answered by n252; n314 answers the map-50 select and stays in the select
 * answered by n315, which stays in the select answered by the n316
 * terminal). Late sites carry no funcId/pc in the model json, so only
 * mapId/body/labels bind there. `key` names the recorded trace step. The
 * n316 terminal IS an answered choice (pick 1 fires gameover-3), so it
 * carries a site; the choice branch below diverts it to the terminal drain.
 */
export const ENDING17_CHOICE_SITES = Object.freeze([
  Object.freeze({ n: 4, key: 'dream', mapId: 0, funcId: 21, pc: 23, body: 64, labels: Object.freeze(['이건 꿈이다', '아니, 현실이다']), pick: 1 }),
  Object.freeze({ n: 30, key: 'method', mapId: 101, funcId: 0, pc: 55, body: 22, labels: Object.freeze(['살해 방법', '범인의 종적']), pick: 0 }),
  Object.freeze({ n: 38, key: 'wait', mapId: 4, funcId: 23, pc: 28, body: 57, labels: Object.freeze(['다음방으로 이동', '확인까지 기다린다']), pick: 0 }),
  Object.freeze({ n: 54, key: 'pillar', mapId: 10, funcId: 3, pc: 22, body: 19, labels: Object.freeze(['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']), pick: 0 }),
  Object.freeze({ n: 81, key: 'culprit', mapId: 9, funcId: 16, pc: 20, body: 28, labels: Object.freeze(['범인은 외부인', '범인은 내부인', '범인은 귀신']), pick: 0 }),
  Object.freeze({ n: 85, key: 'believe', mapId: 102, funcId: 0, pc: 30, body: 19, labels: Object.freeze(['그렇다고 생각한다', '아니라고 생각한다']), pick: 1 }),
  Object.freeze({ n: 98, key: 'bind', mapId: 112, funcId: 1, pc: 41, body: 52, labels: Object.freeze(['선호를 결박한다', '아직은 모른다', '사실 내가 범인']), pick: 1 }),
  Object.freeze({ n: 100, key: 'tell', mapId: 113, funcId: 0, pc: 15, body: 12, labels: Object.freeze(['이야기한다', '이야기하지 않는다']), pick: 0 }),
  Object.freeze({ n: 114, key: 'press', mapId: 18, funcId: 5, pc: 4, body: 13, labels: Object.freeze(['눌러 보았다', '가만 두었다']), pick: 0 }),
  Object.freeze({ n: 115, key: 'follow', mapId: 17, funcId: 4, pc: 11, body: 6, labels: Object.freeze(['따라간다', '잠깐만..']), pick: 1 }),
  Object.freeze({ n: 157, key: 'suspect', mapId: 24, funcId: 6, pc: 31, body: 24, labels: Object.freeze(['범인은 외부인', '범인은 셋중에', '범인은 죽었다']), pick: 0 }),
  Object.freeze({ n: 172, key: 'elbow', mapId: 109, funcId: 0, pc: 32, body: 15, labels: Object.freeze(['팔꿈치로 공격한다', '무기로 공격한다']), pick: 0 }),
  Object.freeze({ n: 174, key: 'lead', mapId: 26, funcId: null, pc: null, body: 17, labels: Object.freeze(['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']), pick: 0 }),
  Object.freeze({ n: 251, key: 'cipher', mapId: 31, funcId: null, pc: null, body: 8, labels: Object.freeze(['알파벳 HS', '알파벳 SY', '한자 사생결단']), pick: 1 }),
  Object.freeze({ n: 252, key: 'dakcho', mapId: 31, funcId: null, pc: null, body: 107, labels: Object.freeze(['네', '닥쵸']), pick: 1 }),
  Object.freeze({ n: 314, key: 'secret', mapId: 50, funcId: null, pc: null, body: 18, labels: Object.freeze(['태현의 비밀', '무열의 비밀']), pick: 0 }),
  Object.freeze({ n: 315, key: 'secret-quit', mapId: 50, funcId: null, pc: null, body: 18, labels: Object.freeze(['태현의 비밀', '무열의 비밀', '그만둔다']), pick: 2 }),
  Object.freeze({ n: 316, key: 'face', mapId: 50, funcId: null, pc: null, body: 104, labels: Object.freeze(['잘생겼겠지', '못생긴게 당연']), pick: 1 }),
]);

/** Minigame constants (model-verified schedules). */
export const ENDING17_MINI1_HOLDS = Object.freeze([
  Object.freeze({ index: 0, ms: 1600 }),
  Object.freeze({ index: 1, ms: 1600 }),
  Object.freeze({ index: 2, ms: 1600 }),
  Object.freeze({ index: 5, ms: 1600 }),
]);
export const ENDING17_MINI2_CELLS = Object.freeze([7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8]);
export const ENDING17_MINI3_LAYERS = Object.freeze([
  Object.freeze({ layer: 0, left: 77, up: 103 }),
  Object.freeze({ layer: 1, left: 69, up: 95 }),
  Object.freeze({ layer: 2, left: 23, up: 49 }),
]);
export const ENDING17_MINI4_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'down', count: 1 }),
  Object.freeze({ index: 1, dir: 'up', count: 3 }),
  Object.freeze({ index: 2, dir: 'up', count: 1 }),
]);
export const ENDING17_MINI4_ANSWER = Object.freeze([9, 3, 1]);
export const ENDING17_MINI6_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'up', count: 4 }),
  Object.freeze({ index: 1, dir: 'up', count: 1 }),
  Object.freeze({ index: 2, dir: 'up', count: 5 }),
]);
export const ENDING17_MINI6_ANSWER = Object.freeze([4, 1, 5]);

/**
 * Pure choice-site lookup (testable): the answer site for route step n, or
 * null when n answers no blocking choice.
 */
export function ending17ChoiceSite(n) {
  return ENDING17_CHOICE_SITES.find((s) => s.n === n) ?? null;
}

/**
 * Pure new-step selection (testable): exactly the entries with
 * `n` in 1..206,208..317 folded to n=1..316 (316 total; n=207 removed as
 * redundant) in route order. Throws on an empty table.
 */
export function selectEnding17Steps(steps = ENDING17_NEW_STEPS) {
  const list = Array.isArray(steps) ? steps : [...steps];
  assert.ok(list.length > 0, 'selectEnding17Steps: step table is empty');
  return [...list].sort((a, b) => a.n - b.n);
}

/**
 * Record one visible ending17-text sighting with duplicate suppression.
 * Pure (testable): keyed on the EXACT title `엔딩17 [까만 방]`.
 */
export function noteEnding17Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩17 \[까만 방\]/);
}

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * source body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding17ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the verified tail performs no
 * inventory write from the n=313 select opener through the n=316 terminal
 * choice (items 42/48/52/39/49/40 held), so the terminal inventory must read
 * exactly ordered [42, 48, 52, 39, 49, 40].
 */
export function isEnding17TerminalInventory(types) {
  return Array.isArray(types) && types.length === 6
    && types[0] === 42 && types[1] === 48 && types[2] === 52
    && types[3] === 39 && types[4] === 49 && types[5] === 40;
}

/**
 * Pure receipt check (testable): delegates to the maintained native
 * paint-receipt contract in routes.mjs.
 */
export function isEnding17ReceiptCurrent(receipt, live) {
  if (!receipt || typeof receipt !== 'object') return false;
  if (!live || typeof live !== 'object') return false;
  if (live.kind !== 3) return false;
  return isTerminalGameoverKindReady(
    {
      canvasVisible: true,
      panelVisible: false,
      buttons: [],
      mapId: live.mapId,
      wait: live.wait,
      pending: live.pending,
      identity: live,
      receipt,
    },
    { expectId: 3, mapId: live.mapId },
  );
}

/**
 * Pure ending17 terminal readiness (testable): fixed to the M50 / kind 3
 * site (choice-fired gameover).
 */
export function isEnding17TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.mapId !== ENDING17_TERMINAL_MAP) return false;
  return isTerminalGameoverKindReady(ui, { expectId: 3, mapId: ENDING17_TERMINAL_MAP });
}

/** Read one localStorage key (observation only, never a write). */
async function readStoreKey(page, key) {
  return page.evaluate((k) => {
    try {
      const raw = window.localStorage.getItem(k);
      if (raw === null) return { present: false };
      return { present: true, value: JSON.parse(raw) };
    } catch (error) {
      return { present: true, parseError: String(error) };
    }
  }, key);
}

export const ENDING17_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING17_PROFILE_VERSION = 1;
export const ENDING17_PROFILE_OPTIONS = 5;
export const ENDING17_PROFILE_ENDINGS = 3;

export function isEnding17ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING17_PROFILE_FORMAT) return false;
  if (value.version !== ENDING17_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING17_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING17_PROFILE_ENDINGS) return false;
  if (!value.endings.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return false;
  return true;
}

export function isEnding17OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING17_PROFILE_OPTIONS || afterOptions.length !== ENDING17_PROFILE_OPTIONS) return false;
  if (!beforeOptions.every((v) => Number.isInteger(v))) return false;
  if (!afterOptions.every((v) => Number.isInteger(v))) return false;
  return beforeOptions.every((v, i) => v === afterOptions[i]);
}

/**
 * Pure profile bank transition check for ending 17 (testable): bit 17 newly
 * set in byte 2 ([2,0,0] -> [2,0,2]), ending-1 bit retained, every other bit
 * preserved. A wrong bit, a preloaded bit 17, or any unexpected appearance is
 * false, never a pass.
 */
export function isEnding17ProfileTransition(beforeBytes, afterBytes) {
  const valid = (bank) => (
    Array.isArray(bank) && bank.length === 3
    && bank.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)
  );
  if (!valid(beforeBytes) || !valid(afterBytes)) return false;
  if ((beforeBytes[2] & 2) !== 0) return false;
  if ((afterBytes[2] & 2) !== 2) return false;
  if ((afterBytes[2] & ~2) !== (beforeBytes[2] & ~2)) return false;
  if (afterBytes[0] !== beforeBytes[0] || afterBytes[1] !== beforeBytes[1]) return false;
  return true;
}

/**
 * Pure ending17 evidence builder (testable): constructs the single runner
 * `endingEvidence` entry for ending 17 and enforces the exact contract bits
 * that the runner re-validates independently. Throws (never a pass) when:
 * the trace has fewer than 2 steps, a step is empty, timestamps regress,
 * the readback is not the observed gameover inspector line
 * (`'"wait": "gameover"'`, >= 8 chars, verbatim in the captured terminal
 * text), the sighting misses the exact ending17 title, or the bank
 * transition is not exactly `[2,0,0]` -> `[2,0,2]` (ending-17 mask 2 in
 * byte 2 newly set, ending-1 mask 2 in byte 0 retained).
 */
export function buildEnding17Evidence({
  trace, readback, sighting, beforeEndings, afterEndings,
}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending17: evidence trace needs >= 2 steps');
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending17: trace step non-empty');
    assert.ok(Number.isFinite(entry.t), 'ending17: trace timestamp finite');
  }
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i].t >= trace[i - 1].t, 'ending17: trace timestamps non-decreasing');
  }
  assert.ok(
    typeof readback === 'string' && readback.includes('"wait": "gameover"') && readback.trim().length >= 8,
    'ending17: readback must be the observed gameover inspector line',
  );
  assert.ok(
    typeof sighting === 'string' && sighting.includes(ENDING17_TEXT),
    'ending17: sighting must carry the exact ending17 title',
  );
  assert.deepEqual([...beforeEndings], [...ENDING17_PROFILE_BEFORE], 'ending17: bank before is [2,0,0]');
  assert.deepEqual([...afterEndings], [...ENDING17_PROFILE_AFTER], 'ending17: bank after is [2,0,2]');
  assert.ok(isEnding17ProfileTransition(beforeEndings, afterEndings), 'ending17: bank transition sets only bit 17');
  return {
    ending: 17,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real eighteen-choice second-cycle route with six minigames to the choice-fired kind-3 terminal of ending17',
      trace: trace.map((entry) => ({ step: entry.step, t: entry.t })),
    },
    terminal: {
      readback,
      boundary: 'gameover-ending17',
    },
    store: { key: 'roomofprey.profile', path: ENDING17_STORE_PATH, encoding: 'native-ending-bank', bitMask: ENDING17_BIT_MASK },
  };
}
function tupleOf(snap) {
  return [...(snap.useData ?? [])];
}

/** Assert the model-observed native event + keyword banks on a result snapshot. */
function assertStepBanks(snap, step, label) {
  for (const [id, want] of Object.entries(step.obsEvents ?? {})) {
    assert.equal(eventBit(snap, Number(id)), want, `${label}: event ${id}`);
  }
  for (const [id, want] of Object.entries(step.obsKeywords ?? {})) {
    assert.equal(switch2bit(snap, 'keywords', Number(id)), want, `${label}: keyword ${id}`);
  }
}

function assertStepPending(snap, step, label) {
  assert.deepEqual(snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending request`);
}

function mergeMapsSeen(mapsSeen, extra) {
  for (const m of extra ?? []) if (!mapsSeen.includes(m)) mapsSeen.push(m);
}

/** Map a world point through the CURRENT camera (pure, testable). */
export function ending17NativeOf(snap, world) {
  const camera = snap?.camera ?? { x: 0, y: 0 };
  const origin = snap?.viewport?.origin ?? { x: 0, y: 0 };
  return { x: world.x - camera.x + origin.x, y: world.y - camera.y + origin.y };
}

export const ENDING17_CLICK_MARGIN = 15;

export function isEnding17Interior(native, margin = ENDING17_CLICK_MARGIN) {
  if (!native || typeof native !== 'object') return false;
  if (!Number.isFinite(native.x) || !Number.isFinite(native.y)) return false;
  return native.x >= margin && native.x <= 240 - margin
    && native.y >= 52 + margin && native.y <= 348 - margin;
}

/**
 * Pure clickable-canvas predicate (testable): native point anywhere inside
 * the canvas box the shared `worldToBrowser` driver accepts for a click
 * (240 wide, playable y 52..348). Wider than the interior margin above: a
 * max-scroll edge point can be clickable without being interior.
 */
export function isEnding17Clickable(native) {
  if (!native || typeof native !== 'object') return false;
  if (!Number.isFinite(native.x) || !Number.isFinite(native.y)) return false;
  return native.x >= 0 && native.x <= 240
    && native.y >= 52 && native.y <= 348;
}

/**
 * Pure viewport-stall predicate (testable): a TRUE stall needs BOTH the
 * camera AND the cursor pinned across one keypress (the cursor clamped at
 * its min/max AND the camera not panning). Camera-unchanged-but-cursor-moved
 * is NOT a stall: on a wide map the camera only pans once the cursor reaches
 * the viewport edge, so early keypresses move the cursor without moving the
 * camera — keep pressing toward the target in that case.
 */
export function isEnding17ViewportStalled(prevCamera, camera, prevCursor, cursor) {
  if (!prevCamera || !camera || !prevCursor || !cursor) return false;
  if (typeof prevCamera.x !== 'number' || typeof prevCamera.y !== 'number') return false;
  if (typeof camera.x !== 'number' || typeof camera.y !== 'number') return false;
  if (typeof prevCursor.x !== 'number' || typeof prevCursor.y !== 'number') return false;
  if (typeof cursor.x !== 'number' || typeof cursor.y !== 'number') return false;
  return camera.x === prevCamera.x && camera.y === prevCamera.y
    && cursor.x === prevCursor.x && cursor.y === prevCursor.y;
}

/**
 * Nudge the camera with real arrow keys until the world point maps to the
 * canvas interior (observation + genuine input only, never a state write).
 * The shared investigate drivers then take their direct-click path instead
 * of the edge-exact reveal click.
 *
 * Camera-stall acceptance: on wide maps the camera can only scroll to
 * `viewport.maxscroll`, so a far-edge hotspot can never reach the interior
 * margin even though it is clickable (e.g. map 7 at full scroll maps world
 * (337.4,147.6) to native (227.4,244.6): inside [0,240]x[52,348] but past
 * the 226 interior edge). When a keypress leaves BOTH the camera x/y AND
 * the cursor x/y unchanged from the previous snapshot, the point cannot be
 * brought further interior: accept it when it is within the clickable
 * canvas bound (so the caller clicks the exact point) and throw loudly
 * only when it is genuinely outside that bound even at the stall. While
 * the cursor is still moving (or the camera still panning), keep pressing
 * toward the target up to the 80-iteration cap. The 80-iteration cap
 * applies the same clickable-bound acceptance as a final guard.
 */
export async function ensureInteriorViewport(ctx, world, mapId, label) {
  const { page } = ctx;
  await focusGame(ctx, `${label}:focus`);
  // Wait for each camera pan to settle so the following room input uses the
  // rendered viewport (native Pack 1 drops a menu key while
  // cursorCameraTarget is active: the arm after a wide-map pan otherwise
  // finds the notebook still closed).
  const readSettled = (stage) => poll(page, async () => {
    const snap = await needSnapshot(page, stage);
    assert.ok(snapshotIdle(snap), `${label}: room must be idle for camera nudge (wait=${snap.wait})`);
    assert.equal(snap.mapId, mapId, `${label}: expected map ${mapId}, on ${snap.mapId}`);
    const ok = snap.cursorCameraTarget == null && snap.nativeCursorInput?.key == null;
    return { ok, value: snap, detail: JSON.stringify({ target: snap.cursorCameraTarget, key: snap.nativeCursorInput?.key }) };
  }, { timeoutMs: 5_000, intervalMs: 50, describe: `${stage}: settled room input` });
  let prevCamera = null;
  let prevCursor = null;
  for (let i = 0; i < 80; i++) {
    const snap = await readSettled(`${label}:nudge-${i}`);
    const native = ending17NativeOf(snap, world);
    if (isEnding17Interior(native)) {
      ctx.record({ cameraNudge: label, steps: i, native, camera: { ...snap.camera } });
      return { steps: i, native };
    }
    const camera = snap.camera ?? { x: 0, y: 0 };
    const cursor = snap.cursor ?? { x: 0, y: 0 };
    if (isEnding17ViewportStalled(prevCamera, camera, prevCursor, cursor)) {
      if (isEnding17Clickable(native)) {
        ctx.record({ cameraNudge: label, steps: i, native, camera: { ...snap.camera }, stalled: true });
        return { steps: i, native, stalled: true };
      }
      throw new Error(
        `${label}: point unreachable: outside clickable canvas at max camera `
        + `(native=${native.x.toFixed(1)},${native.y.toFixed(1)})`,
      );
    }
    prevCamera = { x: camera.x, y: camera.y };
    prevCursor = { x: cursor.x, y: cursor.y };
    const m = ENDING17_CLICK_MARGIN;
    let key;
    if (native.x > 240 - m) key = 'ArrowRight';
    else if (native.x < m) key = 'ArrowLeft';
    else if (native.y > 348 - m) key = 'ArrowDown';
    else key = 'ArrowUp';
    const far = Math.max(Math.abs(native.x - 120), Math.abs(native.y - 200)) > 30;
    if (far) await page.keyboard.down('Shift');
    await page.keyboard.press(key);
    if (far) await page.keyboard.up('Shift');
    await page.waitForTimeout(200);
  }
  const snap = await readSettled(`${label}:nudge-final`);
  const native = ending17NativeOf(snap, world);
  if (isEnding17Clickable(native)) {
    ctx.record({ cameraNudge: label, steps: 80, native, camera: { ...snap.camera }, capped: true });
    return { steps: 80, native, stalled: true };
  }
  throw new Error(
    `${label}: point unreachable: outside clickable canvas at max camera `
    + `(native=${native.x.toFixed(1)},${native.y.toFixed(1)})`,
  );
}

/**
 * Drive the native session cursor onto an exact world point with real arrow
 * keys (observation-guided, never a state write). Native speeds, proved by
 * the keyboard-cursor case: 5 per tap, 9 fast with Shift. Every iteration
 * re-observes the snapshot: the room must stay idle on the same map, else
 * this throws loudly instead of dispatching from an unverified position.
 * Stops within 4px per axis (fixed 5px steps cannot land exactly from every
 * start); the caller asserts the reached neighborhood.
 */
async function driveCursorToWorld(ctx, world, label, { maxSteps = 200 } = {}) {
  const { page } = ctx;
  const startMap = (await needSnapshot(page, `${label}:cursor-start`)).mapId;
  for (let i = 0; i < maxSteps; i++) {
    const snap = await needSnapshot(page, `${label}:cursor-${i}`);
    assert.ok(snapshotIdle(snap), `${label}: room busy during cursor drive (wait=${snap.wait})`);
    assert.equal(snap.mapId, startMap, `${label}: map changed during cursor drive`);
    const dx = world.x - snap.cursor.x;
    const dy = world.y - snap.cursor.y;
    if (Math.abs(dx) <= 4 && Math.abs(dy) <= 4) {
      ctx.record({ cursorOnTarget: label, steps: i, cursor: { ...snap.cursor } });
      return { steps: i, cursor: { ...snap.cursor } };
    }
    const far = Math.max(Math.abs(dx), Math.abs(dy)) > 30;
    let key;
    if (Math.abs(dx) >= Math.abs(dy)) key = dx > 0 ? 'ArrowRight' : 'ArrowLeft';
    else key = dy > 0 ? 'ArrowDown' : 'ArrowUp';
    if (far) await page.keyboard.down('Shift');
    await page.keyboard.press(key);
    if (far) await page.keyboard.up('Shift');
    await page.waitForTimeout(150);
  }
  throw new Error(`${label}: cursor never reached (${world.x},${world.y}) within ${maxSteps} keys`);
}

/**
 * Read-only native-contact aim support for the far-right map-7 door.
 * These helpers only choose where a real Numpad5 confirm is dispatched; they
 * never write game/storage state or bypass the native contact check.
 */
let nativeSceneAssets = null;
function sceneAssets() {
  if (nativeSceneAssets === null) {
    const read = (name) => JSON.parse(readFileSync(
      new URL(`../../public/assets/${name}.json`, import.meta.url), 'utf8',
    ));
    nativeSceneAssets = {
      maps: new Map(read('maps').maps.map((map) => [map.id, map])),
      sprites: new Map(read('sprites').sprites.map((sprite) => [sprite.name, sprite])),
    };
  }
  return nativeSceneAssets;
}

function nativeContactTarget(snapshot, point, eventId) {
  const { maps, sprites } = sceneAssets();
  const map = maps.get(snapshot.mapId);
  if (!map) return null;
  const x = Math.round(point.x);
  const y = Math.round(point.y);
  const live = {
    ...snapshot,
    cursor: { ...snapshot.cursor, x, y },
    useData: [...snapshot.useData],
  };
  const input = new NativeCursorInput();
  input.visualMode = live.useData[0] >= 0 ? 'item' : 'examine';
  try {
    const hit = hitTest({ x: point.x, y: point.y }, live, map, sprites);
    const contact = checkNativeCursorContact(input, live, map, sprites, { checkEdge: true });
    return { hit, contact, x, y };
  } catch {
    return null;
  }
}

/**
 * Align the native cursor with the intended contact after a keyboard cursor
 * drive. The 4px cursor tolerance can leave an armed item's icon rect just
 * outside a narrow hotspot. Search nearby integer points for a live contact
 * that names the exact event, then move with real arrow keys one step at a
 * time and re-observe until the contact matches. Keyboard-only; never writes
 * state or bypasses the native contact check.
 */
async function alignCursorContact(ctx, eventId, label, { maxSteps = 8, radius = 12 } = {}) {
  const { page } = ctx;
  for (let step = 0; step < maxSteps; step++) {
    const snap = await poll(page, async () => {
      const live = await needSnapshot(page, `${label}:observe-${step}`);
      assert.ok(snapshotIdle(live), `${label}: room must stay idle while aligning contact (wait=${live.wait})`);
      const settled = live.cursorCameraTarget == null && live.nativeCursorInput?.key == null;
      return { ok: settled, value: live, detail: JSON.stringify({ target: live.cursorCameraTarget, key: live.nativeCursorInput?.key }) };
    }, { timeoutMs: 3_000, intervalMs: 50, describe: `${label}: contact input settle` });
    const contact = snap.nativeCursorInput?.contact;
    if (contact?.hit?.eventId === eventId) {
      ctx.record({ cursorContact: label, eventId, hit: contact.hit, cursor: { ...snap.cursor }, steps: step });
      return contact;
    }
    const cursor = snap.cursor ?? { x: 0, y: 0 };
    let best = null;
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const target = nativeContactTarget(snap, { x: cursor.x + dx, y: cursor.y + dy }, eventId);
        if (target?.hit?.eventId !== eventId || target?.contact?.hit?.eventId !== eventId) continue;
        const distance = dx * dx + dy * dy;
        if (!best || distance < best.distance) best = { dx, dy, distance };
      }
    }
    assert.ok(best, `${label}: no nearby native-contact point for event ${eventId} at cursor ${cursor.x},${cursor.y}`);
    const key = Math.abs(best.dx) >= Math.abs(best.dy)
      ? (best.dx > 0 ? 'ArrowRight' : 'ArrowLeft')
      : (best.dy > 0 ? 'ArrowDown' : 'ArrowUp');
    await page.keyboard.press(key);
    await page.waitForTimeout(200);
  }
  throw new Error(`${label}: cursor contact never hit event ${eventId}`);
}

/**
 * Drain real dialogue/popups until the blocking select mounts (never a
 * world click: the select chains directly off an answered choice, e.g.
 * step 114 press -> body-6 follow). Room idle, minigame, gameover, credits,
 * or blocked instead of the choice throw loudly.
 */
export async function drainDialogueToSelect(ctx, label, { timeoutMs = 300000, intervalMs = 50 } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
  let steps = 0;
  const start = Date.now();
  const noteMap = (mapId) => {
    if (mapId !== null && mapId !== undefined && mapsSeen[mapsSeen.length - 1] !== mapId) {
      mapsSeen.push(mapId);
    }
  };
  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: step budget exceeded after ${steps} steps without reaching the choice`);
    }
    const snap = await needSnapshot(page, label);
    noteMap(snap.mapId);
    if (snap.error || snap.wait === 'blocked') {
      const detail = snap.error ?? { message: 'session blocked' };
      throw new Error(`${label}: halt boundary at map ${snap.mapId}: ${detail.message ?? 'blocked'}`);
    }
    if (snap.wait === 'select') {
      const options = (snap.select?.options ?? []).map((o) => o.labelText ?? o.questId).join('/');
      ctx.record({ drainToSelect: label, options, steps, mapsSeen });
      return { stopped: 'select', snap, mapsSeen, steps };
    }
    if (snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`${label}: BLOCKED at ${snap.wait} handoff instead of the expected choice [map ${snap.mapId}]`);
    }
    if (snapshotIdle(snap)) {
      throw new Error(`${label}: reached room idle on map ${snap.mapId} instead of the expected choice`);
    }
    if (snap.wait === 'dialogue') {
      const identity = `${snap.mapId}:${snap.funcId}:${snap.dialogue?.profileId ?? ''}:${snap.dialogue?.textId ?? ''}`;
      const fresh = await needSnapshot(page, `${label}:dialogue-commit`);
      noteMap(fresh.mapId);
      const freshIdentity = `${fresh.mapId}:${fresh.funcId}:${fresh.dialogue?.profileId ?? ''}:${fresh.dialogue?.textId ?? ''}`;
      if (fresh.wait !== 'dialogue' || freshIdentity !== identity) continue;
      await page.keyboard.press('Enter');
      steps += 1;
      await page.waitForTimeout(intervalMs);
      continue;
    }
    if (snap.wait === 'popup') {
      const controls = await popupControls(page);
      if (controls.acquire || controls.nativeEnter) {
        await clickPopupControl(page, controls);
        steps += 1;
        await page.waitForTimeout(intervalMs);
        continue;
      }
      await page.waitForTimeout(25);
      continue;
    }
    await page.waitForTimeout(intervalMs);
  }
}

/** Real wall-break minigame 0 with the shared native key path. */
async function driveWallMini0(ctx, label) {
  const { page } = ctx;
  await requireMinigamePanel(ctx, label);
  const mgText = await minigameText(page);
  assert.match(mgText, /약한 벽을 망치로 부수고 탈출하라/, `${label}: wall instruction`);
  await minigameConfirm(ctx, `${label}:instructions`);
  const successText = await breakWallMini0(ctx, label);
  ctx.record({ caseStep: `${label}:wall-success`, text: successText });
  await minigameConfirm(ctx, `${label}:result`);
  await awaitMinigameClose(ctx, label);
}

/**
 * Run the fresh chained ending17 continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-17 evidence metadata for the wrapper
 *   to register (no registration here).
 */
export async function runFreshEnding17(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding17: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding17: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;
  assert.equal(ENDING17_PREFIX_ACTIONS, 155, 'ending17: 155-action prefix');
  assert.equal(ENDING17_NEW_STEPS.length, 316, 'ending17: 316 new second-cycle actions');
  assert.deepEqual(
    ENDING17_NEW_STEPS.map((s) => s.n),
    Array.from({ length: 316 }, (_, i) => 1 + i),
    'ending17: new steps are contiguous n=1..316 (n=207 edge folded into n=206, later steps renumbered)',
  );
  assert.equal(ENDING17_NEW_STEPS[0].n, 1, 'ending17: new steps start at n=1');
  assert.equal(ENDING17_NEW_STEPS[ENDING17_NEW_STEPS.length - 1].n, 316, 'ending17: new steps end at n=316');
  {
    // Static fold guard: n=206's stair click already transitions 29->27 with
    // the flashlight consumed and useData cleared (native edge-wins).
    const s206 = ENDING17_NEW_STEPS.find((s) => s.n === 206);
    assert.equal(s206.after, 27, 'ending17: n=206 lands on map 27');
    assert.deepEqual([...s206.expInv], [42, 52], 'ending17: n=206 consumes the flashlight');
    assert.deepEqual([...s206.expUse], [-1, -1, -1], 'ending17: n=206 clears useData');
  }

  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding17: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending17: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending17: intermediate profile parses');
  assert.equal(isEnding17ProfileEnvelope(storeMid.value), true, 'ending17: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [...ENDING17_PROFILE_BEFORE], 'ending17: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending17-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending17:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending17: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending17: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending17: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding17ProfileEnvelope(storeCycle.value), true, 'ending17: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [...ENDING17_PROFILE_BEFORE], 'ending17: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding17OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending17: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending17-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending17-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  const opening = await driveToIdle(ctx, { label: 'ending17-opening-settle' });
  mergeMapsSeen(mapsSeen, opening.mapsSeen);
  assert.ok(opening.mapsSeen.includes(105), `ending17: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending17: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending17: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending17: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending17-map0-idle');
  ctx.record({ caseStep: 'ending17-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const tChoices = {};
  const traceStepFor = (site) => `fresh-ending17-choice-${site.key}`;
  let terminalResult = null;

  for (const step of ENDING17_NEW_STEPS) {
    const label = `fe17-${step.n}`;
    const before = () => needSnapshot(page, `${label}:before`);

    if (step.action.transfer && step.action.inspect === undefined) {
      const { item, row } = step.action.transfer;
      const snap = await before();
      assert.equal(snap.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(snap), [...step.inv], `${label}: inventory before transfer`);
      assert.deepEqual(tupleOf(snap), [...step.useBefore], `${label}: useData before transfer`);
      const entry = CHARACTERS[row];
      assert.ok(entry, `${label}: known character row ${row}`);
      assert.equal(entry.profile, step.expUse[2], `${label}: row ${row} maps to profile ${step.expUse[2]}`);
      const slot = inventoryTypes(snap).indexOf(item);
      assert.ok(slot >= 0, `${label}: item ${item} present for transfer`);
      assert.equal(slot, step.expUse[1], `${label}: transfer slot`);
      await openTransfer(ctx, ITEM_NAMES[item], `${label}:open`, slotIndexOf(step.inv, item));
      const done = await confirmTransferByRow(ctx, row, `${label}:confirm`, [...step.expUse]);
      assert.deepEqual(tupleOf(done.snap), [...step.expUse], `${label}: transfer tuple`);
      assert.deepEqual(inventoryTypes(done.snap), [...step.expInv], `${label}: inventory after transfer`);
      assert.equal(done.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assertStepBanks(done.snap, step, label);
      assertStepPending(done.snap, step, label);
      ctx.record({ transferStep: label, row, name: entry.name, tuple: tupleOf(done.snap) });
      continue;
    }
    if (step.action.combine) {
      const [a, b] = step.action.combine;
      const snap = await before();
      assert.equal(snap.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(snap), [...step.inv], `${label}: inventory before combine`);
      assert.deepEqual(tupleOf(snap), [...step.useBefore], `${label}: useData before combine`);
      const done = await combinePair(ctx, ITEM_NAMES[a], ITEM_NAMES[b], label, [...step.expInv], [slotIndexOf(step.inv, a), slotIndexOf(step.inv, b)]);
      assert.deepEqual(tupleOf(done), [...step.expUse], `${label}: useData after combine`);
      assert.equal(done.mapId, step.after, `${label}: after map ${step.after}`);
      assertStepBanks(done, step, label);
      assertStepPending(done, step, label);
      ctx.record({ combineStep: label, pair: [a, b], inventory: inventoryTypes(done) });
      continue;
    }
    if (step.action.disassemble !== undefined) {
      const snap = await before();
      assert.equal(snap.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(snap), [...step.inv], `${label}: inventory before disassemble`);
      assert.deepEqual(tupleOf(snap), [...step.useBefore], `${label}: useData before disassemble`);
      const done = await disassembleByName(ctx, ITEM_NAMES[step.action.disassemble], label, [...step.expInv], slotIndexOf(step.inv, step.action.disassemble));
      assert.deepEqual(tupleOf(done), [...step.expUse], `${label}: useData after disassemble`);
      assert.equal(done.mapId, step.after, `${label}: after map ${step.after}`);
      assertStepBanks(done, step, label);
      assertStepPending(done, step, label);
      ctx.record({ disassembleStep: label, item: step.action.disassemble, inventory: inventoryTypes(done) });
      continue;
    }
    if (step.action.edge !== undefined) {
      assert.equal(step.action.edge, 2, `${label}: route edge is native DOWN edge 2`);
      const snap = await before();
      assert.equal(snap.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(snap), [...step.inv], `${label}: inventory before edge`);
      assert.deepEqual(tupleOf(snap), [...step.useBefore], `${label}: useData before edge`);
      const settled = await driveEdgeToMap(ctx, step.after, label, step.mapId);
      assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after edge`);
      assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after edge`);
      assertStepBanks(settled.snap, step, label);
      assertStepPending(settled.snap, step, label);
      mergeMapsSeen(mapsSeen, settled.mapsSeen);
      ctx.record({ edgeStep: label, afterMap: settled.snap.mapId });
      continue;
    }
    if (step.action.clear === true) {
      const snap = await before();
      assert.equal(snap.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(tupleOf(snap), [...step.useBefore], `${label}: useData before clear`);
      await clearUseViaEscape(ctx, label);
      const after = await needSnapshot(page, `${label}:after`);
      assert.deepEqual(tupleOf(after), [...step.expUse], `${label}: useData cleared`);
      assert.deepEqual(inventoryTypes(after), [...step.expInv], `${label}: inventory kept`);
      assertStepBanks(after, step, label);
      continue;
    }
    if (step.action.mini !== undefined) {
      const id = step.action.mini;
      const snap = await before();
      assert.equal(snap.mapId, step.mapId, `${label}: on map ${step.mapId} for mini${id}`);
      assert.deepEqual(inventoryTypes(snap), [...step.inv], `${label}: inventory before mini${id}`);
      if (id === 0) {
        await driveWallMini0(ctx, label);
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini0`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini0`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe17-mini0-success');
        continue;
      }
      if (id === 1) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /뜨거운 김을 쐬어/, `${label}: steam instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini1Steam(ctx, label, { holds: [...ENDING17_MINI1_HOLDS] });
        await minigameConfirm(ctx, `${label}:result`);
        await awaitMinigameClose(ctx, label);
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini1`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini1`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe17-mini1-success');
        continue;
      }
      if (id === 2) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /흩어진 블[록럭]을 순서대로 배열하라/, `${label}: slide instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini2Slide(ctx, label, { cells: [...ENDING17_MINI2_CELLS] });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini2`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini2`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe17-mini2-success');
        continue;
      }
      if (id === 3) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /문장 안에 숨겨진 힌트를 찾아라/, `${label}: slate instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini3Slate(ctx, label, { layers: [...ENDING17_MINI3_LAYERS] });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini3`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini3`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe17-mini3-return');
        continue;
      }
      if (id === 4 || id === 6) {
        const edits = id === 4 ? [...ENDING17_MINI4_EDITS] : [...ENDING17_MINI6_EDITS];
        const answer = id === 4 ? [...ENDING17_MINI4_ANSWER] : [...ENDING17_MINI6_ANSWER];
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /세 ?자리 숫자로 된 암호를 입력하라/, `${label}: lock instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveLockDigits(ctx, label, { edits, answer });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after lock${id}`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after lock${id}`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, `fe17-lock${id}-success`);
        continue;
      }
      throw new Error(`${label}: unknown minigame ${id}`);
    }
    if (step.action.choice !== undefined) {
      const site = ending17ChoiceSite(step.n);
      assert.ok(site, `${label}: known choice site for answer step ${step.n}`);
      assert.equal(step.action.choice, site.pick, `${label}: model pick matches site pick`);
      assert.deepEqual([...step.select.labels], [...site.labels], `${label}: exact answer labels`);
      assert.equal(step.select.body, site.body, `${label}: answer body ${site.body}`);
      if (step.wait === 'gameover') {
        // Terminal choice (step 316 only): the real option pick fires the
        // kind-3 unlock, then the dialogue drains DIRECTLY into the typed
        // gameover-3 boundary with the ending17-specific noter (never
        // through driveToIdle, which must keep throwing on gameover). The
        // terminal choice produces the {gameover,3} pending, so no pending
        // may exist before the pick.
        assert.equal(step.n, 316, `${label}: gameover choice only planned for step 316`);
        assert.deepEqual(step.pend, { type: 'gameover', id: 3 }, `${label}: terminal pending gameover 3`);
        assert.equal(site.key, 'face', `${label}: terminal site is the body-104 pick`);
        const pre = await before();
        assert.equal(pre.mapId, step.mapId, `${label}: on map ${step.mapId} before the terminal pick`);
        assert.equal(pre.wait, 'select', `${label}: terminal select waits before the pick (wait=${pre.wait})`);
        assert.deepEqual(pre.pendingRequest ?? null, null, `${label}: no pending before the terminal pick`);
        assert.deepEqual(inventoryTypes(pre), [...step.inv], `${label}: inventory before terminal pick`);
        assert.deepEqual(tupleOf(pre), [...step.useBefore], `${label}: useData before terminal pick`);
      }
      const picked = site.labels[site.pick];
      const { tChoice } = await chooseExactOption(ctx, `${label}:choice`, {
        expectLabels: [...site.labels],
        pickText: picked,
      });
      tChoices[site.key] = tChoice;
      ctx.record({ traceStep: traceStepFor(site), t: tChoice });
      ctx.record({ choiceStep: label, picked, site: site.key });
      if (step.wait === 'gameover') {
        const gameover = await driveToGameoverBoundary(ctx, { label: `${label}:drain`, expectId: 3, noteSighting: noteEnding17Sighting });
        mergeMapsSeen(mapsSeen, gameover.mapsSeen);
        assert.ok(gameover.endingSightings.length > 0, 'ending17: visible ending17 text sighted during drain');
        assert.ok(
          gameover.endingSightings.some((sg) => sg.includes(ENDING17_TEXT)),
          `ending17: exact ${ENDING17_TEXT} sighted (got: ${gameover.endingSightings.join('|')})`,
        );
        assert.equal(gameover.snap.mapId, ENDING17_TERMINAL_MAP, 'ending17: terminal on map 50');
        assert.deepEqual(gameover.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending17: terminal pending gameover 3');
        assert.ok(
          isEnding17TerminalInventory(inventoryTypes(gameover.snap)),
          `ending17: terminal inventory exactly [42, 48, 52, 39, 49, 40] (got [${inventoryTypes(gameover.snap)}])`,
        );
        assert.deepEqual([...(gameover.snap.switches?.quest ?? [])], [...ENDING17_TERMINAL_QUEST], 'ending17: terminal quest bank');
        assert.deepEqual([...(gameover.snap.switches?.events ?? [])], [...ENDING17_TERMINAL_EVENTS], 'ending17: terminal event bank');
        assertStepBanks(gameover.snap, step, `${label}:terminal`);
        terminalResult = gameover;
        break;
      }
      if (step.wait === 'select') {
        // Chained answer (n114 -> n115, n251 -> n252, n314 -> n315 -> n316):
        // the answer runs with real dialogue into the NEXT blocking choice.
        // Drain with genuine inputs and bind the drained select to the
        // chronologically next route step (which must be the next choice
        // answer); the next loop iteration answers it. Never settle through
        // driveToIdle here, which must keep throwing on select.
        const drained = await drainDialogueToSelect(ctx, `${label}:chained`);
        mergeMapsSeen(mapsSeen, drained.mapsSeen);
        const idx = ENDING17_NEW_STEPS.findIndex((st) => st.n === step.n);
        const next = ENDING17_NEW_STEPS[idx + 1];
        assert.ok(next && next.action && next.action.choice !== undefined && next.select, `${label}: chained select must lead to the next choice answer (next is ${next ? next.n : 'none'})`);
        const nextSite = ending17ChoiceSite(next.n);
        assert.ok(nextSite, `${label}: known choice site for chained answer step ${next.n}`);
        assert.deepEqual(
          (drained.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(drained.snap.mapId, [...next.select.labels]),
          `${label}: exact live chained labels`,
        );
        assert.ok(isEnding17ChoiceBody(drained.snap.select, next.select.body), `${label}: chained body`);
        ctx.record({ chainedSelect: label, next: next.n });
      } else {
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: strict inventory after choice`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after choice`);
        assertStepBanks(settled.snap, step, label);
        assertStepPending(settled.snap, step, label);
      }
      continue;
    }

    assert.ok(step.action.inspect !== undefined, `${label}: unknown action ${JSON.stringify(step.action)}`);
    {
      const snap = await before();
      assert.equal(snap.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(snap), [...step.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(snap), [...step.useBefore], `${label}: useData before investigate`);
      if ((step.pend && step.pend.type === 'minigame') || step.wait === 'gameover') {
        assert.deepEqual(snap.pendingRequest ?? null, null, `${label}: no pending before the ${step.wait === 'gameover' ? 'terminal choice' : 'minigame handoff'}`);
      } else {
        assert.deepEqual(snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending before investigate`);
      }
      if (step.mapId === 7 && step.eventId === 8 && step.wait !== 'select' && !(step.pend && step.pend.type === 'minigame')) {
        // Far-right scrolling-map hotspot: the proven world point sits past
        // the maximum camera-followed viewport interior (native x stays past
        // the canvas edge, so no edge-pixel canvas click ever starts the
        // action — first campaign artifact qa-ending17-01). The point itself
        // is exact per product hitTest (door event 8 rect x323/y90/w16/h64).
        // Deliver the identical input through the native cursor path instead:
        // an optional normal arm first (protagonist actor 0), then real arrow
        // keys put the session cursor within 4px of the proven point, then
        // one real Numpad5 confirm dispatches `confirmAt` on it — the game's
        // own "방향키로 조사" scheme, no pixel involved, no oracle weakened.
        if (step.action.transferRow !== undefined) {
          const entry = CHARACTERS[step.action.transferRow];
          assert.ok(entry, `${label}: known transfer row ${step.action.transferRow}`);
          const slot = inventoryTypes(snap).indexOf(step.action.use);
          assert.ok(slot >= 0, `${label}: use item ${step.action.use} present for inline transfer`);
          await openTransfer(ctx, ITEM_NAMES[step.action.use], `${label}:open`, slotIndexOf(step.inv, step.action.use));
          const done = await confirmTransferByRow(ctx, step.action.transferRow, `${label}:confirm`, [step.action.use, slot, entry.profile]);
          assert.deepEqual(tupleOf(done.snap), [step.action.use, slot, entry.profile], `${label}: inline transfer tuple`);
          ctx.record({ transferStep: label, row: step.action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
        } else if (step.action.transferred === true) {
          assert.ok(step.action.use !== undefined, `${label}: transferred leg requires use`);
        } else if (step.action.use !== undefined) {
          const slot = inventoryTypes(snap).indexOf(step.action.use);
          assert.ok(slot >= 0, `${label}: use item ${step.action.use} present to arm`);
          await armItemUse(ctx, ITEM_NAMES[step.action.use], `${label}:arm`, [step.action.use, slot, 0], slotIndexOf(step.inv, step.action.use));
        }
        await focusGame(ctx, `${label}:focus`);
        const driven = await driveCursorToWorld(ctx, { ...step.world }, `${label}:cursor`);
        assert.ok(
          Math.abs(driven.cursor.x - step.world.x) <= 4 && Math.abs(driven.cursor.y - step.world.y) <= 4,
          `${label}: cursor within 4px of the proven point (at ${driven.cursor.x},${driven.cursor.y})`,
        );
        await alignCursorContact(ctx, step.eventId, `${label}:contact`);
        const onTarget = await needSnapshot(page, `${label}:on-target`);
        const targetKey = snapKey(onTarget);
        await page.keyboard.press('Numpad5');
        ctx.record({ cursorConfirm: label, key: 'Numpad5', world: { ...step.world } });
        await poll(page, async () => {
          const live = await needSnapshot(page, `${label}:confirm-start`);
          if (snapKey(live) !== targetKey) return { ok: true, value: true };
          if (!snapshotIdle(live)) return { ok: true, value: true };
          if (Array.isArray(live.queue) && live.queue.length > 0) return { ok: true, value: true };
          return { ok: false, detail: `no dispatched action yet at ${snapKey(live)}` };
        }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} cursor confirm dispatch` });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: strict inventory after`);
        assert.deepEqual(settled.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after`);
        assertStepBanks(settled.snap, step, label);
        ctx.record({ inspectStep: label, via: 'cursor-confirm', afterMap: settled.snap.mapId });
        continue;
      }
      await ensureInteriorViewport(ctx, step.world, step.mapId, `${label}:view`);
      if (step.n === 206) {
        // The stair uses the down-edge event. Make contact before the
        // transfer so the subsequent key confirmation keeps the item cursor.
        const prepareTransfer = async () => {
          const entry = CHARACTERS[step.action.transferRow];
          assert.ok(entry, `${label}: known transfer row ${step.action.transferRow}`);
          assert.equal(entry.profile, 8, `${label}: row ${step.action.transferRow} maps to profile 8`);
          const slot = slotIndexOf([...step.inv], step.action.use);
          await openTransfer(ctx, ITEM_NAMES[step.action.use], `${label}:open`, slot);
          const done = await confirmTransferByRow(ctx, step.action.transferRow, `${label}:confirm`, [step.action.use, slot, entry.profile]);
          assert.deepEqual(tupleOf(done.snap), [step.action.use, slot, entry.profile], `${label}: stair transfer tuple`);
          ctx.record({ transferStep: label, row: step.action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
        };
        const settled = await driveEdgeToMap(ctx, step.after, label, step.mapId, { prepareConfirm: prepareTransfer });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after stairs`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after stairs`);
        assert.deepEqual(settled.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after stairs`);
        assertStepBanks(settled.snap, step, label);
        ctx.record({ inspectStep: label, via: 'down-edge-stairs', afterMap: settled.snap.mapId });
        continue;
      }
      if (step.action.transferRow !== undefined) {
        const entry = CHARACTERS[step.action.transferRow];
        assert.ok(entry, `${label}: known transfer row ${step.action.transferRow}`);
        const slot = inventoryTypes(snap).indexOf(step.action.use);
        assert.ok(slot >= 0, `${label}: use item ${step.action.use} present for inline transfer`);
        await openTransfer(ctx, ITEM_NAMES[step.action.use], `${label}:open`, slotIndexOf(step.inv, step.action.use));
        const done = await confirmTransferByRow(ctx, step.action.transferRow, `${label}:confirm`, [step.action.use, slot, entry.profile]);
        assert.deepEqual(tupleOf(done.snap), [step.action.use, slot, entry.profile], `${label}: inline transfer tuple`);
        ctx.record({ transferStep: label, row: step.action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
      } else if (step.action.transferred === true) {
        assert.ok(step.action.use !== undefined, `${label}: transferred leg requires use`);
      } else if (step.action.use !== undefined && !snapshotIdle(snap)) {
        throw new Error(`${label}: room busy before arm (wait=${snap.wait})`);
      } else if (step.action.use !== undefined) {
        const slot = inventoryTypes(snap).indexOf(step.action.use);
        assert.ok(slot >= 0, `${label}: use item ${step.action.use} present to arm`);
        await armItemUse(ctx, ITEM_NAMES[step.action.use], `${label}:arm`, [step.action.use, slot, 0], slotIndexOf(step.inv, step.action.use));
      }
      if (step.wait === 'select') {
        // To-select opener (model openers carry no select identity; the
        // answer is the immediately following route step): bind the live
        // select to that answer's exact body/labels.
        const openerIdx = ENDING17_NEW_STEPS.findIndex((st) => st.n === step.n);
        const openerAnswer = ENDING17_NEW_STEPS[openerIdx + 1];
        assert.ok(openerAnswer && openerAnswer.action && openerAnswer.action.choice !== undefined && openerAnswer.select, `${label}: to-select step needs the following choice answer`);
        const openerSite = ending17ChoiceSite(openerAnswer.n);
        assert.ok(openerSite, `${label}: known choice site for answer step ${openerAnswer.n}`);
        const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId }, `${label}:to-select`);
        mergeMapsSeen(mapsSeen, choice.mapsSeen);
        assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
        assert.deepEqual(
          (choice.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(choice.snap.mapId, [...openerAnswer.select.labels]),
          `${label}: exact live choice labels`,
        );
        assert.ok(
          isEnding17ChoiceBody(choice.snap.select, openerAnswer.select.body),
          `${label}: choice body ${openerAnswer.select.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
        );
        assert.deepEqual(inventoryTypes(choice.snap), [...step.expInv], `${label}: select inventory`);
        assert.deepEqual(tupleOf(choice.snap), [...step.expUse], `${label}: select useData`);
        assertStepBanks(choice.snap, step, label);
        ctx.record({ selectStep: label, body: openerAnswer.select.body });
        continue;
      }
      if (step.wait === 'gameover') {
        // Unreachable: ending 17 terminates via the n=316 CHOICE (handled in
        // the choice branch above), never via an inspect. Fail loudly rather
        // than silently draining past the plan.
        throw new Error(`${label}: unexpected gameover inspect at step ${step.n} (terminal is the n=316 choice)`);
      }
      if (step.pend && step.pend.type === 'minigame') {
        const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId, allowMinigame: true }, label);
        mergeMapsSeen(mapsSeen, result.mapsSeen);
        assert.equal(result.stopped, 'minigame', `${label}: stops at minigame handoff`);
        assert.deepEqual(result.snap.pendingRequest, step.pend, `${label}: pending minigame ${step.pend.id}`);
        assert.equal(result.snap.mapId, step.mapId, `${label}: minigame on map ${step.mapId}`);
        assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData at handoff`);
        assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: inventory at handoff`);
        await checkpointShot(ctx, `fe17-minigame${step.pend.id}-entry`);
        ctx.record({ caseStep: `minigame${step.pend.id}-entry`, via: result.via, mapsSeen: [...mapsSeen] });
        continue;
      }
      const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId, allowMinigame: false }, label);
      mergeMapsSeen(mapsSeen, result.mapsSeen);
      assert.equal(result.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData after`);
      assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: strict inventory after`);
      assert.deepEqual(result.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after`);
      assertStepBanks(result.snap, step, label);
      ctx.record({ inspectStep: label, via: result.via, afterMap: result.snap.mapId });
    }
  }

  for (const site of ENDING17_CHOICE_SITES) {
    assert.ok(tChoices[site.key] !== undefined && tChoices[site.key] !== null, `ending17: ${site.key} choice (step ${site.n}) must have been answered`);
  }

  assert.ok(terminalResult, 'ending17: step-316 terminal drain must have produced the gameover-3 boundary');
  const terminal = terminalResult;

  // Actual native canvas terminal for kind 3 (choice-fired gameover):
  // actually visible canvas, hidden obsolete panel, zero manual buttons,
  // map 50 / wait gameover with the exact pending gameover-3 request, plus
  // one actual successful current paint receipt bound to the
  // same-observation identity.
  // no heading/offer is ever required. Observed only — never clicked, never
  // acknowledged past the boundary before evidence capture.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending17-terminal', {
    expectId: 3, mapId: ENDING17_TERMINAL_MAP,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending17: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending17: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending17: no manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending17: terminal pending request');
  assert.ok(
    isEnding17TerminalReady(terminalUi),
    `ending17: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending17-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending17-terminal-gameover3-ending17', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 50'), 'ending17: inspector shows map 50');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending17: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [2,0,2] (ending-17 mask 2 in byte 2 newly set, ending 1 in byte
  // 0 retained; any extra bit changes a byte value and fails the exact
  // comparison). The runner's own context.storageState remains authoritative
  // for the final evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending17: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending17: end profile parses');
  assert.equal(isEnding17ProfileEnvelope(storeAfter.value), true, 'ending17: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [...ENDING17_PROFILE_AFTER], `ending17: endings are [2,0,2] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.ok(
    isEnding17ProfileTransition(storeMid.value?.endings, storeAfter.value?.endings),
    'ending17: bank transition sets only bit 17 (actual vs actual)',
  );
  assert.ok(
    isEnding17OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending17: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending17-terminal-gameover3-ending17',
    mapsSeen: [...mapsSeen],
    endings: storeAfter.value?.endings,
    options: [...storeAfter.value.options],
    status: finalStatus,
  });

  // Runner-validatable readback: the gameover inspector line, verbatim in
  // the captured terminal text (same line the unchanged runner re-reads at
  // cleanup; asserted present above).
  const readback = '"wait": "gameover"';
  assert.ok(terminalUi.inspectorFull.includes(readback), 'ending17: inspector carries the evidence readback');

  const trace = [
    { step: 'fresh-ending17-auto-newcycle', t: tAutoNewcycle },
    ...ENDING17_CHOICE_SITES.map((site) => ({ step: traceStepFor(site), t: tChoices[site.key] })),
    { step: 'fresh-ending17-terminal-gameover3-ending17', t: tTerminal },
  ];
  const evidence = buildEnding17Evidence({
    trace,
    readback,
    sighting: terminal.endingSightings.find((sg) => sg.includes(ENDING17_TEXT)) ?? null,
    beforeEndings: storeMid.value?.endings,
    afterEndings: storeAfter.value?.endings,
  });
  return {
    mapsSeen: [...new Set(mapsSeen)],
    tAutoNewcycle,
    choiceTimes: { ...tChoices },
    tTerminal,
    endingSightings: [...terminal.endingSightings],
    terminalMapsSeen: [...terminal.mapsSeen],
    intermediateStore: [2, 0, 0],
    intermediateOptions: [...storeMid.value.options],
    storeAfter: storeAfter.value?.endings,
    finalOptions: [...storeAfter.value.options],
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [17],
      features: ['second-cycle', 'ending17', 'newcycle-auto', 'gameover3', 'minigames'],
    },
    endingEvidence: [evidence],
  };
}
