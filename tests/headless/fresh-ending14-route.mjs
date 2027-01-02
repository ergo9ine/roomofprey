/** Fresh chained ending14 route (SCENARIOS owner, tracked).
 *
 * Second-cycle continuation after the caller's earned fresh-ending1 prefix:
 * 262 authored MODEL actions (steps 1..210,212..263 of
 * `.analysis/claude/routes/ending-14.json`, mechanically transcribed into
 * `tests/headless/fresh-ending14-data.mjs`; no runtime `.analysis` read)
 * through maps 0..22 (replay with ten exact choices and six real minigames),
 * divergence at step 156, maps 24/25/26/109, late maps 27..31 entered from the
 * cycle-2 M26 choice `앞장섰다`, ending at the typed gameover-3 terminal on
 * map 31 with the exact visible `엔딩14 [전기구이]` sighting and profile
 * `[2,0,0]` -> `[2,64,0]`.
 *
 * Terminal site (model-verified by
 * `.analysis/claude/routes/replay-ending-14.mjs`: earned ending-1 prefix
 * through the tracked first-cycle route, genuine GO1 restart to [2,0,0],
 * then all 262 steps with the browser points below):
 * M31/F16 byte 132 op54[14], game-over kind 3, ending text
 * `}엔딩14 [전기구이]&`, quest [5,17,4,4,4,68,20,17], full 26-byte event bank.
 *
 * Prefix world points n=1..258 are the browser-proven points from the
 * passing `fresh-ending13` route for the identical map/action/event sequence
 * (including the far-right map-7 event-8 door and the map-19 points); the
 * late maps 27..31 keep the model-verified points that ending 13 also proved
 * in Chromium. All are hitTest-verified in live state by the harness. The
 * route reuses the shared native wall/steam/slide/slate/lock drivers, the
 * bounded camera settle, armed-item native-contact aim, and the map-29 n210
 * down-edge stair transfer.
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
  navigateUntilVisible,
  noteTerminalSighting,
  openTransfer,
  popupControls,
  requireMinigamePanel,
  slotIndexOf,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING14_ROUTE, ENDING14_PREFIX_ACTIONS } from './fresh-ending14-data.mjs';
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

/** Exact ending14 fullscreen text (map31 text `}엔딩14 [전기구이]&`). */
export const ENDING14_TEXT = '엔딩14 [전기구이]';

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
export const TELL_CHOICE_LABELS = Object.freeze(['이야기한다', '이야기하지 않는다']);
export const TELL_CHOICE_PICK = '이야기한다';

/** Step-114 actual M18/F5 choice (body 13); first pick, chains to step 115. */
export const PRESS_CHOICE_LABELS = Object.freeze(['눌러 보았다', '가만 두었다']);
export const PRESS_CHOICE_PICK = '눌러 보았다';

/** Step-115 actual M17/F4 choice (body 6); second pick. */
export const LINGER_CHOICE_LABELS = Object.freeze(['따라간다', '잠깐만..']);
export const LINGER_CHOICE_PICK = '잠깐만..';

/** Step-157 actual M24/F6 choice (body 24); first pick. */
export const CULPRIT24_CHOICE_LABELS = Object.freeze(['범인은 외부인', '범인은 셋중에', '범인은 죽었다']);
export const CULPRIT24_CHOICE_PICK = '범인은 외부인';

/** Step-172 actual M109/F0 choice (body 15); first pick (elbow, NOT the ending10 weapon). */
export const ELBOW_CHOICE_LABELS = Object.freeze(['팔꿈치로 공격한다', '무기로 공격한다']);
export const ELBOW_CHOICE_PICK = '팔꿈치로 공격한다';

