/** Fresh chained ending13 route (SCENARIOS owner, tracked).
 *
 * Second-cycle continuation after the caller's earned fresh-ending1 prefix:
 * 261 authored MODEL actions (steps 1..210,212..262 of
 * `.analysis/claude/routes/ending-13.json`, mechanically transcribed frozen into
 * `tests/headless/fresh-ending13-data.mjs`; no runtime `.analysis` read; replay
 * `node .analysis/claude/routes/replay-ending-13.mjs` exits 0) through maps
 * 0..31 (plus 100/101/102/103/104/108/109/111/112/113/115), with six real
 * minigames (wall mini0, steam mini1, slide mini2, slate mini3 exit, lock
 * mini4 931, lock mini6 415) and thirteen exact choices, ending at the typed
 * gameover-3 terminal on map 31 with the exact visible `엔딩13 [추락]`
 * sighting and profile `[2,0,0]` -> `[2,32,0]` (bit 13 = byte 1 mask 32).
 *
 * Terminal site (model-verified): M31/F15 byte 114 op54[13], game-over kind 3.
 * The terminal inspect arms item 53 (ordinary use path) before the click;
 * the click fires the kind-3 unlock, then the dialogue drains DIRECTLY into
 * the typed gameover-3 boundary on map 31 (never acknowledges past it before
 * evidence capture) and proves ending 13 with boundary `gameover-ending13`
 * and the gameover readback, exactly as the runner ending-evidence contract
 * allows. No title-return observation: the route stops at the typed
 * gameover-3 boundary like the fresh-chain-ending2-native chain.
 *
 * World points are browser-proven substitutions wherever the SAME map+eventId
 * already ran in the browser (first-chapter / fresh-ending1 / fresh-ending3
 * data, notably map 7 event 8 -> (330.5,142.5), event 5 -> (147.8,137.8));
 * late maps keep the model points behind the stall-accepting
 * ensureInteriorViewport camera nudge (copied verbatim from
 * fresh-ending16-route.mjs). Every late item step passes
 * slotIndexOf(step.inv, id) as the slot hint (duplicate item names).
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
  clickWorld,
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
import { ENDING13_NEW_STEPS, ENDING13_PREFIX_ACTIONS } from './fresh-ending13-data.mjs';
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

/** Exact ending13 fullscreen text (`}엔딩13 [추락]&`). */
export const ENDING13_TEXT = '엔딩13 [추락]';

/** Terminal map for ending 13 (kind-3 GO site). */
export const ENDING13_TERMINAL_MAP = 31;

/** Terminal gameover kind for ending 13. */
export const ENDING13_GAMEOVER_KIND = 3;

/** Profile bank transition for ending 13 (bit 13 = byte 1 mask 32). */
export const ENDING13_PROFILE_BEFORE = Object.freeze([2, 0, 0]);
export const ENDING13_PROFILE_AFTER = Object.freeze([2, 32, 0]);
export const ENDING13_BIT_MASK = 32;
export const ENDING13_STORE_PATH = 'endings.1';

/** Declared chained-route default run budget: the full ending1 prefix
 * (~15-30min) plus the real automatic next-cycle entry and the 261-step
 * ending13 second-cycle route (six real minigames, thirteen exact choices,
 * maps 0..31 plus 100/101/102/103/104/108/109/111/112/113/115) — 250+
 * browser actions after the prefix, so 3_600_000 (written reason: this
 * second-cycle route has 250+ actions after the ~15-minute ending-1 prefix,
 * instead of the usual 2_400_000). */
export const ENDING13_CHAIN_TIMEOUT_MS = 3_600_000;

/** Retired manual offer text (canary, never a requirement). */
export const RETIRED_OFFER_CANARY = '메뉴로';

/** Terminal quest/event banks (model-verified raw arrays). */
export const ENDING13_TERMINAL_QUEST = Object.freeze([5, 17, 4, 4, 4, 68, 20, 17]);
export const ENDING13_TERMINAL_EVENTS = Object.freeze([6, 0, 0, 0, 0, 254, 79, 255, 243, 255, 255, 255, 255, 160, 255, 33, 178, 191, 31, 192, 127, 2, 1, 128, 250, 1]);

