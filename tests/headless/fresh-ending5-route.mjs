/** Fresh chained ending5 route after a real ending1 prefix (SCENARIOS owner, tracked).
 *
 * Second half of the `fresh-chain-ending5-native` browser case. The wrapper in
 * cases.mjs runs the existing unchanged `fresh-ending1-native` prefix in the
 * SAME page/context first (passed in as `runFreshEnding1`, never reimplemented
 * here), then calls `runFreshEnding5` with that prefix result. This module owns
 * ONLY the post-prefix second-cycle continuation (actions 156..267 from
 * `tests/headless/fresh-ending5-data.mjs`) plus the typed kind-3 terminal on
 * map108 and the automatic title return:
 *
 * - intermediate gate (read-only): endings exactly [2,0,0] with the exact v1
 *   envelope and five preserved options before the next cycle is observed,
 * - native automatic GO1 transition to 105/newcycle (clearCount 1, run reset,
 *   ending-1 bit kept; no manual newcycle button),
 * - normal 105->106->0 opening drain to room idle,
 * - the bounded authored 112-step second-cycle route: shared corridor
 *   M13/M111/M102/M103/M7/M104/M12/M13/M14, exact choices (`아니, 현실이다`
 *   M0 body64/Q2, `살해 방법` M101 body22/Q3, `다음방으로 이동` M4 body57/Q5,
 *   `선호의 수상한 행동` M10 body19, `범인은 외부인` M9 body28,
 *   `그렇다고 생각한다` + `자리를 지켰다` M102 body19/body98, `선호를 결박한다`
 *   M112 body52/Q17), room edges via native DOWN+confirm, transfers via the
 *   real 전달 chooser, and the typed gameover-3 terminal on map108 with the
 *   exact visible `엔딩5 [시체들의 방]` sighting, terminal banks E71=1 /
 *   E72=E73=E74=0 / E123=1 and quest Q17=1/Q21=Q32=Q33=0, native
 *   canvas-terminal proof (retired `메뉴로` offer as invisibility canary
 *   only), and profile [2,0,0] -> [34,0,0] with the actual five options
 *   preserved. The tail then observes the automatic GO3 resolution to the
 *   native MAIN title exactly like the ending-3 route (early GO3 receipt as
 *   anchor, latest exposed receipt as the same owner's monotonic phase-9
 *   completion, verbatim observed title status line as the final readback).
 *   Only ending 5 is claimed (the separate first-ending case proves ending 1).
 *
 * Original source binding (hand-decoded, same provenance convention as
 * routes-data.mjs; no .analysis runtime import):
 * - M108/F2 byte 120 op54[5] (unlock) + ending text 51 `}엔딩5 [시체들의 방]&`
 *   + op18[3] (GO kind 3, separate from unlock),
 * - profile bank [2,0,0] -> [34,0,0] (bit 5 in byte 0, path `endings.0`).
 *
 * Rules honored here: node assert + Playwright page API via existing helpers
 * only; every gameplay step is browser-live via real DOM/canvas input;
 * ?inspect=1 snapshots are observation only; no seed / checkpoint / profile
 * writes, no flag / map / inventory writes, no VM / session API calls, no
 * injected state, no fake timer / minigame success, no direct game API /
 * event dispatch, no hidden legacy controls.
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
  statusText,
  switch2bit,
  waitForInventoryNames,
} from './helpers.mjs';
import {
  advanceDialogueEnterOnce,
  armItemUse,
  awaitTerminalGameoverKindUi,
  chooseExactOption,
  clickPopupControl,
  combinePair,
  confirmTransferByRow,
  dialogueIdentityOf,
  disassembleByName,
  driveEdgeToMap,
  driveToGameoverBoundary,
  driveToIdle,
  investigateWorldLegal,
  investigateWorldToSelect,
  noteTerminalSighting,
  openTransfer,
  popupControls,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING5_STEPS, ENDING5_TERMINAL } from './fresh-ending5-data.mjs';
import { APPROVED_CHOICE_LABEL_CORRECTIONS } from '../../src/packs/rop1/application/vm.js';

/** Declared approved label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS in src/game/vm.js): shipped -> served; labels without a declared correction stay verbatim. */
function servedChoiceLabel(mapId, shipped) {
  const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.find(
    (c) => c.mapId === mapId && c.shipped === shipped,
  );
  return declared ? declared.served : shipped;
}
function servedChoiceLabels(mapId, shippedLabels) {
  return shippedLabels.map((label) => servedChoiceLabel(mapId, label));
}

/** Exact ending5 fullscreen text (map108 text 51 `}엔딩5 [시체들의 방]&`). */
export const ENDING5_TEXT = '엔딩5 [시체들의 방]';

/** Step-159 actual M0/F21 choice (body 64); second pick -> Q2 (reality branch). */
export const DREAM_REALITY_LABELS = Object.freeze(['이건 꿈이다', '아니, 현실이다']);
export const DREAM_REALITY_PICK = '아니, 현실이다';

/** Step-185 actual M101/F0 choice (body 22); first pick -> Q3. */
export const METHOD_TRACE_LABELS = Object.freeze(['살해 방법', '범인의 종적']);
export const METHOD_TRACE_PICK = '살해 방법';

/** Step-193 actual M4/F23 choice (body 57); first pick -> Q5 (move on). */
export const WAIT_MOVE_LABELS = Object.freeze(['다음방으로 이동', '확인까지 기다린다']);
export const WAIT_MOVE_PICK = '다음방으로 이동';

