/** Fresh chained ending6 continuation after a real ending1 prefix (SCENARIOS owner, tracked).
 *
 * Second half of the `fresh-chain-ending6-native` browser case. The wrapper in
 * cases.mjs runs the existing unchanged `freshEnding1Native` prefix in the SAME
 * page/context first (passed in as `runFreshEnding1`, never reimplemented
 * here), then calls `runFreshEnding6` here with that prefix callback. This
 * module owns ONLY the post-prefix second-cycle steps 156..254 from
 * `tests/headless/fresh-ending6-data.mjs` (frozen hand copy of the verified
 * model route `.analysis/claude/routes/ending-6.json`, replay exit 0):
 *
 * - observe the native kind-1 automatic transition to 105/newcycle
 *   (clearCount 1 / run reset / preserved ending-1 bit, no manual button),
 *   then drain the normal 105->106->0 opening to room idle,
 * - bounded 99-action second-cycle route: door/box/cutter chain with the
 *   exact `아니, 현실이다` pick (M0 body64), `살해 방법` (M101 body22),
 *   `다음방으로 이동` (M4 body57, the ending6 branch away from ending3),
 *   M5/M4/M3/M2/M7/M10/M9/M11/M8/M12/M13/M14 waypoint legs with edges,
 *   combines, one disassembly, explicit transfers, and the exact picks
 *   `선호의 수상한 행동`, `범인은 외부인`, `그렇다고 생각한다`,
 *   `자리를 지켰다`, finally `사실 내가 범인` (M112 body52),
 * - drain the M112 same-map re-entry fully into the typed gameover-3
 *   boundary with the ending6-specific noter, requiring the visible exact
 *   `엔딩6 [그게 나야]` sighting, then native canvas-terminal proof and the
 *   automatic GO3 return to the MAIN title (same kind-3 completion class as
 *   the ending-3 route), profile [2,0,0] -> [66,0,0] with options preserved.
 *
 * Rules honored here: node assert + Playwright page API via existing helpers
 * only; every gameplay step is browser-live via real DOM/canvas input;
 * ?inspect=1 snapshots are observation only; no seeded storage, no state
 * injection, no VM/session API calls, no hidden or legacy controls, no fake
 * minigame/timer success. Unexpected waits throw loudly; oracles are never
 * weakened.
 */

import assert from 'node:assert/strict';
import {
  checkpointShot,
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
  awaitTerminalGameoverKindUi,
  chooseExactOption,
  clickPopupControl,
  combinePair,
  confirmTransferByRow,
  disassembleByName,
  driveEdgeToMap,
  driveToGameoverBoundary,
  driveToIdle,
  focusGame,
  investigateWorldLegal,
  investigateWorldToSelect,
  noteTerminalSighting,
  openTransfer,
  popupControls,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING6_ROUTE, ENDING6_TERMINAL } from './fresh-ending6-data.mjs';

/** Validated chained-case default run budget: ending1 prefix (~30min) plus the
 * real automatic next-cycle entry and the 99-action second-cycle ending6
 * route. 2_400_000 (40min) is longer than the ending3 chain's 2_100_000
 * because the ending6 second cycle replays 99 model actions (vs 35 for
 * ending3) across maps 0..14 plus M101/M102/M112 with eight exact choices. */
export const ENDING6_CHAIN_TIMEOUT_MS = 2_400_000;

/** Exact ending6 fullscreen text (M112 string20 `}엔딩6 [그게 나야]&`). */
export const ENDING6_TEXT = '엔딩6 [그게 나야]';

/** Step-158/159 actual M0/F21 choice (body 64); second pick -> reality branch. */
export const ENDING6_DREAM_LABELS = Object.freeze(['이건 꿈이다', '아니, 현실이다']);
export const ENDING6_DREAM_PICK = '아니, 현실이다';

/** Step-184/185 actual M101/F0 choice (body 22); first pick -> method branch. */
export const ENDING6_METHOD_LABELS = Object.freeze(['살해 방법', '범인의 종적']);
export const ENDING6_METHOD_PICK = '살해 방법';

/** Step-192/193 actual M4/F23 choice (body 57); FIRST pick -> ending6 branch
 * (away from the ending3 `확인까지 기다린다` alternate). */
export const ENDING6_NEXT_LABELS = Object.freeze(['다음방으로 이동', '확인까지 기다린다']);
export const ENDING6_NEXT_PICK = '다음방으로 이동';

