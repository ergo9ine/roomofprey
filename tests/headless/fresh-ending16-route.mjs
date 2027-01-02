/** Fresh chained ending16 route (SCENARIOS owner, tracked).
 *
 * Second-cycle continuation after the caller's earned fresh-ending1 prefix:
 * 289 authored MODEL actions (steps 1..210,212..290 of
 * `.analysis/claude/routes/ending-16.json`, mechanically transcribed frozen into
 * `tests/headless/fresh-ending16-data.mjs`; no runtime `.analysis` read; replay
 * `node .analysis/claude/routes/replay-ending-16.mjs` exits 0) through maps
 * 0..33 (plus 101/102/112/113/116), with six real minigames (wall mini0,
 * steam mini1, slide mini2, slate mini3 exit, lock mini4 931, lock mini6 415)
 * and twenty-one exact choices, ending at the typed gameover-2 terminal on
 * map 33 with the exact visible `엔딩16 [눈부신 하늘]` sighting and profile
 * `[2,0,0]` -> `[2,0,1]` (bit 16 = byte 2 mask 1).
 *
 * Terminal site (model-verified): M33/F2 byte 117 op54[16]. The route
 * observes the visible Kind 2 gameover and its successful paint before
 * following the automatic transition into the credits. It observes the
 * roll, centered end card and final fade, then verifies the retained
 * credits receipt and persisted ending at the native MAIN menu.
 *
 * Steps 1..173 are action-identical to the browser-proven ending12 steps, so
 * their world points start from fresh-ending12-data.mjs. The right-hand
 * map 7 door uses a point inside its native bounds at full scroll.
 * Later points use the camera nudge before each click. Each late item step passes
 * slotIndexOf(step.inv, id) as the slot hint (duplicate `칩` names).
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
import {
  canvasLitPixels,
  checkpointShot,
  clickWorld,
  eventBit,
  inventoryTypes,
  needSnapshot,
  poll,
  snapshotIdle,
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
  isTerminalReceiptCurrent,
  minigameConfirm,
  minigameText,
  noteTerminalSighting,
  openTransfer,
  popupControls,
  requireMinigamePanel,
  slotIndexOf,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING16_NEW_STEPS, ENDING16_PREFIX_ACTIONS } from './fresh-ending16-data.mjs';
import { APPROVED_CHOICE_LABEL_CORRECTIONS } from '../../src/packs/rop1/application/vm.js';
import { PHASE2_THRESHOLD, SCREEN_CENTER_Y } from '../../src/packs/rop1/presentation/ui/native-credits.js';

/** Declared approved label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS in src/game/vm.js): shipped -> served; labels without a declared correction stay verbatim. */
function servedChoiceLabels(mapId, shippedLabels) {
  return shippedLabels.map((label) => {
    const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.find(
      (c) => c.mapId === mapId && c.shipped === label,
    );
    return declared ? declared.served : label;
  });
}

/** Exact ending16 fullscreen text (`}엔딩16 [눈부신 하늘]&`). */
export const ENDING16_TEXT = '엔딩16 [눈부신 하늘]';

/** Terminal map for ending 16 (kind-2 GO site, true-ending credits roll). */
export const ENDING16_TERMINAL_MAP = 33;

/** Terminal gameover kind for ending 16 (credits roll). */
export const ENDING16_GAMEOVER_KIND = 2;

/** Profile bank transition for ending 16 (bit 16 = byte 2 mask 1). */
export const ENDING16_PROFILE_BEFORE = Object.freeze([2, 0, 0]);
export const ENDING16_PROFILE_AFTER = Object.freeze([2, 0, 1]);
export const ENDING16_BIT_MASK = 1;
export const ENDING16_STORE_PATH = 'endings.2';

/** Declared chained-route default run budget: the full ending1 prefix
 * (~15-30min) plus the real automatic next-cycle entry and the 289-step
 * ending16 second-cycle route (six real minigames, twenty-one exact choices,
 * maps 0..33 plus 101/102/112/113/116) — 250+ browser actions after the
 * prefix, 116 more than the 174-step ending12 chain, so 3_600_000 (written
 * reason: this second-cycle route has 250+ actions after the ~15-minute
 * ending-1 prefix, instead of the usual 2_400_000). */
export const ENDING16_CHAIN_TIMEOUT_MS = 3_600_000;

/** Retired manual offer text (canary, never a requirement). */
export const RETIRED_OFFER_CANARY = '메뉴로';