/**
 * The thirteen blocking-choice answer sites (hand-copied from the handoff
 * `choices[]` in .analysis/claude/routes/ending-13.json; no runtime
 * `.analysis` dependency). `n` is the ANSWER step; the matching to-select
 * investigate is the immediately preceding route step (except the chained
 * answer: n114 answers the map-18 select and stays in the map-17 select
 * answered by n115). The late site n174 carries no funcId/pc in the
 * handoff, so only mapId/body/labels bind there. `key` names the recorded
 * trace step.
 */
export const ENDING13_CHOICE_SITES = Object.freeze([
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
]);

/** Minigame constants (model-verified schedules). */
export const ENDING13_MINI1_HOLDS = Object.freeze([
  Object.freeze({ index: 0, ms: 1600 }),
  Object.freeze({ index: 1, ms: 1600 }),
  Object.freeze({ index: 2, ms: 1600 }),
  Object.freeze({ index: 5, ms: 1600 }),
]);
export const ENDING13_MINI2_CELLS = Object.freeze([7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8]);
export const ENDING13_MINI3_LAYERS = Object.freeze([
  Object.freeze({ layer: 0, left: 77, up: 103 }),
  Object.freeze({ layer: 1, left: 69, up: 95 }),
  Object.freeze({ layer: 2, left: 23, up: 49 }),
]);
export const ENDING13_MINI4_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'down', count: 1 }),
  Object.freeze({ index: 1, dir: 'up', count: 3 }),
  Object.freeze({ index: 2, dir: 'up', count: 1 }),
]);
export const ENDING13_MINI4_ANSWER = Object.freeze([9, 3, 1]);
export const ENDING13_MINI6_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'up', count: 4 }),
  Object.freeze({ index: 1, dir: 'up', count: 1 }),
  Object.freeze({ index: 2, dir: 'up', count: 5 }),
]);
export const ENDING13_MINI6_ANSWER = Object.freeze([4, 1, 5]);

/**
 * Pure choice-site lookup (testable): the answer site for route step n, or
 * null when n answers no blocking choice.
 */
export function ending13ChoiceSite(n) {
  return ENDING13_CHOICE_SITES.find((s) => s.n === n) ?? null;
}

/**
 * Pure new-step selection (testable): exactly the entries with
 * `n` in 1..210,212..262 (261 total; n=211 removed as redundant) in route
 * order. Throws on an empty table.
 */
export function selectEnding13Steps(steps = ENDING13_NEW_STEPS) {
  const list = Array.isArray(steps) ? steps : [...steps];
  assert.ok(list.length > 0, 'selectEnding13Steps: step table is empty');
  return [...list].sort((a, b) => a.n - b.n);
}

/**
 * Record one visible ending13-text sighting with duplicate suppression.
 * Pure (testable): keyed on the EXACT title `엔딩13 [추락]`.
 */
export function noteEnding13Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩13 \[추락\]/);
}

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * source body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding13ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the terminal inspect arms item
 * 53 without consuming it (items 42/53/39/50 held), so the terminal
 * inventory must read exactly ordered [42, 53, 39, 50].
 */
export function isEnding13TerminalInventory(types) {
  return Array.isArray(types) && types.length === 4
    && types[0] === 42 && types[1] === 53 && types[2] === 39 && types[3] === 50;
}

/**
 * Pure receipt check (testable): delegates to the maintained native
 * paint-receipt contract in routes.mjs.
 */
export function isEnding13ReceiptCurrent(receipt, live) {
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
 * Pure ending13 terminal readiness (testable): fixed to the M31 / kind 3
 * site.
 */
export function isEnding13TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.mapId !== ENDING13_TERMINAL_MAP) return false;
  return isTerminalGameoverKindReady(ui, { expectId: 3, mapId: ENDING13_TERMINAL_MAP });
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

export const ENDING13_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING13_PROFILE_VERSION = 1;
export const ENDING13_PROFILE_OPTIONS = 5;
export const ENDING13_PROFILE_ENDINGS = 3;