/** Step-208/209 M7->M10 choice (body 19); first pick. */
export const ENDING6_SUNHO_LABELS = Object.freeze(['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
export const ENDING6_SUNHO_PICK = '선호의 수상한 행동';

/** Step-235/236 M9 choice (body 28); first pick grants item 24. */
export const ENDING6_CULPRIT_LABELS = Object.freeze(['범인은 외부인', '범인은 내부인', '범인은 귀신']);
export const ENDING6_CULPRIT_PICK = '범인은 외부인';

/** Step-239/240 M13->M102 choice (body 19); first pick chains to body 98. */
export const ENDING6_AGREE_LABELS = Object.freeze(['그렇다고 생각한다', '아니라고 생각한다']);
export const ENDING6_AGREE_PICK = '그렇다고 생각한다';

/** Step-241 M102 choice (body 98); second pick returns to map 7. */
export const ENDING6_AISLE_LABELS = Object.freeze(['통로 쪽을 살폈다', '자리를 지켰다']);
export const ENDING6_AISLE_PICK = '자리를 지켰다';

/** Step-253/254 M14->M112 choice (body 52); third pick -> GO kind 3. */
export const ENDING6_SELF_LABELS = Object.freeze(['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
export const ENDING6_SELF_PICK = '사실 내가 범인';

/** Terminal choice step: answering it must break to the gameover drain. */
export const ENDING6_TERMINAL_CHOICE_N = 254;

/** Retired manual offer text (never a requirement): while visible the native
 * terminal observation keeps failing, so an old-host paint can never resolve. */
export const ENDING6_RETIRED_OFFER_CANARY = '메뉴로';

/** Source bank oracles at the M112 terminal (from the verified model route). */
export const ENDING6_TERMINAL_EVENTS = Object.freeze({ 52: 0, 53: 0, 54: 1, 56: 1, 57: 1, 58: 1 });
export const ENDING6_TERMINAL_QUEST = Object.freeze({ 17: 0, 18: 0, 19: 1 });

/** Trace-step names per answered choice step n (recorded via ctx.record). */
export function ending6ChoiceTraceName(n) {
  switch (n) {
    case 159: return 'fresh-ending6-choice-dream-reality';
    case 185: return 'fresh-ending6-choice-method';
    case 193: return 'fresh-ending6-choice-next';
    case 209: return 'fresh-ending6-choice-sunho';
    case 236: return 'fresh-ending6-choice-culprit';
    case 240: return 'fresh-ending6-choice-agree';
    case 241: return 'fresh-ending6-choice-aisle';
    case 254: return 'fresh-ending6-choice-self';
    default: return null;
  }
}

/**
 * Record one visible ending6-text sighting with duplicate suppression.
 * Pure (testable): keyed on the EXACT title `엔딩6 [그게 나야]`. A bare
 * `엔딩6` substring would also admit wrong-title lines; the bracketed full
 * title rejects them.
 */
export function noteEnding6Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩6 \[그게 나야\]/);
}

/**
 * Pure choice-body check (testable): a select must carry the exact source
 * body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding6ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the independently decoded model
 * tail performs no inventory write after the step-254 choice, so the choice
 * inventory [26] must still read exactly ordered [26] at the terminal.
 */
export function isEnding6TerminalInventory(types) {
  return Array.isArray(types) && types.length === 1 && types[0] === 26;
}

/**
 * Pure receipt check (testable): mechanical mirror of the native
 * paint-receipt contract. One actual successful current canvas presentation
 * receipt matching the live terminal identity observed on the same poll.
 */
export function isEnding6ReceiptCurrent(receipt, live) {
  if (!receipt || typeof receipt !== 'object') return false;
  if (!live || typeof live !== 'object') return false;
  if (!Number.isInteger(receipt.revision) || receipt.revision < 0) return false;
  if (!Number.isInteger(receipt.generation) || receipt.generation < 0) return false;
  if (!Number.isInteger(receipt.sessionToken)) return false;
  if (!Number.isInteger(receipt.request)) return false;
  if (!Number.isInteger(receipt.occurrence) || receipt.occurrence < 0) return false;
  if (!Number.isInteger(receipt.paintSerial) || receipt.paintSerial < 1) return false;
  if (typeof receipt.paintedAt !== 'number' || !Number.isFinite(receipt.paintedAt) || receipt.paintedAt <= 0) return false;
  if (!receipt.pending || typeof receipt.pending !== 'object' || Array.isArray(receipt.pending)) return false;
  if (receipt.family !== 'gameover' && receipt.family !== 'credits' && receipt.family !== 'network') return false;
  if (live.family !== 'gameover' && live.family !== 'credits' && live.family !== 'network') return false;
  if (receipt.family !== live.family) return false;
  if (!Number.isInteger(live.revision) || !Number.isInteger(live.generation)) return false;
  if (!Number.isInteger(live.sessionToken) || !Number.isInteger(live.request)) return false;
  if (!Number.isInteger(live.occurrence) || !Number.isInteger(live.paintSerial)) return false;
  if (live.mapId === undefined || live.wait === undefined || live.pending === undefined) return false;
  if (!live.pending || typeof live.pending !== 'object' || Array.isArray(live.pending)) return false;
  if (receipt.revision !== live.revision) return false;
  if (receipt.generation !== live.generation) return false;
  if (receipt.sessionToken !== live.sessionToken) return false;
  if (receipt.request !== live.request) return false;
  if (receipt.occurrence !== live.occurrence) return false;
  if (receipt.paintSerial !== live.paintSerial) return false;
  if (receipt.mapId !== live.mapId) return false;
  if (receipt.wait !== live.wait) return false;
  if (receipt.kind !== live.kind) return false;
  if (receipt.family === 'gameover') {
    if (!Number.isInteger(receipt.kind) || receipt.kind < 0 || receipt.kind > 3) return false;
    if (!Number.isInteger(live.kind) || live.kind < 0 || live.kind > 3) return false;
    if (!Number.isInteger(receipt.nativeState) || receipt.nativeState < 0 || receipt.nativeState > 12) return false;
    if (receipt.wait !== 'gameover' || live.wait !== 'gameover') return false;
    if (receipt.pending.type !== 'gameover' || receipt.pending.id !== receipt.kind) return false;
    if (live.pending.type !== 'gameover' || live.pending.id !== receipt.kind) return false;
    if (receipt.pending.type !== live.pending.type || receipt.pending.id !== live.pending.id) return false;
  } else if (receipt.family === 'credits') {
    if (receipt.kind !== null || live.kind !== null) return false;
    if (receipt.wait !== 'credits' || live.wait !== 'credits') return false;
    if (receipt.pending.type !== 'credits') return false;
    if (live.pending.type !== 'credits') return false;
    if (receipt.pending.gameOverId !== 2) return false;
    if (live.pending.gameOverId !== 2) return false;
    if (receipt.pending.gameOverId !== live.pending.gameOverId) return false;
  } else {
    if (receipt.pending.type !== 'network') return false;
    if (live.pending.type !== 'network') return false;
    if (receipt.pending.netState !== live.pending.netState) return false;
    if (receipt.pending.sel !== live.pending.sel) return false;
  }
  return true;
}

/**
 * Pure ending6 terminal readiness (testable): actually visible `#game`
 * canvas, hidden obsolete generic panel with ZERO manual buttons, map 112 /
 * wait gameover, exact pending `{type:gameover,id:3}`, and one actual
 * successful current paint receipt validated against the same-observation
 * identity (kind 3, map 112, wait gameover).
 */
export function isEnding6TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.canvasVisible !== true) return false;
  if (ui.panelVisible !== false) return false;
  if (Array.isArray(ui.buttons) && ui.buttons.length !== 0) return false;
  if (ui.mapId !== 112) return false;
  if (ui.wait !== 'gameover') return false;
  if (!ui.pending || typeof ui.pending !== 'object') return false;
  if (!(ui.pending.type === 'gameover' && ui.pending.id === 3)) return false;
  if (!ui.identity || typeof ui.identity !== 'object') return false;
  return isEnding6ReceiptCurrent(ui.receipt, ui.identity)
    && ui.identity.kind === 3 && ui.identity.mapId === 112 && ui.identity.wait === 'gameover';
}

