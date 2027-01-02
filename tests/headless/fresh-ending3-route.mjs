/** Detached fresh ending3 QA candidate (FUTURE integration only, tracked).
 *
 * Bounded detached module for the final native host. Syntax / interface /
 * source review ONLY until the final-host actual campaign. No browser was
 * run for this candidate; no ending3 playthrough is claimed here.
 *
 * Source basis (read-only, never imported at runtime):
 * - `.analysis/opencode/ending3-candidate/model-handoff.json`: 35 coarse
 *   MODEL actions with exact input points / ordered inventories / useData /
 *   actual recipient profiles. Steps 1..35 as authored below are hand-copied
 *   constants (no runtime `.analysis` dependency). Step 35 stops before the
 *   desired choice; the recorded MODEL originally chose option 0
 *   (`다음방으로 이동`, Q5) and did NOT earn ending3. The option-1 / ending3
 *   tail (`확인까지 기다린다`, Q6 -> C18/F36/ref11 -> M107/C0/F0/ref0 ->
 *   op54[3] + GO kind 3) remains SOURCE-only until browser validation.
 * - Frozen current native helper contracts in
 *   `.analysis/opencode/ending3-candidate/source11/tests/headless/` and the
 *   local `tests/headless/{helpers,routes,routes-data}.mjs` stable exported
 *   signatures (final integration resolves these imports to accepted native
 *   helpers). This module calls those helpers only; it never touches retired
 *   panel selectors itself and provides no compatibility fallback.
 * - `.analysis/opencode/ending3-candidate/historical-ending-source-review.md`:
 *   source-only branch evidence. Its old C9 suggestion is STALE; the proven
 *   physical input is M4 event 16 at world (105, 143.5).
 * - Local extracted `public/assets/maps.json` + pure `src/platform/classic/script.js`
 *   decoders confirm the exact raw sites (observation-time source relation,
 *   never claimed as executed bytes): M0/F21@63 op51[64,65,66,1,2],
 *   M4/F23@85 op51[57,58,59,5,6] + @91 op20[18] (C18),
 *   M101/F0 body 22 options 23/24, M107/F0@140 op54[3] + @142 op38[23]
 *   (`}엔딩3 [남겨진 자]&`) + @144 op18[3] (GO kind 3, separate from unlock).
 * - Frozen source11 native terminal contract: the kind-3 terminal owns an
 *   actually visible `#game` canvas, a hidden obsolete generic panel with
 *   zero buttons, map 107 / wait gameover, exact pending
 *   `{type:gameover,id:3}`, and one actual successful current paint receipt
 *   bound to the same-observation identity. The retired offer text travels
 *   only as an invisibility canary; no heading/offer is ever required and
 *   no old-host fallback exists.
 *
 * Rules honored here: node assert + Playwright page API via existing helpers
 * only; every gameplay step is browser-live via real DOM/canvas input when a
 * future caller runs it; ?inspect=1 snapshots are observation only; no
 * seed / checkpoint / profile writes, no flag / map / inventory writes, no
 * VM / session API calls, no injected state, no fake timer / minigame
 * success, no direct game API / event dispatch, no hidden legacy controls.
 * The old WT prefix (visible generic GO panel / manual newcycle) is obsolete
 * and is never executed or repaired here; the final caller passes the current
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
  statusText,
  switch2bit,
} from './helpers.mjs';
import {
  armItemUse,
  awaitTerminalGameoverKindUi,
  chooseExactOption,
  combinePair,
  confirmTransferByRow,
  disassembleByName,
  driveToGameoverBoundary,
  driveToIdle,
  investigateWorldLegal,
  investigateWorldToSelect,
  noteTerminalSighting,
  openTransfer,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';

/** Exact ending3 fullscreen text (map107 text 23, source-only until proven). */
export const ENDING3_TEXT = '엔딩3 [남겨진 자]';

/** Step-3 actual M0/F21 choice (body 64); second pick -> Q2 (reality branch). */
export const DREAM_REALITY_LABELS = Object.freeze(['이건 꿈이다', '아니, 현실이다']);
export const DREAM_REALITY_PICK = '아니, 현실이다';

/** Step-28 actual M101/F0 choice (body 22); first pick -> Q3. */
export const METHOD_TRACE_LABELS = Object.freeze(['살해 방법', '범인의 종적']);
export const METHOD_TRACE_PICK = '살해 방법';

/** Step-35 actual M4/F23 choice (body 57); second pick -> Q6 (ending3 branch). */
export const WAIT_CHOICE_LABELS = Object.freeze(['다음방으로 이동', '확인까지 기다린다']);
export const WAIT_CHOICE_PICK = '확인까지 기다린다';

/** Retired manual offer text (source11 canary, never a requirement).
 *
 * The frozen native `awaitTerminalGameoverKindUi` treats a supplied
 * `offerButton` as a retired-control canary: while it stays visible the
 * observation keeps failing (`retired manual offer still visible`), so an
 * old-host paint can never resolve here. The native terminal itself owns
 * zero buttons; readiness is proven by canvas / identity / receipt below.
 */
