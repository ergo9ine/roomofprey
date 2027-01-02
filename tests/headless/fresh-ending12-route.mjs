/** Fresh chained ending12 route (SCENARIOS owner, tracked).
 *
 * Second-cycle continuation after the caller's earned fresh-ending1 prefix:
 * 174 authored MODEL actions (steps 1..174 of
 * `.analysis/claude/routes/ending-12.json`, hand-copied frozen into
 * `tests/headless/fresh-ending12-data.mjs`; no runtime `.analysis` read)
 * through maps 0..26 (plus 101/102/112/113), with six real minigames
 * (wall mini0, steam mini1, slide mini2, slate mini3 exit, lock mini4 931,
 * lock mini6 415) and thirteen exact choices, ending at the typed
 * gameover-3 terminal on map 26 with the exact visible
 * `엔딩12 [때늦은 후회]` sighting and profile `[2,0,0]` -> `[2,16,0]`.
 *
 * Terminal site (model-verified): M26/F0 byte 102 op54[12], game-over kind 3,
 * ending text `}엔딩12 [때늦은 후회]&`, quest
 * [5,17,4,4,4,68,20,16,16]. After the M109 elbow choice the route transits
 * back to M26 and the unlock fires on the M26 re-entry inspect.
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
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING12_NEW_STEPS, ENDING12_PREFIX_ACTIONS } from './fresh-ending12-data.mjs';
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

/** Exact ending12 fullscreen text (`}엔딩12 [때늦은 후회]&`). */
export const ENDING12_TEXT = '엔딩12 [때늦은 후회]';

/** Terminal map for ending 12 (kind-3 GO site). */
export const ENDING12_TERMINAL_MAP = 26;

/** Terminal gameover kind for ending 12. */
export const ENDING12_GAMEOVER_KIND = 3;

/** Profile bank transition for ending 12 (bit 12 = byte 1 bit 4). */
export const ENDING12_PROFILE_BEFORE = Object.freeze([2, 0, 0]);
export const ENDING12_PROFILE_AFTER = Object.freeze([2, 16, 0]);
export const ENDING12_BIT_MASK = 16;
export const ENDING12_STORE_PATH = 'endings.1';

/** Declared chained-route default run budget: the full ending1 prefix
 * (~20-25min measured) plus the real automatic next-cycle entry and the
 * 174-step ending12 second-cycle route (six real minigames, thirteen exact
 * choices, maps 0..26) — 61-88 more browser actions than the 86..113-step
 * ending4/6/7 chains, so one extra 20min above their 2_400_000 class.
 * Measured pace (prefix + 117 new steps in ~2255s on the second campaign)
 * projects ~50-55min end to end; 3_600_000 covers it with slack. */
export const ENDING12_CHAIN_TIMEOUT_MS = 3_600_000;

/** Retired manual offer text (canary, never a requirement). */
export const RETIRED_OFFER_CANARY = '메뉴로';

/** Terminal quest/event banks (model-verified raw arrays). */
export const ENDING12_TERMINAL_QUEST = Object.freeze([5, 17, 4, 4, 4, 68, 20, 16, 16]);
export const ENDING12_TERMINAL_EVENTS = Object.freeze([222, 255, 127, 254, 255, 255, 79, 255, 243, 255, 255, 255, 255, 160, 255, 33, 146, 1, 0, 192, 15, 2, 0, 128, 10]);

/**
 * The thirteen blocking-choice answer sites (hand-copied from the handoff
 * `choices[]`; no runtime `.analysis` dependency). `n` is the ANSWER step;
 * the matching to-select investigate is the immediately preceding route step
 * (except n114, which chains: it answers the map-18 select and stays in the
 * map-17 select answered by n115). `traceKey` names the recorded trace step.
 */
export const ENDING12_CHOICE_SITES = Object.freeze([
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
  Object.freeze({ n: 174, key: 'stay', mapId: 26, funcId: 5, pc: 4, body: 17, labels: Object.freeze(['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']), pick: 2 }),
]);