/** Terminal quest/event banks (model-verified raw arrays). */
export const ENDING16_TERMINAL_QUEST = Object.freeze([0, 4, 65, 5, 0, 4, 20, 17, 0, 1, 16, 1]);
export const ENDING16_TERMINAL_EVENTS = Object.freeze([254, 15, 92, 0, 0, 254, 79, 255, 243, 255, 255, 255, 255, 160, 255, 33, 178, 191, 159, 194, 127, 114, 1, 128, 250, 1]);

/**
 * The twenty-one blocking-choice answer sites (hand-copied from the handoff
 * `choices[]` in .analysis/claude/routes/ending-16.json; no runtime
 * `.analysis` dependency). `n` is the ANSWER step; the matching to-select
 * investigate is the immediately preceding route step (except chained
 * answers: n114 answers the map-18 select and stays in the map-17 select
 * answered by n115; n282..n288 each answer and stay in the next select up to
 * the n289 answer). Late sites (n174, n282..n289) carry no funcId/pc in the
 * handoff, so only mapId/body/labels bind there. `key` names the recorded
 * trace step.
 */
export const ENDING16_CHOICE_SITES = Object.freeze([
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
  Object.freeze({ n: 282, key: 'know', mapId: 33, funcId: null, pc: null, body: 81, labels: Object.freeze(['알고 있다', '모른다']), pick: 0 }),
  Object.freeze({ n: 283, key: 'man', mapId: 116, funcId: null, pc: null, body: 18, labels: Object.freeze(['남자', '여자']), pick: 0 }),
  Object.freeze({ n: 284, key: 'suspect116', mapId: 116, funcId: null, pc: null, body: 24, labels: Object.freeze(['김주환', '허강민', '제3의 인물']), pick: 1 }),
  Object.freeze({ n: 285, key: 'device', mapId: 116, funcId: null, pc: null, body: 53, labels: Object.freeze(['사건현장에 장치가 있었다', '그건 허강민이 아니다']), pick: 0 }),
  Object.freeze({ n: 286, key: 'room', mapId: 116, funcId: null, pc: null, body: 125, labels: Object.freeze(['버튼으로 회전하는 방', '스위치로 열리는 문', '퍼즐로 열리는 셔터']), pick: 0 }),
  Object.freeze({ n: 287, key: 'help', mapId: 116, funcId: null, pc: null, body: 12, labels: Object.freeze(['공범의 도움', '녹음 테이프']), pick: 0 }),
  Object.freeze({ n: 288, key: 'heard', mapId: 116, funcId: null, pc: null, body: 150, labels: Object.freeze(['은영씨의 불평을 들은 일', '태현과 승아의 대화를 들은 일']), pick: 1 }),
  Object.freeze({ n: 289, key: 'named', mapId: 116, funcId: null, pc: null, body: 166, labels: Object.freeze(['김주환', '박다희', '제 3의 인물']), pick: 0 }),
]);

/** Minigame constants (model-verified schedules). */
export const ENDING16_MINI1_HOLDS = Object.freeze([
  Object.freeze({ index: 0, ms: 1600 }),
  Object.freeze({ index: 1, ms: 1600 }),
  Object.freeze({ index: 2, ms: 1600 }),
  Object.freeze({ index: 5, ms: 1600 }),
]);
export const ENDING16_MINI2_CELLS = Object.freeze([7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8]);
export const ENDING16_MINI3_LAYERS = Object.freeze([
  Object.freeze({ layer: 0, left: 77, up: 103 }),
  Object.freeze({ layer: 1, left: 69, up: 95 }),
  Object.freeze({ layer: 2, left: 23, up: 49 }),
]);
export const ENDING16_MINI4_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'down', count: 1 }),
  Object.freeze({ index: 1, dir: 'up', count: 3 }),
  Object.freeze({ index: 2, dir: 'up', count: 1 }),
]);
export const ENDING16_MINI4_ANSWER = Object.freeze([9, 3, 1]);
export const ENDING16_MINI6_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'up', count: 4 }),
  Object.freeze({ index: 1, dir: 'up', count: 1 }),
  Object.freeze({ index: 2, dir: 'up', count: 5 }),
]);
export const ENDING16_MINI6_ANSWER = Object.freeze([4, 1, 5]);

/**
 * Pure choice-site lookup (testable): the answer site for route step n, or
 * null when n answers no blocking choice.
 */
export function ending16ChoiceSite(n) {
  return ENDING16_CHOICE_SITES.find((s) => s.n === n) ?? null;
}

/**
 * Pure new-step selection (testable): exactly the entries with
 * `n` in 1..210,212..290 (289 total; n=211 removed as redundant) in route
 * order. Throws on an empty table.
 */
export function selectEnding16Steps(steps = ENDING16_NEW_STEPS) {
  const list = Array.isArray(steps) ? steps : [...steps];
  assert.ok(list.length > 0, 'selectEnding16Steps: step table is empty');
  return [...list].sort((a, b) => a.n - b.n);
}

