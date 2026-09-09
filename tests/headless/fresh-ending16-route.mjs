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
 * Terminal site (model-verified): M33/F2 byte 117 op54[16], game-over kind 2
 * (the true-ending credits roll). The route stops at the typed gameover-2
 * boundary on map 33 (never acknowledges past it before evidence capture)
 * and proves ending 16 with boundary `credits` and the gameover readback,
 * exactly as the runner ending-evidence contract allows. No title-return
 * observation: kind-2 completion semantics differ from the GO3 chains, so
 * the GO3 title-destination helpers below stay unused by this route.
 *
 * Steps 1..173 are action-identical to the browser-proven ending12 steps, so
 * their world points are reused verbatim from fresh-ending12-data.mjs
 * (notably map 7 event 8 -> (337.4,147.6), event 5 -> (147.8,137.8)); steps
 * 174..210,212..290 keep the model points behind the stall-accepting
 * ensureInteriorViewport camera nudge (copied verbatim from
 * fresh-ending6-route.mjs). Every late item step passes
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
import { ENDING16_NEW_STEPS, ENDING16_PREFIX_ACTIONS } from './fresh-ending16-data.mjs';
import { APPROVED_CHOICE_LABEL_CORRECTIONS } from '../../src/game/vm.js';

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
export const ENDING16_FINAL_NATIVE_STATE = 9;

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

export async function readEnding16CompletionSeam(page) {
  return page.evaluate(() => {
    const status = document.getElementById('status')?.textContent ?? null;
    const controls = [...(document.querySelector('div[data-native-title-menu]')
      ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'));
    const root = document.getElementById('inspector');
    const firstPre = root?.querySelector('pre');
    const inspectorFull = firstPre ? firstPre.innerText : (root?.innerText ?? '');
    let receipts = null;
    try {
      const receiptsPre = root?.querySelector('pre[data-terminal-receipts]');
      receipts = receiptsPre ? JSON.parse(receiptsPre.textContent) : null;
    } catch {
      receipts = null;
    }
    let identity = null;
    let identityPresent = false;
    try {
      const identityPre = root?.querySelector('pre[data-terminal-identity]');
      if (identityPre) {
        identityPresent = true;
        identity = JSON.parse(identityPre.textContent);
      }
    } catch {
      identity = null;
    }
    return { status, controls, inspectorFull, receipts, identity, identityPresent };
  });
}

export function isEnding16CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding16TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== ENDING16_TERMINAL_MAP) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING16_FINAL_NATIVE_STATE) return false;
  for (const key of ['revision', 'generation', 'paintSerial']) {
    if (!Number.isInteger(latest[key]) || latest[key] < 1) return false;
  }
  if (typeof latest.paintedAt !== 'number' || !Number.isFinite(latest.paintedAt) || latest.paintedAt <= 0) return false;
  if (!Number.isInteger(anchor.revision) || anchor.revision < 0) return false;
  if (!Number.isInteger(anchor.generation) || anchor.generation < 0) return false;
  if (!Number.isInteger(anchor.paintSerial) || anchor.paintSerial < 1) return false;
  if (typeof anchor.paintedAt !== 'number' || !Number.isFinite(anchor.paintedAt) || anchor.paintedAt <= 0) return false;
  if (latest.revision < anchor.revision) return false;
  if (latest.generation < anchor.generation) return false;
  if (latest.paintSerial < anchor.paintSerial) return false;
  if (latest.paintedAt < anchor.paintedAt) return false;
  if (seam.identityPresent !== false) return false;
  return true;
}

export function latestEnding16CompletionReceipt(seam) {
  if (!seam || typeof seam !== 'object') return null;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return null;
  const latest = seam.receipts[seam.receipts.length - 1];
  return latest && typeof latest === 'object' ? latest : null;
}

/**
 * Derive the verbatim CURRENT final readback from the title-destination
 * seam: the retained GO3 site text spanning the `"mapId": 26` and
 * `"kind": 3` markers in the currently observed inspector text (the exact
 * text the unchanged runner re-reads at cleanup). This is a non-announced
 * hook: it never comes from the #status sentence (the pack-1 title return
 * writes none) nor from the early `"wait": "gameover"` paint readback,
 * which is preserved separately and never reused here. Throws unless the
 * destination is the native MAIN title and the retained receipt site is
 * present.
 */