/** Minigame constants (model-verified schedules). */
export const ENDING12_MINI1_HOLDS = Object.freeze([
  Object.freeze({ index: 0, ms: 1600 }),
  Object.freeze({ index: 1, ms: 1600 }),
  Object.freeze({ index: 2, ms: 1600 }),
  Object.freeze({ index: 5, ms: 1600 }),
]);
export const ENDING12_MINI2_CELLS = Object.freeze([7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8]);
export const ENDING12_MINI3_LAYERS = Object.freeze([
  Object.freeze({ layer: 0, left: 77, up: 103 }),
  Object.freeze({ layer: 1, left: 69, up: 95 }),
  Object.freeze({ layer: 2, left: 23, up: 49 }),
]);
export const ENDING12_MINI4_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'down', count: 1 }),
  Object.freeze({ index: 1, dir: 'up', count: 3 }),
  Object.freeze({ index: 2, dir: 'up', count: 1 }),
]);
export const ENDING12_MINI4_ANSWER = Object.freeze([9, 3, 1]);
export const ENDING12_MINI6_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'up', count: 4 }),
  Object.freeze({ index: 1, dir: 'up', count: 1 }),
  Object.freeze({ index: 2, dir: 'up', count: 5 }),
]);
export const ENDING12_MINI6_ANSWER = Object.freeze([4, 1, 5]);

/**
 * Pure choice-site lookup (testable): the answer site for route step n, or
 * null when n answers no blocking choice.
 */
export function ending12ChoiceSite(n) {
  return ENDING12_CHOICE_SITES.find((s) => s.n === n) ?? null;
}

/**
 * Pure new-step selection (testable): exactly the entries with
 * `1 <= n <= 174` in route order. Throws on an empty table.
 */
export function selectEnding12Steps(steps = ENDING12_NEW_STEPS) {
  const list = Array.isArray(steps) ? steps : [...steps];
  assert.ok(list.length > 0, 'selectEnding12Steps: step table is empty');
  return [...list].sort((a, b) => a.n - b.n);
}

/**
 * Record one visible ending12-text sighting with duplicate suppression.
 * Pure (testable): keyed on the EXACT title `엔딩12 [때늦은 후회]`.
 */
export function noteEnding12Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩12 \[때늦은 후회\]/);
}

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * source body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding12ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the verified tail performs no
 * inventory write on the terminal answer (item 42 held), so the terminal
 * inventory must read exactly ordered [42].
 */
export function isEnding12TerminalInventory(types) {
  return Array.isArray(types) && types.length === 1 && types[0] === 42;
}

/**
 * Pure receipt check (testable): delegates to the maintained native
 * paint-receipt contract in routes.mjs.
 */
export function isEnding12ReceiptCurrent(receipt, live) {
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
 * Pure ending12 terminal readiness (testable): fixed to the M26 / kind 3
 * site.
 */
export function isEnding12TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.mapId !== ENDING12_TERMINAL_MAP) return false;
  return isTerminalGameoverKindReady(ui, { expectId: 3, mapId: ENDING12_TERMINAL_MAP });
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

export const ENDING12_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
export const ENDING12_TITLE_TIMEOUT_MS = 60_000;
export const ENDING12_TITLE_STABLE_MS = 1_000;
export const ENDING12_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING12_PROFILE_VERSION = 1;
export const ENDING12_PROFILE_OPTIONS = 5;
export const ENDING12_PROFILE_ENDINGS = 3;
export const ENDING12_FINAL_NATIVE_STATE = 9;

export function isEnding12TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING12_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

export function isEnding12ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING12_PROFILE_FORMAT) return false;
  if (value.version !== ENDING12_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING12_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING12_PROFILE_ENDINGS) return false;
  if (!value.endings.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return false;
  return true;
}

export function isEnding12OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING12_PROFILE_OPTIONS || afterOptions.length !== ENDING12_PROFILE_OPTIONS) return false;
  if (!beforeOptions.every((v) => Number.isInteger(v))) return false;
  if (!afterOptions.every((v) => Number.isInteger(v))) return false;
  return beforeOptions.every((v, i) => v === afterOptions[i]);
}

export async function readEnding12CompletionSeam(page) {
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

export function isEnding12CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding12TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== ENDING12_TERMINAL_MAP) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING12_FINAL_NATIVE_STATE) return false;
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