/**
 * Record one visible ending16-text sighting with duplicate suppression.
 * Pure (testable): keyed on the EXACT title `엔딩12 [때늦은 후회]`.
 */
export function noteEnding16Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩16 \[눈부신 하늘\]/);
}

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * source body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding16ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the verified tail performs no
 * inventory write on the terminal inspect (items 39/50 held), so the terminal
 * inventory must read exactly ordered [39, 50].
 */
export function isEnding16TerminalInventory(types) {
  return Array.isArray(types) && types.length === 2 && types[0] === 39 && types[1] === 50;
}

/**
 * Pure receipt check (testable): delegates to the maintained native
 * paint-receipt contract in routes.mjs.
 */
export function isEnding16ReceiptCurrent(receipt, live) {
  if (!receipt || typeof receipt !== 'object') return false;
  if (!live || typeof live !== 'object') return false;
  if (live.kind !== 2) return false;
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
    { expectId: 2, mapId: live.mapId },
  );
}

/**
 * Pure ending16 terminal readiness (testable): fixed to the M33 / kind 2
 * site (true-ending credits roll).
 */
export function isEnding16TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.mapId !== ENDING16_TERMINAL_MAP) return false;
  return isTerminalGameoverKindReady(ui, { expectId: 2, mapId: ENDING16_TERMINAL_MAP });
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

export const ENDING16_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
export const ENDING16_TITLE_TIMEOUT_MS = 60_000;
export const ENDING16_TITLE_STABLE_MS = 1_000;
export const ENDING16_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING16_PROFILE_VERSION = 1;
export const ENDING16_PROFILE_OPTIONS = 5;
export const ENDING16_PROFILE_ENDINGS = 3;

export function isEnding16TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING16_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

export function isEnding16ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING16_PROFILE_FORMAT) return false;
  if (value.version !== ENDING16_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING16_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING16_PROFILE_ENDINGS) return false;
  if (!value.endings.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return false;
  return true;
}

export function isEnding16OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING16_PROFILE_OPTIONS || afterOptions.length !== ENDING16_PROFILE_OPTIONS) return false;
  if (!beforeOptions.every((v) => Number.isInteger(v))) return false;
  if (!afterOptions.every((v) => Number.isInteger(v))) return false;
  return beforeOptions.every((v, i) => v === afterOptions[i]);
}

export const ENDING16_TERMINAL_STEPS = Object.freeze([
  'fresh-ending16-terminal-gameover2-ending16',
  'fresh-ending16-credits-roll',
  'fresh-ending16-credits-end-card',
  'fresh-ending16-credits-fade',
  'fresh-ending16-credits-return-main',
]);