export const RETIRED_OFFER_CANARY = '메뉴로';

/**
 * MODEL handoff identity (authored copy, no runtime `.analysis` read).
 * `inputSha256` is the handoff's recorded input hash; `sourceCommit` is its
 * model source commit. The candidate file hash itself is reported in the
 * sibling result.md, not invented here.
 */
export const ENDING3_HANDOFF_META = Object.freeze({
  inputSha256: '55894e6c23c4b576c8bf34b4f75697d611d58ead2aa241a5a2d317e9011ce08d',
  sourceCommit: 'b8bc18fd6e344268ac95bbe4a9917e1bb1077c26',
  steps: 35,
  plannedTerminal: Object.freeze({
    mapId: 107,
    funcId: 0,
    byteOffset: 140,
    opcode: 54,
    operands: Object.freeze([3]),
    gameoverKind: 3,
    endingId: 3,
    profileBefore: Object.freeze([2, 0, 0]),
    profileAfter: Object.freeze([10, 0, 0]),
    sourceChain: 'M4 physical C16 -> F23 select second Q6 -> C18 F36 ref11 -> M107 C0 F0 ref0',
  }),
});

/**
 * Authored 35-step MODEL route (hand-copied from the handoff; no runtime
 * `.analysis` dependency). `world`/`eventId` are the recorded legal hit
 * targets; `before`/`after` are the exact ordered inventory/use/map oracles.
 * `select` (steps 3/28/35) carries the source choice identity; `choice.pick`
 * is the PLANNED pick for the future run (step-3 second, step-28 first,
 * step-35 second). Steps 1..34 picks match the observed MODEL; step-35 pick 1
 * is the planned source ending3 alternate, NOT executed by that MODEL.
 */