/** Step-174 actual M26/F5 choice (body 17); first pick, enters the late maps. */
export const LEAD_CHOICE_LABELS = Object.freeze(['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
export const LEAD_CHOICE_PICK = '앞장섰다';

/** Retired manual offer text (canary, never a requirement): while visible the
 * terminal observation keeps failing, so an old-host paint can never resolve. */
export const RETIRED_OFFER_CANARY = '메뉴로';

/** Terminal map for ending 14 (kind-3 GO site). */
export const ENDING14_TERMINAL_MAP = 31;

/** Declared chained-route default run budget: the full ending1 prefix
 * (~30min) plus the real automatic next-cycle entry and the 262-step
 * ending14 second-cycle route (90 more browser actions than the 172-step
 * ending10 chain, across replay maps 0..22 plus late maps 27..31, with
 * thirteen exact choices and six real minigames) — hence 3_600_000 instead
 * of the usual 2_400_000 for chained second-cycle routes. */
export const ENDING14_CHAIN_TIMEOUT_MS = 3_600_000;

/**
 * MODEL handoff identity (authored copy, no runtime `.analysis` read).
 * `sourceCommit` is the model source commit; `prefixActions` is the earned
 * first-cycle prefix length the browser already plays via runFreshEnding1;
 * all 262 steps below (n=1..210,212..263; n=211 removed as redundant, folded
 * into the n=210 stair click) are the new second cycle (numbered from the new-cycle
 * map-0 idle).
 */
export const ENDING14_HANDOFF_META = Object.freeze({
  sourceCommit: 'd95e3f15eed8b2aac8f360c92ae0d7c964588184',
  steps: 262,
  prefixActions: 155,
  plannedTerminal: Object.freeze({
    mapId: 31,
    funcId: 16,
    byteOffset: 132,
    opcode: 54,
    operands: Object.freeze([14]),
    gameoverKind: 3,
    endingId: 14,
    profileBefore: Object.freeze([2, 0, 0]),
    profileAfter: Object.freeze([2, 64, 0]),
    sourceChain: 'M26 F5 lead choice -> late maps 27..31 -> M31 transferred 드라이버 inspect -> op54[14] + GO kind 3',
  }),
});

/**
 * The thirteen blocking-choice answer sites (hand-copied bodies/labels/picks
 * from the handoff steps, funcId/pc/mapId verified against the live model
 * select snapshots; no runtime `.analysis` dependency). `n` is the ANSWER
 * step; the matching to-select investigate is the immediately preceding route
 * step (except n=115, reached by draining after the n=114 answer). The
 * terminal step 263 is an ordinary transferred inspect, never a choice, so no
 * site drains into the gameover boundary here.
 * `traceKey` names the recorded trace step for the runner evidence gate.
 */
export const ENDING14_CHOICE_SITES = Object.freeze([
  Object.freeze({ n: 4, key: 'dream', mapId: 0, funcId: 21, pc: 23, body: 64, labels: DREAM_REALITY_LABELS, pick: 1 }),
  Object.freeze({ n: 30, key: 'method', mapId: 101, funcId: 0, pc: 55, body: 22, labels: METHOD_TRACE_LABELS, pick: 0 }),
  Object.freeze({ n: 38, key: 'wait', mapId: 4, funcId: 23, pc: 28, body: 57, labels: WAIT_MOVE_LABELS, pick: 0 }),
  Object.freeze({ n: 54, key: 'pillar', mapId: 10, funcId: 3, pc: 22, body: 19, labels: PILLAR_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 81, key: 'culprit', mapId: 9, funcId: 16, pc: 20, body: 28, labels: CULPRIT_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 85, key: 'believe', mapId: 102, funcId: 0, pc: 30, body: 19, labels: BELIEVE_CHOICE_LABELS, pick: 1 }),
  Object.freeze({ n: 98, key: 'bind', mapId: 112, funcId: 1, pc: 41, body: 52, labels: BIND_CHOICE_LABELS, pick: 1 }),
  Object.freeze({ n: 100, key: 'tell', mapId: 113, funcId: 0, pc: 15, body: 12, labels: TELL_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 114, key: 'press', mapId: 18, funcId: 5, pc: 4, body: 13, labels: PRESS_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 115, key: 'linger', mapId: 17, funcId: 4, pc: 11, body: 6, labels: LINGER_CHOICE_LABELS, pick: 1 }),
  Object.freeze({ n: 157, key: 'culprit24', mapId: 24, funcId: 6, pc: 31, body: 24, labels: CULPRIT24_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 172, key: 'elbow', mapId: 109, funcId: 0, pc: 32, body: 15, labels: ELBOW_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 174, key: 'lead', mapId: 26, funcId: 5, pc: 4, body: 17, labels: LEAD_CHOICE_LABELS, pick: 0 }),
]);

/** Terminal bank oracles (model-verified full banks): quest Q1..Q8 and the
 * complete 26-byte LSB-first event bank. Asserted live as full arrays, never
 * injected. */
export const ENDING14_TERMINAL_QUEST = Object.freeze([5, 17, 4, 4, 4, 68, 20, 17]);
export const ENDING14_TERMINAL_EVENTS = Object.freeze([
  6, 0, 0, 0, 0, 254, 79, 255, 243, 255,
  255, 255, 255, 160, 255, 33, 178, 191, 31, 192,
  127, 2, 1, 128, 250, 1,
]);

/** Second-cycle minigame parameters (hand-copied from the handoff steps;
 * identical to the first-cycle values). */
export const ENDING14_MINI1_HOLDS = Object.freeze([
  Object.freeze({ index: 0, ms: 1600 }),
  Object.freeze({ index: 1, ms: 1600 }),
  Object.freeze({ index: 2, ms: 1600 }),
  Object.freeze({ index: 5, ms: 1600 }),
]);
export const ENDING14_MINI2_CELLS = Object.freeze(
  [7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8],
);
export const ENDING14_MINI3_LAYERS = Object.freeze([
  Object.freeze({ layer: 0, left: 77, up: 103 }),
  Object.freeze({ layer: 1, left: 69, up: 95 }),
  Object.freeze({ layer: 2, left: 23, up: 49 }),
]);
export const ENDING14_LOCK4_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'down', count: 1 }),
  Object.freeze({ index: 1, dir: 'up', count: 3 }),
  Object.freeze({ index: 2, dir: 'up', count: 1 }),
]);
export const ENDING14_LOCK4_ANSWER = Object.freeze([9, 3, 1]);
export const ENDING14_LOCK6_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'up', count: 4 }),
  Object.freeze({ index: 1, dir: 'up', count: 1 }),
  Object.freeze({ index: 2, dir: 'up', count: 5 }),
]);
export const ENDING14_LOCK6_ANSWER = Object.freeze([4, 1, 5]);

/**
 * Pure choice-site lookup (testable): the answer step for route step n, or
 * null when n answers no blocking choice. A wrong/unknown n is null, never
 * a pass.
 */
export function ending14ChoiceSite(n) {
  return ENDING14_CHOICE_SITES.find((s) => s.n === n) ?? null;
}

/**
 * Record one visible ending14-text sighting with duplicate suppression.
 * Pure (testable): keyed on the EXACT title `엔딩14 [전기구이]`. A bare
 * `엔딩14` substring would also admit wrong-title lines and `엔딩140`; the
 * bracketed full title rejects both. Slicing to the 120-char evidence key
 * and dedup are preserved.
 */
export function noteEnding14Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩14 \[전기구이\]/);
}

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * source body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding14ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the independently decoded
 * original tail performs no inventory write after the step-263 transferred
 * inspect (M31F16 is transport-class ops around op54[14]), so the terminal
 * inventory must still read exactly ordered [42,39,50,48,52]. Extras,
 * consumption, or reorderings are false, never a pass.
 */
export function isEnding14TerminalInventory(types) {
  return Array.isArray(types)
    && types.length === 5
    && types[0] === 42 && types[1] === 39 && types[2] === 50 && types[3] === 48 && types[4] === 52;
}

/**
 * Pure terminal bank check (testable): the full quest u8 array and the full
 * 26-byte event bank equal the model-verified terminal banks. Partial or
 * reordered banks are false, never a pass.
 */
export function isEnding14TerminalBanks(switches) {
  if (!switches || typeof switches !== 'object') return false;
  const quest = switches.quest;
  const events = switches.events;
  if (!Array.isArray(quest) || quest.length !== ENDING14_TERMINAL_QUEST.length) return false;
  if (!Array.isArray(events) || events.length !== ENDING14_TERMINAL_EVENTS.length) return false;
  return quest.every((v, i) => v === ENDING14_TERMINAL_QUEST[i])
    && events.every((v, i) => v === ENDING14_TERMINAL_EVENTS[i]);
}

/**
 * Pure receipt check (testable): delegates to the maintained native
 * paint-receipt contract in routes.mjs. Wrong/empty pending, negative
 * revision, foreign generation/sessionToken/request/occurrence, missing
 * paintedAt, zero/failed paint, stale serials, wrong-kind, and map/wait
 * mismatches all fail; a missing receipt fails.
 */
export function isEnding14ReceiptCurrent(receipt, live) {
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
 * Pure ending14 terminal readiness (testable): fixed to the M31 / kind 3
 * site. Requires an ACTUALLY VISIBLE `#game` canvas, the hidden obsolete
 * generic panel with ZERO manual buttons, map 31 / wait gameover, the exact
 * pending `{type:gameover,id:3}` request, and one actual successful current
 * paint receipt validated against the same-observation identity (kind 3,
 * map 31, wait gameover). Old-host shapes (visible panel / heading / offer
 * button), missing or stale receipts all fail; no heading/offer is ever
 * required.
 */
export function isEnding14TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.mapId !== ENDING14_TERMINAL_MAP) return false;
  return isTerminalGameoverKindReady(ui, { expectId: 3, mapId: ENDING14_TERMINAL_MAP });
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
export const ENDING14_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);