export async function readEnding16CompletionSeam(page) {
  return page.evaluate(() => {
    const isShown = (el) => {
      if (!el || el.hidden) return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const parse = (node) => {
      try {
        return node ? JSON.parse(node.textContent) : null;
      } catch {
        return null;
      }
    };
    const status = document.getElementById('status')?.textContent ?? null;
    const controls = [...(document.querySelector('div[data-native-title-menu]')
      ?.querySelectorAll('button[data-control]') ?? [])]
      .filter(isShown)
      .map((button) => button.getAttribute('data-control'));
    const root = document.getElementById('inspector');
    const firstPre = root?.querySelector('pre');
    const receiptPre = root?.querySelector('pre[data-terminal-receipts]');
    const identityPre = root?.querySelector('pre[data-terminal-identity]');
    return {
      status,
      controls,
      canvasVisible: isShown(document.getElementById('game')),
      inspectorFull: firstPre ? firstPre.innerText : (root?.innerText ?? ''),
      snapshot: parse(root?.querySelector('pre:not([data-terminal-receipts]):not([data-terminal-identity])')),
      receipts: parse(receiptPre),
      identity: parse(identityPre),
      identityPresent: Boolean(identityPre),
    };
  });
}

function latestReceipt(seam) {
  return Array.isArray(seam?.receipts) ? seam.receipts.at(-1) ?? null : null;
}

/** Validate a credits paint against its current identity and the preceding Kind 2 presentation. */
export function isEnding16CreditsFrame(seam, gameover) {
  if (seam?.canvasVisible !== true) return false;
  const snapshot = seam.snapshot;
  if (snapshot?.mapId !== ENDING16_TERMINAL_MAP || snapshot.wait !== 'credits') return false;
  if (snapshot.pendingRequest?.type !== 'credits' || snapshot.pendingRequest.gameOverId !== 2) return false;
  const identity = seam.identity;
  if (identity?.family !== 'credits' || identity.mapId !== ENDING16_TERMINAL_MAP) return false;
  const receipt = latestReceipt(seam);
  return isTerminalReceiptCurrent(receipt, identity)
    && gameover?.family === 'gameover' && gameover.kind === 2 && gameover.mapId === ENDING16_TERMINAL_MAP
    && receipt.sessionToken === gameover.sessionToken
    && receipt.request === gameover.request
    && receipt.occurrence === gameover.occurrence + 1
    && receipt.paintedAt >= gameover.paintedAt;
}

/** The observed fade must advance through its last painted frame before MAIN appears. */
export function isEnding16CompletionRetained(seam, fade) {
  if (!isEnding16TitleDestination(seam) || seam.canvasVisible !== true) return false;
  if (seam.identityPresent !== false || seam.snapshot !== null) return false;
  const identity = fade?.identity;
  if (identity?.family !== 'credits' || identity.mapId !== ENDING16_TERMINAL_MAP
    || identity.phase !== 2 || identity.y !== SCREEN_CENTER_Y
    || !Number.isInteger(identity.counter) || identity.counter < 1 || identity.counter >= PHASE2_THRESHOLD) {
    return false;
  }
  const fadeReceipt = latestReceipt(fade);
  if (!isTerminalReceiptCurrent(fadeReceipt, identity)) return false;
  const remaining = PHASE2_THRESHOLD - identity.counter;
  const finalReceipt = latestReceipt(seam);
  return isTerminalReceiptCurrent(finalReceipt, {
    ...identity,
    revision: identity.revision + remaining,
    generation: identity.generation + remaining,
    paintSerial: identity.paintSerial + remaining,
  }) && finalReceipt.paintedAt >= fadeReceipt.paintedAt;
}

/** Read back the exact retained credits receipt from the text the runner captures at MAIN. */
export function ending16DestinationReadback(seam) {
  const receipt = latestReceipt(seam);
  assert.ok(receipt?.family === 'credits', 'ending16: final readback requires a retained credits receipt');
  // The inspector nests each receipt with one extra space in its JSON array.
  const readback = JSON.stringify(receipt, null, 1).replaceAll('\n', '\n ');
  assert.ok(seam.inspectorFull?.includes(readback), 'ending16: final credits receipt missing from current inspector text');
  return readback;
}

async function awaitEnding16CreditsFrame(ctx, label, gameover, matchesFrame, {
  timeoutMs = 120_000,
  intervalMs = 100,
  requireVisibleText = false,
} = {}) {
  const { page } = ctx;
  return poll(page, async () => {
    const seam = await readEnding16CompletionSeam(page);
    if (isEnding16CreditsFrame(seam, gameover) && matchesFrame(seam.identity)) {
      if (!requireVisibleText) return { ok: true, value: seam };
      const canvasSample = await canvasLitPixels(page);
      if (canvasSample.ok && canvasSample.lit > 0) return { ok: true, value: { ...seam, canvasSample } };
      return { ok: false, detail: `credits canvas has no visible text (${JSON.stringify(canvasSample)})` };
    }
    return { ok: false, detail: `wait=${seam.snapshot?.wait ?? '-'} identity=${JSON.stringify(seam.identity)} status=${seam.status}` };
  }, { timeoutMs, intervalMs, describe: label });
}

export async function awaitEnding16TitleDestination(ctx, label, fade, {
  timeoutMs = ENDING16_TITLE_TIMEOUT_MS,
  stableMs = ENDING16_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const destination = await poll(page, async () => {
    const seam = await readEnding16CompletionSeam(page);
    if (isEnding16CompletionRetained(seam, fade)) return { ok: true, value: seam };
    return { ok: false, detail: `controls=${seam.controls.join('|')} identity=${JSON.stringify(seam.identity)} lastPaint=${JSON.stringify(latestReceipt(seam))} status=${seam.status}` };
  }, { timeoutMs, intervalMs: 100, describe: label });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding16CompletionSeam(page);
  assert.ok(isEnding16CompletionRetained(stable, fade), `${label}: completed credits receipt and MAIN controls must stay visible`);
  assert.deepEqual(latestReceipt(stable), latestReceipt(destination), `${label}: same retained final credits paint`);
  return stable;
}

/**
 * Pure profile bank transition check for ending 16 (testable): bit 16 newly
 * set in byte 2 ([2,0,0] -> [2,0,1]), ending-1 bit retained, every other bit
 * preserved. A wrong bit, a preloaded bit 16, or any unexpected appearance is
 * false, never a pass.
 */
export function isEnding16ProfileTransition(beforeBytes, afterBytes) {
  const valid = (bank) => (
    Array.isArray(bank) && bank.length === 3
    && bank.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)
  );
  if (!valid(beforeBytes) || !valid(afterBytes)) return false;
  if ((beforeBytes[2] & 1) !== 0) return false;
  if ((afterBytes[2] & 1) !== 1) return false;
  if ((afterBytes[2] & ~1) !== (beforeBytes[2] & ~1)) return false;
  if (afterBytes[0] !== beforeBytes[0] || afterBytes[1] !== beforeBytes[1]) return false;
  return true;
}

/**
 * Build ending16 evidence only after the observed credits return to MAIN.
 * The runner independently checks the recorded trace, retained receipt
 * readback, and newly set ending bit against its own observations.
 */
export function buildEnding16Evidence({
  trace, completion, fade, sighting, beforeEndings, afterEndings,
}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending16: evidence trace needs >= 2 steps');
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending16: trace step non-empty');
    assert.ok(Number.isFinite(entry.t), 'ending16: trace timestamp finite');
  }
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i].t >= trace[i - 1].t, 'ending16: trace timestamps non-decreasing');
  }
  assert.deepEqual(trace.slice(-ENDING16_TERMINAL_STEPS.length).map((entry) => entry.step),
    [...ENDING16_TERMINAL_STEPS], 'ending16: ordered gameover, credits and MAIN observations required');
  assert.ok(isEnding16CompletionRetained(completion, fade), 'ending16: completed credits paint and MAIN required');
  const readback = ending16DestinationReadback(completion);
  assert.ok(
    typeof sighting === 'string' && sighting.includes(ENDING16_TEXT),
    'ending16: sighting must carry the exact ending16 title',
  );
  assert.deepEqual([...beforeEndings], [...ENDING16_PROFILE_BEFORE], 'ending16: bank before is [2,0,0]');
  assert.deepEqual([...afterEndings], [...ENDING16_PROFILE_AFTER], 'ending16: bank after is [2,0,1]');
  assert.ok(isEnding16ProfileTransition(beforeEndings, afterEndings), 'ending16: bank transition sets only bit 16');
  return {
    ending: 16,
    newgame: {
      action: 'fresh ending1 and automatic next cycle, then the second-cycle route through Kind 2 and credits to MAIN',
      trace: trace.map((entry) => ({ step: entry.step, t: entry.t })),
    },
    terminal: {
      readback,
      boundary: 'credits-return-main',
    },
    store: { key: 'roomofprey.profile', path: ENDING16_STORE_PATH, encoding: 'native-ending-bank', bitMask: ENDING16_BIT_MASK },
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
export function ending16NativeOf(snap, world) {
  const camera = snap?.camera ?? { x: 0, y: 0 };
  const origin = snap?.viewport?.origin ?? { x: 0, y: 0 };
  return { x: world.x - camera.x + origin.x, y: world.y - camera.y + origin.y };
}

export const ENDING16_CLICK_MARGIN = 15;

export function isEnding16Interior(native, margin = ENDING16_CLICK_MARGIN) {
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
export function isEnding16Clickable(native) {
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
export function isEnding16ViewportStalled(prevCamera, camera, prevCursor, cursor) {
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
 * the cursor can still move, keep pressing toward the target up to the
 * 80-iteration cap. Wait for each camera pan to settle so the following
 * room input uses the rendered viewport. The cap
 * applies the same clickable-bound acceptance as a final guard.
 */
export async function ensureInteriorViewport(ctx, world, mapId, label) {
  const { page } = ctx;
  await focusGame(ctx, `${label}:focus`);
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
    const native = ending16NativeOf(snap, world);
    if (isEnding16Interior(native)) {
      ctx.record({ cameraNudge: label, steps: i, native, camera: { ...snap.camera } });
      return { steps: i, native };
    }
    const camera = snap.camera ?? { x: 0, y: 0 };
    const cursor = snap.cursor ?? { x: 0, y: 0 };
    if (isEnding16ViewportStalled(prevCamera, camera, prevCursor, cursor)) {
      if (isEnding16Clickable(native)) {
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
    const m = ENDING16_CLICK_MARGIN;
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
  const native = ending16NativeOf(snap, world);
  if (isEnding16Clickable(native)) {
    ctx.record({ cameraNudge: label, steps: 80, native, camera: { ...snap.camera }, capped: true });
    return { steps: 80, native, stalled: true };
  }
  throw new Error(
    `${label}: point unreachable: outside clickable canvas at max camera `
    + `(native=${native.x.toFixed(1)},${native.y.toFixed(1)})`,
  );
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

/** Real wall-break minigame 0 with native keys and visible progress. */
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
 * Run the fresh chained ending16 continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-16 evidence metadata for the wrapper
 *   to register (no registration here).
 */
export async function runFreshEnding16(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding16: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding16: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;
  assert.equal(ENDING16_PREFIX_ACTIONS, 155, 'ending16: 155-action prefix');
  assert.equal(ENDING16_NEW_STEPS.length, 289, 'ending16: 289 new second-cycle actions');
  assert.ok(!ENDING16_NEW_STEPS.some((s) => s.n === 211), 'ending16: n=211 edge removed (folded into n=210)');
  assert.equal(ENDING16_NEW_STEPS[0].n, 1, 'ending16: new steps start at n=1');
  assert.equal(ENDING16_NEW_STEPS[ENDING16_NEW_STEPS.length - 1].n, 290, 'ending16: new steps end at n=290');
  {
    // n=210 includes the stair's down-edge transition from 29 to 27, with
    // the flashlight consumed and useData cleared.
    const s210 = ENDING16_NEW_STEPS.find((s) => s.n === 210);
    assert.equal(s210.after, 27, 'ending16: n=210 lands on map 27');
    assert.deepEqual([...s210.expInv], [42, 52], 'ending16: n=210 consumes the flashlight');
    assert.deepEqual([...s210.expUse], [-1, -1, -1], 'ending16: n=210 clears useData');
  }

  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding16: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending16: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending16: intermediate profile parses');
  assert.equal(isEnding16ProfileEnvelope(storeMid.value), true, 'ending16: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [...ENDING16_PROFILE_BEFORE], 'ending16: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending16-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending16:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending16: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending16: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending16: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding16ProfileEnvelope(storeCycle.value), true, 'ending16: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [...ENDING16_PROFILE_BEFORE], 'ending16: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding16OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending16: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending16-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending16-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  const opening = await driveToIdle(ctx, { label: 'ending16-opening-settle' });
  mergeMapsSeen(mapsSeen, opening.mapsSeen);
  assert.ok(opening.mapsSeen.includes(105), `ending16: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending16: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending16: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending16: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending16-map0-idle');
  ctx.record({ caseStep: 'ending16-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const tChoices = {};
  const traceStepFor = (site) => `fresh-ending16-choice-${site.key}`;
  let terminalResult = null;

  for (const step of ENDING16_NEW_STEPS) {
    const label = `fe16-${step.n}`;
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
        await checkpointShot(ctx, 'fe16-mini0-success');
        continue;
      }
      if (id === 1) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /뜨거운 김을 쐬어/, `${label}: steam instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini1Steam(ctx, label, { holds: [...ENDING16_MINI1_HOLDS] });
        await minigameConfirm(ctx, `${label}:result`);
        await awaitMinigameClose(ctx, label);
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini1`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini1`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe16-mini1-success');
        continue;
      }
      if (id === 2) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /흩어진 블[록럭]을 순서대로 배열하라/, `${label}: slide instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini2Slide(ctx, label, { cells: [...ENDING16_MINI2_CELLS] });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini2`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini2`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe16-mini2-success');
        continue;
      }
      if (id === 3) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /문장 안에 숨겨진 힌트를 찾아라/, `${label}: slate instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini3Slate(ctx, label, { layers: [...ENDING16_MINI3_LAYERS] });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini3`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini3`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe16-mini3-return');
        continue;
      }
      if (id === 4 || id === 6) {
        const edits = id === 4 ? [...ENDING16_MINI4_EDITS] : [...ENDING16_MINI6_EDITS];
        const answer = id === 4 ? [...ENDING16_MINI4_ANSWER] : [...ENDING16_MINI6_ANSWER];
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /세 ?자리 숫자로 된 암호를 입력하라/, `${label}: lock instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveLockDigits(ctx, label, { edits, answer });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after lock${id}`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after lock${id}`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, `fe16-lock${id}-success`);
        continue;
      }
      throw new Error(`${label}: unknown minigame ${id}`);
    }
    if (step.action.choice !== undefined) {
      const site = ending16ChoiceSite(step.n);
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
        // Chained answer (n114 -> n115, n282 -> n283 -> ... -> n289): the
        // answer runs with real dialogue into the NEXT blocking choice.
        // Drain with genuine inputs and bind the drained select to the
        // chronologically next route step (which must be the next choice
        // answer); the next loop iteration answers it. Never settle through
        // driveToIdle here, which must keep throwing on select.
        const drained = await drainDialogueToSelect(ctx, `${label}:chained`);
        mergeMapsSeen(mapsSeen, drained.mapsSeen);
        const idx = ENDING16_NEW_STEPS.findIndex((st) => st.n === step.n);
        const next = ENDING16_NEW_STEPS[idx + 1];
        assert.ok(next && next.action && next.action.choice !== undefined && next.select, `${label}: chained select must lead to the next choice answer (next is ${next ? next.n : 'none'})`);
        const nextSite = ending16ChoiceSite(next.n);
        assert.ok(nextSite, `${label}: known choice site for chained answer step ${next.n}`);
        assert.deepEqual(
          (drained.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(drained.snap.mapId, [...next.select.labels]),
          `${label}: exact live chained labels`,
        );
        assert.ok(isEnding16ChoiceBody(drained.snap.select, next.select.body), `${label}: chained body`);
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
        const openerIdx = ENDING16_NEW_STEPS.findIndex((st) => st.n === step.n);
        const openerAnswer = ENDING16_NEW_STEPS[openerIdx + 1];
        assert.ok(openerAnswer && openerAnswer.action && openerAnswer.action.choice !== undefined && openerAnswer.select, `${label}: to-select step needs the following choice answer`);
        const openerSite = ending16ChoiceSite(openerAnswer.n);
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
          isEnding16ChoiceBody(choice.snap.select, openerAnswer.select.body),
          `${label}: choice body ${openerAnswer.select.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
        );
        assert.deepEqual(inventoryTypes(choice.snap), [...step.expInv], `${label}: select inventory`);
        assert.deepEqual(tupleOf(choice.snap), [...step.expUse], `${label}: select useData`);
        assertStepBanks(choice.snap, step, label);
        ctx.record({ selectStep: label, body: openerAnswer.select.body });
        continue;
      }
      if (step.wait === 'gameover') {
        // Terminal inspect (step 290 only): the real click fires the
        // kind-2 unlock, then the dialogue drains DIRECTLY into the typed
        // gameover-2 boundary with the ending16-specific noter (never
        // through driveToIdle, which must keep throwing on gameover).
        assert.equal(step.n, 290, `${label}: gameover inspect only planned for step 290`);
        assert.deepEqual(step.pend, { type: 'gameover', id: 2 }, `${label}: terminal pending gameover 2`);
        assert.deepEqual(snap.pendingRequest ?? null, null, `${label}: no pending before the terminal click`);
        await clickWorld(ctx, { ...step.world }, `${label}:terminal-click`);
        const gameover = await driveToGameoverBoundary(ctx, { label: `${label}:drain`, expectId: 2, noteSighting: noteEnding16Sighting });
        mergeMapsSeen(mapsSeen, gameover.mapsSeen);
        assert.ok(gameover.endingSightings.length > 0, 'ending16: visible ending16 text sighted during drain');
        assert.ok(
          gameover.endingSightings.some((sg) => sg.includes(ENDING16_TEXT)),
          `ending16: exact ${ENDING16_TEXT} sighted (got: ${gameover.endingSightings.join('|')})`,
        );
        assert.equal(gameover.snap.mapId, ENDING16_TERMINAL_MAP, 'ending16: terminal on map 33');
        assert.deepEqual(gameover.snap.pendingRequest, { type: 'gameover', id: 2 }, 'ending16: terminal pending gameover 2');
        assert.ok(
          isEnding16TerminalInventory(inventoryTypes(gameover.snap)),
          `ending16: terminal inventory exactly [39, 50] (got [${inventoryTypes(gameover.snap)}])`,
        );
        assert.deepEqual([...(gameover.snap.switches?.quest ?? [])], [...ENDING16_TERMINAL_QUEST], 'ending16: terminal quest bank');
        assert.deepEqual([...(gameover.snap.switches?.events ?? [])], [...ENDING16_TERMINAL_EVENTS], 'ending16: terminal event bank');
        assertStepBanks(gameover.snap, step, `${label}:terminal`);
        terminalResult = gameover;
        break;
      }
      if (step.pend && step.pend.type === 'minigame') {
        const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId, allowMinigame: true }, label);
        mergeMapsSeen(mapsSeen, result.mapsSeen);
        assert.equal(result.stopped, 'minigame', `${label}: stops at minigame handoff`);
        assert.deepEqual(result.snap.pendingRequest, step.pend, `${label}: pending minigame ${step.pend.id}`);
        assert.equal(result.snap.mapId, step.mapId, `${label}: minigame on map ${step.mapId}`);
        assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData at handoff`);
        assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: inventory at handoff`);
        await checkpointShot(ctx, `fe16-minigame${step.pend.id}-entry`);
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

  for (const site of ENDING16_CHOICE_SITES) {
    assert.ok(tChoices[site.key] !== undefined && tChoices[site.key] !== null, `ending16: ${site.key} choice (step ${site.n}) must have been answered`);
  }

  assert.ok(terminalResult, 'ending16: step-290 terminal drain must have produced the gameover-2 boundary');
  const terminal = terminalResult;

  // Capture the current Kind 2 paint before the automatic credits transition.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending16-terminal', {
    expectId: 2, mapId: ENDING16_TERMINAL_MAP, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending16: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending16: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending16: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 2 }, 'ending16: terminal pending request');
  assert.ok(
    isEnding16TerminalReady(terminalUi),
    `ending16: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  const tTerminal = Date.now();
  ctx.record({ traceStep: ENDING16_TERMINAL_STEPS[0], t: tTerminal, receipt: terminalUi.receipt });
  await checkpointShot(ctx, 'ending16-terminal-gameover2');
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 33'), 'ending16: inspector shows map 33');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending16: inspector shows gameover wait');

  const recordTerminal = (step, seam) => {
    const t = Date.now();
    ctx.record({ traceStep: step, t, identity: seam.identity, receipt: latestReceipt(seam), canvasSample: seam.canvasSample ?? null });
    return { step, t };
  };
  const roll = await awaitEnding16CreditsFrame(ctx, 'ending16 visible credits roll', terminalUi.receipt,
    ({ phase, counter }) => phase === 0 && counter > 0, { requireVisibleText: true });
  const rollStep = recordTerminal(ENDING16_TERMINAL_STEPS[1], roll);
  await checkpointShot(ctx, 'ending16-credits-roll');
  await focusGame(ctx, 'ending16 credits acknowledge');

  const endCard = await awaitEnding16CreditsFrame(ctx, 'ending16 centered credits end card', terminalUi.receipt,
    ({ phase, y, paintSerial }) => phase === 1 && y === SCREEN_CENTER_Y && paintSerial > roll.identity.paintSerial,
    { requireVisibleText: true });
  const endCardStep = recordTerminal(ENDING16_TERMINAL_STEPS[2], endCard);
  await checkpointShot(ctx, 'ending16-credits-end-card');

  const [fade] = await Promise.all([
    awaitEnding16CreditsFrame(ctx, 'ending16 credits fade after Enter', terminalUi.receipt,
      ({ phase, counter, paintSerial }) => phase === 2 && counter > 0 && counter < PHASE2_THRESHOLD
        && paintSerial > endCard.identity.paintSerial, { timeoutMs: 10_000, intervalMs: 30 }),
    page.keyboard.press('Enter'),
  ]);
  const fadeStep = recordTerminal(ENDING16_TERMINAL_STEPS[3], fade);
  const completion = await awaitEnding16TitleDestination(ctx, 'ending16 credits return to MAIN', fade);
  const completionStep = recordTerminal(ENDING16_TERMINAL_STEPS[4], completion);
  await checkpointShot(ctx, 'ending16-credits-return-main');

  // Read the independently persisted ending bank after the return to MAIN.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending16: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending16: end profile parses');
  assert.equal(isEnding16ProfileEnvelope(storeAfter.value), true, 'ending16: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [...ENDING16_PROFILE_AFTER], `ending16: endings are [2,0,1] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.ok(
    isEnding16ProfileTransition(storeMid.value?.endings, storeAfter.value?.endings),
    'ending16: bank transition sets only bit 16 (actual vs actual)',
  );
  assert.ok(
    isEnding16OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending16: five options preserved from the intermediate observation through the credits return',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending16-credits-complete',
    mapsSeen: [...mapsSeen],
    endings: storeAfter.value?.endings,
    options: [...storeAfter.value.options],
    status: finalStatus,
  });

  const trace = [
    { step: 'fresh-ending16-auto-newcycle', t: tAutoNewcycle },
    ...ENDING16_CHOICE_SITES.map((site) => ({ step: traceStepFor(site), t: tChoices[site.key] })),
    { step: ENDING16_TERMINAL_STEPS[0], t: tTerminal },
    rollStep, endCardStep, fadeStep, completionStep,
  ];
  const evidence = buildEnding16Evidence({
    trace,
    completion,
    fade,
    sighting: terminal.endingSightings.find((sg) => sg.includes(ENDING16_TEXT)) ?? null,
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
    finalCreditsReceipt: latestReceipt(completion),
    intermediateStore: [2, 0, 0],
    intermediateOptions: [...storeMid.value.options],
    storeAfter: storeAfter.value?.endings,
    finalOptions: [...storeAfter.value.options],
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [16],
      features: ['second-cycle', 'ending16', 'newcycle-auto', 'true-ending-credits', 'minigames'],
    },
    endingEvidence: [evidence],
  };
}