export function ending16DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending16: completion seam required for the final readback');
  assert.ok(isEnding16TitleDestination(seam), 'ending16: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 26'),
    'ending16: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending16: final readback needs the retained GO3 kind in the current inspector text',
  );
  // S06-V02: the readback is the retained GO3 site span from the
  // inspector text (non-announced hook), never the #status sentence.
  const siteMarker = `"mapId": 26`;
  const kindMarker = '"kind": 3';
  const siteAt = seam.inspectorFull.indexOf(siteMarker);
  const kindAt = seam.inspectorFull.indexOf(kindMarker);
  const spanStart = Math.min(siteAt, kindAt);
  const spanEnd = Math.max(siteAt + siteMarker.length, kindAt + kindMarker.length);
  return seam.inspectorFull.slice(spanStart, spanEnd);
}

export async function awaitEnding16TitleDestination(ctx, label, {
  timeoutMs = ENDING16_TITLE_TIMEOUT_MS,
  stableMs = ENDING16_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding16CompletionSeam(page);
    if (isEnding16TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding16CompletionSeam(page);
  assert.ok(
    isEnding16TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
}

/**
 * Pure ending16 evidence builder (testable): constructs the single runner
 * `endingEvidence` entry for ending 12 and enforces the exact contract bits
 * that the runner re-validates independently. Throws (never a pass) when:
 * the trace has fewer than 2 steps, a step is empty, timestamps regress,
 * the readback is not the observed title status line, the sighting misses
 * the exact ending16 title, or the bank transition is not exactly
 * `[2,0,0]` -> `[2,16,0]` (ending-12 mask 16 newly set in byte 1,
 * ending-1 mask 2 retained).
 */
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
 * Pure ending16 evidence builder (testable): constructs the single runner
 * `endingEvidence` entry for ending 16 and enforces the exact contract bits
 * that the runner re-validates independently. Throws (never a pass) when:
 * the trace has fewer than 2 steps, a step is empty, timestamps regress,
 * the readback is not the observed gameover inspector line
 * (`'"wait": "gameover"'`, >= 8 chars, verbatim in the captured terminal
 * text), the sighting misses the exact ending16 title, or the bank
 * transition is not exactly `[2,0,0]` -> `[2,0,1]` (ending-16 mask 1 in
 * byte 2 newly set, ending-1 mask 2 in byte 0 retained).
 */
export function buildEnding16Evidence({
  trace, readback, sighting, beforeEndings, afterEndings,
}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending16: evidence trace needs >= 2 steps');
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending16: trace step non-empty');
    assert.ok(Number.isFinite(entry.t), 'ending16: trace timestamp finite');
  }
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i].t >= trace[i - 1].t, 'ending16: trace timestamps non-decreasing');
  }
  assert.ok(
    typeof readback === 'string' && readback.includes('"wait": "gameover"') && readback.trim().length >= 8,
    'ending16: readback must be the observed gameover inspector line',
  );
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
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real twenty-one-choice second-cycle route with six minigames to the kind-2 credits terminal of ending16',
      trace: trace.map((entry) => ({ step: entry.step, t: entry.t })),
    },
    terminal: {
      readback,
      boundary: 'credits',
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
 * the cursor is still moving (or the camera still panning), keep pressing
 * toward the target up to the 80-iteration cap. The 80-iteration cap
 * applies the same clickable-bound acceptance as a final guard.
 */
export async function ensureInteriorViewport(ctx, world, mapId, label) {
  const { page } = ctx;
  await focusGame(ctx, `${label}:focus`);
  let prevCamera = null;
  let prevCursor = null;
  for (let i = 0; i < 80; i++) {
    const snap = await needSnapshot(page, `${label}:nudge-${i}`);
    assert.ok(snapshotIdle(snap), `${label}: room must be idle for camera nudge (wait=${snap.wait})`);
    assert.equal(snap.mapId, mapId, `${label}: expected map ${mapId}, on ${snap.mapId}`);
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
  const snap = await needSnapshot(page, `${label}:nudge-final`);
  assert.ok(snapshotIdle(snap), `${label}: room must be idle for camera nudge (wait=${snap.wait})`);
  assert.equal(snap.mapId, mapId, `${label}: expected map ${mapId}, on ${snap.mapId}`);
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

/** Real wall-break minigame 0 (90 genuine canvas button clicks, no cancel path). */
async function driveWallMini0(ctx, label) {
  const { page } = ctx;
  await requireMinigamePanel(ctx, label);
  const mgText = await minigameText(page);
  assert.match(mgText, /약한 벽을 망치로 부수고 탈출하라/, `${label}: wall instruction`);
  await minigameConfirm(ctx, `${label}:instructions`);
  await poll(page, async () => {
    const count = await page.evaluate(() => document.querySelectorAll('#panel-minigame .mg-grid.c2 > button').length);
    if (count === 6) return { ok: true, value: true };
    return { ok: false, detail: `wall buttons: ${count}` };
  }, { timeoutMs: 30000, intervalMs: 100, describe: `${label} wall grid` });
  const wallLabel = (idx) => page.evaluate((i) => (
    document.querySelectorAll('#panel-minigame .mg-grid.c2 > button')[i]?.textContent ?? ''
  ), idx);
  for (let cell = 0; cell < 5; cell++) {
    for (let hit = 0; hit < 15; hit++) {
      await page.click(`#panel-minigame .mg-grid.c2 > button >> nth=${cell}`);
    }
    const cellText = await wallLabel(cell);
    assert.match(cellText, /15\/15/, `${label}: wall ${cell + 1} broken (got: ${cellText})`);
    ctx.record({ minigameWall: `${label}:${cell}`, text: cellText });
  }
  for (let hit = 0; hit < 14; hit++) {
    await page.click('#panel-minigame .mg-grid.c2 > button >> nth=5');
  }
  const preText = await wallLabel(5);
  assert.match(preText, /14\/15/, `${label}: wall 6 at 14 before final (got: ${preText})`);
  await page.click('#panel-minigame .mg-grid.c2 > button >> nth=5');
  const successText = await poll(page, async () => {
    const text = await minigameText(page);
    const grid = await page.evaluate(() => document.querySelectorAll('#panel-minigame .mg-grid.c2 > button').length);
    if (/문을 발견했다/.test(text) && grid === 0) return { ok: true, value: text };
    return { ok: false, detail: `mg-text: ${text} grid: ${grid}` };
  }, { timeoutMs: 30000, intervalMs: 100, describe: `${label} wall success` });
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
 * @returns Diagnostics + strict ending-12 evidence metadata for the wrapper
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
    // Static fold guard: n=210's stair click already transitions 29->27 with
    // the flashlight consumed and useData cleared (native edge-wins).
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
        assert.match(await minigameText(page), /흩어진 블럭을 순서대로 배열하라/, `${label}: slide instruction`);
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
        assert.match(await minigameText(page), /세자리 숫자로 된 암호를 입력하라/, `${label}: lock instruction`);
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
      if (step.mapId === 7 && step.eventId === 8 && step.wait !== 'select' && !(step.pend && step.pend.type === 'minigame')) {
        // Far-right scrolling-map hotspot: the proven world point sits past
        // the maximum camera-followed viewport interior (native x stays past
        // the canvas edge, so no edge-pixel canvas click ever starts the
        // action — first campaign artifact qa-ending16-01). The point itself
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

  // Actual native canvas terminal for kind 2 (true-ending credits roll):
  // actually visible canvas, hidden obsolete panel, zero manual buttons,
  // map 33 / wait gameover with the exact pending gameover-2 request, plus
  // one actual successful current paint receipt bound to the
  // same-observation identity. The retired offer travels only as a canary;
  // no heading/offer is ever required. Observed only — never clicked, never
  // acknowledged past the boundary before evidence capture.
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
  await checkpointShot(ctx, 'ending16-terminal-gameover2');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending16-terminal-gameover2-ending16', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 33'), 'ending16: inspector shows map 33');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending16: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [2,0,1] (ending-16 mask 1 in byte 2 newly set, ending 1 in byte
  // 0 retained; any extra bit changes a byte value and fails the exact
  // comparison). The runner's own context.storageState remains authoritative
  // for the final evidence gate.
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
    'ending16: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending16-terminal-gameover2-ending16',
    mapsSeen: [...mapsSeen],
    endings: storeAfter.value?.endings,
    options: [...storeAfter.value.options],
    status: finalStatus,
  });

  // Runner-validatable readback: the gameover inspector line, verbatim in
  // the captured terminal text (same line the unchanged runner re-reads at
  // cleanup; asserted present above).
  const readback = '"wait": "gameover"';
  assert.ok(terminalUi.inspectorFull.includes(readback), 'ending16: inspector carries the evidence readback');

  const trace = [
    { step: 'fresh-ending16-auto-newcycle', t: tAutoNewcycle },
    ...ENDING16_CHOICE_SITES.map((site) => ({ step: traceStepFor(site), t: tChoices[site.key] })),
    { step: 'fresh-ending16-terminal-gameover2-ending16', t: tTerminal },
  ];
  const evidence = buildEnding16Evidence({
    trace,
    readback,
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