/** Step-209 actual M10/F3 choice (body 19); first pick. */
export const SUNHO_LABELS = Object.freeze(['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
export const SUNHO_PICK = '선호의 수상한 행동';

/** Step-236 actual M9/F16 choice (body 28); first pick. */
export const CULPRIT_LABELS = Object.freeze(['범인은 외부인', '범인은 내부인', '범인은 귀신']);
export const CULPRIT_PICK = '범인은 외부인';

/** Step-240 actual M102/F0 choice (body 19); first pick. */
export const CORRIDOR_LABELS = Object.freeze(['그렇다고 생각한다', '아니라고 생각한다']);
export const CORRIDOR_PICK = '그렇다고 생각한다';

/** Step-241 actual M102/F5 choice (body 98); second pick. */
export const WATCH_LABELS = Object.freeze(['통로 쪽을 살폈다', '자리를 지켰다']);
export const WATCH_PICK = '자리를 지켰다';

/** Step-254 actual M112/F1 choice (body 52); first pick -> Q17. */
export const BIND_LABELS = Object.freeze(['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
export const BIND_PICK = '선호를 결박한다';

/** Retired manual offer text (invisibility canary, never a requirement). */
export const RETIRED_OFFER_CANARY = '메뉴로';

/** Model handoff identity (authored copy, no runtime `.analysis` read). */
export const ENDING5_HANDOFF_META = Object.freeze({
  sourceCommit: '0f78317',
  prefixActions: 155,
  newSteps: 112,
  plannedTerminal: Object.freeze({
    mapId: 108,
    funcId: 2,
    byteOffset: 120,
    opcode: 54,
    operands: Object.freeze([5]),
    gameoverKind: 3,
    endingId: 5,
    profileBefore: Object.freeze([2, 0, 0]),
    profileAfter: Object.freeze([34, 0, 0]),
  }),
});

/** Terminal bank oracles from the verified model route. */
export const ENDING5_TERMINAL_EVENTS = Object.freeze({ 71: 1, 72: 0, 73: 0, 74: 0, 123: 1 });
export const ENDING5_TERMINAL_QUEST = Object.freeze({ 17: 1, 21: 0, 32: 0, 33: 0 });

/**
 * Record one visible ending5-text sighting with duplicate suppression.
 * Pure (testable): same contract as the existing generic helper but keyed
 * on the EXACT title `엔딩5 [시체들의 방]` (map108 text 51
 * `}엔딩5 [시체들의 방]&`). A bare `엔딩5` substring would also admit
 * wrong-title lines; the bracketed full title rejects them. Slicing to the
 * 120-char evidence key and dedup are preserved.
 */
export function noteEnding5Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩5 \[시체들의 방\]/);
}

/**
 * Pure choice-body check (testable): a waiting select must carry the exact
 * source body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding5ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the independently decoded model
 * tail performs no inventory write after the final map17 inspection (the
 * M108 unlock + GO path is transport/terminal-class), so the final inventory
 * [29] must still read exactly ordered [29] at the terminal. Extras,
 * duplicates, or reorderings are false, never a pass.
 */
export function isEnding5TerminalInventory(types) {
  return Array.isArray(types) && types.length === 1 && types[0] === 29;
}

/**
 * Pure receipt check (testable): mechanical mirror of the native
 * paint-receipt contract for the kind-3 terminal on map108. One actual
 * successful current canvas presentation receipt matching the live terminal
 * identity observed on the same poll. Wrong/empty pending, negative
 * revision, foreign generation/sessionToken/request/occurrence, missing
 * paintedAt, zero/failed paint, stale serials, wrong-kind, and map/wait
 * mismatches all fail; a missing receipt fails.
 */
export function isEnding5ReceiptCurrent(receipt, live) {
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
 * Pure ending5 terminal readiness (testable): mechanical mirror of the
 * native-canvas contract fixed to M108 / kind 3. Requires an ACTUALLY
 * VISIBLE `#game` canvas, the hidden obsolete generic panel with ZERO
 * manual buttons, map 108 / wait gameover, the exact pending
 * `{type:gameover,id:3}` request, and one actual successful current paint
 * receipt validated against the same-observation identity (kind 3, map 108,
 * wait gameover). Old-host shapes (visible panel / heading / offer button),
 * missing or stale receipts all fail; no heading/offer is ever required.
 */
export function isEnding5TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.canvasVisible !== true) return false;
  if (ui.panelVisible !== false) return false;
  if (Array.isArray(ui.buttons) && ui.buttons.length !== 0) return false;
  if (ui.mapId !== 108) return false;
  if (ui.wait !== 'gameover') return false;
  if (!ui.pending || typeof ui.pending !== 'object') return false;
  if (!(ui.pending.type === 'gameover' && ui.pending.id === 3)) return false;
  if (!ui.identity || typeof ui.identity !== 'object') return false;
  return isEnding5ReceiptCurrent(ui.receipt, ui.identity)
    && ui.identity.kind === 3 && ui.identity.mapId === 108 && ui.identity.wait === 'gameover';
}

/**
 * Native ending-5 bank transition over 3-byte LSB-first profile banks.
 * Pure (testable): `beforeBytes` is the observed `[b0,b1,b2]` start bank,
 * `afterBytes` the observed end bank. Accepts ONLY bit 5 newly set with
 * every other bit preserved (byte0 `2 -> 34`); rejects unchanged banks,
 * pre-seeded bit 5, and any unexpected bit appearance. Returns
 * `{ ok:true }` or `{ ok:false, reason }`.
 */
export function isEnding5ProfileTransition(beforeBytes, afterBytes) {
  const valid = (bank) => (
    Array.isArray(bank) && bank.length === 3
    && bank.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
  );
  if (!valid(afterBytes)) return { ok: false, reason: 'end bank is not 3 u8 bytes' };
  if (!valid(beforeBytes)) return { ok: false, reason: 'start bank is malformed/unverifiable' };
  if ((beforeBytes[0] & 32) !== 0) return { ok: false, reason: 'ending5 bit already set at start (preloaded unlock)' };
  if ((afterBytes[0] & 32) !== 32) return { ok: false, reason: 'ending5 bit not set at end' };
  if ((afterBytes[0] & ~32) !== (beforeBytes[0] & ~32)) {
    return { ok: false, reason: `unexpected bits in byte0 (before ${beforeBytes[0]}, after ${afterBytes[0]})` };
  }
  if (afterBytes[1] !== beforeBytes[1] || afterBytes[2] !== beforeBytes[2]) {
    return {
      ok: false,
      reason: `unexpected bits outside byte0 (before [${beforeBytes}], after [${afterBytes}])`,
    };
  }
  return { ok: true };
}

/**
 * Native MAIN title rows mounted by the five-row main MenuFrame
 * (`src/packs/rop1/presentation/ui/native-title-menu.js` MAIN_ROW_SEQS: main-0..main-4). The splash
 * view mounts only `title-any`; requiring all five rows proves the MAIN
 * destination rather than the splash, a pending terminal, or a missing menu.
 */
export const ENDING5_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);

/**
 * Automatic GO3→title resolution bound: same automatic-transition class as
 * the ending-3 route (60000ms). The typed GO completion drain runs on the
 * frame loop after the paint boundary releases, then
 * `backToTitle({ mainMenu: true })` mounts the MAIN rows.
 */
export const ENDING5_TITLE_TIMEOUT_MS = 60_000;

/** Stable re-observation dwell after the first title sighting. */
export const ENDING5_TITLE_STABLE_MS = 1_000;

/**
 * Stored profile envelope contract (`src/storage/profile.js` +
 * `src/platform/classic/profile.js`): `{ format: 'roomofprey-profile-v1', version: 1,
 * options: int[5], endings: u8[3] }`. Read-only shape checks only; the
 * route never migrates, writes, or supports legacy opaque tails.
 */
export const ENDING5_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING5_PROFILE_VERSION = 1;
export const ENDING5_PROFILE_OPTIONS = 5;
export const ENDING5_PROFILE_ENDINGS = 3;