/**
 * Automatic GO3→title resolution bound: same automatic-transition class as
 * the earlier ending routes (60000ms). The typed GO completion drain runs on
 * the frame loop after the paint boundary releases, then `backToTitle({
 * mainMenu: true })` mounts the MAIN rows.
 */
export const ENDING14_TITLE_TIMEOUT_MS = 60_000;

/** Stable re-observation dwell after the first title sighting. */
export const ENDING14_TITLE_STABLE_MS = 1_000;

/**
 * Stored profile envelope contract (`src/storage/profile.js` +
 * `src/platform/classic/profile.js`): `{ format: 'roomofprey-profile-v1', version: 1,
 * options: int[5], endings: u8[3] }`. Read-only shape checks only; the
 * route never migrates, writes, or supports legacy opaque tails.
 */
export const ENDING14_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING14_PROFILE_VERSION = 1;
export const ENDING14_PROFILE_OPTIONS = 5;
export const ENDING14_PROFILE_ENDINGS = 3;

/**
 * Pure MAIN-title destination check (testable): the actual five MAIN
 * rows are mounted (the #status line carries no title sentence). Splash-only,
 * pending-terminal, wrong-destination, and missing-menu states are false,
 * never a pass.
 */
export function isEnding14TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING14_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

/**
 * Pure stored-profile envelope check (testable): exact current format and
 * version, five integer options, three u8 ending bytes. Missing/truncated
 * options, unknown fields shapes, and legacy unenveloped tails are false.
 */