export function isEnding13ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING13_PROFILE_FORMAT) return false;
  if (value.version !== ENDING13_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING13_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING13_PROFILE_ENDINGS) return false;
  if (!value.endings.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return false;
  return true;
}

export function isEnding13OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING13_PROFILE_OPTIONS || afterOptions.length !== ENDING13_PROFILE_OPTIONS) return false;
  if (!beforeOptions.every((v) => Number.isInteger(v))) return false;
  if (!afterOptions.every((v) => Number.isInteger(v))) return false;
  return beforeOptions.every((v, i) => v === afterOptions[i]);
}

/**
 * Pure profile bank transition check for ending 13 (testable): bit 13 newly
 * set in byte 1 ([2,0,0] -> [2,32,0]), ending-1 bit retained, every other bit
 * preserved. A wrong bit, a preloaded bit 13, or any unexpected appearance is
 * false, never a pass.
 */
export function isEnding13ProfileTransition(beforeBytes, afterBytes) {
  const valid = (bank) => (
    Array.isArray(bank) && bank.length === 3
    && bank.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)
  );
  if (!valid(beforeBytes) || !valid(afterBytes)) return false;
  if ((beforeBytes[1] & 32) !== 0) return false;
  if ((afterBytes[1] & 32) !== 32) return false;
  if ((afterBytes[1] & ~32) !== (beforeBytes[1] & ~32)) return false;
  if (afterBytes[0] !== beforeBytes[0] || afterBytes[2] !== beforeBytes[2]) return false;
  return true;
}

/**
 * Pure ending13 evidence builder (testable): constructs the single runner
 * `endingEvidence` entry for ending 13 and enforces the exact contract bits
 * that the runner re-validates independently. Throws (never a pass) when:
 * the trace has fewer than 2 steps, a step is empty, timestamps regress,
 * the readback is not the observed gameover inspector line
 * (`'"wait": "gameover"'`, >= 8 chars, verbatim in the captured terminal
 * text), the sighting misses the exact ending13 title, or the bank
 * transition is not exactly `[2,0,0]` -> `[2,32,0]` (ending-13 mask 32 in
 * byte 1 newly set, ending-1 mask 2 in byte 0 retained).
 */
export function buildEnding13Evidence({
  trace, readback, sighting, beforeEndings, afterEndings,
}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending13: evidence trace needs >= 2 steps');
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending13: trace step non-empty');
    assert.ok(Number.isFinite(entry.t), 'ending13: trace timestamp finite');
  }
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i].t >= trace[i - 1].t, 'ending13: trace timestamps non-decreasing');
  }
  assert.ok(
    typeof readback === 'string' && readback.includes('"wait": "gameover"') && readback.trim().length >= 8,
    'ending13: readback must be the observed gameover inspector line',
  );
  assert.ok(
    typeof sighting === 'string' && sighting.includes(ENDING13_TEXT),
    'ending13: sighting must carry the exact ending13 title',
  );
  assert.deepEqual([...beforeEndings], [...ENDING13_PROFILE_BEFORE], 'ending13: bank before is [2,0,0]');
  assert.deepEqual([...afterEndings], [...ENDING13_PROFILE_AFTER], 'ending13: bank after is [2,32,0]');
  assert.ok(isEnding13ProfileTransition(beforeEndings, afterEndings), 'ending13: bank transition sets only bit 13');
  return {
    ending: 13,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real thirteen-choice second-cycle route with six minigames to the gameover-3 terminal of ending13',
      trace: trace.map((entry) => ({ step: entry.step, t: entry.t })),
    },
    terminal: {
      readback,
      boundary: 'gameover-ending13',
    },
    store: { key: 'roomofprey.profile', path: ENDING13_STORE_PATH, encoding: 'native-ending-bank', bitMask: ENDING13_BIT_MASK },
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
export function ending13NativeOf(snap, world) {
  const camera = snap?.camera ?? { x: 0, y: 0 };
  const origin = snap?.viewport?.origin ?? { x: 0, y: 0 };
  return { x: world.x - camera.x + origin.x, y: world.y - camera.y + origin.y };
}