/**
 * Pure MAIN-title destination check (testable): the actual five MAIN
 * rows are mounted (the #status line carries no title sentence). Splash-only,
 * pending-terminal, wrong-destination, and missing-menu states are false,
 * never a pass.
 */
export function isEnding5TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING5_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

/**
 * Pure stored-profile envelope check (testable): exact current format and
 * version, five integer options, three u8 ending bytes. Missing/truncated
 * options, unknown fields shapes, and legacy unenveloped tails are false.
 */
export function isEnding5ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING5_PROFILE_FORMAT) return false;
  if (value.version !== ENDING5_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING5_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING5_PROFILE_ENDINGS) return false;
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
export function isEnding5OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING5_PROFILE_OPTIONS || afterOptions.length !== ENDING5_PROFILE_OPTIONS) return false;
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
export async function readEnding5CompletionSeam(page) {
  return page.evaluate(() => {
    const status = document.getElementById('status')?.textContent ?? null;
    const title = document.title ?? null;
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
    return { status, title, controls, inspectorFull, receipts, identity, identityPresent };
  });
}

/**
 * Last painted native phase for kind-3 GO completion. Kinds 0/3 run
 * 0→1→7→8→9→completion (`src/packs/rop1/presentation/ui/native-game-over.js` setNextState); kinds
 * 1/2 use different chains and never pass this kind-3-only consumer.
 */
export const ENDING5_FINAL_NATIVE_STATE = 9;

/**
 * Pure completion-retention check (testable): the MAIN title destination is
 * observed, the read-only seam exposes an actual latest completion receipt
 * from the SAME immutable owner as the early anchor (family gameover, kind
 * 3, map 108, wait gameover, exact pending gameover3, identical
 * sessionToken/request/occurrence), and no terminal identity owns the
 * canvas anymore. Rolling-history semantics (the host keeps 20 receipts and
 * exposes 10 while the GO3 controller paints many draws): the early anchor
 * may legitimately drop out of the final exposed window, so per-frame
 * revision/generation/paintSerial painted time are NEVER compared for
 * equality with the anchor. The latest receipt must instead be structurally
 * valid, carry the last native phase 9, hold positive finite counters
 * monotonic relative to the anchor (equality allowed only when the anchor
 * already was the last frame). An old matching receipt is refused when the
 * latest actual receipt belongs to a newer/foreign terminal owner;
 * missing/malformed/regressed finals and a lingering owner are false, never
 * a pass.
 */
export function isEnding5CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding5TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== 108) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING5_FINAL_NATIVE_STATE) return false;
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
export function latestEnding5CompletionReceipt(seam) {
  if (!seam || typeof seam !== 'object') return null;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return null;
  const latest = seam.receipts[seam.receipts.length - 1];
  return latest && typeof latest === 'object' ? latest : null;
}

/**
 * Derive the verbatim CURRENT final readback from the title-destination
 * seam: the retained GO3 site text spanning the `"mapId": 108` and
 * `"kind": 3` markers in the currently observed inspector text (the exact
 * text the unchanged runner re-reads at cleanup). This is a non-announced
 * hook: it never comes from the #status sentence (the pack-1 title return
 * writes none) nor from the early `"wait": "gameover"` paint readback,
 * which is preserved separately and never reused here. Throws unless the
 * destination is the native MAIN title and the retained receipt site is
 * present.
 */
