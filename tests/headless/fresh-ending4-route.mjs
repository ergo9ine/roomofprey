/** Fresh chained ending4 route (SCENARIOS owner, tracked).
 *
 * Second-cycle continuation after the caller's earned fresh-ending1 prefix:
 * 86 authored MODEL actions (steps 156..241 of
 * `.analysis/claude/routes/ending-4.json`, hand-copied frozen into
 * `tests/headless/fresh-ending4-data.mjs`; no runtime `.analysis` read)
 * through maps 0..13, 101, 102 with seven exact choices, ending at the
 * typed gameover-3 terminal on map 102 with the exact visible
 * `엔딩4 [호기심의 최후]` sighting and profile `[2,0,0]` -> `[18,0,0]`.
 *
 * Terminal site (model-verified): M102/F7 byte 68 op54[4], game-over kind 3,
 * ending text id 119 `}엔딩4 [호기심의 최후]&`, quest Q13=1/Q14=0/Q15=1/Q16=0.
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
  isTerminalGameoverKindReady,
  noteTerminalSighting,
  openTransfer,
  popupControls,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING4_ROUTE } from './fresh-ending4-data.mjs';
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

/** Exact ending4 fullscreen text (map102 text 119 `}엔딩4 [호기심의 최후]&`). */
export const ENDING4_TEXT = '엔딩4 [호기심의 최후]';

/** Step-159 actual M0/F21 choice (body 64); second pick -> Q2 (reality branch). */
export const DREAM_REALITY_LABELS = Object.freeze(['이건 꿈이다', '아니, 현실이다']);
export const DREAM_REALITY_PICK = '아니, 현실이다';

/** Step-185 actual M101/F0 choice (body 22); first pick -> Q3. */
export const METHOD_TRACE_LABELS = Object.freeze(['살해 방법', '범인의 종적']);
export const METHOD_TRACE_PICK = '살해 방법';

/** Step-193 actual M4/F23 choice (body 57); first pick -> move on (NOT ending3). */
export const WAIT_MOVE_LABELS = Object.freeze(['다음방으로 이동', '확인까지 기다린다']);
export const WAIT_MOVE_PICK = '다음방으로 이동';

/** Step-209 actual M10/F3 choice (body 19); first pick. */
export const PILLAR_CHOICE_LABELS = Object.freeze(['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
export const PILLAR_CHOICE_PICK = '선호의 수상한 행동';

/** Step-236 actual M9/F16 choice (body 28); first pick, yields item 24. */
export const CULPRIT_CHOICE_LABELS = Object.freeze(['범인은 외부인', '범인은 내부인', '범인은 귀신']);
export const CULPRIT_CHOICE_PICK = '범인은 외부인';

/** Step-240 actual M102/F0 choice (body 19); first pick, leads to the last choice. */
export const BELIEVE_CHOICE_LABELS = Object.freeze(['그렇다고 생각한다', '아니라고 생각한다']);
export const BELIEVE_CHOICE_PICK = '그렇다고 생각한다';

/** Step-241 actual M102/F5 choice (body 98); first pick -> GO kind 3. */
export const CORRIDOR_CHOICE_LABELS = Object.freeze(['통로 쪽을 살폈다', '자리를 지켰다']);
export const CORRIDOR_CHOICE_PICK = '통로 쪽을 살폈다';

/** Retired manual offer text (canary, never a requirement): while visible the
 * terminal observation keeps failing, so an old-host paint can never resolve. */
export const RETIRED_OFFER_CANARY = '메뉴로';

/** Terminal map for ending 4 (kind-3 GO site; ending 3 used map 107). */
export const ENDING4_TERMINAL_MAP = 102;

/** Declared chained-route default run budget: the full ending1 prefix
 * (~30min) plus the real automatic next-cycle entry and the 86-step ending4
 * second-cycle route (51 more browser actions than the 35-step ending3
 * route, across maps 0..13/101/102 with seven exact choices). */
export const ENDING4_CHAIN_TIMEOUT_MS = 2_400_000;

/**
 * MODEL handoff identity (authored copy, no runtime `.analysis` read).
 * `sourceCommit` is the model source commit; steps 1..155 are the ending-1
 * prefix the browser already plays, steps 156..241 are the new second cycle.
 */
export const ENDING4_HANDOFF_META = Object.freeze({
  sourceCommit: 'b8bc18fd6e344268ac95bbe4a9917e1bb1077c26',
  steps: 241,
  prefixActions: 155,
  plannedTerminal: Object.freeze({
    mapId: 102,
    funcId: 7,
    byteOffset: 68,
    opcode: 54,
    operands: Object.freeze([4]),
    gameoverKind: 3,
    endingId: 4,
    profileBefore: Object.freeze([2, 0, 0]),
    profileAfter: Object.freeze([18, 0, 0]),
    sourceChain: 'M13 inspect -> M102/F0 believe choice -> M102/F5 corridor choice -> op54[4] + GO kind 3',
  }),
});

/**
 * The seven blocking-choice answer sites (hand-copied from the handoff
 * `choices[]`; no runtime `.analysis` dependency). `n` is the ANSWER step;
 * the matching to-select investigate is the immediately preceding route step.
 * `traceKey` names the recorded trace step for the runner evidence gate.
 */
export const ENDING4_CHOICE_SITES = Object.freeze([
  Object.freeze({ n: 159, key: 'dream', mapId: 0, funcId: 21, pc: 23, body: 64, labels: DREAM_REALITY_LABELS, pick: 1 }),
  Object.freeze({ n: 185, key: 'method', mapId: 101, funcId: 0, pc: 55, body: 22, labels: METHOD_TRACE_LABELS, pick: 0 }),
  Object.freeze({ n: 193, key: 'wait', mapId: 4, funcId: 23, pc: 28, body: 57, labels: WAIT_MOVE_LABELS, pick: 0 }),
  Object.freeze({ n: 209, key: 'pillar', mapId: 10, funcId: 3, pc: 22, body: 19, labels: PILLAR_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 236, key: 'culprit', mapId: 9, funcId: 16, pc: 20, body: 28, labels: CULPRIT_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 240, key: 'believe', mapId: 102, funcId: 0, pc: 30, body: 19, labels: BELIEVE_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 241, key: 'corridor', mapId: 102, funcId: 5, pc: 37, body: 98, labels: CORRIDOR_CHOICE_LABELS, pick: 0 }),
]);

/** Terminal bank oracles (model-verified): quest Q13=1/Q14=0/Q15=1/Q16=0,
 * events 71..74/123/156 clear. Asserted live, never injected. */
export const ENDING4_TERMINAL_EVENTS = Object.freeze({ 71: 0, 72: 0, 73: 0, 74: 0, 123: 0, 156: 0 });
export const ENDING4_TERMINAL_QUEST = Object.freeze({ 13: 1, 14: 0, 15: 1, 16: 0 });

/**
 * Pure choice-site lookup (testable): the answer step for route step n, or
 * null when n answers no blocking choice. A wrong/unknown n is null, never
 * a pass.
 */
export function ending4ChoiceSite(n) {
  return ENDING4_CHOICE_SITES.find((s) => s.n === n) ?? null;
}

/**
 * Record one visible ending4-text sighting with duplicate suppression.
 * Pure (testable): keyed on the EXACT title `엔딩4 [호기심의 최후]`. A bare
 * `엔딩4` substring would also admit wrong-title lines and `엔딩40`; the
 * bracketed full title rejects both. Slicing to the 120-char evidence key
 * and dedup are preserved.
 */
export function noteEnding4Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩4 \[호기심의 최후\]/);
}

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * source body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding4ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the independently decoded
 * original tail performs no inventory write after the step-241 choice, and
 * the model records an empty terminal inventory, so the choice inventory []
 * must still read exactly empty at the terminal. Extras are false, never
 * a pass.
 */