/**
 * Native MAIN title rows mounted by the five-row main MenuFrame
 * (`src/packs/rop1/presentation/ui/native-title-menu.js` MAIN_ROW_SEQS: main-0..main-4).
 */
export const ENDING6_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);

/** Automatic GO3→title resolution bound (same class as the ending-3 route). */
export const ENDING6_TITLE_TIMEOUT_MS = 60_000;

/** Stable re-observation dwell after the first title sighting. */
export const ENDING6_TITLE_STABLE_MS = 1_000;

/**
 * Stored profile envelope contract (`src/storage/profile.js` +
 * `src/platform/classic/profile.js`): `{ format: 'roomofprey-profile-v1', version: 1,
 * options: int[5], endings: u8[3] }`. Read-only shape checks only.
 */
export const ENDING6_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING6_PROFILE_VERSION = 1;
export const ENDING6_PROFILE_OPTIONS = 5;
export const ENDING6_PROFILE_ENDINGS = 3;

/**
 * Pure MAIN-title destination check (testable).
 */
export function isEnding6TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING6_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

/**
 * Pure stored-profile envelope check (testable).
 */
export function isEnding6ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING6_PROFILE_FORMAT) return false;
  if (value.version !== ENDING6_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING6_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING6_PROFILE_ENDINGS) return false;
  if (!value.endings.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return false;
  return true;
}

/**
 * Pure options-preservation check (testable): actual vs actual, never forced
 * defaults.
 */
export function isEnding6OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING6_PROFILE_OPTIONS || afterOptions.length !== ENDING6_PROFILE_OPTIONS) return false;
  if (!beforeOptions.every((v) => Number.isInteger(v))) return false;
  if (!afterOptions.every((v) => Number.isInteger(v))) return false;
  return beforeOptions.every((v, i) => v === afterOptions[i]);
}