export const ENDING13_CLICK_MARGIN = 15;

export function isEnding13Interior(native, margin = ENDING13_CLICK_MARGIN) {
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
export function isEnding13Clickable(native) {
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
export function isEnding13ViewportStalled(prevCamera, camera, prevCursor, cursor) {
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
 * (330.5,142.5) to native (220.5,239.5): inside [0,240]x[52,348] but past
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
    const native = ending13NativeOf(snap, world);
    if (isEnding13Interior(native)) {
      ctx.record({ cameraNudge: label, steps: i, native, camera: { ...snap.camera } });
      return { steps: i, native };
    }
    const camera = snap.camera ?? { x: 0, y: 0 };
    const cursor = snap.cursor ?? { x: 0, y: 0 };
    if (isEnding13ViewportStalled(prevCamera, camera, prevCursor, cursor)) {
      if (isEnding13Clickable(native)) {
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
    const m = ENDING13_CLICK_MARGIN;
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
  const native = ending13NativeOf(snap, world);
  if (isEnding13Clickable(native)) {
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

/**
 * Real wall-break minigame 0: the canonical native direction/Enter path
 * observes each rendered hit (never rapid DOM clicks), then keeps the
 * instruction/result/room-state assertions. Native ID0 has no cancel path.
 */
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
 * Read-only native-contact aim for armed-item world clicks.
 *
 * The frozen route points are model hitTest targets; an armed item's icon
 * collision rect can miss the same hotspot (or select an overlapping door)
 * even when the raw point hit-tests the route event. The host's real click
 * then dispatches nothing or the wrong event. Search nearby integer points in
 * the live snapshot and keep the route world point unless (a) the route event
 * still hit-tests and (b) the native contact hit is the same event. This
 * chooses where to click; it never writes game/storage state or bypasses the
 * browser input path.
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

/** The route point when native contact agrees, else the nearest agreeing point. */
async function armedWorldPoint(ctx, label, world, eventId) {
  const snap = await needSnapshot(ctx.page, `${label}:aim`);
  if (!(Array.isArray(snap.useData) && snap.useData[0] >= 0)) return { ...world };
  const direct = nativeContactTarget(snap, world, eventId);
  if (direct?.hit?.eventId === eventId && direct?.contact?.hit?.eventId === eventId) {
    return { ...world };
  }
  const originX = Math.round(world.x);
  const originY = Math.round(world.y);
  const dims = snap.viewport?.dims ?? { w: 0, h: 0 };
  const candidates = [];
  for (let dy = -24; dy <= 24; dy += 1) {
    for (let dx = -24; dx <= 24; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const x = originX + dx;
      const y = originY + dy;
      if (x < 4 || y < 4 || x > dims.w - 10 || y > dims.h - 10) continue;
      candidates.push({ x, y, distance: dx * dx + dy * dy });
    }
  }
  candidates.sort((a, b) => a.distance - b.distance);
  for (const candidate of candidates) {
    const target = nativeContactTarget(snap, candidate, eventId);
    if (target?.hit?.eventId === eventId && target?.contact?.hit?.eventId === eventId) {
      ctx.record({
        aimAdjust: label,
        eventId,
        from: { x: world.x, y: world.y },
        to: { x: candidate.x, y: candidate.y },
        contact: target.contact.hit,
      });
      return { x: candidate.x, y: candidate.y };
    }
  }
  ctx.record({ aimAdjustFailed: label, eventId, from: { x: world.x, y: world.y } });
  return { ...world };
}

/**
 * Align the native cursor with the intended contact after a keyboard cursor
 * drive. The 4px cursor tolerance can leave an armed item's icon rect just
 * outside a narrow hotspot (map-7 door event 8 at cursor 340,149 -> contact
 * null although the model point is 330.5,142.5). Search nearby integer
 * points for a live contact that names the exact event, then move with real
 * arrow keys one step at a time and re-observe until the contact matches.
 * Keyboard-only; never writes state or bypasses the native contact check.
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
 * Run the fresh chained ending13 continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-13 evidence metadata for the wrapper
 *   to register (no registration here).
 */
export async function runFreshEnding13(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding13: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding13: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;
  assert.equal(ENDING13_PREFIX_ACTIONS, 155, 'ending13: 155-action prefix');
  assert.equal(ENDING13_NEW_STEPS.length, 261, 'ending13: 261 new second-cycle actions');
  assert.ok(!ENDING13_NEW_STEPS.some((s) => s.n === 211), 'ending13: n=211 edge removed (folded into n=210)');
  assert.equal(ENDING13_NEW_STEPS[0].n, 1, 'ending13: new steps start at n=1');
  assert.equal(ENDING13_NEW_STEPS[ENDING13_NEW_STEPS.length - 1].n, 262, 'ending13: new steps end at n=262');
  {
    // Static fold guard: n=210's stair click already transitions 29->27 with
    // the flashlight consumed and useData cleared (native edge-wins).
    const s210 = ENDING13_NEW_STEPS.find((s) => s.n === 210);
    assert.equal(s210.after, 27, 'ending13: n=210 lands on map 27');
    assert.deepEqual([...s210.expInv], [42, 52], 'ending13: n=210 consumes the flashlight');
    assert.deepEqual([...s210.expUse], [-1, -1, -1], 'ending13: n=210 clears useData');
  }

  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding13: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending13: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending13: intermediate profile parses');
  assert.equal(isEnding13ProfileEnvelope(storeMid.value), true, 'ending13: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [...ENDING13_PROFILE_BEFORE], 'ending13: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending13-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending13:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending13: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending13: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending13: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding13ProfileEnvelope(storeCycle.value), true, 'ending13: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [...ENDING13_PROFILE_BEFORE], 'ending13: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding13OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending13: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending13-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending13-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  const opening = await driveToIdle(ctx, { label: 'ending13-opening-settle' });
  mergeMapsSeen(mapsSeen, opening.mapsSeen);
  assert.ok(opening.mapsSeen.includes(105), `ending13: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending13: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending13: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending13: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending13-map0-idle');
  ctx.record({ caseStep: 'ending13-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const tChoices = {};
  const traceStepFor = (site) => `fresh-ending13-choice-${site.key}`;
  let terminalResult = null;

  for (const step of ENDING13_NEW_STEPS) {
    const label = `fe13-${step.n}`;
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
        await checkpointShot(ctx, 'fe13-mini0-success');
        continue;
      }
      if (id === 1) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /뜨거운 김을 쐬어/, `${label}: steam instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini1Steam(ctx, label, { holds: [...ENDING13_MINI1_HOLDS] });
        await minigameConfirm(ctx, `${label}:result`);
        await awaitMinigameClose(ctx, label);
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini1`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini1`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe13-mini1-success');
        continue;
      }
      if (id === 2) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /흩어진 블[록럭]을 순서대로 배열하라/, `${label}: slide instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini2Slide(ctx, label, { cells: [...ENDING13_MINI2_CELLS] });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini2`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini2`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe13-mini2-success');
        continue;
      }
      if (id === 3) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /문장 안에 숨겨진 힌트를 찾아라/, `${label}: slate instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini3Slate(ctx, label, { layers: [...ENDING13_MINI3_LAYERS] });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini3`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini3`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe13-mini3-return');
        continue;
      }
      if (id === 4 || id === 6) {
        const edits = id === 4 ? [...ENDING13_MINI4_EDITS] : [...ENDING13_MINI6_EDITS];
        const answer = id === 4 ? [...ENDING13_MINI4_ANSWER] : [...ENDING13_MINI6_ANSWER];
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /세 ?자리 숫자로 된 암호를 입력하라/, `${label}: lock instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveLockDigits(ctx, label, { edits, answer });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after lock${id}`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after lock${id}`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, `fe13-lock${id}-success`);
        continue;
      }
      throw new Error(`${label}: unknown minigame ${id}`);
    }
    if (step.action.choice !== undefined) {
      const site = ending13ChoiceSite(step.n);
      assert.ok(site, `${label}: known choice site for answer step ${step.n}`);
      assert.equal(step.action.choice, site.pick, `${label}: model pick matches site pick`);
      assert.deepEqual([...step.select.labels], [...site.labels], `${label}: exact answer labels`);
      assert.equal(step.select.body, site.body, `${label}: answer body ${site.body}`);
      const picked = site.labels[site.pick];
      const { tChoice } = await chooseExactOption(ctx, `${label}:choice`, {
        expectLabels: [...site.labels],
        pickText: picked,
      });
      tChoices[site.key] = tChoice;
      ctx.record({ traceStep: traceStepFor(site), t: tChoice });
      ctx.record({ choiceStep: label, picked, site: site.key });
      if (step.wait === 'select') {
        // Chained answer (n114 -> n115): the
        // answer runs with real dialogue into the NEXT blocking choice.
        // Drain with genuine inputs and bind the drained select to the
        // chronologically next route step (which must be the next choice
        // answer); the next loop iteration answers it. Never settle through
        // driveToIdle here, which must keep throwing on select.
        const drained = await drainDialogueToSelect(ctx, `${label}:chained`);
        mergeMapsSeen(mapsSeen, drained.mapsSeen);
        const idx = ENDING13_NEW_STEPS.findIndex((st) => st.n === step.n);
        const next = ENDING13_NEW_STEPS[idx + 1];
        assert.ok(next && next.action && next.action.choice !== undefined && next.select, `${label}: chained select must lead to the next choice answer (next is ${next ? next.n : 'none'})`);
        const nextSite = ending13ChoiceSite(next.n);
        assert.ok(nextSite, `${label}: known choice site for chained answer step ${next.n}`);
        assert.deepEqual(
          (drained.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(drained.snap.mapId, [...next.select.labels]),
          `${label}: exact live chained labels`,
        );
        assert.ok(isEnding13ChoiceBody(drained.snap.select, next.select.body), `${label}: chained body`);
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
        assert.deepEqual(snap.pendingRequest ?? null, null, `${label}: no pending before the ${step.wait === 'gameover' ? 'terminal click' : 'minigame handoff'}`);
      } else {
        assert.deepEqual(snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending before investigate`);
      }
      if (step.mapId === 7 && step.eventId === 8 && step.wait !== 'select' && !(step.pend && step.pend.type === 'minigame')) {
        // Far-right scrolling-map hotspot: the proven world point sits past
        // the maximum camera-followed viewport interior (native x stays past
        // the canvas edge, so no edge-pixel canvas click ever starts the
        // action). The point itself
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
      if (step.action.transferRow !== undefined) {
        const prepareTransfer = async () => {
          const entry = CHARACTERS[step.action.transferRow];
          assert.ok(entry, `${label}: known transfer row ${step.action.transferRow}`);
          const slot = inventoryTypes(snap).indexOf(step.action.use);
          assert.ok(slot >= 0, `${label}: use item ${step.action.use} present for inline transfer`);
          await openTransfer(ctx, ITEM_NAMES[step.action.use], `${label}:open`, slotIndexOf(step.inv, step.action.use));
          const done = await confirmTransferByRow(ctx, step.action.transferRow, `${label}:confirm`, [step.action.use, slot, entry.profile]);
          assert.deepEqual(tupleOf(done.snap), [step.action.use, slot, entry.profile], `${label}: inline transfer tuple`);
          ctx.record({ transferStep: label, row: step.action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
        };
        if (step.n === 210) {
          // The stair uses the down-edge event. Make contact before the
          // transfer so the subsequent key confirmation keeps the item cursor.
          const settled = await driveEdgeToMap(ctx, step.after, label, step.mapId, { prepareConfirm: prepareTransfer });
          mergeMapsSeen(mapsSeen, settled.mapsSeen);
          assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after stairs`);
          assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after stairs`);
          assertStepPending(settled.snap, step, label);
          assertStepBanks(settled.snap, step, label);
          ctx.record({ inspectStep: label, via: 'down-edge-stairs', afterMap: settled.snap.mapId });
          continue;
        }
        await prepareTransfer();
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
        const openerIdx = ENDING13_NEW_STEPS.findIndex((st) => st.n === step.n);
        const openerAnswer = ENDING13_NEW_STEPS[openerIdx + 1];
        assert.ok(openerAnswer && openerAnswer.action && openerAnswer.action.choice !== undefined && openerAnswer.select, `${label}: to-select step needs the following choice answer`);
        const openerSite = ending13ChoiceSite(openerAnswer.n);
        assert.ok(openerSite, `${label}: known choice site for answer step ${openerAnswer.n}`);
        const aim = await armedWorldPoint(ctx, `${label}:to-select`, step.world, step.eventId);
        const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: aim, eventId: step.eventId }, `${label}:to-select`);
        mergeMapsSeen(mapsSeen, choice.mapsSeen);
        assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
        assert.deepEqual(
          (choice.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(choice.snap.mapId, [...openerAnswer.select.labels]),
          `${label}: exact live choice labels`,
        );
        assert.ok(
          isEnding13ChoiceBody(choice.snap.select, openerAnswer.select.body),
          `${label}: choice body ${openerAnswer.select.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
        );
        assert.deepEqual(inventoryTypes(choice.snap), [...step.expInv], `${label}: select inventory`);
        assert.deepEqual(tupleOf(choice.snap), [...step.expUse], `${label}: select useData`);
        assertStepBanks(choice.snap, step, label);
        ctx.record({ selectStep: label, body: openerAnswer.select.body });
        continue;
      }
      if (step.wait === 'gameover') {
        // Terminal inspect (step 262 only): item 53 is already armed above
        // through the ordinary use path ([53, slot, 0]); the real click fires
        // the kind-3 unlock, then the dialogue drains DIRECTLY into the typed
        // gameover-3 boundary with the ending13-specific noter (never
        // through driveToIdle, which must keep throwing on gameover).
        assert.equal(step.n, 262, `${label}: gameover inspect only planned for step 262`);
        assert.deepEqual(step.pend, { type: 'gameover', id: 3 }, `${label}: terminal pending gameover 3`);
        assert.deepEqual(snap.pendingRequest ?? null, null, `${label}: no pending before the terminal click`);
        const aim = await armedWorldPoint(ctx, `${label}:terminal-click`, step.world, step.eventId);
        await clickWorld(ctx, aim, `${label}:terminal-click`);
        const gameover = await driveToGameoverBoundary(ctx, { label: `${label}:drain`, expectId: 3, noteSighting: noteEnding13Sighting });
        mergeMapsSeen(mapsSeen, gameover.mapsSeen);
        assert.ok(gameover.endingSightings.length > 0, 'ending13: visible ending13 text sighted during drain');
        assert.ok(
          gameover.endingSightings.some((sg) => sg.includes(ENDING13_TEXT)),
          `ending13: exact ${ENDING13_TEXT} sighted (got: ${gameover.endingSightings.join('|')})`,
        );
        assert.equal(gameover.snap.mapId, ENDING13_TERMINAL_MAP, 'ending13: terminal on map 31');
        assert.deepEqual(gameover.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending13: terminal pending gameover 3');
        assert.ok(
          isEnding13TerminalInventory(inventoryTypes(gameover.snap)),
          `ending13: terminal inventory exactly [42, 53, 39, 50] (got [${inventoryTypes(gameover.snap)}])`,
        );
        assert.deepEqual([...(gameover.snap.switches?.quest ?? [])], [...ENDING13_TERMINAL_QUEST], 'ending13: terminal quest bank');
        assert.deepEqual([...(gameover.snap.switches?.events ?? [])], [...ENDING13_TERMINAL_EVENTS], 'ending13: terminal event bank');
        assertStepBanks(gameover.snap, step, `${label}:terminal`);
        terminalResult = gameover;
        break;
      }
      if (step.pend && step.pend.type === 'minigame') {
        const aim = await armedWorldPoint(ctx, `${label}:mini-entry`, step.world, step.eventId);
        const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: aim, eventId: step.eventId, allowMinigame: true }, label);
        mergeMapsSeen(mapsSeen, result.mapsSeen);
        assert.equal(result.stopped, 'minigame', `${label}: stops at minigame handoff`);
        assert.deepEqual(result.snap.pendingRequest, step.pend, `${label}: pending minigame ${step.pend.id}`);
        assert.equal(result.snap.mapId, step.mapId, `${label}: minigame on map ${step.mapId}`);
        assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData at handoff`);
        assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: inventory at handoff`);
        await checkpointShot(ctx, `fe13-minigame${step.pend.id}-entry`);
        ctx.record({ caseStep: `minigame${step.pend.id}-entry`, via: result.via, mapsSeen: [...mapsSeen] });
        continue;
      }
      const aim = await armedWorldPoint(ctx, `${label}:inspect`, step.world, step.eventId);
      const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: aim, eventId: step.eventId, allowMinigame: false }, label);
      mergeMapsSeen(mapsSeen, result.mapsSeen);
      assert.equal(result.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData after`);
      assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: strict inventory after`);
      assert.deepEqual(result.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after`);
      assertStepBanks(result.snap, step, label);
      ctx.record({ inspectStep: label, via: result.via, afterMap: result.snap.mapId });
    }
  }

  for (const site of ENDING13_CHOICE_SITES) {
    assert.ok(tChoices[site.key] !== undefined && tChoices[site.key] !== null, `ending13: ${site.key} choice (step ${site.n}) must have been answered`);
  }

  assert.ok(terminalResult, 'ending13: step-262 terminal drain must have produced the gameover-3 boundary');
  const terminal = terminalResult;

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, map 31 / wait gameover
  // with the exact pending gameover-3 request, plus one actual successful
  // current paint receipt bound to the same-observation identity. The
  // retired offer travels only as a canary; no heading/offer is ever
  // required. Observed only — never clicked, never acknowledged past the
  // boundary before evidence capture.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending13-terminal', {
    expectId: 3, mapId: ENDING13_TERMINAL_MAP, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending13: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending13: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending13: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending13: terminal pending request');
  assert.ok(
    isEnding13TerminalReady(terminalUi),
    `ending13: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending13-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending13-terminal-gameover3-ending13', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 31'), 'ending13: inspector shows map 31');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending13: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [2,32,0] (ending-13 mask 32 in byte 1 newly set, ending 1 in
  // byte 0 retained; any extra bit changes a byte value and fails the exact
  // comparison). The runner's own context.storageState remains authoritative
  // for the final evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending13: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending13: end profile parses');
  assert.equal(isEnding13ProfileEnvelope(storeAfter.value), true, 'ending13: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [...ENDING13_PROFILE_AFTER], `ending13: endings are [2,32,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.ok(
    isEnding13ProfileTransition(storeMid.value?.endings, storeAfter.value?.endings),
    'ending13: bank transition sets only bit 13 (actual vs actual)',
  );
  assert.ok(
    isEnding13OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending13: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending13-terminal-gameover3-ending13',
    mapsSeen: [...mapsSeen],
    endings: storeAfter.value?.endings,
    options: [...storeAfter.value.options],
    status: finalStatus,
  });

  // Runner-validatable readback: the gameover inspector line, verbatim in
  // the captured terminal text (same line the unchanged runner re-reads at
  // cleanup; asserted present above).
  const readback = '"wait": "gameover"';
  assert.ok(terminalUi.inspectorFull.includes(readback), 'ending13: inspector carries the evidence readback');

  const trace = [
    { step: 'fresh-ending13-auto-newcycle', t: tAutoNewcycle },
    ...ENDING13_CHOICE_SITES.map((site) => ({ step: traceStepFor(site), t: tChoices[site.key] })),
    { step: 'fresh-ending13-terminal-gameover3-ending13', t: tTerminal },
  ];
  const evidence = buildEnding13Evidence({
    trace,
    readback,
    sighting: terminal.endingSightings.find((sg) => sg.includes(ENDING13_TEXT)) ?? null,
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
      endings: [13],
      features: ['second-cycle', 'ending13', 'newcycle-auto', 'minigames'],
    },
    endingEvidence: [evidence],
  };
}
