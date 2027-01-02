/** Fresh chained ending9 route (SCENARIOS owner, tracked).
 *
 * Second-cycle continuation after the caller's earned fresh-ending1 prefix:
 * 115 authored MODEL actions (steps 1..115 of
 * `.analysis/claude/routes/ending-9.json`, hand-copied frozen into
 * `tests/headless/fresh-ending9-data.mjs`; no runtime `.analysis` read)
 * through maps 0..18, 101, 102, 112, 113 with ten exact choices, ending at
 * the typed gameover-3 terminal on map 115 with the exact visible
 * `엔딩9 [불청객]` sighting and profile `[2,0,0]` -> `[2,2,0]`.
 *
 * Terminal site (model-verified, statically re-checked against
 * public/assets/maps.json): M115/F0 byte 60 op54[9], op38[11]
 * (`}엔딩9 [불청객]&`), op18[3] (GO kind 3). Ending 9 = packed-bank byte 1
 * bit 1 (path `endings.1`, mask 2).
 *
 * Step shape (same declarative field set as first-chapter-data.mjs):
 * inspect/use/transferred/transferRow, standalone transfer, combine,
 * disassemble, edge 2 (native DOWN), to-select investigates whose answer is
 * the immediately following route step. Steps 113/114/115 form the terminal
 * cascade: M18 inspect stops at the body-13 select, answer 114 drains to the
 * M17 body-6 select, answer 115 drains DIRECTLY into the typed gameover-3
 * boundary (never through driveToIdle). No minigames, no timer waits.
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
  investigateWorldLegal,
  investigateWorldToSelect,
  isTerminalGameoverKindReady,
  noteTerminalSighting,
  openTransfer,
  popupControls,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING9_ROUTE, ENDING9_TERMINAL } from './fresh-ending9-data.mjs';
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

/** Exact ending9 fullscreen text (map115 string 11 `}엔딩9 [불청객]&`). */
export const ENDING9_TEXT = '엔딩9 [불청객]';

/** Step-4 actual M0/F21 choice (body 64); second pick -> Q2 (reality branch). */
export const DREAM_REALITY_LABELS = Object.freeze(['이건 꿈이다', '아니, 현실이다']);
export const DREAM_REALITY_PICK = '아니, 현실이다';

/** Step-30 actual M101/F0 choice (body 22); first pick -> Q3. */
export const METHOD_TRACE_LABELS = Object.freeze(['살해 방법', '범인의 종적']);
export const METHOD_TRACE_PICK = '살해 방법';

/** Step-38 actual M4/F23 choice (body 57); first pick -> move on (NOT ending3). */
export const WAIT_MOVE_LABELS = Object.freeze(['다음방으로 이동', '확인까지 기다린다']);
export const WAIT_MOVE_PICK = '다음방으로 이동';