export function ending5DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending5: completion seam required for the final readback');
  assert.ok(isEnding5TitleDestination(seam), 'ending5: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 108'),
    'ending5: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending5: final readback needs the retained GO3 kind in the current inspector text',
  );
  // S06-V02: the readback is the retained GO3 site span from the
  // inspector text (non-announced hook), never the #status sentence.
  const siteMarker = `"mapId": 108`;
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
export async function awaitEnding5TitleDestination(ctx, label, {
  timeoutMs = ENDING5_TITLE_TIMEOUT_MS,
  stableMs = ENDING5_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding5CompletionSeam(page);
    if (isEnding5TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding5CompletionSeam(page);
  assert.ok(
    isEnding5TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
}

/**
 * Build the runner-validatable ending-5 evidence entry from already-observed
 * live values (pure except assert throws, testable). Every rule of the
 * runner's ending-evidence contract is enforced here before the entry is
 * returned: descriptive newgame action, an ordered non-decreasing trace of
 * >= 2 verbatim-recorded steps, the retained GO3 site readback appearing
 * verbatim in the runner-captured terminal text, a named terminal boundary,
 * and the
 * native packed-bank bit transition (byte0 `2 -> 34`, i.e. bit 5 newly set
 * with every other bit preserved). A wrong bit or a readback absent from
 * the captured terminal text throws instead of producing a claim.
 */
export function buildEnding5Evidence({
  action, trace, readback, terminalText, boundary, beforeBank, afterBank, extra = {},
} = {}) {
  assert.ok(typeof action === 'string' && action.length >= 4, 'ending5: descriptive newgame action required');
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending5: ordered start-newgame trace of >= 2 steps required');
  let lastT = -Infinity;
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending5: every trace step names a recorded event');
    assert.ok(Number.isFinite(entry.t), 'ending5: every trace step carries a finite host time');
    assert.ok(entry.t >= lastT, 'ending5: trace host times are non-decreasing');
    lastT = entry.t;
  }
  assert.ok(typeof readback === 'string' && readback.includes('"mapId": 108') && readback.includes('"kind": 3'), 'ending5: readback must be the retained GO3 site text');
  assert.ok(
    typeof terminalText === 'string' && terminalText.includes(readback),
    'ending5: terminal readback must appear verbatim in the captured terminal text',
  );
  assert.ok(typeof boundary === 'string' && boundary.length >= 3, 'ending5: terminal boundary name required');
  const transition = isEnding5ProfileTransition(beforeBank, afterBank);
  assert.equal(transition.ok, true, `ending5: native bank transition (${transition.reason ?? 'ok'})`);
  // NOTE: no declared `before`/`after` bytes: the runner snapshots storage
  // at case start, when this chained case still holds a fresh context with
  // NO profile key yet (the intermediate [2,0,0] only persists mid-run
  // after the earned ending-1 prefix), so any declared start byte would
  // mismatch the runner-observed absent baseline. The runner's own
  // absent-start bit check plus the end byte carry the gate; the exact
  // [2,0,0] -> [34,0,0] transition stays asserted live in the route above.
  return {
    ending: 5,
    newgame: { action, trace: trace.map((entry) => ({ step: entry.step, t: entry.t })) },
    terminal: { readback, boundary, ...extra },
    store: {
      key: 'roomofprey.profile',
      path: 'endings.0',
      encoding: 'native-ending-bank',
      bitMask: 32,
    },
  };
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

/** Assert full native event + keyword + quest banks equal the model-observed maps. */
function assertBanks(snap, expEvents, expKeywords, expQuest, label) {
  for (const [id, want] of Object.entries(expEvents ?? {})) {
    assert.equal(eventBit(snap, Number(id)), want, `${label}: event ${id}`);
  }
  for (const [id, want] of Object.entries(expKeywords ?? {})) {
    assert.equal(switch2bit(snap, 'keywords', Number(id)), want, `${label}: keyword ${id}`);
  }
  for (const [id, want] of Object.entries(expQuest ?? {})) {
    assert.equal(switch2bit(snap, 'quest', Number(id)), want, `${label}: quest ${id}`);
  }
}

/** Assert panel names match expected types in order (real UI proof).
 * The evidence panel is remounted from the host's last painted snapshot, so
 * a just-consumed item can still be visible for one frame after the VM
 * snapshot already shows it gone (attempt-01 fe5-162). Bounded-wait for the
 * rendered mirror instead of reading it once; this observes the same real
 * DOM, only after its next paint, and never writes state. */
async function assertInventoryNames(page, expectedTypes, label) {
  await waitForInventoryNames(page, expectedTypes.map((t) => ITEM_NAMES[t]), `${label}: panel names`);
}

/** Observed inventory slot of an item type (fresh after compaction). */
function slotOf(snap, type, label) {
  const slot = (snap?.inventory ?? []).indexOf(type);
  assert.ok(slot >= 0, `${label}: item type ${type} present in inventory [${inventoryTypes(snap)}]`);
  return slot;
}

function tupleOf(snap) {
  return [...(snap.useData ?? [])];
}

/**
 * Non-interactive presentation waits the chained drain observes passively
 * (subset of the product's own event waits in `src/packs/rop1/application/vm.js`:
 * tick/clock-driven `delay`, `animation`, `image`, `yield`, `yieldTo`,
 * `camera`, `cursor`, `effect`, `fade`, `fade44`, `shake`). No input can
 * advance them and none is sent; the bounded drain simply re-observes until
 * they resolve. `title`, `idle`, `minigame`, `gameover`, `credits` and halts
 * are never transient here and still throw loudly below.
 */
export const CHAINED_TRANSIENT_WAITS = Object.freeze([
  'delay', 'animation', 'image', 'yield', 'yieldTo', 'camera', 'cursor',
  'effect', 'fade', 'fade44', 'shake',
  // `mapEffect` was missing, and the first real run of this helper found it:
  // after the step-240 corridor pick on map 102 the game sits in a genuine
  // mapEffect wait (src/game/vm.js:490, 976, 1537-1538, 2921) and the drain
  // threw `chained landing left dialogue/popup/transient/select`. It is a
  // host-frame-loop wait exactly like the others here — the SHARED helper
  // (routes.mjs driveEdgeToMap) has always drained it passively, and only
  // this ending-5-local copy omitted it. No game-state oracle failed.
  'mapEffect',
]);

/**
 * Chained consecutive-choice pick for steps 240->241 (live inputs): the
 * first answer lands in intermediate dialogue/presentation waits before the
 * that drain), so the shared `chooseExactOption` answered-barrier (`wait
 * leaves select`) cannot observe the boundary. This performs the same
 * genuine native select+confirm taps as the shared helper for the first
 * pick, then drains real dialogue/popup waits with real inputs until the
 * exact second select identity (body 98 on map102) is observed, and answers
 * it through the shared helper. Any other landing (idle, wrong select,
 * gameover, minigame) throws loudly instead of passing.
 */
export async function chooseChainedPair(ctx, label, first, second) {
  const { page } = ctx;
  assert.ok(first && Array.isArray(first.expectLabels) && typeof first.pickText === 'string', `${label}: first choice required`);
  assert.ok(second && Array.isArray(second.expectLabels) && typeof second.pickText === 'string', `${label}: second choice required`);
  assert.ok(Number.isInteger(second.body), `${label}: second select body required`);
  const snap = await needSnapshot(page, `${label}:before-first`);
  assert.equal(snap.wait, 'select', `${label}: room must wait on the first choice (wait=${snap.wait})`);
  // Declared approved label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS
  // in src/game/vm.js): the shipped expectLabels map to their declared
  // served strings; every other label must match verbatim.
  const servedFirst = servedChoiceLabels(snap.mapId, [...first.expectLabels]);
  const servedFirstPick = servedChoiceLabel(snap.mapId, first.pickText);
  assert.deepEqual(
    (snap.select?.options ?? []).map((o) => o.labelText),
    servedFirst,
    `${label}: snapshot first-choice labels`,
  );
  const firstId = snap.select?.id;
  assert.ok(typeof firstId === 'string' && firstId.length > 0, `${label}: pending first select id`);
  const readNativeChoice = () => page.evaluate(() => {
    const layer = document.getElementById('native-choice-layer');
    if (!layer || layer.hidden) return null;
    return {
      choiceId: layer.getAttribute('data-choice-id') ?? null,
      rows: [...layer.querySelectorAll('button[data-choice-action="row"]')].map((b) => ({
        index: b.getAttribute('data-index'),
        pressed: b.getAttribute('aria-pressed'),
        aria: b.getAttribute('aria-label') ?? '',
        disabled: !!b.disabled,
      })),
    };
  });
  const state = await poll(page, async () => {
    const live = await readNativeChoice();
    if (!live) return { ok: false, detail: 'native choice layer not visible' };
    return { ok: true, value: live };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} native choice visible` });
  assert.equal(state.choiceId, firstId, `${label}: native layer owns the pending first select id`);
  assert.equal(state.rows.length, servedFirst.length, `${label}: native row count matches first options`);
  state.rows.forEach((row, i) => {
    assert.equal(row.index, String(i), `${label}: native row order ${i}`);
    assert.ok(row.aria.includes(servedFirst[i]), `${label}: native row ${i} aria names the exact label`);
    assert.equal(row.disabled, false, `${label}: native row ${i} enabled in phase 9`);
  });
  const pickIndex = servedFirst.indexOf(servedFirstPick);
  const selectedIndex = async () => {
    const live = await readNativeChoice();
    if (!live) return null;
    const hit = live.rows.find((r) => r.pressed === 'true');
    return hit ? Number(hit.index) : null;
  };
  if ((await selectedIndex()) !== pickIndex) {
    await page.click(`#native-choice-layer >> button[data-choice-action="row"][data-index="${pickIndex}"]`);
    await poll(page, async () => {
      if ((await selectedIndex()) === pickIndex) return { ok: true, value: true };
      return { ok: false, detail: 'selection did not move to the picked row' };
    }, { timeoutMs: 10000, intervalMs: 50, describe: `${label} native row selected` });
    const selectedOnly = await needSnapshot(page, `${label}:selected-not-confirmed`);
    assert.equal(selectedOnly.wait, 'select', `${label}: select-only tap keeps the wait`);
    assert.equal(selectedOnly.select?.id, firstId, `${label}: same pending id after select`);
  }
  const tFirst = Date.now();
  await page.click(`#native-choice-layer >> button[data-choice-action="row"][data-index="${pickIndex}"]`);
  ctx.record({ choiceClick: label, picked: servedFirstPick, t: tFirst, options: [...servedFirst], via: 'native-choice-layer-chained' });
  // Drain the intermediate dialogue/popup run to the exact second select
  // with real inputs (native Enter for dialogue, the genuine popup control
  // otherwise). Anything outside dialogue/popup/select — idle, minigame,
  // gameover, credits, a halt — throws loudly instead of being
  // auto-answered or faked.
  const drainStart = Date.now();
  let secondSnap = null;
  for (;;) {
    if (Date.now() - drainStart > 120000) {
      throw new Error(`${label}: chained second select (body ${second.body}) not reached within 120000ms`);
    }
    const live = await needSnapshot(page, `${label}:chained-drain`);
    if (live.wait === 'select') {
      // Stale first select (confirm still settling) is only observed;
      // any other select must be the exact unconfirmed second select.
      if (live.select?.id === firstId) {
        await page.waitForTimeout(100);
        continue;
      }
      assert.equal(
        live.select?.bodyTextId, second.body,
        `${label}: chained select body ${second.body} (got ${live.select?.bodyTextId ?? 'missing'})`,
      );
      assert.notEqual(live.select?.confirmed, true, `${label}: chained second select prematurely confirmed`);
      assert.equal(live.select?.confirmedIndex ?? null, null, `${label}: chained second select prematurely confirmed (index ${live.select?.confirmedIndex})`);
      secondSnap = live;
      break;
    }
    if (live.wait === 'dialogue') {
      // One released Enter synchronized on its published reveal/advance
      // effect: never queue a repeat from a stale dialogue read, which
      // would cross (confirm) the second select before it is answered.
      const identity = dialogueIdentityOf(live);
      assert.ok(identity, `${label}: chained dialogue identity required`);
      const fresh = await needSnapshot(page, `${label}:chained-drain-commit`);
      if (dialogueIdentityOf(fresh) !== identity) continue;
      const settledSnap = await advanceDialogueEnterOnce(page, label, identity);
      if (settledSnap.wait === 'select' && settledSnap.select?.confirmed === true) {
        throw new Error(`${label}: chained second select prematurely confirmed during dialogue advance`);
      }
      continue;
    }
    if (live.wait === 'popup') {
      const controls = await popupControls(page);
      const via = await clickPopupControl(page, controls);
      ctx.record({ popupAck: `${label}:chained-drain`, via, popup: live.popup ? `${live.popup.type}:${live.popup.keywordId ?? live.popup.itemId ?? live.popup.characterRow ?? ''}` : 'unknown' });
      await page.waitForTimeout(80);
      continue;
    }
    if (CHAINED_TRANSIENT_WAITS.includes(live.wait)) {
      // Genuine tick-based native presentation waits on the real rAF clock
      // (never injected, never skipped): observe them passively until they
      // resolve. No input is sent; the drain bound above still applies.
      await page.waitForTimeout(150);
      continue;
    }
    throw new Error(
      `${label}: chained landing left dialogue/popup/transient/select (wait=${live.wait} map=${live.mapId} pending=${JSON.stringify(live.pendingRequest ?? null)})`,
    );
  }
  assert.deepEqual(
    (secondSnap.select?.options ?? []).map((o) => o.labelText),
    servedChoiceLabels(secondSnap.mapId, [...second.expectLabels]),
    `${label}: snapshot second-choice labels`,
  );
  if (Number.isInteger(second.mapId)) assert.equal(secondSnap.mapId, second.mapId, `${label}: second choice on map ${second.mapId}`);
  if (Number.isInteger(second.funcId)) assert.equal(secondSnap.funcId, second.funcId, `${label}: second choice func ${second.funcId}`);
  if (Number.isInteger(second.pc)) assert.equal(secondSnap.pc, second.pc, `${label}: second choice pc ${second.pc}`);
  const { tChoice: tSecond } = await chooseExactOption(ctx, `${label}:second`, {
    expectLabels: [...second.expectLabels],
    pickText: second.pickText,
  });
  return { tFirst, tSecond };
}

/**
 * Run the fresh ending5 continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Continuation diagnostics + strict ending-5 evidence metadata for
 *   the cases.mjs wrapper to register (no registration here).
 */
export async function runFreshEnding5(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding5: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding5: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;

  // Prefix: the caller's existing, unchanged, strict fresh-ending1 run, once,
  // in this SAME page/context. Its intermediate artifacts stay recorded; only
  // ending 5 is claimed below (the caller's own case proves ending 1).
  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding5: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  // Intermediate gate: the real ending1 terminal must have persisted the
  // full profile envelope before the next cycle is observed (read-only
  // observation): exact v1 format/version, actual observed options[5]
  // recorded for later preservation comparison, endings exactly [2,0,0].
  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending5: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending5: intermediate profile parses');
  assert.equal(isEnding5ProfileEnvelope(storeMid.value), true, 'ending5: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [2, 0, 0], 'ending5: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending5-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  // Native automatic next-cycle entry: the successful GO1 paint transitions
  // to M105 by itself. No manual `새로운 시작 (2주차)` button exists on this
  // path and none is clicked here.
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending5:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending5: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending5: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending5: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding5ProfileEnvelope(storeCycle.value), true, 'ending5: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [2, 0, 0], 'ending5: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding5OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending5: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending5-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending5-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  // Normal next-cycle opening drain: 105->106->0 to room idle. Ordinary
  // driveToIdle still rejects unexpected gameovers/selects/minigames.
  const opening = await driveToIdle(ctx, { label: 'ending5-opening-settle' });
  for (const m of opening.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(opening.mapsSeen.includes(105), `ending5: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending5: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending5: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending5: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending5-map0-idle');
  ctx.record({ caseStep: 'ending5-opening-map0-idle', mapsSeen: [...mapsSeen] });

  let tChoiceDream = null;
  let tChoiceMethod = null;
  let tChoiceWait = null;
  let tChoiceSunho = null;
  let tChoiceCulprit = null;
  let tChoiceCorridor = null;
  let tChoiceWatch = null;
  let tChoiceBind = null;
  let consumed241 = false;

  for (const step of ENDING5_STEPS) {
    const label = `fe5-${step.n}`;
    if (consumed241 && step.n === 241) continue;
    if (step.transfer && (step.world === undefined || step.world === null) && step.action.combine === undefined && step.action.disassemble === undefined) {
      // Standalone explicit transfer via the real 전달 chooser. Slot is
      // freshly resolved after compaction; profile comes from the known
      // character catalog (row 0 -> profile 1, row 2 -> profile 2,
      // row 20 -> profile 7).
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before transfer`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before transfer`);
      const entry = CHARACTERS[step.transfer.row];
      assert.ok(entry, `${label}: known character row ${step.transfer.row}`);
      const slot = slotOf(before, step.transfer.item, `${label}:transfer`);
      await openTransfer(ctx, ITEM_NAMES[step.transfer.item], `${label}:open`);
      const done = await confirmTransferByRow(ctx, step.transfer.row, `${label}:confirm`, [step.transfer.item, slot, entry.profile]);
      assert.deepEqual(tupleOf(done.snap), [step.transfer.item, slot, entry.profile], `${label}: transfer tuple`);
      assert.deepEqual(tupleOf(done.snap), [...step.expUse], `${label}: transfer useData oracle`);
      assert.deepEqual(inventoryTypes(done.snap), [...step.expInv], `${label}: inventory after transfer`);
      assert.equal(done.snap.mapId, step.after, `${label}: after map ${step.after}`);
      ctx.record({ transferStep: label, row: step.transfer.row, name: entry.name, tuple: tupleOf(done.snap) });
      continue;
    }
    if (step.action.combine) {
      const [a, b] = step.action.combine;
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before combine`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before combine`);
      const snap = await combinePair(ctx, ITEM_NAMES[a], ITEM_NAMES[b], label, [...step.expInv]);
      assert.deepEqual(tupleOf(snap), [...step.expUse], `${label}: useData after combine`);
      assert.equal(snap.mapId, step.after, `${label}: after map ${step.after}`);
      await assertInventoryNames(page, step.expInv, label);
      ctx.record({ combineStep: label, pair: [a, b], inventory: inventoryTypes(snap) });
      continue;
    }
    if (step.action.disassemble !== undefined) {
      const type = step.action.disassemble;
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before disassemble`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before disassemble`);
      const snap = await disassembleByName(ctx, ITEM_NAMES[type], label, [...step.expInv]);
      assert.deepEqual(tupleOf(snap), [...step.expUse], `${label}: useData after disassemble`);
      await assertInventoryNames(page, step.expInv, label);
      assert.equal(snap.mapId, step.after, `${label}: after map ${step.after}`);
      ctx.record({ disassembleStep: label, item: type, inventory: inventoryTypes(snap) });
      continue;
    }
    if (step.action.edge !== undefined) {
      assert.equal(step.action.edge, 2, `${label}: route edge is native DOWN edge 2`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before edge`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before edge`);
      const settled = await driveEdgeToMap(ctx, step.after, label, step.mapId);
      assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after edge`);
      assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after edge`);
      await assertInventoryNames(page, step.expInv, label);
      await checkpointShot(ctx, `fe5-map${settled.snap.mapId}-step${step.n}`);
      if (!mapsSeen.includes(settled.snap.mapId)) mapsSeen.push(settled.snap.mapId);
      for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      ctx.record({ edgeStep: label, from: step.mapId, to: settled.snap.mapId });
      continue;
    }
    if (step.action.choice !== undefined) {
      // Blocking choice answer. Step 240 is chained: its answer lands
      // directly in the step-241 select, handled together here; the loop
      // skips 241 when it arrives.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before choice`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before choice`);
      assert.ok(step.select, `${label}: choice identity required`);
      const picked = step.select.labels[step.select.pick];
      assert.ok(typeof picked === 'string' && picked.length > 0, `${label}: planned pick is a real label`);
      if (step.n === 240) {
        const next = ENDING5_STEPS.find((s) => s.n === 241);
        assert.ok(next && next.select, `${label}: chained second select required`);
        const { tFirst, tSecond } = await chooseChainedPair(ctx, `${label}:chained`, {
          expectLabels: [...step.select.labels],
          pickText: picked,
        }, {
          expectLabels: [...next.select.labels],
          pickText: next.select.labels[next.select.pick],
          body: next.select.body,
          mapId: next.select.mapId,
          funcId: next.select.funcId,
          pc: next.select.pc,
        });
        tChoiceCorridor = tFirst;
        tChoiceWatch = tSecond;
        ctx.record({ traceStep: 'fresh-ending5-choice-corridor', t: tChoiceCorridor });
        ctx.record({ traceStep: 'fresh-ending5-choice-watch', t: tChoiceWatch });
        consumed241 = true;
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.equal(settled.snap.mapId, next.after, `${label}: after map ${next.after}`);
        assert.deepEqual(inventoryTypes(settled.snap), [...next.expInv], `${label}: strict inventory after chained choice`);
        assert.deepEqual(tupleOf(settled.snap), [...next.expUse], `${label}: useData after chained choice`);
        assertBanks(settled.snap, next.obsEvents, next.obsKeywords, null, `${label}: banks`);
        await assertInventoryNames(page, next.expInv, label);
        ctx.record({ choiceStep: label, picked: [picked, next.select.labels[next.select.pick]], afterMap: settled.snap.mapId });
        continue;
      }
      const { tChoice } = await chooseExactOption(ctx, `${label}:choice`, {
        expectLabels: [...step.select.labels],
        pickText: picked,
      });
      const traceName = {
        159: 'fresh-ending5-choice-dream-reality',
        185: 'fresh-ending5-choice-method',
        193: 'fresh-ending5-choice-wait',
        209: 'fresh-ending5-choice-sunho',
        236: 'fresh-ending5-choice-culprit',
        254: 'fresh-ending5-choice-bind',
      }[step.n];
      assert.ok(traceName, `${label}: unexpected choice step ${step.n}`);
      if (step.n === 159) tChoiceDream = tChoice;
      else if (step.n === 185) tChoiceMethod = tChoice;
      else if (step.n === 193) tChoiceWait = tChoice;
      else if (step.n === 209) tChoiceSunho = tChoice;
      else if (step.n === 236) tChoiceCulprit = tChoice;
      else if (step.n === 254) tChoiceBind = tChoice;
      ctx.record({ traceStep: traceName, t: tChoice });
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: strict inventory after choice`);
      assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after choice`);
      assertBanks(settled.snap, step.obsEvents, step.obsKeywords, null, `${label}: banks`);
      await assertInventoryNames(page, step.expInv, label);
      ctx.record({ choiceStep: label, picked, afterMap: settled.snap.mapId });
      continue;
    }
    if (step.wait === 'select') {
      // To-select precursor: the real world input stops at the blocking
      // choice. Step 192 carries the inline item-16 transfer first; other
      // use legs arm protagonist actor 0 first; transferred legs never
      // re-arm afterwards.
      assert.ok(step.select, `${label}: select identity required`);
      if (step.action.transferRow !== undefined) {
        assert.equal(step.n, 192, `${label}: inline transferRow only planned for step 192`);
        const before = await needSnapshot(page, `${label}:before`);
        assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
        assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before transfer`);
        assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before transfer`);
        const entry = CHARACTERS[step.action.transferRow];
        assert.ok(entry, `${label}: known transfer row ${step.action.transferRow}`);
        assert.equal(entry.profile, 7, `${label}: row 20 maps to profile 7`);
        const slot = slotOf(before, step.action.use, `${label}:transfer`);
        await openTransfer(ctx, ITEM_NAMES[step.action.use], `${label}:open`);
        const done = await confirmTransferByRow(ctx, step.action.transferRow, `${label}:confirm`, [step.action.use, slot, entry.profile]);
        assert.deepEqual(tupleOf(done.snap), [step.action.use, slot, entry.profile], `${label}: inline transfer tuple [16,slot,7]`);
        ctx.record({ transferStep: label, row: step.action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
      } else if (step.action.use !== undefined && step.action.transferred !== true) {
        const before = await needSnapshot(page, `${label}:before`);
        assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
        assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
        assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
        const slot = slotOf(before, step.action.use, `${label}:arm`);
        await armItemUse(ctx, ITEM_NAMES[step.action.use], `${label}:arm`, [step.action.use, slot, 0]);
      } else {
        const before = await needSnapshot(page, `${label}:before`);
        assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
        assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
        assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
        if (step.action.transferred === true) {
          assert.ok(step.action.use !== undefined, `${label}: transferred leg requires use`);
        }
      }
      const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId }, `${label}:to-select`);
      for (const m of choice.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
      assert.equal(choice.snap.mapId, step.select.mapId, `${label}: choice waits on map ${step.select.mapId}`);
      assert.equal(choice.snap.funcId, step.select.funcId, `${label}: choice func ${step.select.funcId}`);
      assert.equal(choice.snap.pc, step.select.pc, `${label}: choice pc ${step.select.pc}`);
      assert.ok(
        isEnding5ChoiceBody(choice.snap.select, step.select.body),
        `${label}: choice body ${step.select.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
      );
      assert.deepEqual(
        (choice.snap.select?.options ?? []).map((o) => o.labelText),
        servedChoiceLabels(choice.snap.mapId, [...step.select.labels]),
        `${label}: exact choice labels`,
      );
      assert.deepEqual(inventoryTypes(choice.snap), [...step.expInv], `${label}: choice inventory`);
      assert.deepEqual(tupleOf(choice.snap), [...step.expUse], `${label}: choice useData`);
      ctx.record({ toSelectStep: label, body: step.select.body, afterMap: choice.snap.mapId });
      continue;
    }
    if (step.n === 267) {
      // Terminal step: hand off to the terminal drain below (never the
      // ordinary inspect leg, which would drive through driveToIdle and
      // throw on the gameover wait). Step 267 is the last route entry.
      break;
    }
    // Ordinary inspect: transferred tuples investigate directly (never a
    // normal arm afterwards, which would reset actor 0); normal use arms
    // protagonist actor 0 first; plain inspects directly.
    {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
      if (step.action.transferred === true) {
        assert.ok(step.action.use !== undefined, `${label}: transferred leg requires use`);
      } else if (step.action.use !== undefined) {
        const slot = slotOf(before, step.action.use, `${label}:arm`);
        await armItemUse(ctx, ITEM_NAMES[step.action.use], `${label}:arm`, [step.action.use, slot, 0]);
      }
      const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId, allowMinigame: false }, label);
      for (const m of result.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(result.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData after`);
      assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: strict inventory after`);
      await assertInventoryNames(page, step.expInv, label);
      assertBanks(result.snap, step.obsEvents, step.obsKeywords, null, `${label}: banks`);
      if (result.snap.mapId !== step.mapId || result.via !== 'click') {
        await checkpointShot(ctx, `fe5-map${result.snap.mapId}-step${step.n}`);
      }
      if (!mapsSeen.includes(result.snap.mapId)) mapsSeen.push(result.snap.mapId);
      ctx.record({ inspectStep: label, via: result.via, afterMap: result.snap.mapId });
    }
  }

  assert.ok(tChoiceDream !== null, 'ending5: dream/reality choice must have been answered');
  assert.ok(tChoiceMethod !== null, 'ending5: method choice must have been answered');
  assert.ok(tChoiceWait !== null, 'ending5: wait/move choice must have been answered');
  assert.ok(tChoiceSunho !== null, 'ending5: sunho choice must have been answered');
  assert.ok(tChoiceCulprit !== null, 'ending5: culprit choice must have been answered');
  assert.ok(tChoiceCorridor !== null, 'ending5: corridor choice must have been answered');
  assert.ok(tChoiceWatch !== null, 'ending5: watch choice must have been answered');
  assert.ok(tChoiceBind !== null, 'ending5: bind choice must have been answered');
  assert.equal(consumed241, true, 'ending5: chained corridor/watch pair must have been consumed');

  // Terminal step 267: the final map17 inspection runs the M108 unlock +
  // gameover chain. The real final input drains DIRECTLY into the typed
  // gameover-3 boundary driver with the ending5-specific noter (never
  // through driveToIdle, which must keep throwing on gameover, and never
  // with the ending1 noter). No sightings are consumed beforehand.
  const termStep = ENDING5_STEPS.find((s) => s.n === 267);
  assert.ok(termStep, 'ending5: terminal step 267 present');
  {
    const label = 'fe5-267';
    const before = await needSnapshot(page, `${label}:before`);
    assert.equal(before.mapId, termStep.mapId, `${label}: on map ${termStep.mapId}`);
    assert.deepEqual(inventoryTypes(before), [...termStep.inv], `${label}: inventory before terminal inspect`);
    assert.deepEqual(tupleOf(before), [...termStep.useBefore], `${label}: useData before terminal inspect`);
    const clicked = await clickWorld(ctx, { ...termStep.world }, `${label}:final-input`);
    ctx.record({ terminalInput: label, via: 'click', world: { ...termStep.world }, camera: clicked.camera });
  }
  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'ending5-drain',
    expectId: 3,
    noteSighting: noteEnding5Sighting,
  });
  for (const m of terminal.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(terminal.endingSightings.length > 0, 'ending5: visible ending5 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING5_TEXT)),
    `ending5: exact ${ENDING5_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  assert.equal(terminal.snap.mapId, ENDING5_TERMINAL.mapId, 'ending5: terminal on map 108');
  assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending5: terminal pending gameover 3');
  assert.ok(
    isEnding5TerminalInventory(inventoryTypes(terminal.snap)),
    `ending5: terminal inventory exactly [29] (got [${inventoryTypes(terminal.snap)}])`,
  );
  assert.deepEqual(tupleOf(terminal.snap), [...termStep.expUse], 'ending5: terminal useData');
  for (const [id, want] of Object.entries(ENDING5_TERMINAL_EVENTS)) {
    assert.equal(eventBit(terminal.snap, Number(id)), want, `ending5: terminal event ${id}`);
  }
  for (const [id, want] of Object.entries(ENDING5_TERMINAL_QUEST)) {
    assert.equal(switch2bit(terminal.snap, 'quest', Number(id)), want, `ending5: terminal quest ${id}`);
  }
  assertBanks(terminal.snap, termStep.obsEvents, termStep.obsKeywords, null, 'ending5: terminal banks');

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, matching current
  // inspector, plus one actual successful current paint receipt bound to
  // the same-observation identity. The retired offer travels only as a
  // canary (it must stay invisible); no heading/offer is ever required.
  // Observed only — never clicked.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending5-terminal', {
    expectId: 3, mapId: 108, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending5: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending5: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending5: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending5: terminal pending request');
  assert.ok(
    isEnding5TerminalReady(terminalUi),
    `ending5: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending5-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending5-terminal-gameover3-ending5', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 108'), 'ending5: inspector shows map 108');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending5: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [34,0,0] (ending-5 mask 32 newly set, ending 1 retained;
  // any extra bit changes a byte value and fails the exact comparison).
  // The runner's own context.storageState remains authoritative for the
  // final evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending5: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending5: end profile parses');
  assert.equal(isEnding5ProfileEnvelope(storeAfter.value), true, 'ending5: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [34, 0, 0], `ending5: endings are [34,0,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.equal((storeAfter.value.endings[0] & 32), 32, 'ending5: ending-5 bit (mask 32) set');
  assert.equal((storeAfter.value.endings[0] & 2), 2, 'ending5: ending-1 bit (mask 2) retained');
  assert.ok(
    isEnding5OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending5: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending5-terminal-gameover3-ending5',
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
  const { stable: titleStable } = await awaitEnding5TitleDestination(ctx, 'ending5-title', {});
  // Completion evidence from the current read-only seam: the early proven
  // GO3 receipt stays as the anchor while the actual latest exposed receipt
  // must be the same owner's monotonic phase-9 completion (the rolling
  // window legitimately drops the early anchor). Missing/foreign/
  // regressed finals or a lingering owner fail.
  const seam = await readEnding5CompletionSeam(page);
  assert.ok(
    isEnding5CompletionRetained(seam, terminalUi.receipt),
    `ending5: monotonic phase-9 completion from the GO3 owner at the title destination (identityPresent=${seam.identityPresent} receipts=${Array.isArray(seam.receipts) ? seam.receipts.length : 'none'})`,
  );
  const latestReceipt = latestEnding5CompletionReceipt(seam);
  await checkpointShot(ctx, 'ending5-title-destination');
  const tDestination = Date.now();
  ctx.record({ traceStep: 'fresh-ending5-title-destination', t: tDestination });
  // Verbatim CURRENT final readback: the retained GO3 site text from the
  // currently observed inspector text (the exact text the unchanged runner
  // re-reads at cleanup; non-announced hook, never #status text). The early
  // `"wait": "gameover"` paint readback is preserved separately below and
  // never reused as the final readback.
  const readback = ending5DestinationReadback(seam);

  // Profile storage preserved THROUGH the automatic destination: exact v1
  // envelope, endings still exactly [34,0,0], options still the actually
  // observed intermediate five. Read-only; any reset/truncation fails.
  const storeFinal = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeFinal.present, true, 'ending5: profile persisted through the title destination');
  assert.equal(storeFinal.parseError ?? null, null, 'ending5: destination profile parses');
  assert.equal(isEnding5ProfileEnvelope(storeFinal.value), true, 'ending5: destination profile is the exact v1 envelope');
  assert.deepEqual(storeFinal.value?.endings, [34, 0, 0], `ending5: destination endings are [34,0,0] (got ${JSON.stringify(storeFinal.value?.endings)})`);
  assert.ok(
    isEnding5OptionsPreserved(storeMid.value?.options, storeFinal.value?.options),
    'ending5: five options preserved through the title destination (actual vs actual)',
  );
  ctx.record({
    caseStep: 'ending5-title-destination',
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

  const endingEvidence = [buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the real M112 bind choice to ending5 and the automatic GO3 return to the MAIN title',
    trace: [
      { step: 'fresh-ending5-auto-newcycle', t: tAutoNewcycle },
      { step: 'fresh-ending5-choice-dream-reality', t: tChoiceDream },
      { step: 'fresh-ending5-choice-method', t: tChoiceMethod },
      { step: 'fresh-ending5-choice-wait', t: tChoiceWait },
      { step: 'fresh-ending5-choice-sunho', t: tChoiceSunho },
      { step: 'fresh-ending5-choice-culprit', t: tChoiceCulprit },
      { step: 'fresh-ending5-choice-corridor', t: tChoiceCorridor },
      { step: 'fresh-ending5-choice-watch', t: tChoiceWatch },
      { step: 'fresh-ending5-choice-bind', t: tChoiceBind },
      { step: 'fresh-ending5-terminal-gameover3-ending5', t: tTerminal },
      { step: 'fresh-ending5-title-destination', t: tDestination },
    ],
    readback,
    terminalText: `${seam.inspectorFull ?? ''}\n${seam.status ?? ''}\n${seam.title ?? ''}`,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [...storeMid.value.endings],
    afterBank: [...storeFinal.value.endings],
    extra: {
      gameover: {
        mapId: 108,
        pending: { type: 'gameover', id: 3 },
        sighting: terminal.endingSightings.find((s) => s.includes(ENDING5_TEXT)) ?? null,
        receipt: terminalUi.receipt,
        identity: terminalUi.identity,
        anchor: terminalUi.receipt,
        latest: latestReceipt,
      },
      destination: { status: titleStable.status, controls: [...titleStable.controls] },
    },
  })];

  return {
    mapsSeen: [...new Set(mapsSeen)],
    tAutoNewcycle,
    tChoiceDream,
    tChoiceMethod,
    tChoiceWait,
    tChoiceSunho,
    tChoiceCulprit,
    tChoiceCorridor,
    tChoiceWatch,
    tChoiceBind,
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
    endingEvidence,
  };
}