export const ENDING3_STEPS = Object.freeze([
  Object.freeze({ n: 1, mapId: 0, world: Object.freeze({ x: 83.5, y: 108 }), eventId: 2, before: Object.freeze({ inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 0, inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 2, mapId: 0, world: Object.freeze({ x: 175, y: 146 }), eventId: 13, before: Object.freeze({ inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 0, inv: Object.freeze([13]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 3, mapId: 0, world: Object.freeze({ x: 175, y: 146 }), eventId: 13, use: 13, before: Object.freeze({ inv: Object.freeze([13]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 0, inv: Object.freeze([0]), use: Object.freeze([-1, -1, -1]) }), select: Object.freeze({ mapId: 0, funcId: 21, pc: 23, body: 64, labels: DREAM_REALITY_LABELS, pick: 1 }) }),
  Object.freeze({ n: 4, mapId: 0, world: Object.freeze({ x: 83.5, y: 108 }), eventId: 2, use: 0, before: Object.freeze({ inv: Object.freeze([0]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 0, inv: Object.freeze([0]), use: Object.freeze([0, 0, 0]) }) }),
  Object.freeze({ n: 5, mapId: 0, transfer: Object.freeze({ item: 0, row: 0, slot: 0, profile: 1 }), before: Object.freeze({ inv: Object.freeze([0]), use: Object.freeze([0, 0, 0]) }), after: Object.freeze({ mapId: 0, inv: Object.freeze([0]), use: Object.freeze([0, 0, 1]) }) }),
  Object.freeze({ n: 6, mapId: 0, world: Object.freeze({ x: 83.5, y: 108 }), eventId: 2, use: 0, transferred: true, before: Object.freeze({ inv: Object.freeze([0]), use: Object.freeze([0, 0, 1]) }), after: Object.freeze({ mapId: 0, inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 7, mapId: 0, world: Object.freeze({ x: 83.5, y: 108 }), eventId: 2, before: Object.freeze({ inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 1, inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 8, mapId: 1, world: Object.freeze({ x: 51, y: 170 }), eventId: 6, before: Object.freeze({ inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 1, inv: Object.freeze([1]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 9, mapId: 1, world: Object.freeze({ x: 178, y: 143 }), eventId: 17, before: Object.freeze({ inv: Object.freeze([1]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 1, inv: Object.freeze([1, 2]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 10, mapId: 1, world: Object.freeze({ x: 165, y: 85.5 }), eventId: 13, before: Object.freeze({ inv: Object.freeze([1, 2]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 1, inv: Object.freeze([1, 2, 5]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 11, mapId: 1, combine: Object.freeze([1, 2]), before: Object.freeze({ inv: Object.freeze([1, 2, 5]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 1, inv: Object.freeze([5, 3]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 12, mapId: 1, combine: Object.freeze([3, 5]), before: Object.freeze({ inv: Object.freeze([5, 3]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 1, inv: Object.freeze([6]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 13, mapId: 1, transfer: Object.freeze({ item: 6, row: 0, slot: 0, profile: 1 }), before: Object.freeze({ inv: Object.freeze([6]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 1, inv: Object.freeze([6]), use: Object.freeze([6, 0, 1]) }) }),
  Object.freeze({ n: 14, mapId: 1, world: Object.freeze({ x: 104.5, y: 85 }), eventId: 9, use: 6, transferred: true, before: Object.freeze({ inv: Object.freeze([6]), use: Object.freeze([6, 0, 1]) }), after: Object.freeze({ mapId: 1, inv: Object.freeze([7]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 15, mapId: 1, world: Object.freeze({ x: 66, y: 70 }), eventId: 3, use: 7, before: Object.freeze({ inv: Object.freeze([7]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 1, inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 16, mapId: 1, world: Object.freeze({ x: 66, y: 70 }), eventId: 3, before: Object.freeze({ inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 2, inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 17, mapId: 2, world: Object.freeze({ x: 166, y: 135 }), eventId: 4, before: Object.freeze({ inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 2, inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 18, mapId: 2, world: Object.freeze({ x: 104.5, y: 157.5 }), eventId: 7, before: Object.freeze({ inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 2, inv: Object.freeze([8]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 19, mapId: 2, world: Object.freeze({ x: 143, y: 126.5 }), eventId: 3, use: 8, before: Object.freeze({ inv: Object.freeze([8]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 2, inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 20, mapId: 2, world: Object.freeze({ x: 143, y: 126.5 }), eventId: 3, before: Object.freeze({ inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 3, inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 21, mapId: 3, world: Object.freeze({ x: 59.5, y: 61.5 }), eventId: 15, before: Object.freeze({ inv: Object.freeze([]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 3, inv: Object.freeze([9, 10]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 22, mapId: 3, world: Object.freeze({ x: 195.5, y: 156 }), eventId: 16, before: Object.freeze({ inv: Object.freeze([9, 10]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 3, inv: Object.freeze([9, 10, 12]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 23, mapId: 3, combine: Object.freeze([9, 10]), before: Object.freeze({ inv: Object.freeze([9, 10, 12]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 3, inv: Object.freeze([12, 11]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 24, mapId: 3, transfer: Object.freeze({ item: 11, row: 2, slot: 1, profile: 2 }), before: Object.freeze({ inv: Object.freeze([12, 11]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 3, inv: Object.freeze([12, 11]), use: Object.freeze([11, 1, 2]) }) }),
  Object.freeze({ n: 25, mapId: 3, world: Object.freeze({ x: 62.5, y: 27.5 }), eventId: 17, use: 11, transferred: true, before: Object.freeze({ inv: Object.freeze([12, 11]), use: Object.freeze([11, 1, 2]) }), after: Object.freeze({ mapId: 3, inv: Object.freeze([12]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 26, mapId: 3, world: Object.freeze({ x: 43, y: 118 }), eventId: 6, use: 12, before: Object.freeze({ inv: Object.freeze([12]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 3, inv: Object.freeze([12]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 27, mapId: 3, world: Object.freeze({ x: 139, y: 38.5 }), eventId: 18, before: Object.freeze({ inv: Object.freeze([12]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 3, inv: Object.freeze([12]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 28, mapId: 3, world: Object.freeze({ x: 182, y: 45.5 }), eventId: 3, before: Object.freeze({ inv: Object.freeze([12]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 4, inv: Object.freeze([12]), use: Object.freeze([-1, -1, -1]) }), select: Object.freeze({ mapId: 101, funcId: 0, pc: 55, body: 22, labels: METHOD_TRACE_LABELS, pick: 0 }) }),
  Object.freeze({ n: 29, mapId: 4, world: Object.freeze({ x: 99.5, y: 186.5 }), eventId: 7, before: Object.freeze({ inv: Object.freeze([12]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 4, inv: Object.freeze([12, 13]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 30, mapId: 4, world: Object.freeze({ x: 69, y: 139.5 }), eventId: 8, use: 13, before: Object.freeze({ inv: Object.freeze([12, 13]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 4, inv: Object.freeze([12, 14]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 31, mapId: 4, disassemble: 14, before: Object.freeze({ inv: Object.freeze([12, 14]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 4, inv: Object.freeze([12, 15, 16]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 32, mapId: 4, world: Object.freeze({ x: 105, y: 143.5 }), eventId: 16, before: Object.freeze({ inv: Object.freeze([12, 15, 16]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 4, inv: Object.freeze([12, 15, 16]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 33, mapId: 4, transfer: Object.freeze({ item: 15, row: 20, slot: 1, profile: 7 }), before: Object.freeze({ inv: Object.freeze([12, 15, 16]), use: Object.freeze([-1, -1, -1]) }), after: Object.freeze({ mapId: 4, inv: Object.freeze([12, 15, 16]), use: Object.freeze([15, 1, 7]) }) }),
  Object.freeze({ n: 34, mapId: 4, world: Object.freeze({ x: 105, y: 143.5 }), eventId: 16, use: 15, transferred: true, before: Object.freeze({ inv: Object.freeze([12, 15, 16]), use: Object.freeze([15, 1, 7]) }), after: Object.freeze({ mapId: 4, inv: Object.freeze([12, 16]), use: Object.freeze([-1, -1, -1]) }) }),
  Object.freeze({ n: 35, mapId: 4, world: Object.freeze({ x: 105, y: 143.5 }), eventId: 9, use: 16, transferRow: 20, before: Object.freeze({ inv: Object.freeze([12, 16]), use: Object.freeze([-1, -1, -1]) }), transfer: Object.freeze({ item: 16, row: 20, slot: 1, profile: 7 }), after: Object.freeze({ mapId: 4, funcId: 23, pc: 28, inv: Object.freeze([12]), use: Object.freeze([-1, -1, -1]) }), select: Object.freeze({ mapId: 4, funcId: 23, pc: 28, body: 57, labels: WAIT_CHOICE_LABELS, pick: 1 }) }),
]);

/**
 * Record one visible ending3-text sighting with duplicate suppression.
 * Pure (testable): same contract as the existing generic helper but keyed
 * on the EXACT source title `엔딩3 [남겨진 자]` (map107 text 23
 * `}엔딩3 [남겨진 자]&`). A bare `엔딩3` substring would also admit
 * wrong-title lines and `엔딩30`; the bracketed full title rejects both.
 * Slicing to the 120-char evidence key and dedup are preserved.
 */
export function noteEnding3Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩3 \[남겨진 자\]/);
}

/**
 * Source bank oracles (authored from the original branch semantics; asserted
 * live with the existing `eventBit` / `switch2bit` helpers, never injected).
 * Step 35 may only open F23 on the M4 cc>=1 / E25-set / E26-clear branch;
 * the Q6 tail sets E26; the three answered choices leave Q1=0/Q2=1 (reality),
 * Q3=1/Q4=0 (method), Q5=0/Q6=1 (wait).
 */
export const ENDING3_STEP35_PRE_EVENTS = Object.freeze({ 25: 1, 26: 0 });
export const ENDING3_TERMINAL_EVENTS = Object.freeze({ 26: 1 });
export const ENDING3_TERMINAL_QUEST = Object.freeze({ 1: 0, 2: 1, 3: 1, 4: 0, 5: 0, 6: 1 });

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * source body text id (64 / 22 / 57). A missing select or a wrong body is
 * false, never a pass.
 */
export function isEnding3ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the independently decoded
 * original tail performs no inventory write after the step-35 choice
 * (M4F36 is op55/op47/op25 transport-class ops; M107F0 has no inventory
 * op before op54[3]), so the choice inventory [12] must still read exactly
 * ordered [12] at the terminal. Extras, duplicates, or reorderings are
 * false, never a pass.
 */
export function isEnding3TerminalInventory(types) {
  return Array.isArray(types) && types.length === 1 && types[0] === 12;
}

/**
 * Pure receipt check (testable): mechanical mirror of the frozen source11
 * native paint-receipt contract. One actual successful current canvas
 * presentation receipt matching the live terminal identity observed on the
 * same poll. Wrong/empty pending, negative revision, foreign
 * generation/sessionToken/request/occurrence, missing paintedAt,
 * zero/failed paint, stale serials, wrong-kind, and map/wait mismatches all
 * fail; a missing receipt fails.
 */
export function isEnding3ReceiptCurrent(receipt, live) {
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
 * Pure ending3 terminal readiness (testable): mechanical mirror of the
 * frozen source11 native-canvas contract fixed to M107 / kind 3. Requires
 * an ACTUALLY VISIBLE `#game` canvas, the hidden obsolete generic panel
 * with ZERO manual buttons, map 107 / wait gameover, the exact pending
 * `{type:gameover,id:3}` request, and one actual successful current paint
 * receipt validated against the same-observation identity (kind 3, map 107,
 * wait gameover). Old-host shapes (visible panel / heading / offer button),
 * missing or stale receipts all fail; no heading/offer is ever required.
 */
export function isEnding3TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.canvasVisible !== true) return false;
  if (ui.panelVisible !== false) return false;
  if (Array.isArray(ui.buttons) && ui.buttons.length !== 0) return false;
  if (ui.mapId !== 107) return false;
  if (ui.wait !== 'gameover') return false;
  if (!ui.pending || typeof ui.pending !== 'object') return false;
  if (!(ui.pending.type === 'gameover' && ui.pending.id === 3)) return false;
  if (!ui.identity || typeof ui.identity !== 'object') return false;
  return isEnding3ReceiptCurrent(ui.receipt, ui.identity)
    && ui.identity.kind === 3 && ui.identity.mapId === 107 && ui.identity.wait === 'gameover';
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
export const ENDING3_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);

/**
 * Automatic GO3→title resolution bound: same automatic-transition class as
 * the existing auto-newcycle entry poll above (60000ms). The typed GO
 * completion drain runs on the frame loop after the paint boundary
 * releases, then `backToTitle({ mainMenu: true })` mounts the MAIN rows.
 */
export const ENDING3_TITLE_TIMEOUT_MS = 60_000;

/** Stable re-observation dwell after the first title sighting. */
export const ENDING3_TITLE_STABLE_MS = 1_000;

/**
 * Stored profile envelope contract (`src/storage/profile.js` +
 * `src/platform/classic/profile.js`): `{ format: 'roomofprey-profile-v1', version: 1,
 * options: int[5], endings: u8[3] }`. Read-only shape checks only; the
 * route never migrates, writes, or supports legacy opaque tails.
 */
export const ENDING3_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING3_PROFILE_VERSION = 1;
export const ENDING3_PROFILE_OPTIONS = 5;
export const ENDING3_PROFILE_ENDINGS = 3;

/**
 * Pure MAIN-title destination check (testable): the actual five MAIN
 * rows are mounted (the #status line carries no title sentence). Splash-only,
 * pending-terminal, wrong-destination, and missing-menu states are false,
 * never a pass.
 */
export function isEnding3TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING3_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

/**
 * Pure stored-profile envelope check (testable): exact current format and
 * version, five integer options, three u8 ending bytes. Missing/truncated
 * options, unknown fields shapes, and legacy unenveloped tails are false.
 */
export function isEnding3ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING3_PROFILE_FORMAT) return false;
  if (value.version !== ENDING3_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING3_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING3_PROFILE_ENDINGS) return false;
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
export function isEnding3OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING3_PROFILE_OPTIONS || afterOptions.length !== ENDING3_PROFILE_OPTIONS) return false;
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
export async function readEnding3CompletionSeam(page) {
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
export const ENDING3_FINAL_NATIVE_STATE = 9;

/**
 * Pure completion-retention check (testable): the MAIN title destination is
 * observed, the read-only seam exposes an actual latest completion receipt
 * from the SAME immutable owner as the early anchor (family gameover, kind
 * 3, map 107, wait gameover, exact pending gameover3, identical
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
export function isEnding3CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding3TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== 107) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING3_FINAL_NATIVE_STATE) return false;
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
export function latestEnding3CompletionReceipt(seam) {
  if (!seam || typeof seam !== 'object') return null;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return null;
  const latest = seam.receipts[seam.receipts.length - 1];
  return latest && typeof latest === 'object' ? latest : null;
}

/**
 * Derive the verbatim CURRENT final readback from the title-destination
 * seam: the retained GO3 site text spanning the `"mapId": 107` and
 * `"kind": 3` markers in the currently observed inspector text (the exact
 * text the unchanged runner re-reads at cleanup). This is a non-announced
 * hook: it never comes from the #status sentence (the pack-1 title return
 * writes none) nor from the early `"wait": "gameover"` paint readback,
 * which is preserved separately and never reused here. Throws unless the
 * destination is the native MAIN title and the retained receipt site is
 * present.
 */
export function ending3DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending3: completion seam required for the final readback');
  assert.ok(isEnding3TitleDestination(seam), 'ending3: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 107'),
    'ending3: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending3: final readback needs the retained GO3 kind in the current inspector text',
  );
  // S06-V02: the readback is the retained GO3 site span from the
  // inspector text (non-announced hook), never the #status sentence.
  const siteMarker = `"mapId": 107`;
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
export async function awaitEnding3TitleDestination(ctx, label, {
  timeoutMs = ENDING3_TITLE_TIMEOUT_MS,
  stableMs = ENDING3_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding3CompletionSeam(page);
    if (isEnding3TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding3CompletionSeam(page);
  assert.ok(
    isEnding3TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
}

function tupleOf(snap) {
  return [...(snap.useData ?? [])];
}

/**
 * Run the detached fresh ending3 continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Candidate diagnostics + strict ending-3 evidence metadata for a
 *   future wrapper to register (no registration here).
 */
export async function runFreshEnding3(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding3: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding3: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;

  // Prefix: the caller's existing, unchanged, strict fresh-ending1 run, once,
  // in this SAME page/context. Its intermediate artifacts stay recorded; only
  // ending 3 is claimed below (the caller's own case proves ending 1).
  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding3: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  // Intermediate gate: the real ending1 terminal must have persisted the
  // full profile envelope before the next cycle is observed (read-only
  // observation): exact v1 format/version, actual observed options[5]
  // recorded for later preservation comparison, endings exactly [2,0,0].
  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending3: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending3: intermediate profile parses');
  assert.equal(isEnding3ProfileEnvelope(storeMid.value), true, 'ending3: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [2, 0, 0], 'ending3: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending3-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  // Native automatic next-cycle entry: the successful GO1 paint transitions
  // to M105 by itself. No manual `새로운 시작 (2주차)` button exists on this
  // path and none is clicked here.
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending3:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending3: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending3: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending3: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding3ProfileEnvelope(storeCycle.value), true, 'ending3: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [2, 0, 0], 'ending3: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding3OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending3: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending3-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending3-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  // Normal next-cycle opening drain: 105->106->0 to room idle. Ordinary
  // driveToIdle still rejects unexpected gameovers/selects/minigames.
  const opening = await driveToIdle(ctx, { label: 'ending3-opening-settle' });
  for (const m of opening.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(opening.mapsSeen.includes(105), `ending3: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending3: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending3: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending3: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending3-map0-idle');
  ctx.record({ caseStep: 'ending3-opening-map0-idle', mapsSeen: [...mapsSeen] });

  let tChoiceDream = null;
  let tChoiceMethod = null;
  let tChoiceWait = null;

  for (const step of ENDING3_STEPS) {
    const label = `fe3-${step.n}`;
    if (step.transfer && step.world === undefined && step.combine === undefined && step.disassemble === undefined) {
      // Standalone explicit transfer via the real 전달 chooser.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before transfer`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before transfer`);
      const entry = CHARACTERS[step.transfer.row];
      assert.ok(entry, `${label}: known character row ${step.transfer.row}`);
      assert.equal(entry.profile, step.transfer.profile, `${label}: row ${step.transfer.row} maps to profile ${step.transfer.profile}`);
      await openTransfer(ctx, ITEM_NAMES[step.transfer.item], `${label}:open`);
      const done = await confirmTransferByRow(ctx, step.transfer.row, `${label}:confirm`, [step.transfer.item, step.transfer.slot, step.transfer.profile]);
      assert.deepEqual(tupleOf(done.snap), [...step.after.use], `${label}: transfer tuple`);
      assert.deepEqual(inventoryTypes(done.snap), [...step.after.inv], `${label}: inventory after transfer`);
      assert.equal(done.snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      ctx.record({ transferStep: label, row: step.transfer.row, name: entry.name, tuple: tupleOf(done.snap) });
      continue;
    }
    if (step.combine) {
      const [a, b] = step.combine;
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before combine`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before combine`);
      const snap = await combinePair(ctx, ITEM_NAMES[a], ITEM_NAMES[b], label, [...step.after.inv]);
      assert.deepEqual(tupleOf(snap), [...step.after.use], `${label}: useData after combine`);
      assert.equal(snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      ctx.record({ combineStep: label, pair: [a, b], inventory: inventoryTypes(snap) });
      continue;
    }
    if (step.disassemble !== undefined) {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before disassemble`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before disassemble`);
      const snap = await disassembleByName(ctx, ITEM_NAMES[step.disassemble], label, [...step.after.inv]);
      assert.deepEqual(tupleOf(snap), [...step.after.use], `${label}: useData after disassemble`);
      assert.equal(snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      ctx.record({ disassembleStep: label, item: step.disassemble, inventory: inventoryTypes(snap) });
      continue;
    }

    // World inspect (plain, normal use, transferred use, or inline transferRow).
    // Steps 3/28/35 stop at an explicit blocking choice instead of idle;
    // anything else must settle to idle. Unexpected waits throw loudly.
    const isChoice = Boolean(step.select);
    if (step.transferRow !== undefined) {
      // Step 35 only: inline transfer of item 16 to row 20 / profile 7, then
      // the real world input opens F23 and stops at the choice.
      assert.equal(step.n, 35, `${label}: inline transferRow only planned for step 35`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before transfer`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before transfer`);
      for (const [id, want] of Object.entries(ENDING3_STEP35_PRE_EVENTS)) {
        assert.equal(eventBit(before, Number(id)), want, `${label}: step-35 pre event ${id}`);
      }
      const entry = CHARACTERS[step.transferRow];
      assert.ok(entry, `${label}: known transfer row ${step.transferRow}`);
      assert.equal(entry.profile, 7, `${label}: row 20 maps to profile 7`);
      await openTransfer(ctx, ITEM_NAMES[step.use], `${label}:open`);
      const done = await confirmTransferByRow(ctx, step.transferRow, `${label}:confirm`, [step.use, step.transfer.slot, entry.profile]);
      assert.deepEqual(tupleOf(done.snap), [step.use, step.transfer.slot, entry.profile], `${label}: inline transfer tuple [16,1,7]`);
      ctx.record({ transferStep: label, row: step.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
      const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId }, `${label}:to-select`);
      for (const m of choice.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
      assert.equal(choice.snap.mapId, step.select.mapId, `${label}: choice waits on map ${step.select.mapId}`);
      assert.equal(choice.snap.funcId, step.select.funcId, `${label}: choice func ${step.select.funcId}`);
      assert.equal(choice.snap.pc, step.select.pc, `${label}: choice pc ${step.select.pc}`);
      assert.ok(
        isEnding3ChoiceBody(choice.snap.select, step.select.body),
        `${label}: choice body ${step.select.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
      );
      // Preserve the original item-16 consumption observed at the choice:
      // inventory [12], cleared useData. Do not hardcode any popup identity
      // as the final inventory.
      assert.deepEqual(inventoryTypes(choice.snap), [...step.after.inv], `${label}: choice inventory preserves item16 consumption`);
      assert.deepEqual(tupleOf(choice.snap), [...step.after.use], `${label}: choice useData cleared`);
      const picked = step.select.labels[step.select.pick];
      assert.equal(picked, WAIT_CHOICE_PICK, `${label}: planned pick is the second label`);
      const { tChoice } = await chooseExactOption(ctx, `${label}:choice`, {
        expectLabels: [...step.select.labels],
        pickText: picked,
      });
      tChoiceWait = tChoice;
      ctx.record({ traceStep: 'fresh-ending3-choice-wait', t: tChoiceWait });
      break;
    }
    if (isChoice) {
      // Steps 3 and 28: arm normal use first (transferred never applies here),
      // then the real world input stops at the blocking choice.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before investigate`);
      if (step.use !== undefined) {
        await armItemUse(ctx, ITEM_NAMES[step.use], `${label}:arm`, [step.use, inventoryTypes(before).indexOf(step.use), 0]);
      }
      const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId }, `${label}:to-select`);
      for (const m of choice.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
      assert.equal(choice.snap.mapId, step.select.mapId, `${label}: choice waits on map ${step.select.mapId}`);
      assert.equal(choice.snap.funcId, step.select.funcId, `${label}: choice func ${step.select.funcId}`);
      assert.equal(choice.snap.pc, step.select.pc, `${label}: choice pc ${step.select.pc}`);
      assert.ok(
        isEnding3ChoiceBody(choice.snap.select, step.select.body),
        `${label}: choice body ${step.select.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
      );
      const picked = step.select.labels[step.select.pick];
      if (step.n === 3) {
        assert.deepEqual([...step.select.labels], [...DREAM_REALITY_LABELS], `${label}: exact M0/F21 labels`);
        assert.equal(picked, DREAM_REALITY_PICK, `${label}: planned pick is the second label (reality -> Q2)`);
      } else if (step.n === 28) {
        assert.deepEqual([...step.select.labels], [...METHOD_TRACE_LABELS], `${label}: exact M101/F0 labels`);
        assert.equal(picked, METHOD_TRACE_PICK, `${label}: planned pick is the first label (-> Q3)`);
      } else {
        throw new Error(`${label}: unexpected choice step ${step.n} (only 3/28/35 may stop at a choice)`);
      }
      const { tChoice } = await chooseExactOption(ctx, `${label}:choice`, {
        expectLabels: [...step.select.labels],
        pickText: picked,
      });
      if (step.n === 3) {
        tChoiceDream = tChoice;
        ctx.record({ traceStep: 'fresh-ending3-choice-dream-reality', t: tChoiceDream });
      } else {
        tChoiceMethod = tChoice;
        ctx.record({ traceStep: 'fresh-ending3-choice-method', t: tChoiceMethod });
      }
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(settled.snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      assert.deepEqual(inventoryTypes(settled.snap), [...step.after.inv], `${label}: strict inventory after choice`);
      assert.deepEqual(tupleOf(settled.snap), [...step.after.use], `${label}: useData after choice`);
      ctx.record({ choiceStep: label, picked, afterMap: settled.snap.mapId });
      continue;
    }
    // Ordinary inspect: transferred tuples investigate directly (never a
    // normal arm afterwards, which would reset actor 0); normal use arms
    // protagonist actor 0 first; plain inspects directly.
    {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before investigate`);
      if (step.transferred === true) {
        assert.ok(step.use !== undefined, `${label}: transferred leg requires use`);
      } else if (step.use !== undefined) {
        await armItemUse(ctx, ITEM_NAMES[step.use], `${label}:arm`, [step.use, inventoryTypes(before).indexOf(step.use), 0]);
      }
      const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId, allowMinigame: false }, label);
      for (const m of result.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(result.snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      assert.deepEqual(tupleOf(result.snap), [...step.after.use], `${label}: useData after`);
      assert.deepEqual(inventoryTypes(result.snap), [...step.after.inv], `${label}: strict inventory after`);
      ctx.record({ inspectStep: label, via: result.via, afterMap: result.snap.mapId });
    }
  }

  assert.ok(tChoiceWait !== null, 'ending3: step-35 wait choice must have been answered');
  assert.ok(tChoiceDream !== null, 'ending3: step-3 dream/reality choice must have been answered');
  assert.ok(tChoiceMethod !== null, 'ending3: step-28 method choice must have been answered');

  // Final drain DIRECTLY into the typed gameover-3 boundary with the
  // ending3-specific noter (never through driveToIdle, which must keep
  // throwing on gameover, and never with the ending2 noter or any
  // gameover-as-success shortcut). No sightings are consumed beforehand.
  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'ending3-drain',
    expectId: 3,
    noteSighting: noteEnding3Sighting,
  });
  for (const m of terminal.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(terminal.endingSightings.length > 0, 'ending3: visible ending3 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING3_TEXT)),
    `ending3: exact ${ENDING3_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  assert.equal(terminal.snap.mapId, 107, 'ending3: terminal on map 107');
  assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending3: terminal pending gameover 3');
  assert.ok(
    isEnding3TerminalInventory(inventoryTypes(terminal.snap)),
    `ending3: terminal inventory exactly [12] (got [${inventoryTypes(terminal.snap)}])`,
  );
  for (const [id, want] of Object.entries(ENDING3_TERMINAL_EVENTS)) {
    assert.equal(eventBit(terminal.snap, Number(id)), want, `ending3: terminal event ${id}`);
  }
  for (const [id, want] of Object.entries(ENDING3_TERMINAL_QUEST)) {
    assert.equal(switch2bit(terminal.snap, 'quest', Number(id)), want, `ending3: terminal quest ${id}`);
  }

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, matching current
  // inspector, plus one actual successful current paint receipt bound to
  // the same-observation identity. The retired offer travels only as a
  // canary (it must stay invisible); no heading/offer is ever required.
  // Observed only — never clicked.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending3-terminal', {
    expectId: 3, mapId: 107, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending3: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending3: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending3: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending3: terminal pending request');
  assert.ok(
    isEnding3TerminalReady(terminalUi),
    `ending3: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending3-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending3-terminal-gameover3-ending3', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 107'), 'ending3: inspector shows map 107');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending3: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [10,0,0] (ending-3 mask 8 newly set, ending 1 retained,
  // ending 2 absent; any extra bit changes a byte value and fails the
  // exact comparison). The runner's own context.storageState remains
  // authoritative for the final evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending3: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending3: end profile parses');
  assert.equal(isEnding3ProfileEnvelope(storeAfter.value), true, 'ending3: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [10, 0, 0], `ending3: endings are [10,0,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.equal((storeAfter.value.endings[0] & 8), 8, 'ending3: ending-3 bit (mask 8) set');
  assert.equal((storeAfter.value.endings[0] & 2), 2, 'ending3: ending-1 bit (mask 2) retained');
  assert.equal((storeAfter.value.endings[0] & 4), 0, 'ending3: ending-2 bit (mask 4) absent');
  assert.ok(
    isEnding3OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending3: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending3-terminal-gameover3-ending3',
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
  const { stable: titleStable } = await awaitEnding3TitleDestination(ctx, 'ending3-title', {});
  // Completion evidence from the current read-only seam: the early proven
  // GO3 receipt stays as the anchor while the actual latest exposed receipt
  // must be the same owner's monotonic phase-9 completion (the rolling
  // last-10 window legitimately drops the early anchor). Missing/foreign/
  // regressed finals or a lingering owner fail.
  const seam = await readEnding3CompletionSeam(page);
  assert.ok(
    isEnding3CompletionRetained(seam, terminalUi.receipt),
    `ending3: monotonic phase-9 completion from the GO3 owner at the title destination (identityPresent=${seam.identityPresent} receipts=${Array.isArray(seam.receipts) ? seam.receipts.length : 'none'})`,
  );
  const latestReceipt = latestEnding3CompletionReceipt(seam);
  await checkpointShot(ctx, 'ending3-title-destination');
  const tDestination = Date.now();
  ctx.record({ traceStep: 'fresh-ending3-title-destination', t: tDestination });
  // Verbatim CURRENT final readback: the retained GO3 site text from the
  // currently observed inspector text (the exact text the unchanged runner
  // re-reads at cleanup; non-announced hook, never #status text). The early
  // `"wait": "gameover"` paint readback is preserved separately below and
  // never reused as the final readback.
  const readback = ending3DestinationReadback(seam);

  // Profile storage preserved THROUGH the automatic destination: exact v1
  // envelope, endings still exactly [10,0,0], options still the actually
  // observed intermediate five. Read-only; any reset/truncation fails.
  const storeFinal = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeFinal.present, true, 'ending3: profile persisted through the title destination');
  assert.equal(storeFinal.parseError ?? null, null, 'ending3: destination profile parses');
  assert.equal(isEnding3ProfileEnvelope(storeFinal.value), true, 'ending3: destination profile is the exact v1 envelope');
  assert.deepEqual(storeFinal.value?.endings, [10, 0, 0], `ending3: destination endings are [10,0,0] (got ${JSON.stringify(storeFinal.value?.endings)})`);
  assert.ok(
    isEnding3OptionsPreserved(storeMid.value?.options, storeFinal.value?.options),
    'ending3: five options preserved through the title destination (actual vs actual)',
  );
  ctx.record({
    caseStep: 'ending3-title-destination',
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
    tChoiceDream,
    tChoiceMethod,
    tChoiceWait,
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
      ending: 3,
      newgame: {
        action: 'caller fresh ending1 run with automatic next-cycle entry, then the real M4 wait choice to ending3 and the automatic GO3 return to the MAIN title',
        trace: [
          { step: 'fresh-ending3-auto-newcycle', t: tAutoNewcycle },
          { step: 'fresh-ending3-choice-dream-reality', t: tChoiceDream },
          { step: 'fresh-ending3-choice-method', t: tChoiceMethod },
          { step: 'fresh-ending3-choice-wait', t: tChoiceWait },
          { step: 'fresh-ending3-terminal-gameover3-ending3', t: tTerminal },
          { step: 'fresh-ending3-title-destination', t: tDestination },
        ],
      },
      terminal: {
        readback,
        boundary: 'title-after-gameover-ending3',
        gameover: {
          mapId: 107,
          pending: { type: 'gameover', id: 3 },
          sighting: terminal.endingSightings.find((s) => s.includes(ENDING3_TEXT)) ?? null,
          receipt: terminalUi.receipt,
          identity: terminalUi.identity,
          anchor: terminalUi.receipt,
          latest: latestReceipt,
        },
        destination: { status: titleStable.status, controls: [...titleStable.controls] },
      },
      store: { key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: 8 },
    }],
  };
}