export function isEnding4TerminalInventory(types) {
  return Array.isArray(types) && types.length === 0;
}

/**
 * Pure receipt check (testable): delegates to the maintained native
 * paint-receipt contract in routes.mjs. Wrong/empty pending, negative
 * revision, foreign generation/sessionToken/request/occurrence, missing
 * paintedAt, zero/failed paint, stale serials, wrong-kind, and map/wait
 * mismatches all fail; a missing receipt fails.
 */
export function isEnding4ReceiptCurrent(receipt, live) {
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
 * Pure ending4 terminal readiness (testable): fixed to the M102 / kind 3
 * site. Requires an ACTUALLY VISIBLE `#game` canvas, the hidden obsolete
 * generic panel with ZERO manual buttons, map 102 / wait gameover, the exact
 * pending `{type:gameover,id:3}` request, and one actual successful current
 * paint receipt validated against the same-observation identity (kind 3,
 * map 102, wait gameover). Old-host shapes (visible panel / heading / offer
 * button), missing or stale receipts all fail; no heading/offer is ever
 * required.
 */
export function isEnding4TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.mapId !== ENDING4_TERMINAL_MAP) return false;
  return isTerminalGameoverKindReady(ui, { expectId: 3, mapId: ENDING4_TERMINAL_MAP });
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

/**
 * Native MAIN title rows mounted by the five-row main MenuFrame
 * (`src/packs/rop1/presentation/ui/native-title-menu.js` MAIN_ROW_SEQS: main-0..main-4). The splash
 * view mounts only `title-any`; requiring all five rows proves the MAIN
 * destination rather than the splash, a pending terminal, or a missing menu.
 */
export const ENDING4_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);

/**
 * Automatic GO3→title resolution bound: same automatic-transition class as
 * the ending3 route (60000ms). The typed GO completion drain runs on the
 * frame loop after the paint boundary releases, then
 * `backToTitle({ mainMenu: true })` mounts the MAIN rows.
 */
export const ENDING4_TITLE_TIMEOUT_MS = 60_000;

/** Stable re-observation dwell after the first title sighting. */
export const ENDING4_TITLE_STABLE_MS = 1_000;

/**
 * Stored profile envelope contract (`src/storage/profile.js` +
 * `src/platform/classic/profile.js`): `{ format: 'roomofprey-profile-v1', version: 1,
 * options: int[5], endings: u8[3] }`. Read-only shape checks only; the
 * route never migrates, writes, or supports legacy opaque tails.
 */
export const ENDING4_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING4_PROFILE_VERSION = 1;
export const ENDING4_PROFILE_OPTIONS = 5;
export const ENDING4_PROFILE_ENDINGS = 3;

/**
 * Pure MAIN-title destination check (testable): the actual five MAIN
 * rows are mounted (the #status line carries no title sentence). Splash-only,
 * pending-terminal, wrong-destination, and missing-menu states are false,
 * never a pass.
 */
export function isEnding4TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING4_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

/**
 * Pure stored-profile envelope check (testable): exact current format and
 * version, five integer options, three u8 ending bytes. Missing/truncated
 * options, unknown fields shapes, and legacy unenveloped tails are false.
 */