export function latestEnding12CompletionReceipt(seam) {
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
export function ending12DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending12: completion seam required for the final readback');
  assert.ok(isEnding12TitleDestination(seam), 'ending12: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 26'),
    'ending12: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending12: final readback needs the retained GO3 kind in the current inspector text',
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

export async function awaitEnding12TitleDestination(ctx, label, {
  timeoutMs = ENDING12_TITLE_TIMEOUT_MS,
  stableMs = ENDING12_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding12CompletionSeam(page);
    if (isEnding12TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding12CompletionSeam(page);
  assert.ok(
    isEnding12TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
}

/**
 * Pure ending12 evidence builder (testable): constructs the single runner
 * `endingEvidence` entry for ending 12 and enforces the exact contract bits
 * that the runner re-validates independently. Throws (never a pass) when:
 * the trace has fewer than 2 steps, a step is empty, timestamps regress,
 * the readback is not the retained GO3 site text, the sighting misses
 * the exact ending12 title, or the bank transition is not exactly
 * `[2,0,0]` -> `[2,16,0]` (ending-12 mask 16 newly set in byte 1,
 * ending-1 mask 2 retained).
 */
export function buildEnding12Evidence({
  trace, readback, sighting, receipt, identity, latest, destination,
  beforeEndings, afterEndings,
}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending12: evidence trace needs >= 2 steps');
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending12: trace step non-empty');
    assert.ok(Number.isFinite(entry.t), 'ending12: trace timestamp finite');
  }
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i].t >= trace[i - 1].t, 'ending12: trace timestamps non-decreasing');
  }
  // S06-V02/S15-01/S17-01: the readback is the retained GO3 site text
  // (non-announced hook); both site markers must be present.
  assert.ok(
    typeof readback === 'string' && readback.includes('"mapId": 26') && readback.includes('"kind": 3'),
    'ending12: readback must be the retained GO3 site text',
  );
  assert.ok(
    typeof sighting === 'string' && sighting.includes(ENDING12_TEXT),
    'ending12: sighting must carry the exact ending12 title',
  );
  assert.deepEqual([...beforeEndings], [...ENDING12_PROFILE_BEFORE], 'ending12: bank before is [2,0,0]');
  assert.deepEqual([...afterEndings], [...ENDING12_PROFILE_AFTER], 'ending12: bank after is [2,16,0]');
  assert.equal((afterEndings[1] & 16), 16, 'ending12: ending-12 bit (mask 16, byte 1) set');
  assert.equal((afterEndings[0] & 2), 2, 'ending12: ending-1 bit (mask 2) retained');
  assert.equal((beforeEndings[1] & 16), 0, 'ending12: ending-12 bit unset before');
  return {
    ending: 12,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real thirteen-choice second-cycle route to ending12 and the automatic GO3 return to the MAIN title',
      trace: trace.map((entry) => ({ step: entry.step, t: entry.t })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending12',
      gameover: {
        mapId: ENDING12_TERMINAL_MAP,
        pending: { type: 'gameover', id: 3 },
        sighting,
        receipt,
        identity,
        anchor: receipt,
        latest,
      },
      destination: { status: destination.status, controls: [...destination.controls] },
    },
    store: { key: 'roomofprey.profile', path: ENDING12_STORE_PATH, encoding: 'native-ending-bank', bitMask: ENDING12_BIT_MASK },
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
export function ending12NativeOf(snap, world) {
  const camera = snap?.camera ?? { x: 0, y: 0 };
  const origin = snap?.viewport?.origin ?? { x: 0, y: 0 };
  return { x: world.x - camera.x + origin.x, y: world.y - camera.y + origin.y };
}

export const ENDING12_CLICK_MARGIN = 15;

export function isEnding12Interior(native, margin = ENDING12_CLICK_MARGIN) {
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
export function isEnding12Clickable(native) {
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
export function isEnding12ViewportStalled(prevCamera, camera, prevCursor, cursor) {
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
 * toward the target up to the 80-iteration cap. Wait for each camera pan to
 * settle so the following room input uses the rendered viewport (native
 * Pack 1 drops a menu key while cursorCameraTarget is active: the arm after
 * a wide-map pan otherwise finds the notebook still closed). The
 * 80-iteration cap applies the same clickable-bound acceptance as a final
 * guard.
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
    const native = ending12NativeOf(snap, world);
    if (isEnding12Interior(native)) {
      ctx.record({ cameraNudge: label, steps: i, native, camera: { ...snap.camera } });
      return { steps: i, native };
    }
    const camera = snap.camera ?? { x: 0, y: 0 };
    const cursor = snap.cursor ?? { x: 0, y: 0 };
    if (isEnding12ViewportStalled(prevCamera, camera, prevCursor, cursor)) {
      if (isEnding12Clickable(native)) {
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
    const m = ENDING12_CLICK_MARGIN;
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
  const native = ending12NativeOf(snap, world);
  if (isEnding12Clickable(native)) {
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
 * null although the model point is 337.4,147.6). Search nearby integer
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
 * Run the fresh chained ending12 continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-12 evidence metadata for the wrapper
 *   to register (no registration here).
 */
export async function runFreshEnding12(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding12: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding12: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;
  assert.equal(ENDING12_PREFIX_ACTIONS, 155, 'ending12: 155-action prefix');
  assert.equal(ENDING12_NEW_STEPS.length, 174, 'ending12: 174 new second-cycle actions');
  assert.equal(ENDING12_NEW_STEPS[0].n, 1, 'ending12: new steps start at n=1');
  assert.equal(ENDING12_NEW_STEPS[ENDING12_NEW_STEPS.length - 1].n, 174, 'ending12: new steps end at n=174');

  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding12: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending12: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending12: intermediate profile parses');
  assert.equal(isEnding12ProfileEnvelope(storeMid.value), true, 'ending12: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [...ENDING12_PROFILE_BEFORE], 'ending12: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending12-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending12:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending12: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending12: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending12: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding12ProfileEnvelope(storeCycle.value), true, 'ending12: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [...ENDING12_PROFILE_BEFORE], 'ending12: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding12OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending12: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending12-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending12-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  const opening = await driveToIdle(ctx, { label: 'ending12-opening-settle' });
  mergeMapsSeen(mapsSeen, opening.mapsSeen);
  assert.ok(opening.mapsSeen.includes(105), `ending12: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending12: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending12: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending12: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending12-map0-idle');
  ctx.record({ caseStep: 'ending12-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const tChoices = {};
  const traceStepFor = (site) => `fresh-ending12-choice-${site.key}`;

  for (const step of ENDING12_NEW_STEPS) {
    const label = `fe12-${step.n}`;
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
      await openTransfer(ctx, ITEM_NAMES[item], `${label}:open`);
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
      const done = await combinePair(ctx, ITEM_NAMES[a], ITEM_NAMES[b], label, [...step.expInv]);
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
      const done = await disassembleByName(ctx, ITEM_NAMES[step.action.disassemble], label, [...step.expInv]);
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
        await checkpointShot(ctx, 'fe12-mini0-success');
        continue;
      }
      if (id === 1) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /뜨거운 김을 쐬어/, `${label}: steam instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini1Steam(ctx, label, { holds: [...ENDING12_MINI1_HOLDS] });
        await minigameConfirm(ctx, `${label}:result`);
        await awaitMinigameClose(ctx, label);
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini1`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini1`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe12-mini1-success');
        continue;
      }
      if (id === 2) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /흩어진 블[록럭]을 순서대로 배열하라/, `${label}: slide instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini2Slide(ctx, label, { cells: [...ENDING12_MINI2_CELLS] });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini2`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini2`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe12-mini2-success');
        continue;
      }
      if (id === 3) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /문장 안에 숨겨진 힌트를 찾아라/, `${label}: slate instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini3Slate(ctx, label, { layers: [...ENDING12_MINI3_LAYERS] });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini3`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini3`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, 'fe12-mini3-return');
        continue;
      }
      if (id === 4 || id === 6) {
        const edits = id === 4 ? [...ENDING12_MINI4_EDITS] : [...ENDING12_MINI6_EDITS];
        const answer = id === 4 ? [...ENDING12_MINI4_ANSWER] : [...ENDING12_MINI6_ANSWER];
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /세 ?자리 숫자로 된 암호를 입력하라/, `${label}: lock instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveLockDigits(ctx, label, { edits, answer });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        mergeMapsSeen(mapsSeen, settled.mapsSeen);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after lock${id}`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after lock${id}`);
        assertStepBanks(settled.snap, step, label);
        await checkpointShot(ctx, `fe12-lock${id}-success`);
        continue;
      }
      throw new Error(`${label}: unknown minigame ${id}`);
    }
    if (step.action.choice !== undefined) {
      const site = ending12ChoiceSite(step.n);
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
      if (step.n === 174) break;
      if (step.wait === 'select') {
        assert.equal(step.n, 114, `${label}: chained select only planned after step 114`);
        const drained = await drainDialogueToSelect(ctx, `${label}:chained`);
        mergeMapsSeen(mapsSeen, drained.mapsSeen);
        const next = ENDING12_NEW_STEPS.find((s) => s.n === 115);
        assert.deepEqual(
          (drained.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(drained.snap.mapId, [...next.select.labels]),
          `${label}: exact live chained labels`,
        );
        assert.ok(isEnding12ChoiceBody(drained.snap.select, next.select.body), `${label}: chained body`);
        ctx.record({ chainedSelect: label, next: 115 });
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
      if (step.pend && step.pend.type === 'minigame') {
        assert.deepEqual(snap.pendingRequest ?? null, null, `${label}: no pending before the minigame handoff`);
      } else {
        assert.deepEqual(snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending before investigate`);
      }
      if (step.mapId === 7 && step.eventId === 8 && step.wait !== 'select' && !(step.pend && step.pend.type === 'minigame')) {
        // Far-right scrolling-map hotspot: the proven world point sits past
        // the maximum camera-followed viewport interior (native x stays past
        // the canvas edge, so no edge-pixel canvas click ever starts the
        // action — first campaign artifact qa-ending12-01). The point itself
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
          await openTransfer(ctx, ITEM_NAMES[step.action.use], `${label}:open`);
          const done = await confirmTransferByRow(ctx, step.action.transferRow, `${label}:confirm`, [step.action.use, slot, entry.profile]);
          assert.deepEqual(tupleOf(done.snap), [step.action.use, slot, entry.profile], `${label}: inline transfer tuple`);
          ctx.record({ transferStep: label, row: step.action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
        } else if (step.action.transferred === true) {
          assert.ok(step.action.use !== undefined, `${label}: transferred leg requires use`);
        } else if (step.action.use !== undefined) {
          const slot = inventoryTypes(snap).indexOf(step.action.use);
          assert.ok(slot >= 0, `${label}: use item ${step.action.use} present to arm`);
          await armItemUse(ctx, ITEM_NAMES[step.action.use], `${label}:arm`, [step.action.use, slot, 0]);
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
        const entry = CHARACTERS[step.action.transferRow];
        assert.ok(entry, `${label}: known transfer row ${step.action.transferRow}`);
        const slot = inventoryTypes(snap).indexOf(step.action.use);
        assert.ok(slot >= 0, `${label}: use item ${step.action.use} present for inline transfer`);
        await openTransfer(ctx, ITEM_NAMES[step.action.use], `${label}:open`);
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
        await armItemUse(ctx, ITEM_NAMES[step.action.use], `${label}:arm`, [step.action.use, slot, 0]);
      }
      if (step.wait === 'select') {
        assert.ok(step.select, `${label}: to-select step carries select identity`);
        const aim = await armedWorldPoint(ctx, `${label}:to-select`, step.world, step.eventId);
        const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: aim, eventId: step.eventId }, `${label}:to-select`);
        mergeMapsSeen(mapsSeen, choice.mapsSeen);
        assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
        assert.ok(
          isEnding12ChoiceBody(choice.snap.select, step.select.body),
          `${label}: choice body ${step.select.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
        );
        assert.deepEqual(inventoryTypes(choice.snap), [...step.expInv], `${label}: select inventory`);
        assert.deepEqual(tupleOf(choice.snap), [...step.expUse], `${label}: select useData`);
        assertStepBanks(choice.snap, step, label);
        ctx.record({ selectStep: label, body: step.select.body });
        continue;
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
        await checkpointShot(ctx, `fe12-minigame${step.pend.id}-entry`);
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

  for (const site of ENDING12_CHOICE_SITES) {
    assert.ok(tChoices[site.key] !== undefined && tChoices[site.key] !== null, `ending12: ${site.key} choice (step ${site.n}) must have been answered`);
  }

  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'ending12-drain',
    expectId: 3,
    noteSighting: noteEnding12Sighting,
  });
  mergeMapsSeen(mapsSeen, terminal.mapsSeen);
  assert.ok(terminal.endingSightings.length > 0, 'ending12: visible ending12 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING12_TEXT)),
    `ending12: exact ${ENDING12_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  assert.equal(terminal.snap.mapId, ENDING12_TERMINAL_MAP, 'ending12: terminal on map 26');
  assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending12: terminal pending gameover 3');
  assert.ok(
    isEnding12TerminalInventory(inventoryTypes(terminal.snap)),
    `ending12: terminal inventory exactly [42] (got [${inventoryTypes(terminal.snap)}])`,
  );
  assert.deepEqual([...(terminal.snap.switches?.quest ?? [])], [...ENDING12_TERMINAL_QUEST], 'ending12: terminal quest bank');
  assert.deepEqual([...(terminal.snap.switches?.events ?? [])], [...ENDING12_TERMINAL_EVENTS], 'ending12: terminal event bank');

  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending12-terminal', {
    expectId: 3, mapId: ENDING12_TERMINAL_MAP, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending12: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending12: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending12: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending12: terminal pending request');
  assert.ok(
    isEnding12TerminalReady(terminalUi),
    `ending12: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending12-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending12-terminal-gameover3-ending12', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 26'), 'ending12: inspector shows map 26');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending12: inspector shows gameover wait');

  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending12: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending12: end profile parses');
  assert.equal(isEnding12ProfileEnvelope(storeAfter.value), true, 'ending12: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [...ENDING12_PROFILE_AFTER], `ending12: endings are [2,16,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.equal((storeAfter.value.endings[1] & 16), 16, 'ending12: ending-12 bit (mask 16, byte 1) set');
  assert.equal((storeAfter.value.endings[0] & 2), 2, 'ending12: ending-1 bit (mask 2) retained');
  assert.ok(
    isEnding12OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending12: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending12-terminal-gameover3-ending12',
    mapsSeen: [...mapsSeen],
    endings: storeAfter.value?.endings,
    options: [...storeAfter.value.options],
    status: finalStatus,
  });

  const { stable: titleStable } = await awaitEnding12TitleDestination(ctx, 'ending12-title', {});
  const seam = await readEnding12CompletionSeam(page);
  assert.ok(
    isEnding12CompletionRetained(seam, terminalUi.receipt),
    `ending12: monotonic phase-9 completion from the GO3 owner at the title destination (identityPresent=${seam.identityPresent} receipts=${Array.isArray(seam.receipts) ? seam.receipts.length : 'none'})`,
  );
  const latestReceipt = latestEnding12CompletionReceipt(seam);
  await checkpointShot(ctx, 'ending12-title-destination');
  const tDestination = Date.now();
  ctx.record({ traceStep: 'fresh-ending12-title-destination', t: tDestination });
  const readback = ending12DestinationReadback(seam);

  const storeFinal = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeFinal.present, true, 'ending12: profile persisted through the title destination');
  assert.equal(storeFinal.parseError ?? null, null, 'ending12: destination profile parses');
  assert.equal(isEnding12ProfileEnvelope(storeFinal.value), true, 'ending12: destination profile is the exact v1 envelope');
  assert.deepEqual(storeFinal.value?.endings, [...ENDING12_PROFILE_AFTER], `ending12: destination endings are [2,16,0] (got ${JSON.stringify(storeFinal.value?.endings)})`);
  assert.ok(
    isEnding12OptionsPreserved(storeMid.value?.options, storeFinal.value?.options),
    'ending12: five options preserved through the title destination (actual vs actual)',
  );
  ctx.record({
    caseStep: 'ending12-title-destination',
    mapsSeen: [...mapsSeen],
    endings: storeFinal.value?.endings,
    options: [...storeFinal.value.options],
    status: titleStable.status,
    controls: [...titleStable.controls],
    readback,
    anchorNativeState: terminalUi.receipt.nativeState,
    latestNativeState: latestReceipt.nativeState,
    latestRevision: latestReceipt.revision,
  });

  const trace = [
    { step: 'fresh-ending12-auto-newcycle', t: tAutoNewcycle },
    ...ENDING12_CHOICE_SITES.map((site) => ({ step: traceStepFor(site), t: tChoices[site.key] })),
    { step: 'fresh-ending12-terminal-gameover3-ending12', t: tTerminal },
    { step: 'fresh-ending12-title-destination', t: tDestination },
  ];
  const evidence = buildEnding12Evidence({
    trace,
    readback,
    sighting: terminal.endingSightings.find((s) => s.includes(ENDING12_TEXT)) ?? null,
    receipt: terminalUi.receipt,
    identity: terminalUi.identity,
    latest: latestReceipt,
    destination: { status: titleStable.status, controls: [...titleStable.controls] },
    beforeEndings: storeMid.value?.endings,
    afterEndings: storeFinal.value?.endings,
  });
  return {
    mapsSeen: [...new Set(mapsSeen)],
    tAutoNewcycle,
    choiceTimes: { ...tChoices },
    tTerminal,
    tDestination,
    endingSightings: [...terminal.endingSightings],
    terminalMapsSeen: [...terminal.mapsSeen],
    intermediateStore: [2, 0, 0],
    intermediateOptions: [...storeMid.value.options],
    storeAfter: storeAfter.value?.endings,
    storeFinal: storeFinal.value?.endings,
    finalOptions: [...storeFinal.value.options],
    destination: { status: titleStable.status, controls: [...titleStable.controls] },
    endingEvidence: [evidence],
  };
}