/** Step-54 actual M10/F3 choice (body 19); first pick. */
export const PILLAR_CHOICE_LABELS = Object.freeze(['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
export const PILLAR_CHOICE_PICK = '선호의 수상한 행동';

/** Step-81 actual M9/F16 choice (body 28); first pick. */
export const CULPRIT_CHOICE_LABELS = Object.freeze(['범인은 외부인', '범인은 내부인', '범인은 귀신']);
export const CULPRIT_CHOICE_PICK = '범인은 외부인';

/** Step-85 actual M102/F0 choice (body 19); second pick. */
export const BELIEVE_CHOICE_LABELS = Object.freeze(['그렇다고 생각한다', '아니라고 생각한다']);
export const BELIEVE_CHOICE_PICK = '아니라고 생각한다';

/** Step-98 actual M112/F1 choice (body 52); second pick. */
export const BIND_CHOICE_LABELS = Object.freeze(['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
export const BIND_CHOICE_PICK = '아직은 모른다';

/** Step-100 actual M113/F0 choice (body 12); first pick. */
export const TALE_CHOICE_LABELS = Object.freeze(['이야기한다', '이야기하지 않는다']);
export const TALE_CHOICE_PICK = '이야기한다';

/** Step-114 actual M18/F5 choice (body 13); first pick, drains to the M17 select. */
export const PRESS_CHOICE_LABELS = Object.freeze(['눌러 보았다', '가만 두었다']);
export const PRESS_CHOICE_PICK = '눌러 보았다';

/** Step-115 actual M17/F4 choice (body 6); first pick -> GO kind 3. */
export const FOLLOW_CHOICE_LABELS = Object.freeze(['따라간다', '잠깐만..']);
export const FOLLOW_CHOICE_PICK = '따라간다';

/** Retired manual offer text (canary, never a requirement): while visible the
 * terminal observation keeps failing, so an old-host paint can never resolve. */
export const RETIRED_OFFER_CANARY = '메뉴로';

/** Terminal map for ending 9 (kind-3 GO site; ending 3 used map 107). */
export const ENDING9_TERMINAL_MAP = 115;

/** Declared chained-route default run budget: the full ending1 prefix
 * (~30min) plus the real automatic next-cycle entry and the 115-step ending9
 * second-cycle route (ten exact choices, 14 edges, maps 0..18/101/102/112/
 * 113/115). Same bound as the 86-step ending4 chain: the per-action cost is
 * dominated by the shared prefix. */
export const ENDING9_CHAIN_TIMEOUT_MS = 2_400_000;

/**
 * MODEL handoff identity (authored copy, no runtime `.analysis` read).
 * `sourceCommit` is the model source commit; steps 1..155 are the ending-1
 * prefix the browser already plays, steps 1..115 below are the new second
 * cycle in the B convention (renumbered from the map-0 idle of the new
 * cycle).
 */
export const ENDING9_HANDOFF_META = Object.freeze({
  sourceCommit: '0f7831719b7776a287388afe322271d6bbd14fdf',
  steps: 115,
  prefixActions: 155,
  plannedTerminal: Object.freeze({
    mapId: 115,
    funcId: 0,
    byteOffset: 60,
    opcode: 54,
    operands: Object.freeze([9]),
    gameoverKind: 3,
    endingId: 9,
    profileBefore: Object.freeze([2, 0, 0]),
    profileAfter: Object.freeze([2, 2, 0]),
    sourceChain: 'M18 inspect -> M18/F5 press choice -> M17/F4 follow choice -> op54[9] + GO kind 3',
  }),
});

/**
 * The ten blocking-choice answer sites (hand-copied from the handoff
 * `choices[]`; no runtime `.analysis` dependency). `n` is the ANSWER step;
 * the matching to-select investigate is the immediately preceding route step
 * (except n=115, whose to-select is the drain after answering n=114).
 * `traceKey` names the recorded trace step for the runner evidence gate.
 */
export const ENDING9_CHOICE_SITES = Object.freeze([
  Object.freeze({ n: 4, key: 'dream', mapId: 0, funcId: 21, pc: 23, body: 64, labels: DREAM_REALITY_LABELS, pick: 1 }),
  Object.freeze({ n: 30, key: 'method', mapId: 101, funcId: 0, pc: 55, body: 22, labels: METHOD_TRACE_LABELS, pick: 0 }),
  Object.freeze({ n: 38, key: 'wait', mapId: 4, funcId: 23, pc: 28, body: 57, labels: WAIT_MOVE_LABELS, pick: 0 }),
  Object.freeze({ n: 54, key: 'pillar', mapId: 10, funcId: 3, pc: 22, body: 19, labels: PILLAR_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 81, key: 'culprit', mapId: 9, funcId: 16, pc: 20, body: 28, labels: CULPRIT_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 85, key: 'believe', mapId: 102, funcId: 0, pc: 30, body: 19, labels: BELIEVE_CHOICE_LABELS, pick: 1 }),
  Object.freeze({ n: 98, key: 'bind', mapId: 112, funcId: 1, pc: 41, body: 52, labels: BIND_CHOICE_LABELS, pick: 1 }),
  Object.freeze({ n: 100, key: 'tale', mapId: 113, funcId: 0, pc: 15, body: 12, labels: TALE_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 114, key: 'press', mapId: 18, funcId: 5, pc: 4, body: 13, labels: PRESS_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 115, key: 'follow', mapId: 17, funcId: 4, pc: 11, body: 6, labels: FOLLOW_CHOICE_LABELS, pick: 0 }),
]);

/** Terminal bank oracles (model-verified full banks): quest bytes
 * [5,17,4,4,4,68,64] and the 25 event bytes from `terminal`. Asserted live
 * by exact array equality, never injected. */
export const ENDING9_TERMINAL_QUEST = Object.freeze([...ENDING9_TERMINAL.quest]);
export const ENDING9_TERMINAL_EVENTS = Object.freeze([...ENDING9_TERMINAL.events]);

/**
 * Pure choice-site lookup (testable): the answer site for route step n, or
 * null when n answers no blocking choice. A wrong/unknown n is null, never
 * a pass.
 */
export function ending9ChoiceSite(n) {
  return ENDING9_CHOICE_SITES.find((s) => s.n === n) ?? null;
}

/**
 * Record one visible ending9-text sighting with duplicate suppression.
 * Pure (testable): keyed on the EXACT title `엔딩9 [불청객]`. A bare
 * `엔딩9` substring would also admit wrong-title lines and `엔딩90`; the
 * bracketed full title rejects both. Slicing to the 120-char evidence key
 * and dedup are preserved.
 */
export function noteEnding9Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩9 \[불청객\]/);
}

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * source body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding9ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the model records terminal
 * inventory [29] (hammer acquired at step 111, never consumed), and the
 * independently decoded tail performs no inventory write after the step-115
 * choice, so [29] must still read exactly at the terminal. Anything else is
 * false, never a pass.
 */
export function isEnding9TerminalInventory(types) {
  return Array.isArray(types) && types.length === 1 && types[0] === 29;
}

/**
 * Pure receipt check (testable): delegates to the maintained native
 * paint-receipt contract in routes.mjs. Wrong/empty pending, negative
 * revision, foreign generation/sessionToken/request/occurrence, missing
 * paintedAt, zero/failed paint, stale serials, wrong-kind, and map/wait
 * mismatches all fail; a missing receipt fails.
 */
export function isEnding9ReceiptCurrent(receipt, live) {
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
 * Pure ending9 terminal readiness (testable): fixed to the M115 / kind 3
 * site. Requires an ACTUALLY VISIBLE `#game` canvas, the hidden obsolete
 * generic panel with ZERO manual buttons, map 115 / wait gameover, the exact
 * pending `{type:gameover,id:3}` request, and one actual successful current
 * paint receipt validated against the same-observation identity (kind 3,
 * map 115, wait gameover). Old-host shapes (visible panel / heading / offer
 * button), missing or stale receipts all fail; no heading/offer is ever
 * required.
 */
export function isEnding9TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.mapId !== ENDING9_TERMINAL_MAP) return false;
  return isTerminalGameoverKindReady(ui, { expectId: 3, mapId: ENDING9_TERMINAL_MAP });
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
export const ENDING9_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);

/**
 * Automatic GO3→title resolution bound: same automatic-transition class as
 * the ending3/ending4 routes (60000ms). The typed GO completion drain runs
 * on the frame loop after the paint boundary releases, then
 * `backToTitle({ mainMenu: true })` mounts the MAIN rows.
 */
export const ENDING9_TITLE_TIMEOUT_MS = 60_000;

/** Stable re-observation dwell after the first title sighting. */
export const ENDING9_TITLE_STABLE_MS = 1_000;

/**
 * Stored profile envelope contract (`src/storage/profile.js` +
 * `src/platform/classic/profile.js`): `{ format: 'roomofprey-profile-v1', version: 1,
 * options: int[5], endings: u8[3] }`. Read-only shape checks only; the
 * route never migrates, writes, or supports legacy opaque tails.
 */
export const ENDING9_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING9_PROFILE_VERSION = 1;
export const ENDING9_PROFILE_OPTIONS = 5;
export const ENDING9_PROFILE_ENDINGS = 3;

/**
 * Pure MAIN-title destination check (testable): the actual five MAIN
 * rows are mounted (the #status line carries no title sentence). Splash-only,
 * pending-terminal, wrong-destination, and missing-menu states are false,
 * never a pass.
 */
export function isEnding9TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING9_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

/**
 * Pure stored-profile envelope check (testable): exact current format and
 * version, five integer options, three u8 ending bytes. Missing/truncated
 * options, unknown fields shapes, and legacy unenveloped tails are false.
 */
export function isEnding9ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING9_PROFILE_FORMAT) return false;
  if (value.version !== ENDING9_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING9_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING9_PROFILE_ENDINGS) return false;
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
export function isEnding9OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING9_PROFILE_OPTIONS || afterOptions.length !== ENDING9_PROFILE_OPTIONS) return false;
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
export async function readEnding9CompletionSeam(page) {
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
export const ENDING9_FINAL_NATIVE_STATE = 9;

/**
 * Pure completion-retention check (testable): the MAIN title destination is
 * observed, the read-only seam exposes an actual latest completion receipt
 * from the SAME immutable owner as the early anchor (family gameover, kind
 * 3, map 115, wait gameover, exact pending gameover3, identical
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
export function isEnding9CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding9TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== ENDING9_TERMINAL_MAP) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING9_FINAL_NATIVE_STATE) return false;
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
export function latestEnding9CompletionReceipt(seam) {
  if (!seam || typeof seam !== 'object') return null;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return null;
  const latest = seam.receipts[seam.receipts.length - 1];
  return latest && typeof latest === 'object' ? latest : null;
}

/**
 * Derive the verbatim CURRENT final readback from the title-destination
 * seam: the retained GO3 site text spanning the `"mapId": 115` and
 * `"kind": 3` markers in the currently observed inspector text (the exact
 * text the unchanged runner re-reads at cleanup). This is a non-announced
 * hook: it never comes from the #status sentence (the pack-1 title return
 * writes none) nor from the early `"wait": "gameover"` paint readback,
 * which is preserved separately and never reused here. Throws unless the
 * destination is the native MAIN title and the retained receipt site is
 * present.
 */
export function ending9DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending9: completion seam required for the final readback');
  assert.ok(isEnding9TitleDestination(seam), 'ending9: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 115'),
    'ending9: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending9: final readback needs the retained GO3 kind in the current inspector text',
  );
  // S06-V02: the readback is the retained GO3 site span from the
  // inspector text (non-announced hook), never the #status sentence.
  const siteMarker = `"mapId": 115`;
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
export async function awaitEnding9TitleDestination(ctx, label, {
  timeoutMs = ENDING9_TITLE_TIMEOUT_MS,
  stableMs = ENDING9_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding9CompletionSeam(page);
    if (isEnding9TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding9CompletionSeam(page);
  assert.ok(
    isEnding9TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
}

/**
 * Pure ending9 evidence builder (testable): constructs the single runner
 * `endingEvidence` entry for ending 9 and enforces the exact contract bits
 * that the runner re-validates independently. Throws (never a pass) when:
 * the trace has fewer than 2 steps, a step is empty, timestamps regress,
 * the readback is not the retained GO3 site text, the sighting misses the
 * exact ending9 title, or the bank
 * transition is not exactly `[2,0,0]` -> `[2,2,0]` (ending-9 mask 2 on byte
 * 1 newly set, ending-1 mask 2 on byte 0 retained, ending-2 mask 4 absent).
 */
export function buildEnding9Evidence({
  trace, readback, sighting, receipt, identity, latest, destination,
  beforeEndings, afterEndings,
}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending9: evidence trace needs >= 2 steps');
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending9: trace step non-empty');
    assert.ok(Number.isFinite(entry.t), 'ending9: trace timestamp finite');
  }
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i].t >= trace[i - 1].t, 'ending9: trace timestamps non-decreasing');
  }
  // S06-V02/S15-01/S17-01: the readback is the retained GO3 site text
  // (non-announced hook); both site markers must be present.
  assert.ok(
    typeof readback === 'string' && readback.includes('"mapId": 115') && readback.includes('"kind": 3'),
    'ending9: readback must be the retained GO3 site text',
  );
  assert.ok(
    typeof sighting === 'string' && sighting.includes(ENDING9_TEXT),
    'ending9: sighting must carry the exact ending9 title',
  );
  assert.deepEqual([...beforeEndings], [2, 0, 0], 'ending9: bank before is [2,0,0]');
  assert.deepEqual([...afterEndings], [2, 2, 0], 'ending9: bank after is [2,2,0]');
  assert.equal((afterEndings[1] & 2), 2, 'ending9: ending-9 bit (mask 2 on byte 1) set');
  assert.equal((afterEndings[0] & 2), 2, 'ending9: ending-1 bit (mask 2) retained');
  assert.equal((afterEndings[0] & 4), 0, 'ending9: ending-2 bit (mask 4) absent');
  assert.equal((beforeEndings[1] & 2), 0, 'ending9: ending-9 bit unset before');
  return {
    ending: 9,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real ten-choice second-cycle route to ending9 and the automatic GO3 return to the MAIN title',
      trace: trace.map((entry) => ({ step: entry.step, t: entry.t })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending9',
      gameover: {
        mapId: ENDING9_TERMINAL_MAP,
        pending: { type: 'gameover', id: 3 },
        sighting,
        receipt,
        identity,
        anchor: receipt,
        latest,
      },
      destination: { status: destination.status, controls: [...destination.controls] },
    },
    store: { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 2 },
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
 * Drain dialogue/popup waits with real inputs until the next blocking choice
 * (used once: after the step-114 answer the game runs through M23/M115 to
 * the step-115 select on map 17). Real Enter advances dialogue, real popup
 * controls acknowledge popups; minigame/gameover/credits handoffs and room
 * idle throw loudly instead of passing. Returns the select snapshot plus
 * maps seen.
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
 * Run the fresh ending9 second-cycle continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-9 evidence metadata for the case
 *   wrapper to register (no registration here).
 */
export async function runFreshEnding9(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding9: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding9: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;

  // Prefix: the caller's existing, unchanged, strict fresh-ending1 run, once,
  // in this SAME page/context. Its intermediate artifacts stay recorded; only
  // ending 9 is claimed below (the caller's own case proves ending 1).
  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding9: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  // Intermediate gate: the real ending1 terminal must have persisted the
  // full profile envelope before the next cycle is observed (read-only
  // observation): exact v1 format/version, actual observed options[5]
  // recorded for later preservation comparison, endings exactly [2,0,0].
  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending9: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending9: intermediate profile parses');
  assert.equal(isEnding9ProfileEnvelope(storeMid.value), true, 'ending9: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [2, 0, 0], 'ending9: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending9-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  // Native automatic next-cycle entry: the successful GO1 paint transitions
  // to M105 by itself. No manual `새로운 시작 (2주차)` button exists on this
  // path and none is clicked here.
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending9:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending9: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending9: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending9: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding9ProfileEnvelope(storeCycle.value), true, 'ending9: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [2, 0, 0], 'ending9: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding9OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending9: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending9-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending9-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  // Normal next-cycle opening drain: 105->106->0 to room idle. Ordinary
  // driveToIdle still rejects unexpected gameovers/selects/minigames.
  const opening = await driveToIdle(ctx, { label: 'ending9-opening-settle' });
  for (const m of opening.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(opening.mapsSeen.includes(105), `ending9: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending9: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending9: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending9: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending9-map0-idle');
  ctx.record({ caseStep: 'ending9-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const choiceTimes = {};
  const traceStepFor = (site) => `fresh-ending9-choice-${site.key}`;

  for (let i = 0; i < ENDING9_ROUTE.length; i++) {
    const step = ENDING9_ROUTE[i];
    const label = `fe9-${step.n}`;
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
      const answer = ENDING9_ROUTE[i + 1];
      assert.ok(answer && answer.action?.choice !== undefined, `${label}: to-select step needs the following choice answer`);
      const site = ending9ChoiceSite(answer.n);
      assert.ok(site, `${label}: known choice site for answer step ${answer.n}`);
      assert.equal(answer.action.choice, site.pick, `${label}: model pick matches site pick`);
      assert.deepEqual([...answer.select.labels], [...site.labels], `${label}: exact answer labels`);
      assert.equal(answer.select.body, site.body, `${label}: answer body ${site.body}`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
      if (action.transferRow !== undefined) {
        // Step 37 only: inline transfer of item 16 to row 20 / profile 7,
        // then the real world input stops at the choice.
        assert.equal(step.n, 37, `${label}: inline transferRow only planned for step 37`);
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
        isEnding9ChoiceBody(choice.snap.select, site.body),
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
      if (answer.n === 115) {
        // Terminal answer: the real final input drains DIRECTLY into the
        // typed gameover-3 boundary below (never through driveToIdle, which
        // must keep throwing on gameover). No sightings consumed beforehand.
        i += 1;
        break;
      }
      if (answer.wait === 'select') {
        // Step 114 only: the answer runs to the NEXT blocking choice
        // (step 115 on map 17). Drain with real inputs, then answer the
        // terminal choice the same way.
        assert.equal(answer.n, 114, `${label}: chained select only planned after step 114`);
        const terminal115 = ENDING9_ROUTE[i + 2];
        assert.ok(terminal115 && terminal115.n === 115, `${label}: step 115 follows the chained select`);
        const site115 = ending9ChoiceSite(115);
        assert.ok(site115, `${label}: known choice site 115`);
        const drained = await drainToSelectChoice(ctx, `${label}:to-follow-select`);
        for (const m of drained.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.equal(drained.snap.mapId, site115.mapId, `${label}: follow choice on map ${site115.mapId}`);
        assert.equal(drained.snap.funcId, site115.funcId, `${label}: follow choice func ${site115.funcId}`);
        assert.equal(drained.snap.pc, site115.pc, `${label}: follow choice pc ${site115.pc}`);
        assert.ok(
          isEnding9ChoiceBody(drained.snap.select, site115.body),
          `${label}: follow choice body ${site115.body} (got ${drained.snap.select?.bodyTextId ?? 'missing'})`,
        );
        assert.deepEqual(
          (drained.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(drained.snap.mapId, [...site115.labels]),
          `${label}: exact live follow labels`,
        );
        assert.deepEqual(inventoryTypes(drained.snap), [...terminal115.inv], `${label}: follow-stop inventory`);
        assert.deepEqual(tupleOf(drained.snap), [...terminal115.useBefore], `${label}: follow-stop useData`);
        assertStepBanks(drained.snap, terminal115, `${label}:follow-stop`);
        const picked115 = site115.labels[site115.pick];
        const answered115 = await chooseExactOption(ctx, `${label}:follow-choice`, {
          expectLabels: [...site115.labels],
          pickText: picked115,
        });
        choiceTimes[site115.key] = answered115.tChoice;
        ctx.record({ traceStep: traceStepFor(site115), t: answered115.tChoice });
        ctx.record({ choiceStep: `${label}:follow`, picked: picked115, site: site115.key });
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

  for (const site of ENDING9_CHOICE_SITES) {
    assert.ok(choiceTimes[site.key] !== undefined && choiceTimes[site.key] !== null, `ending9: ${site.key} choice (step ${site.n}) must have been answered`);
  }

  // Final drain DIRECTLY into the typed gameover-3 boundary with the
  // ending9-specific noter (never through driveToIdle, which must keep
  // throwing on gameover). No sightings are consumed beforehand.
  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'ending9-drain',
    expectId: 3,
    noteSighting: noteEnding9Sighting,
  });
  for (const m of terminal.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(terminal.endingSightings.length > 0, 'ending9: visible ending9 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING9_TEXT)),
    `ending9: exact ${ENDING9_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  assert.equal(terminal.snap.mapId, ENDING9_TERMINAL_MAP, 'ending9: terminal on map 115');
  assert.equal(terminal.snap.funcId, ENDING9_TERMINAL.funcId, 'ending9: terminal func F0');
  assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending9: terminal pending gameover 3');
  assert.ok(
    isEnding9TerminalInventory(inventoryTypes(terminal.snap)),
    `ending9: terminal inventory exactly [29] (got [${inventoryTypes(terminal.snap)}])`,
  );
  assert.deepEqual([...(terminal.snap.switches?.events ?? [])], [...ENDING9_TERMINAL_EVENTS], 'ending9: terminal event bank');
  assert.deepEqual([...(terminal.snap.switches?.quest ?? [])], [...ENDING9_TERMINAL_QUEST], 'ending9: terminal quest bank');

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, matching current
  // inspector, plus one actual successful current paint receipt bound to
  // the same-observation identity. The retired offer travels only as a
  // canary (it must stay invisible); no heading/offer is ever required.
  // Observed only — never clicked.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending9-terminal', {
    expectId: 3, mapId: ENDING9_TERMINAL_MAP, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending9: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending9: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending9: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending9: terminal pending request');
  assert.ok(
    isEnding9TerminalReady(terminalUi),
    `ending9: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending9-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending9-terminal-gameover3-ending9', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 115'), 'ending9: inspector shows map 115');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending9: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [2,2,0] (ending-9 mask 2 on byte 1 newly set, ending 1 retained,
  // ending 2 absent; any extra bit changes a byte value and fails the
  // exact comparison). The runner's own context.storageState remains
  // authoritative for the final evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending9: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending9: end profile parses');
  assert.equal(isEnding9ProfileEnvelope(storeAfter.value), true, 'ending9: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [2, 2, 0], `ending9: endings are [2,2,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.equal((storeAfter.value.endings[1] & 2), 2, 'ending9: ending-9 bit (mask 2 on byte 1) set');
  assert.equal((storeAfter.value.endings[0] & 2), 2, 'ending9: ending-1 bit (mask 2) retained');
  assert.equal((storeAfter.value.endings[0] & 4), 0, 'ending9: ending-2 bit (mask 4) absent');
  assert.ok(
    isEnding9OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending9: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending9-terminal-gameover3-ending9',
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
  const { stable: titleStable } = await awaitEnding9TitleDestination(ctx, 'ending9-title', {});
  // Completion evidence from the current read-only seam: the early proven
  // GO3 receipt stays as the anchor while the actual latest exposed receipt
  // must be the same owner's monotonic phase-9 completion (the rolling
  // last-10 window legitimately drops the early anchor). Missing/foreign/
  // regressed finals or a lingering owner fail.
  const seam = await readEnding9CompletionSeam(page);
  assert.ok(
    isEnding9CompletionRetained(seam, terminalUi.receipt),
    `ending9: monotonic phase-9 completion from the GO3 owner at the title destination (identityPresent=${seam.identityPresent} receipts=${Array.isArray(seam.receipts) ? seam.receipts.length : 'none'})`,
  );
  const latestReceipt = latestEnding9CompletionReceipt(seam);
  await checkpointShot(ctx, 'ending9-title-destination');
  const tDestination = Date.now();
  ctx.record({ traceStep: 'fresh-ending9-title-destination', t: tDestination });
  // Verbatim CURRENT final readback: the retained GO3 site text from the
  // currently observed inspector text (the exact text the unchanged runner
  // re-reads at cleanup; non-announced hook, never #status text). The early
  // `"wait": "gameover"` paint readback is preserved separately below and
  // never reused as the final readback.
  const readback = ending9DestinationReadback(seam);

  // Profile storage preserved THROUGH the automatic destination: exact v1
  // envelope, endings still exactly [2,2,0], options still the actually
  // observed intermediate five. Read-only; any reset/truncation fails.
  const storeFinal = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeFinal.present, true, 'ending9: profile persisted through the title destination');
  assert.equal(storeFinal.parseError ?? null, null, 'ending9: destination profile parses');
  assert.equal(isEnding9ProfileEnvelope(storeFinal.value), true, 'ending9: destination profile is the exact v1 envelope');
  assert.deepEqual(storeFinal.value?.endings, [2, 2, 0], `ending9: destination endings are [2,2,0] (got ${JSON.stringify(storeFinal.value?.endings)})`);
  assert.ok(
    isEnding9OptionsPreserved(storeMid.value?.options, storeFinal.value?.options),
    'ending9: five options preserved through the title destination (actual vs actual)',
  );
  ctx.record({
    caseStep: 'ending9-title-destination',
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
    { step: 'fresh-ending9-auto-newcycle', t: tAutoNewcycle },
    ...ENDING9_CHOICE_SITES.map((site) => ({ step: traceStepFor(site), t: choiceTimes[site.key] })),
    { step: 'fresh-ending9-terminal-gameover3-ending9', t: tTerminal },
    { step: 'fresh-ending9-title-destination', t: tDestination },
  ];
  const evidence = buildEnding9Evidence({
    trace,
    readback,
    sighting: terminal.endingSightings.find((s) => s.includes(ENDING9_TEXT)) ?? null,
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