export function isEnding4ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING4_PROFILE_FORMAT) return false;
  if (value.version !== ENDING4_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING4_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING4_PROFILE_ENDINGS) return false;
  if (!value.endings.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return false;
  return true;
}

/**
 * Pure options-preservation check (testable): both observations carry five
 * integer options and every actual value is unchanged. Compares actual
 * observed options against actual observed options; no default values are
 * forced and no canary is injected. Altered/missing/truncated options are
 * false, never a pass.
 */
export function isEnding4OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING4_PROFILE_OPTIONS || afterOptions.length !== ENDING4_PROFILE_OPTIONS) return false;
  if (!beforeOptions.every((v) => Number.isInteger(v))) return false;
  if (!afterOptions.every((v) => Number.isInteger(v))) return false;
  return beforeOptions.every((v, i) => v === afterOptions[i]);
}

/**
 * Read the title-completion seam (observation only, never a driver): the
 * host status, the actually mounted native title-menu controls, the exact
 * first-`pre` inspector text the unchanged runner matches the final
 * readback against, plus the read-only terminal receipts/identity pres
 * where the seam provides them. Never clicks, resolves, or mutates.
 */
export async function readEnding4CompletionSeam(page) {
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
 * 0→1→7→8→9→completion (`src/packs/rop1/presentation/ui/native-game-over.js` setNextState); kinds
 * 1/2 use different chains and never pass this kind-3-only consumer.
 */
export const ENDING4_FINAL_NATIVE_STATE = 9;

/**
 * Pure completion-retention check (testable): the MAIN title destination is
 * observed, the read-only seam exposes an actual latest completion receipt
 * from the SAME immutable owner as the early anchor (family gameover, kind
 * 3, map 102, wait gameover, exact pending gameover3, identical
 * sessionToken/request/occurrence), and no terminal identity owns the
 * canvas anymore.
 *
 * Rolling-history semantics (src/app.js `pushTerminalReceipt` keeps 20,
 * `buildInspector` exposes 10; the GO3 controller paints 151 draws over 156
 * steps): the early anchor (state 0 / revision 1) is legitimately GONE from
 * the final exposed window, so per-frame revision/generation/paintSerial
 * painted time are NEVER compared for equality with the anchor. The latest
 * receipt must instead be structurally valid, carry the last native phase
 * 9, hold positive finite counters monotonic relative to the anchor
 * (equality allowed only when the anchor already was the last frame). An
 * old matching receipt is refused when the latest actual receipt belongs
 * to a newer/foreign terminal owner; missing/malformed/regressed finals
 * and a lingering owner are false, never a pass.
 */
export function isEnding4CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding4TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== ENDING4_TERMINAL_MAP) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING4_FINAL_NATIVE_STATE) return false;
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
 * Return the actual latest exposed receipt (or null): the only completion
 * candidate the consumer above may judge. Earlier window entries are
 * history, never completion proof on their own.
 */
export function latestEnding4CompletionReceipt(seam) {
  if (!seam || typeof seam !== 'object') return null;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return null;
  const latest = seam.receipts[seam.receipts.length - 1];
  return latest && typeof latest === 'object' ? latest : null;
}

/**
 * Derive the verbatim CURRENT final readback from the title-destination
 * seam: the retained GO3 site text spanning the `"mapId": 102` and
 * `"kind": 3` markers in the currently observed inspector text (the exact
 * text the unchanged runner re-reads at cleanup). This is a non-announced
 * hook: it never comes from the #status sentence (the pack-1 title return
 * writes none) nor from the early `"wait": "gameover"` paint readback,
 * which is preserved separately and never reused here. Throws unless the
 * destination is the native MAIN title and the retained receipt site is
 * present.
 */
export function ending4DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending4: completion seam required for the final readback');
  assert.ok(isEnding4TitleDestination(seam), 'ending4: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 102'),
    'ending4: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending4: final readback needs the retained GO3 kind in the current inspector text',
  );
  // S06-V02: the readback is the retained GO3 site span from the
  // inspector text (non-announced hook), never the #status sentence.
  const siteMarker = `"mapId": 102`;
  const kindMarker = '"kind": 3';
  const siteAt = seam.inspectorFull.indexOf(siteMarker);
  const kindAt = seam.inspectorFull.indexOf(kindMarker);
  const spanStart = Math.min(siteAt, kindAt);
  const spanEnd = Math.max(siteAt + siteMarker.length, kindAt + kindMarker.length);
  return seam.inspectorFull.slice(spanStart, spanEnd);
}

/**
 * Observe the real automatic GO3→MAIN-title resolution (never a click, a
 * resolver call, or a manual offer): poll until the host status names the
 * title with all five MAIN rows mounted, then re-observe after a bounded
 * stable dwell. Splash-only, still-pending, wrong-destination, and missing
 * states keep failing until the bound; a never-completing GO throws loudly
 * instead of passing. Returns the first and stable seam observations.
 */