/**
 * Pure profile bank transition check for ending 6 (testable): bit 6 newly
 * set in byte 0 ([2,0,0] -> [66,0,0]), ending-1 bit retained, every other bit
 * preserved. A wrong bit, a preloaded bit 6, or any unexpected appearance is
 * false, never a pass.
 */
export function isEnding6ProfileTransition(beforeBytes, afterBytes) {
  const valid = (bank) => (
    Array.isArray(bank) && bank.length === 3
    && bank.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
  );
  if (!valid(afterBytes)) return false;
  if (!valid(beforeBytes)) return false;
  if ((beforeBytes[0] & 64) !== 0) return false;
  if ((afterBytes[0] & 64) !== 64) return false;
  if ((afterBytes[0] & ~64) !== (beforeBytes[0] & ~64)) return false;
  if (afterBytes[1] !== beforeBytes[1] || afterBytes[2] !== beforeBytes[2]) return false;
  return true;
}

/**
 * Read the title-completion seam (observation only, never a driver).
 */
export async function readEnding6CompletionSeam(page) {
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

/**
 * Last painted native phase for kind-3 GO completion. Kinds 0/3 run
 * 0→1→7→8→9→completion (`src/packs/rop1/presentation/ui/native-game-over.js` setNextState).
 */
export const ENDING6_FINAL_NATIVE_STATE = 9;

/**
 * Pure completion-retention check (testable): same rolling-history semantics
 * as the ending-3 route, fixed to the M112 GO3 owner.
 */
export function isEnding6CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding6TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== 112) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING6_FINAL_NATIVE_STATE) return false;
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

/**
 * Return the actual latest exposed receipt (or null).
 */
export function latestEnding6CompletionReceipt(seam) {
  if (!seam || typeof seam !== 'object') return null;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return null;
  const latest = seam.receipts[seam.receipts.length - 1];
  return latest && typeof latest === 'object' ? latest : null;
}

/**
 * Derive the verbatim CURRENT final readback from the title-destination
 * seam: the retained GO3 site text spanning the `"mapId": 112` and
 * `"kind": 3` markers in the currently observed inspector text (the exact
 * text the unchanged runner re-reads at cleanup). This is a non-announced
 * hook: it never comes from the #status sentence (the pack-1 title return
 * writes none) nor from the early `"wait": "gameover"` paint readback,
 * which is preserved separately and never reused here. Throws unless the
 * destination is the native MAIN title and the retained receipt site is
 * present.
 */
export function ending6DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending6: completion seam required for the final readback');
  assert.ok(isEnding6TitleDestination(seam), 'ending6: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 112'),
    'ending6: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending6: final readback needs the retained GO3 kind in the current inspector text',
  );
  // S06-V02: the readback is the retained GO3 site span from the
  // inspector text (non-announced hook), never the #status sentence.
  const siteMarker = `"mapId": 112`;
  const kindMarker = '"kind": 3';
  const siteAt = seam.inspectorFull.indexOf(siteMarker);
  const kindAt = seam.inspectorFull.indexOf(kindMarker);
  const spanStart = Math.min(siteAt, kindAt);
  const spanEnd = Math.max(siteAt + siteMarker.length, kindAt + kindMarker.length);
  return seam.inspectorFull.slice(spanStart, spanEnd);
}

/**
 * Observe the real automatic GO3→MAIN-title resolution (never a click).
 */