export function isEnding14ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING14_PROFILE_FORMAT) return false;
  if (value.version !== ENDING14_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING14_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING14_PROFILE_ENDINGS) return false;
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
export function isEnding14OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING14_PROFILE_OPTIONS || afterOptions.length !== ENDING14_PROFILE_OPTIONS) return false;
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
export async function readEnding14CompletionSeam(page) {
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
export const ENDING14_FINAL_NATIVE_STATE = 9;

/**
 * Pure completion-retention check (testable): the MAIN title destination is
 * observed, the read-only seam exposes an actual latest completion receipt
 * from the SAME immutable owner as the early anchor (family gameover, kind
 * 3, map 31, wait gameover, exact pending gameover3, identical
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
export function isEnding14CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding14TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== 31) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING14_FINAL_NATIVE_STATE) return false;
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
export function latestEnding14CompletionReceipt(seam) {
  if (!seam || typeof seam !== 'object') return null;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return null;
  const latest = seam.receipts[seam.receipts.length - 1];
  return latest && typeof latest === 'object' ? latest : null;
}

/**
 * Derive the verbatim CURRENT final readback from the title-destination
 * seam: the retained GO3 site text spanning the `"mapId": 31` and
 * `"kind": 3` markers in the currently observed inspector text (the exact
 * text the unchanged runner re-reads at cleanup). This is a non-announced
 * hook: it never comes from the #status sentence (the pack-1 title return
 * writes none) nor from the early `"wait": "gameover"` paint readback,
 * which is preserved separately and never reused here. Throws unless the
 * destination is the native MAIN title and the retained receipt site is
 * present.
 */
export function ending14DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending14: completion seam required for the final readback');
  assert.ok(isEnding14TitleDestination(seam), 'ending14: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 31'),
    'ending14: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending14: final readback needs the retained GO3 kind in the current inspector text',
  );
  // S06-V02: the readback is the retained GO3 site span from the
  // inspector text (non-announced hook), never the #status sentence.
  const siteMarker = `"mapId": 31`;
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
export async function awaitEnding14TitleDestination(ctx, label, {
  timeoutMs = ENDING14_TITLE_TIMEOUT_MS,
  stableMs = ENDING14_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding14CompletionSeam(page);
    if (isEnding14TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding14CompletionSeam(page);
  assert.ok(
    isEnding14TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
}

/**
 * Pure ending14 evidence builder (testable): constructs the single runner
 * `endingEvidence` entry for ending 14 and enforces the exact contract bits
 * that the runner re-validates independently. Throws (never a pass) when:
 * the trace has fewer than 2 steps, a step is empty, timestamps regress,
 * the readback is not the retained GO3 site text, the sighting misses the
 * exact ending14 title, or the bank
 * transition is not exactly `[2,0,0]` -> `[2,64,0]` (ending-14 mask 64 in
 * byte 1 newly set, ending-1 mask 2 in byte 0 retained).
 */
export function buildEnding14Evidence({
  trace, readback, sighting, receipt, identity, latest, destination,
  beforeEndings, afterEndings,
}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending14: evidence trace needs >= 2 steps');
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending14: trace step non-empty');
    assert.ok(Number.isFinite(entry.t), 'ending14: trace timestamp finite');
  }
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i].t >= trace[i - 1].t, 'ending14: trace timestamps non-decreasing');
  }
  // S06-V02/S15-01/S17-01: the readback is the retained GO3 site text
  // (non-announced hook); both site markers must be present.
  assert.ok(
    typeof readback === 'string' && readback.includes('"mapId": 31') && readback.includes('"kind": 3'),
    'ending14: readback must be the retained GO3 site text',
  );
  assert.ok(
    typeof sighting === 'string' && sighting.includes(ENDING14_TEXT),
    'ending14: sighting must carry the exact ending14 title',
  );
  assert.deepEqual([...beforeEndings], [2, 0, 0], 'ending14: bank before is [2,0,0]');
  assert.deepEqual([...afterEndings], [2, 64, 0], 'ending14: bank after is [2,64,0]');
  assert.equal((afterEndings[1] & 64), 64, 'ending14: ending-14 bit (mask 64, byte 1) set');
  assert.equal((afterEndings[0] & 2), 2, 'ending14: ending-1 bit (mask 2, byte 0) retained');
  assert.equal((beforeEndings[1] & 64), 0, 'ending14: ending-14 bit unset before');
  return {
    ending: 14,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real thirteen-choice second-cycle route with six minigames to ending14 and the automatic GO3 return to the MAIN title',
      trace: trace.map((entry) => ({ step: entry.step, t: entry.t })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending14',
      gameover: {
        mapId: ENDING14_TERMINAL_MAP,
        pending: { type: 'gameover', id: 3 },
        sighting,
        receipt,
        identity,
        anchor: receipt,
        latest,
      },
      destination: { status: destination.status, controls: [...destination.controls] },
    },
    store: { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 64 },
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

/** Map a world point through the CURRENT camera (pure, testable). */
export function ending14NativeOf(snap, world) {
  const camera = snap?.camera ?? { x: 0, y: 0 };
  const origin = snap?.viewport?.origin ?? { x: 0, y: 0 };
  return { x: world.x - camera.x + origin.x, y: world.y - camera.y + origin.y };
}

export const ENDING14_CLICK_MARGIN = 15;

export function isEnding14Interior(native, margin = ENDING14_CLICK_MARGIN) {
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
export function isEnding14Clickable(native) {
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
export function isEnding14ViewportStalled(prevCamera, camera, prevCursor, cursor) {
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
 * margin even though it is clickable (e.g. map 7 at full scroll maps the
 * browser-proven world (337.4,147.6) to native (227.4,244.6): inside
 * [0,240]x[52,348] but past the 226 interior edge). When a keypress leaves
 * BOTH the camera x/y AND the cursor x/y unchanged from the previous
 * snapshot, the point cannot be brought further interior: accept it when it
 * is within the clickable canvas bound (so the caller clicks the exact
 * point) and throw loudly only when it is genuinely outside that bound even
 * at the stall. While the cursor is still moving (or the camera still
 * panning), keep pressing toward the target up to the 80-iteration cap. The
 * 80-iteration cap applies the same clickable-bound acceptance as a final
 * guard.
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
    assert.ok(snapshotIdle(snap), `${label}: room must be idle for camera nudge (wait=${snap.wait})`);
    assert.equal(snap.mapId, mapId, `${label}: expected map ${mapId}, on ${snap.mapId}`);
    const native = ending14NativeOf(snap, world);
    if (isEnding14Interior(native)) {
      ctx.record({ cameraNudge: label, steps: i, native, camera: { ...snap.camera } });
      return { steps: i, native };
    }
    const camera = snap.camera ?? { x: 0, y: 0 };
    const cursor = snap.cursor ?? { x: 0, y: 0 };
    if (isEnding14ViewportStalled(prevCamera, camera, prevCursor, cursor)) {
      if (isEnding14Clickable(native)) {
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
    const m = ENDING14_CLICK_MARGIN;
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
  assert.ok(snapshotIdle(snap), `${label}: room must be idle for camera nudge (wait=${snap.wait})`);
  assert.equal(snap.mapId, mapId, `${label}: expected map ${mapId}, on ${snap.mapId}`);
  const native = ending14NativeOf(snap, world);
  if (isEnding14Clickable(native)) {
    ctx.record({ cameraNudge: label, steps: 80, native, camera: { ...snap.camera }, capped: true });
    return { steps: 80, native, stalled: true };
  }
  throw new Error(
    `${label}: point unreachable: outside clickable canvas at max camera `
    + `(native=${native.x.toFixed(1)},${native.y.toFixed(1)})`,
  );
}

/**
 * Drain dialogue/popup waits with real inputs until the next blocking choice
 * (used once: after the step-114 answer the game runs to the step-115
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
 * Wall minigame (ID0) through the shared native wall-break path: instruction
 * confirm, per-region direction/Enter hits that observe each rendered hit,
 * the success text, and the separate result confirm that closes the panel.
 * Same real-input path as the first-chapter case (native gas timer intact;
 * ID0 has no cancel path, so 나가기/Escape is never used to advance).
 */
async function driveMini0Wall(ctx, label) {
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
 * Drive the native session cursor onto an exact world point with real arrow
 * keys (observation-guided, never a state write). Native speeds: 5 per tap,
 * 9 fast with Shift. Every iteration re-observes the snapshot; the room must
 * stay idle on the same map. Stops within 4px per axis; the caller asserts
 * the reached neighborhood and contact.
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
      ctx.record({ cursorDrive: label, steps: i, cursor: { ...snap.cursor }, target: { ...world } });
      return snap;
    }
    const fast = Math.abs(dx) + Math.abs(dy) > 30;
    const key = Math.abs(dx) >= Math.abs(dy)
      ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft')
      : (dy > 0 ? 'ArrowDown' : 'ArrowUp');
    if (fast) await page.keyboard.down('Shift');
    await page.keyboard.press(key);
    if (fast) await page.keyboard.up('Shift');
    await page.waitForTimeout(150);
  }
  throw new Error(`${label}: cursor never reached ${world.x},${world.y}`);
}

/**
 * Read-only native-contact aim for armed-item world clicks.
 *
 * The frozen route points are model hitTest targets; an armed item's icon
 * collision rect can miss the same hotspot (or select an overlapping door)
 * even when the raw point hit-tests the route event. Search nearby integer
 * points in the live snapshot and keep the route world point unless the route
 * event still hit-tests and the native contact hit is the same event. This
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
 * Run the fresh ending14 second-cycle continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-14 evidence metadata for the case
 *   wrapper to register (no registration here).
 */
export async function runFreshEnding14(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding14: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding14: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;
  assert.equal(ENDING14_PREFIX_ACTIONS, 155, 'ending14: 155-action prefix');
  assert.equal(ENDING14_ROUTE.length, 262, 'ending14: 262 new second-cycle actions');
  assert.ok(!ENDING14_ROUTE.some((s) => s.n === 211), 'ending14: n=211 edge removed (folded into n=210)');
  assert.equal(ENDING14_ROUTE[0].n, 1, 'ending14: new steps start at n=1');
  assert.equal(ENDING14_ROUTE[ENDING14_ROUTE.length - 1].n, 263, 'ending14: new steps end at n=263');
  {
    // Static fold guard: n=210's stair click already transitions 29->27 with
    // the flashlight consumed and useData cleared (native edge-wins).
    const s210 = ENDING14_ROUTE.find((s) => s.n === 210);
    assert.equal(s210.after, 27, 'ending14: n=210 lands on map 27');
    assert.deepEqual([...s210.expInv], [42, 52], 'ending14: n=210 consumes the flashlight');
    assert.deepEqual([...s210.expUse], [-1, -1, -1], 'ending14: n=210 clears useData');
  }

  // Prefix: the caller's existing, unchanged, strict fresh-ending1 run, once,
  // in this SAME page/context. Its intermediate artifacts stay recorded; only
  // ending 14 is claimed below (the caller's own case proves ending 1).
  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding14: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  // Intermediate gate: the real ending1 terminal must have persisted the
  // full profile envelope before the next cycle is observed (read-only
  // observation): exact v1 format/version, actual observed options[5]
  // recorded for later preservation comparison, endings exactly [2,0,0].
  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending14: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending14: intermediate profile parses');
  assert.equal(isEnding14ProfileEnvelope(storeMid.value), true, 'ending14: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [2, 0, 0], 'ending14: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending14-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  // Native automatic next-cycle entry: the successful GO1 paint transitions
  // to M105 by itself. No manual `새로운 시작 (2주차)` button exists on this
  // path and none is clicked here.
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending14:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending14: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending14: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending14: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding14ProfileEnvelope(storeCycle.value), true, 'ending14: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [2, 0, 0], 'ending14: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding14OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending14: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending14-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending14-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  // Normal next-cycle opening drain: 105->106->0 to room idle. Ordinary
  // driveToIdle still rejects unexpected gameovers/selects/minigames.
  const opening = await driveToIdle(ctx, { label: 'ending14-opening-settle' });
  for (const m of opening.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(opening.mapsSeen.includes(105), `ending14: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending14: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending14: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending14: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending14-map0-idle');
  ctx.record({ caseStep: 'ending14-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const choiceTimes = {};
  const traceStepFor = (site) => `fresh-ending14-choice-${site.key}`;
  let terminal = null;

  for (let i = 0; i < ENDING14_ROUTE.length; i++) {
    const step = ENDING14_ROUTE[i];
    const label = `fe14-${step.n}`;
    const action = step.action ?? {};

    if (action.transfer && step.world == null && action.inspect === undefined) {
      // Standalone explicit transfer via the real 전달 chooser. The slot hint
      // is the model-ordered slot (several late items share one name).
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before transfer`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before transfer`);
      const entry = CHARACTERS[action.transfer.row];
      assert.ok(entry, `${label}: known character row ${action.transfer.row}`);
      const slot = slotIndexOf([...step.inv], action.transfer.item);
      await openTransfer(ctx, ITEM_NAMES[action.transfer.item], `${label}:open`, slot);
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
      const snap = await combinePair(ctx, ITEM_NAMES[a], ITEM_NAMES[b], label, [...step.expInv],
        [slotIndexOf([...step.inv], a), slotIndexOf([...step.inv], b)]);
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
      const snap = await disassembleByName(ctx, ITEM_NAMES[action.disassemble], label, [...step.expInv],
        slotIndexOf([...step.inv], action.disassemble));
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
    if (action.clear === true) {
      // Legitimate 사용 해제: the retained selection must not be carried
      // into the following inspection.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before clear`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before clear`);
      await clearUseViaEscape(ctx, label);
      const after = await needSnapshot(page, `${label}:after`);
      assert.deepEqual(tupleOf(after), [...step.expUse], `${label}: useData cleared`);
      assert.deepEqual(inventoryTypes(after), [...step.expInv], `${label}: inventory kept`);
      assert.equal(after.mapId, step.after, `${label}: after map ${step.after}`);
      assertStepBanks(after, step, `${label}:after`);
      ctx.record({ clearStep: label });
      continue;
    }
    if (action.mini !== undefined) {
      // Minigame play: the immediately preceding route step already stopped
      // at the typed minigame handoff with the asserted pending request.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before mini${action.mini}`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before mini${action.mini}`);
      if (action.mini === 0) {
        await driveMini0Wall(ctx, label);
      } else {
        // Instruction confirm enters interaction for every panel minigame.
        // The steam hold driver leaves the success popup open (separate
        // result confirm + close below); the lock drivers own their
        // answer/result confirms and panel close themselves.
        await requireMinigamePanel(ctx, label);
        if (action.mini === 1) {
          assert.match(await minigameText(page), /뜨거운 김을 쐬어/, `${label}: steam instruction`);
          await minigameConfirm(ctx, `${label}:instructions`);
          await driveMini1Steam(ctx, label, { holds: [...ENDING14_MINI1_HOLDS] });
          await minigameConfirm(ctx, `${label}:result`);
          await awaitMinigameClose(ctx, label);
        } else if (action.mini === 2) {
          assert.match(await minigameText(page), /흩어진 블[록럭]을 순서대로 배열하라/, `${label}: slide instruction`);
          await minigameConfirm(ctx, `${label}:instructions`);
          await driveMini2Slide(ctx, label, { cells: [...ENDING14_MINI2_CELLS] });
        } else if (action.mini === 3) {
          assert.match(await minigameText(page), /문장 안에 숨겨진 힌트를 찾아라/, `${label}: slate instruction`);
          await minigameConfirm(ctx, `${label}:instructions`);
          await driveMini3Slate(ctx, label, { layers: [...ENDING14_MINI3_LAYERS] });
        } else if (action.mini === 4) {
          assert.match(await minigameText(page), /세 ?자리 숫자로 된 암호를 입력하라/, `${label}: lock instruction`);
          await minigameConfirm(ctx, `${label}:instructions`);
          await driveLockDigits(ctx, label, { edits: [...ENDING14_LOCK4_EDITS], answer: [...ENDING14_LOCK4_ANSWER] });
        } else if (action.mini === 6) {
          assert.match(await minigameText(page), /세 ?자리 숫자로 된 암호를 입력하라/, `${label}: lock instruction`);
          await minigameConfirm(ctx, `${label}:instructions`);
          await driveLockDigits(ctx, label, { edits: [...ENDING14_LOCK6_EDITS], answer: [...ENDING14_LOCK6_ANSWER] });
        } else {
          throw new Error(`${label}: unknown minigame ${action.mini} (route plays 0/1/2/3/4/6 only)`);
        }
      }
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini${action.mini}`);
      assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: strict inventory after mini${action.mini}`);
      assert.deepEqual(settled.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after`);
      assertStepBanks(settled.snap, step, `${label}:after`);
      ctx.record({ miniStep: label, mini: action.mini, afterMap: settled.snap.mapId });
      continue;
    }

    // World inspect (plain, normal use, transferred use, or inline transferRow).
    // To-select steps stop at an explicit blocking choice whose answer is the
    // immediately following route step (except the chained 114 -> 115); the
    // terminal step 263 is an inline transferred inspect draining directly
    // into the gameover boundary; minigame entries stop at the typed
    // handoff; anything else must settle to idle. Unexpected waits throw.
    assert.ok(action.inspect !== undefined, `${label}: unknown action ${JSON.stringify(action)}`);
    if (step.wait === 'select') {
      const answer = ENDING14_ROUTE[i + 1];
      assert.ok(answer && answer.action?.choice !== undefined, `${label}: to-select step needs the following choice answer`);
      const site = ending14ChoiceSite(answer.n);
      assert.ok(site, `${label}: known choice site for answer step ${answer.n}`);
      assert.equal(answer.action.choice, site.pick, `${label}: model pick matches site pick`);
      assert.deepEqual([...answer.select.labels], [...site.labels], `${label}: exact answer labels`);
      assert.equal(answer.select.body, site.body, `${label}: answer body ${site.body}`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
      if ((step.pend && step.pend.type === 'minigame') || step.wait === 'gameover') {
        assert.deepEqual(before.pendingRequest ?? null, null, `${label}: no pending before the ${step.wait === 'gameover' ? 'terminal click' : 'minigame handoff'}`);
      } else {
        assert.deepEqual(before.pendingRequest ?? null, step.pend ?? null, `${label}: pending before investigate`);
      }
      await ensureInteriorViewport(ctx, step.world, step.mapId, `${label}:view`);
      if (action.transferRow !== undefined) {
        // Step 37 only: inline transfer of item 16 to row 20 / profile 7,
        // then the real world input stops at the choice.
        assert.equal(step.n, 37, `${label}: inline transferRow to-select only planned for step 37`);
        const entry = CHARACTERS[action.transferRow];
        assert.ok(entry, `${label}: known transfer row ${action.transferRow}`);
        assert.equal(entry.profile, 7, `${label}: row 20 maps to profile 7`);
        const slot = slotIndexOf([...step.inv], action.use);
        await openTransfer(ctx, ITEM_NAMES[action.use], `${label}:open`, slot);
        const done = await confirmTransferByRow(ctx, action.transferRow, `${label}:confirm`, [action.use, slot, entry.profile]);
        assert.deepEqual(tupleOf(done.snap), [action.use, slot, entry.profile], `${label}: inline transfer tuple`);
        ctx.record({ transferStep: label, row: action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
      } else if (action.transferred === true) {
        assert.ok(action.use !== undefined, `${label}: transferred leg requires use`);
      } else if (action.use !== undefined) {
        const slot = slotIndexOf([...step.inv], action.use);
        await armItemUse(ctx, ITEM_NAMES[action.use], `${label}:arm`, [action.use, slot, 0], slot);
      }
      const aim = await armedWorldPoint(ctx, `${label}:to-select`, step.world, step.eventId);
      const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: aim, eventId: step.eventId }, `${label}:to-select`);
      for (const m of choice.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
      assert.equal(choice.snap.mapId, site.mapId, `${label}: choice waits on map ${site.mapId}`);
      assert.equal(choice.snap.funcId, site.funcId, `${label}: choice func ${site.funcId}`);
      assert.equal(choice.snap.pc, site.pc, `${label}: choice pc ${site.pc}`);
      assert.ok(
        isEnding14ChoiceBody(choice.snap.select, site.body),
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
      if (answer.wait === 'select') {
        // Step 114 only: the answer runs to the NEXT blocking choice
        // (step 115). Drain with real inputs, then answer the chained
        // choice the same way.
        assert.equal(answer.n, 114, `${label}: chained select only planned after step 114`);
        const chained115 = ENDING14_ROUTE[i + 2];
        assert.ok(chained115 && chained115.n === 115, `${label}: step 115 follows the chained select`);
        const site115 = ending14ChoiceSite(115);
        assert.ok(site115, `${label}: known choice site 115`);
        const drained = await drainToSelectChoice(ctx, `${label}:to-linger-select`);
        for (const m of drained.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.equal(drained.snap.mapId, site115.mapId, `${label}: linger choice on map ${site115.mapId}`);
        assert.equal(drained.snap.funcId, site115.funcId, `${label}: linger choice func ${site115.funcId}`);
        assert.equal(drained.snap.pc, site115.pc, `${label}: linger choice pc ${site115.pc}`);
        assert.ok(
          isEnding14ChoiceBody(drained.snap.select, site115.body),
          `${label}: linger choice body ${site115.body} (got ${drained.snap.select?.bodyTextId ?? 'missing'})`,
        );
        assert.deepEqual(
          (drained.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(drained.snap.mapId, [...site115.labels]),
          `${label}: exact live linger labels`,
        );
        assert.deepEqual(inventoryTypes(drained.snap), [...chained115.inv], `${label}: linger-stop inventory`);
        assert.deepEqual(tupleOf(drained.snap), [...chained115.useBefore], `${label}: linger-stop useData`);
        assertStepBanks(drained.snap, chained115, `${label}:linger-stop`);
        const picked115 = site115.labels[site115.pick];
        const answered115 = await chooseExactOption(ctx, `${label}:linger-choice`, {
          expectLabels: [...site115.labels],
          pickText: picked115,
        });
        choiceTimes[site115.key] = answered115.tChoice;
        ctx.record({ traceStep: traceStepFor(site115), t: answered115.tChoice });
        ctx.record({ choiceStep: `${label}:linger`, picked: picked115, site: site115.key });
        const settled115 = await driveToIdle(ctx, { label: `${label}:linger-settle` });
        for (const m of settled115.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.equal(settled115.snap.mapId, chained115.after, `${label}: after map ${chained115.after}`);
        assert.deepEqual(inventoryTypes(settled115.snap), [...chained115.expInv], `${label}: strict inventory after linger`);
        assert.deepEqual(tupleOf(settled115.snap), [...chained115.expUse], `${label}: useData after linger`);
        assertStepBanks(settled115.snap, chained115, `${label}:after-linger`);
        i += 2;
        continue;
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
    // normal arm afterwards, which would reset actor 0); an already-armed
    // protagonist tuple is reused without re-arming; otherwise arm item use
    // with protagonist actor 0 first; plain inspects directly.
    {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
      if ((step.pend && step.pend.type === 'minigame') || step.wait === 'gameover') {
        assert.deepEqual(before.pendingRequest ?? null, null, `${label}: no pending before the ${step.wait === 'gameover' ? 'terminal click' : 'minigame handoff'}`);
      } else {
        assert.deepEqual(before.pendingRequest ?? null, step.pend ?? null, `${label}: pending before investigate`);
      }
      if (step.mapId === 7 && step.eventId === 8 && step.wait !== 'select' && !(step.pend && step.pend.type === 'minigame')) {
        // Far-right scrolling-map hotspot: the proven world point sits past
        // the maximum camera-followed viewport interior (native x stays past
        // the canvas edge, so no edge-pixel canvas click ever starts the
        // action). The point itself is exact per product hitTest (door event 8
        // rect x323/y90/w16/h64). Deliver the identical input through the
        // native cursor path instead: an optional normal arm first
        // (protagonist actor 0), then real arrow keys put the session cursor
        // within 4px of the proven point, then one real Numpad5 confirm
        // dispatches `confirmAt` on it — the game's own "방향키로 조사"
        // scheme, no pixel involved, no oracle weakened.
        if (action.transferRow !== undefined) {
          const entry = CHARACTERS[action.transferRow];
          assert.ok(entry, `${label}: known transfer row ${action.transferRow}`);
          const slot = inventoryTypes(before).indexOf(action.use);
          assert.ok(slot >= 0, `${label}: use item ${action.use} present for inline transfer`);
          await openTransfer(ctx, ITEM_NAMES[action.use], `${label}:open`, slotIndexOf(step.inv, action.use));
          const done = await confirmTransferByRow(ctx, action.transferRow, `${label}:confirm`, [action.use, slot, entry.profile]);
          assert.deepEqual(tupleOf(done.snap), [action.use, slot, entry.profile], `${label}: inline transfer tuple`);
          ctx.record({ transferStep: label, row: action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
        } else if (action.transferred === true) {
          assert.ok(action.use !== undefined, `${label}: transferred leg requires use`);
        } else if (action.use !== undefined) {
          const slot = inventoryTypes(before).indexOf(action.use);
          assert.ok(slot >= 0, `${label}: use item ${action.use} present to arm`);
          await armItemUse(ctx, ITEM_NAMES[action.use], `${label}:arm`, [action.use, slot, 0], slotIndexOf(step.inv, action.use));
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
        for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: strict inventory after`);
        assert.deepEqual(settled.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after`);
        assertStepBanks(settled.snap, step, `${label}:after`);
        ctx.record({ inspectStep: label, via: 'cursor-confirm', afterMap: settled.snap.mapId });
        continue;
      }
      await ensureInteriorViewport(ctx, step.world, step.mapId, `${label}:view`);
      if (step.n === 210) {
        // The stair uses the down-edge event. Make contact before the
        // transfer so the subsequent key confirmation keeps the item cursor.
        const prepareTransfer = async () => {
          const entry = CHARACTERS[action.transferRow];
          assert.ok(entry, `${label}: known transfer row ${action.transferRow}`);
          assert.equal(entry.profile, 8, `${label}: row ${action.transferRow} maps to profile 8`);
          const slot = slotIndexOf([...step.inv], action.use);
          await openTransfer(ctx, ITEM_NAMES[action.use], `${label}:open`, slot);
          const done = await confirmTransferByRow(ctx, action.transferRow, `${label}:confirm`, [action.use, slot, entry.profile]);
          assert.deepEqual(tupleOf(done.snap), [action.use, slot, entry.profile], `${label}: stair transfer tuple`);
          ctx.record({ transferStep: label, row: action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
        };
        const settled = await driveEdgeToMap(ctx, step.after, label, step.mapId, { prepareConfirm: prepareTransfer });
        for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after stairs`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after stairs`);
        assert.deepEqual(settled.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after stairs`);
        assertStepBanks(settled.snap, step, `${label}:after`);
        ctx.record({ inspectStep: label, via: 'down-edge-stairs', afterMap: settled.snap.mapId });
        continue;
      }
      if (action.transferRow !== undefined) {
        if (step.pend?.type === 'gameover') {
          // Step 263 only: the terminal transferred inspect. Inline transfer
          // of item 52 to row 14 / profile 5, then the real world input
          // drains DIRECTLY into the typed gameover-3 boundary with the
          // ending14-specific noter (never through driveToIdle, which must
          // keep throwing on gameover). No sightings consumed beforehand.
          assert.equal(step.n, 263, `${label}: gameover transferRow only planned for step 263`);
          const entry = CHARACTERS[action.transferRow];
          assert.ok(entry, `${label}: known transfer row ${action.transferRow}`);
          assert.equal(entry.profile, 5, `${label}: row 14 maps to profile 5`);
          const slot = slotIndexOf([...step.inv], action.use);
          await openTransfer(ctx, ITEM_NAMES[action.use], `${label}:open`, slot);
          const done = await confirmTransferByRow(ctx, action.transferRow, `${label}:confirm`, [action.use, slot, entry.profile]);
          assert.deepEqual(tupleOf(done.snap), [action.use, slot, entry.profile], `${label}: terminal transfer tuple [52,4,5]`);
          ctx.record({ transferStep: label, row: action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
          const aim = await armedWorldPoint(ctx, `${label}:terminal-click`, step.world, step.eventId);
          ctx.record({ terminalAim: label, world: { ...aim } });
          let via = 'click';
          try {
            await clickWorld(ctx, aim, label);
          } catch (error) {
            const msg = String(error?.message ?? error);
            if (!/outside.*viewport|outside the map viewport/i.test(msg)) throw error;
            via = 'keyboard-reveal-click';
            ctx.record({ investigateFallback: label, reason: msg.slice(0, 220), world: { ...aim } });
            await navigateUntilVisible(ctx, aim, label);
            await clickWorld(ctx, aim, `${label}:revealed`);
            ctx.record({ revealedClick: label, world: { ...aim } });
          }
          const drained = await driveToGameoverBoundary(ctx, {
            label: `${label}:drain`,
            expectId: 3,
            noteSighting: noteEnding14Sighting,
          });
          for (const m of drained.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
          assert.ok(drained.endingSightings.length > 0, `${label}: visible ending14 text sighted during drain`);
          assert.ok(
            drained.endingSightings.some((s) => s.includes(ENDING14_TEXT)),
            `${label}: exact ${ENDING14_TEXT} sighted (got: ${drained.endingSightings.join('|')})`,
          );
          assert.equal(drained.snap.mapId, step.after, `${label}: after map ${step.after}`);
          assert.deepEqual(tupleOf(drained.snap), [...step.expUse], `${label}: terminal useData`);
          assert.deepEqual(inventoryTypes(drained.snap), [...step.expInv], `${label}: terminal inventory`);
          assert.deepEqual(drained.snap.pendingRequest ?? null, step.pend ?? null, `${label}: terminal pending`);
          assertStepBanks(drained.snap, step, `${label}:terminal`);
          ctx.record({ inspectStep: label, via, afterMap: drained.snap.mapId });
          terminal = drained;
          break;
        }
        // Ordinary inline transfer: steps 129 (item 31 to row 14 / profile 5)
        // and 210/232 (items 41/40 to row 24 / profile 8), then the real
        // world input investigates (ordinary, no choice).
        assert.ok(step.n === 129 || step.n === 210 || step.n === 232, `${label}: inline ordinary transferRow only planned for steps 129/210/232`);
        const entry = CHARACTERS[action.transferRow];
        assert.ok(entry, `${label}: known transfer row ${action.transferRow}`);
        const wantProfile = step.n === 129 ? 5 : 8;
        assert.equal(entry.profile, wantProfile, `${label}: row ${action.transferRow} maps to profile ${wantProfile}`);
        const slot = slotIndexOf([...step.inv], action.use);
        await openTransfer(ctx, ITEM_NAMES[action.use], `${label}:open`, slot);
        const done = await confirmTransferByRow(ctx, action.transferRow, `${label}:confirm`, [action.use, slot, entry.profile]);
        assert.deepEqual(tupleOf(done.snap), [action.use, slot, entry.profile], `${label}: inline transfer tuple`);
        ctx.record({ transferStep: label, row: action.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
      } else if (action.transferred === true) {
        assert.ok(action.use !== undefined, `${label}: transferred leg requires use`);
      } else if (action.use !== undefined) {
        const slot = slotIndexOf([...step.inv], action.use);
        if (tupleOf(before).join(',') !== [action.use, slot, 0].join(',')) {
          await armItemUse(ctx, ITEM_NAMES[action.use], `${label}:arm`, [action.use, slot, 0], slot);
        } else {
          ctx.record({ alreadyArmed: label, tuple: tupleOf(before) });
        }
      }
      const aim = await armedWorldPoint(ctx, `${label}:inspect`, step.world, step.eventId);
      const isMiniEntry = step.wait === 'minigame';
      const result = await investigateWorldLegal(ctx, {
        mapId: step.mapId,
        world: aim,
        eventId: step.eventId,
        allowMinigame: isMiniEntry,
      }, label);
      for (const m of result.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      if (isMiniEntry) {
        assert.equal(result.stopped, 'minigame', `${label}: stops at minigame handoff`);
        assert.deepEqual(result.snap.pendingRequest, step.pend, `${label}: pending minigame`);
      }
      assert.equal(result.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData after`);
      assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: strict inventory after`);
      assert.deepEqual(result.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after`);
      assertStepBanks(result.snap, step, `${label}:after`);
      ctx.record({ inspectStep: label, via: result.via, afterMap: result.snap.mapId });
    }
  }

  for (const site of ENDING14_CHOICE_SITES) {
    assert.ok(choiceTimes[site.key] !== undefined && choiceTimes[site.key] !== null, `ending14: ${site.key} choice (step ${site.n}) must have been answered`);
  }
  assert.ok(terminal, 'ending14: step-263 terminal drain must have produced the gameover boundary');

  assert.equal(terminal.snap.mapId, ENDING14_TERMINAL_MAP, 'ending14: terminal on map 31');
  assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending14: terminal pending gameover 3');
  assert.ok(
    isEnding14TerminalInventory(inventoryTypes(terminal.snap)),
    `ending14: terminal inventory exactly [42,39,50,48,52] (got [${inventoryTypes(terminal.snap)}])`,
  );
  assert.ok(
    isEnding14TerminalBanks(terminal.snap.switches),
    'ending14: terminal quest/event banks equal the model-verified banks',
  );

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, matching current
  // inspector, plus one actual successful current paint receipt bound to
  // the same-observation identity. The retired offer travels only as a
  // canary (it must stay invisible); no heading/offer is ever required.
  // Observed only — never clicked.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending14-terminal', {
    expectId: 3, mapId: ENDING14_TERMINAL_MAP, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending14: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending14: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending14: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending14: terminal pending request');
  assert.ok(
    isEnding14TerminalReady(terminalUi),
    `ending14: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending14-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending14-terminal-gameover3-ending14', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 31'), 'ending14: inspector shows map 31');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending14: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [2,64,0] (ending-14 mask 64 in byte 1 newly set, ending 1 in
  // byte 0 retained; any extra bit changes a byte value and fails the exact
  // comparison). The runner's own context.storageState remains authoritative
  // for the final evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending14: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending14: end profile parses');
  assert.equal(isEnding14ProfileEnvelope(storeAfter.value), true, 'ending14: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [2, 64, 0], `ending14: endings are [2,64,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.equal((storeAfter.value.endings[1] & 64), 64, 'ending14: ending-14 bit (mask 64, byte 1) set');
  assert.equal((storeAfter.value.endings[0] & 2), 2, 'ending14: ending-1 bit (mask 2, byte 0) retained');
  assert.ok(
    isEnding14OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending14: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending14-terminal-gameover3-ending14',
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
  const { stable: titleStable } = await awaitEnding14TitleDestination(ctx, 'ending14-title', {});
  // Completion evidence from the current read-only seam: the early proven
  // GO3 receipt stays as the anchor while the actual latest exposed receipt
  // must be the same owner's monotonic phase-9 completion (the rolling
  // last-10 window legitimately drops the early anchor). Missing/foreign/
  // regressed finals or a lingering owner fail.
  const seam = await readEnding14CompletionSeam(page);
  assert.ok(
    isEnding14CompletionRetained(seam, terminalUi.receipt),
    `ending14: monotonic phase-9 completion from the GO3 owner at the title destination (identityPresent=${seam.identityPresent} receipts=${Array.isArray(seam.receipts) ? seam.receipts.length : 'none'})`,
  );
  const latestReceipt = latestEnding14CompletionReceipt(seam);
  await checkpointShot(ctx, 'ending14-title-destination');
  const tDestination = Date.now();
  ctx.record({ traceStep: 'fresh-ending14-title-destination', t: tDestination });
  // Verbatim CURRENT final readback: the retained GO3 site text from the
  // currently observed inspector text (the exact text the unchanged runner
  // re-reads at cleanup; non-announced hook, never #status text). The early
  // `"wait": "gameover"` paint readback is preserved separately below and
  // never reused as the final readback.
  const readback = ending14DestinationReadback(seam);

  // Profile storage preserved THROUGH the automatic destination: exact v1
  // envelope, endings still exactly [2,64,0], options still the actually
  // observed intermediate five. Read-only; any reset/truncation fails.
  const storeFinal = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeFinal.present, true, 'ending14: profile persisted through the title destination');
  assert.equal(storeFinal.parseError ?? null, null, 'ending14: destination profile parses');
  assert.equal(isEnding14ProfileEnvelope(storeFinal.value), true, 'ending14: destination profile is the exact v1 envelope');
  assert.deepEqual(storeFinal.value?.endings, [2, 64, 0], `ending14: destination endings are [2,64,0] (got ${JSON.stringify(storeFinal.value?.endings)})`);
  assert.ok(
    isEnding14OptionsPreserved(storeMid.value?.options, storeFinal.value?.options),
    'ending14: five options preserved through the title destination (actual vs actual)',
  );
  ctx.record({
    caseStep: 'ending14-title-destination',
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
    { step: 'fresh-ending14-auto-newcycle', t: tAutoNewcycle },
    ...ENDING14_CHOICE_SITES.map((site) => ({ step: traceStepFor(site), t: choiceTimes[site.key] })),
    { step: 'fresh-ending14-terminal-gameover3-ending14', t: tTerminal },
    { step: 'fresh-ending14-title-destination', t: tDestination },
  ];
  const evidence = buildEnding14Evidence({
    trace,
    readback,
    sighting: terminal.endingSightings.find((s) => s.includes(ENDING14_TEXT)) ?? null,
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