export async function awaitEnding4TitleDestination(ctx, label, {
  timeoutMs = ENDING4_TITLE_TIMEOUT_MS,
  stableMs = ENDING4_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding4CompletionSeam(page);
    if (isEnding4TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding4CompletionSeam(page);
  assert.ok(
    isEnding4TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
}

/**
 * Pure ending4 evidence builder (testable): constructs the single runner
 * `endingEvidence` entry for ending 4 and enforces the exact contract bits
 * that the runner re-validates independently. Throws (never a pass) when:
 * the trace has fewer than 2 steps, a step is empty, timestamps regress,
 * the readback is not the retained GO3 site text, the sighting misses the
 * exact ending4 title, or the bank
 * transition is not exactly `[2,0,0]` -> `[18,0,0]` (ending-4 mask 16 newly
 * set, ending-1 mask 2 retained, ending-2 mask 4 absent).
 */
export function buildEnding4Evidence({
  trace, readback, sighting, receipt, identity, latest, destination,
  beforeEndings, afterEndings,
}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending4: evidence trace needs >= 2 steps');
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending4: trace step non-empty');
    assert.ok(Number.isFinite(entry.t), 'ending4: trace timestamp finite');
  }
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i].t >= trace[i - 1].t, 'ending4: trace timestamps non-decreasing');
  }
  // S06-V02/S15-01/S17-01: the readback is the retained GO3 site text
  // (non-announced hook); both site markers must be present.
  assert.ok(
    typeof readback === 'string' && readback.includes('"mapId": 102') && readback.includes('"kind": 3'),
    'ending4: readback must be the retained GO3 site text',
  );
  assert.ok(
    typeof sighting === 'string' && sighting.includes(ENDING4_TEXT),
    'ending4: sighting must carry the exact ending4 title',
  );
  assert.deepEqual([...beforeEndings], [2, 0, 0], 'ending4: bank before is [2,0,0]');
  assert.deepEqual([...afterEndings], [18, 0, 0], 'ending4: bank after is [18,0,0]');
  assert.equal((afterEndings[0] & 16), 16, 'ending4: ending-4 bit (mask 16) set');
  assert.equal((afterEndings[0] & 2), 2, 'ending4: ending-1 bit (mask 2) retained');
  assert.equal((afterEndings[0] & 4), 0, 'ending4: ending-2 bit (mask 4) absent');
  assert.equal((beforeEndings[0] & 16), 0, 'ending4: ending-4 bit unset before');
  return {
    ending: 4,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real seven-choice second-cycle route to ending4 and the automatic GO3 return to the MAIN title',
      trace: trace.map((entry) => ({ step: entry.step, t: entry.t })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending4',
      gameover: {
        mapId: ENDING4_TERMINAL_MAP,
        pending: { type: 'gameover', id: 3 },
        sighting,
        receipt,
        identity,
        anchor: receipt,
        latest,
      },
      destination: { status: destination.status, controls: [...destination.controls] },
    },
    store: { key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: 16 },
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

/**
 * Drive the native session cursor onto an exact world point with real arrow
 * keys (observation-guided, never a state write). Native speeds, proved by
 * the keyboard-cursor case: 5 per tap, 9 fast with Shift. Every iteration
 * re-observes the snapshot: the room must stay idle on the same map, else
 * this throws loudly instead of dispatching from an unverified position.
 * Stops within 4px per axis (fixed 5px steps cannot land exactly from every
 * start); the caller asserts the reached neighborhood.
 */
export async function driveCursorToWorld(ctx, world, label, { maxSteps = 200 } = {}) {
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
    // Native key history counts two same-direction DOWNs <=199ms apart as a
    // double-tap and applies a 40px step (NativeDirectionKeyState.accept).
    // The old 150ms cadence therefore overshot the 4px landing window
    // (attempt-01 stalled at 340,103 vs target 331,122). Keep every pulse
    // outside that window so ordinary taps stay 5/6/9px.
    await page.waitForTimeout(300);
  }
  const last = await needSnapshot(page, `${label}:final`);
  ctx.record({
    cursorDriveStalled: label,
    mapId: last.mapId,
    wait: last.wait,
    cursor: { ...last.cursor },
    camera: { ...last.camera },
    steps: maxSteps,
  });
  throw new Error(
    `${label}: cursor never reached (${world.x},${world.y}) within ${maxSteps} keys `
    + `(last ${last.cursor.x},${last.cursor.y} map ${last.mapId} camera ${last.camera.x},${last.camera.y})`,
  );
}

/**
 * Drain dialogue/popup waits with real inputs until the next blocking choice
 * (used once: after the step-240 answer the game runs to the step-241
 * select). Real Enter advances dialogue, real popup controls acknowledge
 * popups; minigame/gameover/credits handoffs and room idle throw loudly
 * instead of passing. Returns the select snapshot plus maps seen.
 */