export async function awaitEnding6TitleDestination(ctx, label, {
  timeoutMs = ENDING6_TITLE_TIMEOUT_MS,
  stableMs = ENDING6_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding6CompletionSeam(page);
    if (isEnding6TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding6CompletionSeam(page);
  assert.ok(
    isEnding6TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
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

function tupleOf(snap) {
  return [...(snap.useData ?? [])];
}

/** Assert the model event + keyword banks for one step (never injected). */
function assertStepBanks(snap, step, label) {
  for (const [id, want] of Object.entries(step.obsEvents ?? {})) {
    assert.equal(eventBit(snap, Number(id)), want, `${label}: event ${id}`);
  }
  for (const [id, want] of Object.entries(step.obsKeywords ?? {})) {
    assert.equal(switch2bit(snap, 'keywords', Number(id)), want, `${label}: keyword ${id}`);
  }
}

/** Assert the pending-request oracle (skipped while a select is pending). */
function assertStepPending(snap, step, label) {
  if (step.wait === 'select') return;
  if (step.pend == null) {
    assert.equal(snap.pendingRequest ?? null, null, `${label}: no pending request`);
  } else {
    assert.deepEqual(snap.pendingRequest, step.pend, `${label}: pending request`);
  }
}

function mergeMapsSeen(mapsSeen, extra) {
  for (const m of extra ?? []) if (!mapsSeen.includes(m)) mapsSeen.push(m);
}

/**
 * Drain real dialogue/popups until the blocking select mounts (never a
 * world click: the select chains directly off the answered choice, e.g.
 * step 240 agree -> body-98 aisle). Advance mechanics mirror the shared
 * `driveToIdle` driver exactly: one native Enter per dialogue identity,
 * the popup's own confirmation control otherwise. Room idle, minigame,
 * gameover, credits, or blocked instead of the choice throw loudly.
 * Returns the select snapshot plus drain diagnostics.
 */
export async function drainDialogueToSelect(ctx, label, { timeoutMs = 300000, intervalMs = 50 } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
  let steps = 0;
  let dialogueClicks = 0;
  let popupClicks = 0;
  const start = Date.now();
  const noteMap = (mapId) => {
    if (mapId !== null && mapId !== undefined && mapsSeen[mapsSeen.length - 1] !== mapId) {
      mapsSeen.push(mapId);
      ctx.record({ route: label, mapEnter: mapId, steps });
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
      ctx.record({ drainToSelect: label, options, steps, dialogueClicks, popupClicks, mapsSeen });
      return { stopped: 'select', snap, mapsSeen, dialogueClicks, popupClicks, steps };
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
      dialogueClicks += 1;
      steps += 1;
      await page.waitForTimeout(intervalMs);
      continue;
    }
    if (snap.wait === 'popup') {
      const controls = await popupControls(page);
      if (controls.acquire || controls.nativeEnter) {
        await clickPopupControl(page, controls);
        popupClicks += 1;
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

/** Map a world point through the CURRENT camera exactly like the shared
 * `worldToBrowser` driver (canvas 240x400 native space, playable y 52..348).
 * Pure (testable) over a snapshot-shaped `{ camera, viewport }`. */
export function ending6NativeOf(snap, world) {
  const camera = snap?.camera ?? { x: 0, y: 0 };
  const origin = snap?.viewport?.origin ?? { x: 0, y: 0 };
  return { x: world.x - camera.x + origin.x, y: world.y - camera.y + origin.y };
}

/** Interior margin (native px) kept from every canvas edge before a world
 * click. The shared driver's own reveal stops at first visibility, which can
 * leave a far-right hotspot at exactly native x=240 (the canvas edge) where
 * the edge-pixel click never starts an action. */
export const ENDING6_CLICK_MARGIN = 15;

/**
 * Pure interior predicate (testable): native point comfortably inside the
 * clickable canvas (240x400 space, playable y 52..348) with the margin on
 * every side. Edge-exact points (e.g. x=240) are false, never clicked.
 */
export function isEnding6Interior(native, margin = ENDING6_CLICK_MARGIN) {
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
export function isEnding6Clickable(native) {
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
export function isEnding6ViewportStalled(prevCamera, camera, prevCursor, cursor) {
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
    const native = ending6NativeOf(snap, world);
    if (isEnding6Interior(native)) {
      ctx.record({ cameraNudge: label, steps: i, native, camera: { ...snap.camera } });
      return { steps: i, native };
    }
    const camera = snap.camera ?? { x: 0, y: 0 };
    const cursor = snap.cursor ?? { x: 0, y: 0 };
    if (isEnding6ViewportStalled(prevCamera, camera, prevCursor, cursor)) {
      if (isEnding6Clickable(native)) {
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
    const m = ENDING6_CLICK_MARGIN;
    let key;
    if (native.x > 240 - m) key = 'ArrowRight';
    else if (native.x < m) key = 'ArrowLeft';
    else if (native.y > 348 - m) key = 'ArrowDown';
    else key = 'ArrowUp';
    const far = Math.max(
      Math.abs(native.x - 120),
      Math.abs(native.y - 200),
    ) > 30;
    if (far) await page.keyboard.down('Shift');
    await page.keyboard.press(key);
    if (far) await page.keyboard.up('Shift');
    await page.waitForTimeout(200);
  }
  const snap = await needSnapshot(page, `${label}:nudge-final`);
  assert.ok(snapshotIdle(snap), `${label}: room must be idle for camera nudge (wait=${snap.wait})`);
  assert.equal(snap.mapId, mapId, `${label}: expected map ${mapId}, on ${snap.mapId}`);
  const native = ending6NativeOf(snap, world);
  if (isEnding6Clickable(native)) {
    ctx.record({ cameraNudge: label, steps: 80, native, camera: { ...snap.camera }, capped: true });
    return { steps: 80, native, stalled: true };
  }
  throw new Error(
    `${label}: point unreachable: outside clickable canvas at max camera `
    + `(native=${native.x.toFixed(1)},${native.y.toFixed(1)})`,
  );
}

/**
 * Run the fresh chained ending6 continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-6 evidence metadata for the wrapper
 *   to register (no registration here).
 */
export async function runFreshEnding6(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding6: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding6: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;
  assert.equal(ENDING6_ROUTE.length, 99, 'ending6: 99 new second-cycle steps (156..254)');
  assert.equal(ENDING6_ROUTE[0].n, 156, 'ending6: continuation starts at step 156');
  assert.equal(ENDING6_ROUTE[ENDING6_ROUTE.length - 1].n, ENDING6_TERMINAL_CHOICE_N, 'ending6: continuation ends at the terminal choice');

  // Prefix: the caller's existing, unchanged, strict fresh-ending1 run, once,
  // in this SAME page/context. Only ending 6 is claimed below.
  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding6: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  // Intermediate gate: the real ending1 terminal must have persisted the
  // full profile envelope before the next cycle is observed (read-only):
  // exact v1 format/version, actual observed options[5] recorded for later
  // preservation comparison, endings exactly [2,0,0].
  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending6: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending6: intermediate profile parses');
  assert.equal(isEnding6ProfileEnvelope(storeMid.value), true, 'ending6: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [2, 0, 0], 'ending6: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending6-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  // Native automatic next-cycle entry: the successful GO1 paint transitions
  // to M105 by itself. No manual button exists on this path.
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending6:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending6: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending6: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending6: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding6ProfileEnvelope(storeCycle.value), true, 'ending6: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [2, 0, 0], 'ending6: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding6OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending6: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending6-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending6-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  // Normal next-cycle opening drain: 105->106->0 to room idle.
  const opening = await driveToIdle(ctx, { label: 'ending6-opening-settle' });
  mergeMapsSeen(mapsSeen, opening.mapsSeen);
  assert.ok(opening.mapsSeen.includes(105), `ending6: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending6: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending6: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending6: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending6-map0-idle');
  ctx.record({ caseStep: 'ending6-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const tChoices = {};

  for (const step of ENDING6_ROUTE) {
    const label = `fe6-${step.n}`;
    const before = () => needSnapshot(page, `${label}:before`);

    // Standalone explicit transfer via the real 전달 chooser.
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
    // Pure choice answer (a previous inspect stopped at the select).
    if (step.action.choice !== undefined) {
      assert.ok(step.select, `${label}: choice step carries select identity`);
      assert.equal(step.select.pick, step.action.choice, `${label}: model pick matches the answered option`);
      const picked = step.select.labels[step.select.pick];
      assert.ok(typeof picked === 'string' && picked.length > 0, `${label}: picked label`);
      const { tChoice } = await chooseExactOption(ctx, `${label}:choice`, {
        expectLabels: [...step.select.labels],
        pickText: picked,
      });
      const traceName = ending6ChoiceTraceName(step.n);
      assert.ok(traceName, `${label}: known choice trace name`);
      tChoices[step.n] = tChoice;
      ctx.record({ traceStep: traceName, t: tChoice });
      ctx.record({ choiceStep: label, picked });
      if (step.n === ENDING6_TERMINAL_CHOICE_N) break;
      if (step.wait === 'select') {
        // Chained select (step 240 -> body 98): the answer resolves through
        // real dialogue first, so drain with genuine inputs until the select
        // mounts. Never settle through driveToIdle, which must keep throwing
        // on select.
        const drained = await drainDialogueToSelect(ctx, `${label}:chained`, {});
        mergeMapsSeen(mapsSeen, drained.mapsSeen);
        assert.equal(drained.stopped, 'select', `${label}: chained select reached`);
        assert.equal(drained.snap.wait, 'select', `${label}: chained select still pending`);
        ctx.record({ chainedSelect: label, options: (drained.snap.select?.options ?? []).map((o) => o.labelText ?? o.questId).join('/') });
        continue;
      }
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      mergeMapsSeen(mapsSeen, settled.mapsSeen);
      assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: strict inventory after choice`);
      assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after choice`);
      assertStepBanks(settled.snap, step, label);
      assertStepPending(settled.snap, step, label);
      continue;
    }

    // World inspect (plain, normal use, transferred use, or inline transferRow).
    const snap = await before();
    assert.equal(snap.mapId, step.mapId, `${label}: on map ${step.mapId}`);
    assert.deepEqual(inventoryTypes(snap), [...step.inv], `${label}: inventory before investigate`);
    assert.deepEqual(tupleOf(snap), [...step.useBefore], `${label}: useData before investigate`);
    // Bring the validated point to the canvas interior with real arrow-key
    // camera follow first: the shared reveal stops at first visibility,
    // which can leave a far-edge hotspot at exactly native x=240 where the
    // edge-pixel click never starts an action (fe6-238 precedent).
    await ensureInteriorViewport(ctx, step.world, step.mapId, `${label}:view`);
    if (step.action.transferRow !== undefined) {
      // Step 192 only: inline transfer of item 16 to row 20 / profile 7,
      // then the real world input opens the body-57 select.
      assert.equal(step.n, 192, `${label}: inline transferRow only planned for step 192`);
      const entry = CHARACTERS[step.action.transferRow];
      assert.ok(entry, `${label}: known transfer row ${step.action.transferRow}`);
      assert.equal(entry.profile, 7, `${label}: row 20 maps to profile 7`);
      const slot = inventoryTypes(snap).indexOf(step.action.use);
      assert.ok(slot >= 0, `${label}: item ${step.action.use} present for inline transfer`);
      await openTransfer(ctx, ITEM_NAMES[step.action.use], `${label}:open`);
      const done = await confirmTransferByRow(ctx, step.action.transferRow, `${label}:confirm`, [step.action.use, slot, entry.profile]);
      assert.deepEqual(tupleOf(done.snap), [step.action.use, slot, entry.profile], `${label}: inline transfer tuple [16,slot,7]`);
      ctx.record({ transferStep: label, row: step.action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
    } else if (step.action.transferred === true) {
      assert.ok(step.action.use !== undefined, `${label}: transferred leg requires use`);
    } else if (step.action.use !== undefined && step.wait !== 'select') {
      const slot = inventoryTypes(snap).indexOf(step.action.use);
      assert.ok(slot >= 0, `${label}: item ${step.action.use} present to arm`);
      await armItemUse(ctx, ITEM_NAMES[step.action.use], `${label}:arm`, [step.action.use, slot, 0]);
    } else if (step.action.use !== undefined) {
      // To-select inspect with a use tuple (steps 158/253): arm protagonist
      // actor 0 first so the select opens on the exact model tuple.
      const slot = inventoryTypes(snap).indexOf(step.action.use);
      assert.ok(slot >= 0, `${label}: item ${step.action.use} present to arm`);
      await armItemUse(ctx, ITEM_NAMES[step.action.use], `${label}:arm`, [step.action.use, slot, 0]);
    }
    if (step.wait === 'select') {
      assert.ok(step.select, `${label}: to-select step carries select identity`);
      const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId }, `${label}:to-select`);
      mergeMapsSeen(mapsSeen, choice.mapsSeen);
      assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
      assert.ok(
        isEnding6ChoiceBody(choice.snap.select, step.select.body),
        `${label}: choice body ${step.select.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
      );
      assert.deepEqual(inventoryTypes(choice.snap), [...step.expInv], `${label}: select inventory`);
      assert.deepEqual(tupleOf(choice.snap), [...step.expUse], `${label}: select useData`);
      assertStepBanks(choice.snap, step, label);
      ctx.record({ selectStep: label, body: step.select.body });
      continue;
    }
    const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId, allowMinigame: false }, label);
    mergeMapsSeen(mapsSeen, result.mapsSeen);
    assert.equal(result.snap.mapId, step.after, `${label}: after map ${step.after}`);
    assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData after`);
    assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: strict inventory after`);
    assertStepBanks(result.snap, step, label);
    assertStepPending(result.snap, step, label);
    ctx.record({ inspectStep: label, via: result.via, afterMap: result.snap.mapId });
  }

  for (const n of [159, 185, 193, 209, 236, 240, 241, 254]) {
    assert.ok(tChoices[n] !== undefined && Number.isFinite(tChoices[n]), `ending6: step-${n} choice must have been answered`);
  }

  // Final drain DIRECTLY into the typed gameover-3 boundary with the
  // ending6-specific noter (never through driveToIdle). The M112 same-map
  // re-entry (C2/F2) after the `사실 내가 범인` pick drains here fully
  // before the C0/F0 unlock resolves to the terminal. No sightings are
  // consumed beforehand.
  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'ending6-drain',
    expectId: 3,
    noteSighting: noteEnding6Sighting,
  });
  mergeMapsSeen(mapsSeen, terminal.mapsSeen);
  assert.ok(terminal.endingSightings.length > 0, 'ending6: visible ending6 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING6_TEXT)),
    `ending6: exact ${ENDING6_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  assert.equal(terminal.snap.mapId, ENDING6_TERMINAL.mapId, 'ending6: terminal on map 112');
  assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending6: terminal pending gameover 3');
  assert.ok(
    isEnding6TerminalInventory(inventoryTypes(terminal.snap)),
    `ending6: terminal inventory exactly [26] (got [${inventoryTypes(terminal.snap)}])`,
  );
  for (const [id, want] of Object.entries(ENDING6_TERMINAL_EVENTS)) {
    assert.equal(eventBit(terminal.snap, Number(id)), want, `ending6: terminal event ${id}`);
  }
  for (const [id, want] of Object.entries(ENDING6_TERMINAL_QUEST)) {
    assert.equal(switch2bit(terminal.snap, 'quest', Number(id)), want, `ending6: terminal quest ${id}`);
  }

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, matching current inspector,
  // plus one actual successful current paint receipt bound to the
  // same-observation identity. The retired offer travels only as a canary;
  // no heading/offer is ever required. Observed only — never clicked,
  // never acknowledged past the boundary before evidence capture.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending6-terminal', {
    expectId: 3, mapId: 112, offerButton: ENDING6_RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending6: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending6: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending6: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending6: terminal pending request');
  assert.ok(
    isEnding6TerminalReady(terminalUi),
    `ending6: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending6-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending6-terminal-gameover3-ending6', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 112'), 'ending6: inspector shows map 112');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending6: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual), and endings exactly [66,0,0] (ending-6
  // mask 64 newly set, ending 1 retained, ending 2 absent).
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending6: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending6: end profile parses');
  assert.equal(isEnding6ProfileEnvelope(storeAfter.value), true, 'ending6: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [66, 0, 0], `ending6: endings are [66,0,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.equal(isEnding6ProfileTransition(storeMid.value?.endings, storeAfter.value?.endings), true, 'ending6: bit 6 newly set, others preserved');
  assert.equal((storeAfter.value.endings[0] & 64), 64, 'ending6: ending-6 bit (mask 64) set');
  assert.equal((storeAfter.value.endings[0] & 2), 2, 'ending6: ending-1 bit (mask 2) retained');
  assert.equal((storeAfter.value.endings[0] & 4), 0, 'ending6: ending-2 bit (mask 4) absent');
  assert.ok(
    isEnding6OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending6: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending6-terminal-gameover3-ending6',
    mapsSeen: [...mapsSeen],
    endings: storeAfter.value?.endings,
    options: [...storeAfter.value.options],
    status: finalStatus,
  });

  // Automatic GO3→MAIN-title resolution (same kind-3 completion class as the
  // ending-3 route): observe only, then bind the retained receipt site.
  const { stable: titleStable } = await awaitEnding6TitleDestination(ctx, 'ending6-title', {});
  const seam = await readEnding6CompletionSeam(page);
  assert.ok(
    isEnding6CompletionRetained(seam, terminalUi.receipt),
    `ending6: monotonic phase-9 completion from the GO3 owner at the title destination (identityPresent=${seam.identityPresent} receipts=${Array.isArray(seam.receipts) ? seam.receipts.length : 'none'})`,
  );
  const latestReceipt = latestEnding6CompletionReceipt(seam);
  await checkpointShot(ctx, 'ending6-title-destination');
  const tDestination = Date.now();
  ctx.record({ traceStep: 'fresh-ending6-title-destination', t: tDestination });
  const readback = ending6DestinationReadback(seam);

  // Profile storage preserved THROUGH the automatic destination.
  const storeFinal = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeFinal.present, true, 'ending6: profile persisted through the title destination');
  assert.equal(storeFinal.parseError ?? null, null, 'ending6: destination profile parses');
  assert.equal(isEnding6ProfileEnvelope(storeFinal.value), true, 'ending6: destination profile is the exact v1 envelope');
  assert.deepEqual(storeFinal.value?.endings, [66, 0, 0], `ending6: destination endings are [66,0,0] (got ${JSON.stringify(storeFinal.value?.endings)})`);
  assert.ok(
    isEnding6OptionsPreserved(storeMid.value?.options, storeFinal.value?.options),
    'ending6: five options preserved through the title destination (actual vs actual)',
  );
  ctx.record({
    caseStep: 'ending6-title-destination',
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
  return {
    mapsSeen: [...new Set(mapsSeen)],
    tAutoNewcycle,
    tChoices: { ...tChoices },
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
    endingEvidence: [{
      ending: 6,
      newgame: {
        action: 'caller fresh ending1 run with automatic next-cycle entry, then the real M112 self-accusation choice to ending6 and the automatic GO3 return to the MAIN title',
        trace: [
          { step: 'fresh-ending6-auto-newcycle', t: tAutoNewcycle },
          { step: 'fresh-ending6-choice-dream-reality', t: tChoices[159] },
          { step: 'fresh-ending6-choice-method', t: tChoices[185] },
          { step: 'fresh-ending6-choice-next', t: tChoices[193] },
          { step: 'fresh-ending6-choice-sunho', t: tChoices[209] },
          { step: 'fresh-ending6-choice-culprit', t: tChoices[236] },
          { step: 'fresh-ending6-choice-agree', t: tChoices[240] },
          { step: 'fresh-ending6-choice-aisle', t: tChoices[241] },
          { step: 'fresh-ending6-choice-self', t: tChoices[254] },
          { step: 'fresh-ending6-terminal-gameover3-ending6', t: tTerminal },
          { step: 'fresh-ending6-title-destination', t: tDestination },
        ],
      },
      terminal: {
        readback,
        boundary: 'title-after-gameover-ending6',
        gameover: {
          mapId: 112,
          pending: { type: 'gameover', id: 3 },
          sighting: terminal.endingSightings.find((s) => s.includes(ENDING6_TEXT)) ?? null,
          receipt: terminalUi.receipt,
          identity: terminalUi.identity,
          anchor: terminalUi.receipt,
          latest: latestReceipt,
        },
        destination: { status: titleStable.status, controls: [...titleStable.controls] },
      },
      store: { key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: 64 },
    }],
  };
}