async function drainToSelectChoice(ctx, label, { timeoutMs = 300000, intervalMs = 50 } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
  let lastKey = null;
  let lastChange = Date.now();
  const start = Date.now();
  const noteMap = (mapId) => {
    if (mapId !== null && mapId !== undefined && mapsSeen[mapsSeen.length - 1] !== mapId) {
      mapsSeen.push(mapId);
    }
  };
  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: drain budget exceeded without reaching the choice`);
    }
    const snap = await needSnapshot(page, label);
    noteMap(snap.mapId);
    if (snap.error || snap.wait === 'blocked') {
      const detail = snap.error ?? { message: 'session blocked' };
      throw new Error(`${label}: halt boundary at map ${snap.mapId}: ${detail.message ?? 'blocked'}`);
    }
    if (snap.wait === 'select') {
      ctx.record({ drainSelect: label, mapId: snap.mapId, funcId: snap.funcId, pc: snap.pc, mapsSeen });
      return { snap, mapsSeen };
    }
    if (snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`${label}: BLOCKED at unexpected ${snap.wait} handoff instead of the choice [map ${snap.mapId}]`);
    }
    if (snapshotIdle(snap)) {
      throw new Error(`${label}: reached room idle on map ${snap.mapId} instead of the choice`);
    }
    if (snap.wait === 'dialogue') {
      await page.keyboard.press('Enter');
      ctx.record({ drainDialogue: label, mapId: snap.mapId });
      await page.waitForTimeout(intervalMs);
      continue;
    }
    if (snap.wait === 'popup') {
      const controls = await popupControls(page);
      const via = await clickPopupControl(page, controls);
      ctx.record({ drainPopup: label, via });
      await page.waitForTimeout(intervalMs);
      continue;
    }
    const key = snapKey(snap);
    if (key !== lastKey) {
      lastKey = key;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(`${label}: stalled 30s without snapshot change at ${key} (map ${snap.mapId})`);
    }
    await page.waitForTimeout(intervalMs);
  }
}

/**
 * Run the fresh ending4 second-cycle continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-4 evidence metadata for the case
 *   wrapper to register (no registration here).
 */
export async function runFreshEnding4(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding4: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding4: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;

  // Prefix: the caller's existing, unchanged, strict fresh-ending1 run, once,
  // in this SAME page/context. Its intermediate artifacts stay recorded; only
  // ending 4 is claimed below (the caller's own case proves ending 1).
  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding4: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  // Intermediate gate: the real ending1 terminal must have persisted the
  // full profile envelope before the next cycle is observed (read-only
  // observation): exact v1 format/version, actual observed options[5]
  // recorded for later preservation comparison, endings exactly [2,0,0].
  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending4: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending4: intermediate profile parses');
  assert.equal(isEnding4ProfileEnvelope(storeMid.value), true, 'ending4: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [2, 0, 0], 'ending4: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending4-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  // Native automatic next-cycle entry: the successful GO1 paint transitions
  // to M105 by itself. No manual `새로운 시작 (2주차)` button exists on this
  // path and none is clicked here.
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending4:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending4: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending4: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending4: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding4ProfileEnvelope(storeCycle.value), true, 'ending4: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [2, 0, 0], 'ending4: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding4OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending4: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending4-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending4-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  // Normal next-cycle opening drain: 105->106->0 to room idle. Ordinary
  // driveToIdle still rejects unexpected gameovers/selects/minigames.
  const opening = await driveToIdle(ctx, { label: 'ending4-opening-settle' });
  for (const m of opening.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(opening.mapsSeen.includes(105), `ending4: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending4: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending4: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending4: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending4-map0-idle');
  ctx.record({ caseStep: 'ending4-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const choiceTimes = {};
  const traceStepFor = (site) => `fresh-ending4-choice-${site.key}`;

  for (let i = 0; i < ENDING4_ROUTE.length; i++) {
    const step = ENDING4_ROUTE[i];
    const label = `fe4-${step.n}`;
    const action = step.action ?? {};

    if (action.transfer && step.world == null && action.inspect === undefined) {
      // Standalone explicit transfer via the real 전달 chooser.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before transfer`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before transfer`);
      const entry = CHARACTERS[action.transfer.row];
      assert.ok(entry, `${label}: known character row ${action.transfer.row}`);
      const slot = inventoryTypes(before).indexOf(action.transfer.item);
      assert.ok(slot >= 0, `${label}: item ${action.transfer.item} present in inventory`);
      await openTransfer(ctx, ITEM_NAMES[action.transfer.item], `${label}:open`);
      const done = await confirmTransferByRow(ctx, action.transfer.row, `${label}:confirm`, [action.transfer.item, slot, entry.profile]);
      assert.deepEqual(tupleOf(done.snap), [...step.expUse], `${label}: transfer tuple`);
      assert.deepEqual(inventoryTypes(done.snap), [...step.expInv], `${label}: inventory after transfer`);
      assert.equal(done.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assertStepBanks(done.snap, step, `${label}:after`);
      ctx.record({ transferStep: label, row: action.transfer.row, name: entry.name, tuple: tupleOf(done.snap) });
      continue;
    }
    if (action.combine) {
      const [a, b] = action.combine;
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before combine`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before combine`);
      const snap = await combinePair(ctx, ITEM_NAMES[a], ITEM_NAMES[b], label, [...step.expInv]);
      assert.deepEqual(tupleOf(snap), [...step.expUse], `${label}: useData after combine`);
      assert.equal(snap.mapId, step.after, `${label}: after map ${step.after}`);
      assertStepBanks(snap, step, `${label}:after`);
      ctx.record({ combineStep: label, pair: [a, b], inventory: inventoryTypes(snap) });
      continue;
    }
    if (action.disassemble !== undefined) {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before disassemble`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before disassemble`);
      const snap = await disassembleByName(ctx, ITEM_NAMES[action.disassemble], label, [...step.expInv]);
      assert.deepEqual(tupleOf(snap), [...step.expUse], `${label}: useData after disassemble`);
      assert.equal(snap.mapId, step.after, `${label}: after map ${step.after}`);
      assertStepBanks(snap, step, `${label}:after`);
      ctx.record({ disassembleStep: label, item: action.disassemble, inventory: inventoryTypes(snap) });
      continue;
    }
    if (action.edge !== undefined) {
      assert.equal(action.edge, 2, `${label}: route edge is native DOWN edge 2`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before edge`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before edge`);
      const settled = await driveEdgeToMap(ctx, step.after, label, step.mapId);
      assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after edge`);
      assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after edge`);
      assertStepBanks(settled.snap, step, `${label}:after`);
      for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      ctx.record({ edgeStep: label, afterMap: settled.snap.mapId });
      continue;
    }
    if (action.choice !== undefined) {
      throw new Error(`${label}: choice answer without its to-select investigate (pairing broken at step ${step.n})`);
    }

    // World inspect (plain, normal use, transferred use, or inline transferRow).
    // To-select steps stop at an explicit blocking choice whose answer is the
    // immediately following route step; anything else must settle to idle.
    // Unexpected waits throw loudly.
    assert.ok(action.inspect !== undefined, `${label}: unknown action ${JSON.stringify(action)}`);
    if (step.wait === 'select') {
      const answer = ENDING4_ROUTE[i + 1];
      assert.ok(answer && answer.action?.choice !== undefined, `${label}: to-select step needs the following choice answer`);
      const site = ending4ChoiceSite(answer.n);
      assert.ok(site, `${label}: known choice site for answer step ${answer.n}`);
      assert.equal(answer.action.choice, site.pick, `${label}: model pick matches site pick`);
      assert.deepEqual([...answer.select.labels], [...site.labels], `${label}: exact answer labels`);
      assert.equal(answer.select.body, site.body, `${label}: answer body ${site.body}`);
      assert.deepEqual([...step.select.labels], [...site.labels], `${label}: exact to-select labels`);
      assert.equal(step.select.body, site.body, `${label}: to-select body ${site.body}`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
      if (action.transferRow !== undefined) {
        // Step 192 only: inline transfer of item 16 to row 20 / profile 7,
        // then the real world input stops at the choice.
        assert.equal(step.n, 192, `${label}: inline transferRow only planned for step 192`);
        const entry = CHARACTERS[action.transferRow];
        assert.ok(entry, `${label}: known transfer row ${action.transferRow}`);
        assert.equal(entry.profile, 7, `${label}: row 20 maps to profile 7`);
        const slot = inventoryTypes(before).indexOf(action.use);
        assert.ok(slot >= 0, `${label}: use item ${action.use} present in inventory`);
        await openTransfer(ctx, ITEM_NAMES[action.use], `${label}:open`);
        const done = await confirmTransferByRow(ctx, action.transferRow, `${label}:confirm`, [action.use, slot, entry.profile]);
        assert.deepEqual(tupleOf(done.snap), [action.use, slot, entry.profile], `${label}: inline transfer tuple`);
        ctx.record({ transferStep: label, row: action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
      } else if (action.transferred === true) {
        assert.ok(action.use !== undefined, `${label}: transferred leg requires use`);
      } else if (action.use !== undefined) {
        const slot = inventoryTypes(before).indexOf(action.use);
        assert.ok(slot >= 0, `${label}: use item ${action.use} present in inventory`);
        await armItemUse(ctx, ITEM_NAMES[action.use], `${label}:arm`, [action.use, slot, 0]);
      }
      const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId }, `${label}:to-select`);
      for (const m of choice.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
      assert.equal(choice.snap.mapId, site.mapId, `${label}: choice waits on map ${site.mapId}`);
      assert.equal(choice.snap.funcId, site.funcId, `${label}: choice func ${site.funcId}`);
      assert.equal(choice.snap.pc, site.pc, `${label}: choice pc ${site.pc}`);
      assert.ok(
        isEnding4ChoiceBody(choice.snap.select, site.body),
        `${label}: choice body ${site.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
      );
      assert.deepEqual(
        (choice.snap.select?.options ?? []).map((o) => o.labelText),
        servedChoiceLabels(choice.snap.mapId, [...site.labels]),
        `${label}: exact live choice labels`,
      );
      assert.deepEqual(inventoryTypes(choice.snap), [...step.expInv], `${label}: choice-stop inventory`);
      assert.deepEqual(tupleOf(choice.snap), [...step.expUse], `${label}: choice-stop useData`);
      assertStepBanks(choice.snap, step, `${label}:select-stop`);
      const picked = site.labels[site.pick];
      const { tChoice } = await chooseExactOption(ctx, `${label}:choice`, {
        expectLabels: [...site.labels],
        pickText: picked,
      });
      choiceTimes[site.key] = tChoice;
      ctx.record({ traceStep: traceStepFor(site), t: tChoice });
      ctx.record({ choiceStep: label, picked, site: site.key });
      if (answer.n === 241) {
        // Terminal answer: the real final input drains DIRECTLY into the
        // typed gameover-3 boundary below (never through driveToIdle, which
        // must keep throwing on gameover). No sightings consumed beforehand.
        i += 1;
        break;
      }
      if (answer.wait === 'select') {
        // Step 240 only: the answer runs to the NEXT blocking choice
        // (step 241). Drain with real inputs, then answer the terminal
        // choice the same way.
        assert.equal(answer.n, 240, `${label}: chained select only planned after step 240`);
        const terminal241 = ENDING4_ROUTE[i + 2];
        assert.ok(terminal241 && terminal241.n === 241, `${label}: step 241 follows the chained select`);
        const site241 = ending4ChoiceSite(241);
        assert.ok(site241, `${label}: known choice site 241`);
        const drained = await drainToSelectChoice(ctx, `${label}:to-corridor-select`);
        for (const m of drained.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.equal(drained.snap.mapId, site241.mapId, `${label}: corridor choice on map ${site241.mapId}`);
        assert.equal(drained.snap.funcId, site241.funcId, `${label}: corridor choice func ${site241.funcId}`);
        assert.equal(drained.snap.pc, site241.pc, `${label}: corridor choice pc ${site241.pc}`);
        assert.ok(
          isEnding4ChoiceBody(drained.snap.select, site241.body),
          `${label}: corridor choice body ${site241.body} (got ${drained.snap.select?.bodyTextId ?? 'missing'})`,
        );
        assert.deepEqual(
          (drained.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(drained.snap.mapId, [...site241.labels]),
          `${label}: exact live corridor labels`,
        );
        assert.deepEqual(inventoryTypes(drained.snap), [...terminal241.inv], `${label}: corridor-stop inventory`);
        assert.deepEqual(tupleOf(drained.snap), [...terminal241.useBefore], `${label}: corridor-stop useData`);
        assertStepBanks(drained.snap, terminal241, `${label}:corridor-stop`);
        const picked241 = site241.labels[site241.pick];
        const answered241 = await chooseExactOption(ctx, `${label}:corridor-choice`, {
          expectLabels: [...site241.labels],
          pickText: picked241,
        });
        choiceTimes[site241.key] = answered241.tChoice;
        ctx.record({ traceStep: traceStepFor(site241), t: answered241.tChoice });
        ctx.record({ choiceStep: `${label}:corridor`, picked: picked241, site: site241.key });
        i += 2;
        break;
      }
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(settled.snap.mapId, answer.after, `${label}: after map ${answer.after}`);
      assert.deepEqual(inventoryTypes(settled.snap), [...answer.expInv], `${label}: strict inventory after choice`);
      assert.deepEqual(tupleOf(settled.snap), [...answer.expUse], `${label}: useData after choice`);
      assertStepBanks(settled.snap, answer, `${label}:after-choice`);
      i += 1;
      continue;
    }
    // Ordinary inspect: transferred tuples investigate directly (never a
    // normal arm afterwards, which would reset actor 0); normal use arms
    // protagonist actor 0 first; plain inspects directly.
    {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
      assert.deepEqual(before.pendingRequest ?? null, step.pend ?? null, `${label}: pending before investigate`);
      if (action.transferred === true) {
        assert.ok(action.use !== undefined, `${label}: transferred leg requires use`);
      } else if (action.use !== undefined) {
        const slot = inventoryTypes(before).indexOf(action.use);
        assert.ok(slot >= 0, `${label}: use item ${action.use} present in inventory`);
        await armItemUse(ctx, ITEM_NAMES[action.use], `${label}:arm`, [action.use, slot, 0]);
      }
      // Step 238 only: the verified model point (331,122) sits at the
      // extreme right edge of the camera-followed viewport (native x=240.0
      // after the reveal navigate), and the edge-pixel canvas click
      // demonstrably dispatches nothing there (15s idle, no notice —
      // first campaign artifact qa-ending4-01). The point itself is exact:
      // product hitTest on model state hits door event 8
      // (rect x323/y90/w16/h64, zones clear of the ±4 neighborhood).
      // Deliver the identical input through the native cursor path
      // instead: real arrow keys put the session cursor within 4px of the
      // model point, then one real Numpad5 confirm dispatches `confirmAt`
      // on it — the game's own "방향키로 조사" scheme, no pixel involved,
      // no oracle weakened.
      if (step.n === 238) {
        await focusGame(ctx, `${label}:focus`);
        const driven = await driveCursorToWorld(ctx, { ...step.world }, `${label}:cursor`);
        assert.ok(
          Math.abs(driven.cursor.x - step.world.x) <= 4 && Math.abs(driven.cursor.y - step.world.y) <= 4,
          `${label}: cursor within 4px of the model point (at ${driven.cursor.x},${driven.cursor.y})`,
        );
        const onTarget = await needSnapshot(page, `${label}:on-target`);
        const targetKey = snapKey(onTarget);
        const tConfirm = Date.now();
        await page.keyboard.press('Numpad5');
        ctx.record({ cursorConfirm: label, key: 'Numpad5', world: { ...step.world }, t: tConfirm });
        await poll(page, async () => {
          const live = await needSnapshot(page, `${label}:confirm-start`);
          if (snapKey(live) !== targetKey) return { ok: true, value: true };
          if (!snapshotIdle(live)) return { ok: true, value: true };
          if (Array.isArray(live.queue) && live.queue.length > 0) return { ok: true, value: true };
          return { ok: false, detail: `no dispatched action yet at ${snapKey(live)}` };
        }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} cursor confirm dispatch` });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: strict inventory after`);
        assert.deepEqual(settled.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after`);
        assertStepBanks(settled.snap, step, `${label}:after`);
        ctx.record({ inspectStep: label, via: 'cursor-confirm', afterMap: settled.snap.mapId });
        continue;
      }
      const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId, allowMinigame: false }, label);
      for (const m of result.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(result.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData after`);
      assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: strict inventory after`);
      assert.deepEqual(result.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after`);
      assertStepBanks(result.snap, step, `${label}:after`);
      ctx.record({ inspectStep: label, via: result.via, afterMap: result.snap.mapId });
    }
  }

  for (const site of ENDING4_CHOICE_SITES) {
    assert.ok(choiceTimes[site.key] !== undefined && choiceTimes[site.key] !== null, `ending4: ${site.key} choice (step ${site.n}) must have been answered`);
  }

  // Final drain DIRECTLY into the typed gameover-3 boundary with the
  // ending4-specific noter (never through driveToIdle, which must keep
  // throwing on gameover). No sightings are consumed beforehand.
  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'ending4-drain',
    expectId: 3,
    noteSighting: noteEnding4Sighting,
  });
  for (const m of terminal.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(terminal.endingSightings.length > 0, 'ending4: visible ending4 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING4_TEXT)),
    `ending4: exact ${ENDING4_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  assert.equal(terminal.snap.mapId, ENDING4_TERMINAL_MAP, 'ending4: terminal on map 102');
  assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending4: terminal pending gameover 3');
  assert.ok(
    isEnding4TerminalInventory(inventoryTypes(terminal.snap)),
    `ending4: terminal inventory exactly [] (got [${inventoryTypes(terminal.snap)}])`,
  );
  for (const [id, want] of Object.entries(ENDING4_TERMINAL_EVENTS)) {
    assert.equal(eventBit(terminal.snap, Number(id)), want, `ending4: terminal event ${id}`);
  }
  for (const [id, want] of Object.entries(ENDING4_TERMINAL_QUEST)) {
    assert.equal(switch2bit(terminal.snap, 'quest', Number(id)), want, `ending4: terminal quest ${id}`);
  }

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, matching current
  // inspector, plus one actual successful current paint receipt bound to
  // the same-observation identity. The retired offer travels only as a
  // canary (it must stay invisible); no heading/offer is ever required.
  // Observed only — never clicked.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending4-terminal', {
    expectId: 3, mapId: ENDING4_TERMINAL_MAP, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending4: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending4: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending4: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending4: terminal pending request');
  assert.ok(
    isEnding4TerminalReady(terminalUi),
    `ending4: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending4-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending4-terminal-gameover3-ending4', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 102'), 'ending4: inspector shows map 102');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending4: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [18,0,0] (ending-4 mask 16 newly set, ending 1 retained,
  // ending 2 absent; any extra bit changes a byte value and fails the
  // exact comparison). The runner's own context.storageState remains
  // authoritative for the final evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending4: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending4: end profile parses');
  assert.equal(isEnding4ProfileEnvelope(storeAfter.value), true, 'ending4: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [18, 0, 0], `ending4: endings are [18,0,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.equal((storeAfter.value.endings[0] & 16), 16, 'ending4: ending-4 bit (mask 16) set');
  assert.equal((storeAfter.value.endings[0] & 2), 2, 'ending4: ending-1 bit (mask 2) retained');
  assert.equal((storeAfter.value.endings[0] & 4), 0, 'ending4: ending-2 bit (mask 4) absent');
  assert.ok(
    isEnding4OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending4: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending4-terminal-gameover3-ending4',
    mapsSeen: [...mapsSeen],
    endings: storeAfter.value?.endings,
    options: [...storeAfter.value.options],
    status: finalStatus,
  });

  // Automatic GO3→MAIN-title resolution: the typed completion drain retires
  // the GO3 owner and `backToTitle({ mainMenu: true })` mounts the MAIN rows
  // by itself. Observe (never click, resolve, or acknowledge): the host
  // status must name the title with all five MAIN rows mounted, stable
  // across a bounded dwell. A never-completing GO, splash-only, pending, or
  // missing destination throws loudly instead of passing.
  const { stable: titleStable } = await awaitEnding4TitleDestination(ctx, 'ending4-title', {});
  // Completion evidence from the current read-only seam: the early proven
  // GO3 receipt stays as the anchor while the actual latest exposed receipt
  // must be the same owner's monotonic phase-9 completion (the rolling
  // last-10 window legitimately drops the early anchor). Missing/foreign/
  // regressed finals or a lingering owner fail.
  const seam = await readEnding4CompletionSeam(page);
  assert.ok(
    isEnding4CompletionRetained(seam, terminalUi.receipt),
    `ending4: monotonic phase-9 completion from the GO3 owner at the title destination (identityPresent=${seam.identityPresent} receipts=${Array.isArray(seam.receipts) ? seam.receipts.length : 'none'})`,
  );
  const latestReceipt = latestEnding4CompletionReceipt(seam);
  await checkpointShot(ctx, 'ending4-title-destination');
  const tDestination = Date.now();
  ctx.record({ traceStep: 'fresh-ending4-title-destination', t: tDestination });
  // Verbatim CURRENT final readback: the retained GO3 site text from the
  // currently observed inspector text (the exact text the unchanged runner
  // re-reads at cleanup; non-announced hook, never #status text). The early
  // `"wait": "gameover"` paint readback is preserved separately below and
  // never reused as the final readback.
  const readback = ending4DestinationReadback(seam);

  // Profile storage preserved THROUGH the automatic destination: exact v1
  // envelope, endings still exactly [18,0,0], options still the actually
  // observed intermediate five. Read-only; any reset/truncation fails.
  const storeFinal = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeFinal.present, true, 'ending4: profile persisted through the title destination');
  assert.equal(storeFinal.parseError ?? null, null, 'ending4: destination profile parses');
  assert.equal(isEnding4ProfileEnvelope(storeFinal.value), true, 'ending4: destination profile is the exact v1 envelope');
  assert.deepEqual(storeFinal.value?.endings, [18, 0, 0], `ending4: destination endings are [18,0,0] (got ${JSON.stringify(storeFinal.value?.endings)})`);
  assert.ok(
    isEnding4OptionsPreserved(storeMid.value?.options, storeFinal.value?.options),
    'ending4: five options preserved through the title destination (actual vs actual)',
  );
  ctx.record({
    caseStep: 'ending4-title-destination',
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
    { step: 'fresh-ending4-auto-newcycle', t: tAutoNewcycle },
    ...ENDING4_CHOICE_SITES.map((site) => ({ step: traceStepFor(site), t: choiceTimes[site.key] })),
    { step: 'fresh-ending4-terminal-gameover3-ending4', t: tTerminal },
    { step: 'fresh-ending4-title-destination', t: tDestination },
  ];
  const evidence = buildEnding4Evidence({
    trace,
    readback,
    sighting: terminal.endingSightings.find((s) => s.includes(ENDING4_TEXT)) ?? null,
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
    choiceTimes: { ...choiceTimes },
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
