/** Fresh chained ending11 route (SCENARIOS owner, tracked).
 *
 * Second-cycle continuation after the caller's earned fresh-ending1 prefix:
 * 174 authored MODEL actions (steps 1..174 of
 * `.analysis/claude/routes/ending-11.json`, hand-copied frozen into
 * `tests/headless/fresh-ending11-data.mjs`; no runtime `.analysis` read)
 * through maps 0..26, 101..104, 108, 109, 111..113, 115 with thirteen exact
 * choices, six real minigames (wall 0, steam 1, slide 2, slate 3, lock 931,
 * lock 415) and the typed gameover-3 terminal on map 108 with the exact
 * visible `엔딩11 [어긋난 칼날]` sighting and profile `[2,0,0]` -> `[2,8,0]`.
 *
 * Terminal site (model-verified): M108/F1 byte 155 op54[11], game-over kind 3,
 * ending text `}엔딩11 [어긋난 칼날]&`, full quest bank
 * [5,17,4,4,4,68,20,16,64] and the 25-byte event bank below.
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
  waitForInventoryNames,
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
import { ENDING11_ROUTE } from './fresh-ending11-data.mjs';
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

/** Exact ending11 fullscreen text (M108 text `}엔딩11 [어긋난 칼날]&`). */
export const ENDING11_TEXT = '엔딩11 [어긋난 칼날]';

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
export const TALK_CHOICE_LABELS = Object.freeze(['이야기한다', '이야기하지 않는다']);
export const TALK_CHOICE_PICK = '이야기한다';

/** Step-114 actual M18/F5 choice (body 13); first pick, chains to step 115. */
export const PRESS_CHOICE_LABELS = Object.freeze(['눌러 보았다', '가만 두었다']);
export const PRESS_CHOICE_PICK = '눌러 보았다';

/** Step-115 actual M17/F4 choice (body 6); second pick. */
export const FOLLOW_CHOICE_LABELS = Object.freeze(['따라간다', '잠깐만..']);
export const FOLLOW_CHOICE_PICK = '잠깐만..';

/** Step-157 actual M24/F6 choice (body 24); first pick. */
export const CULPRIT2_CHOICE_LABELS = Object.freeze(['범인은 외부인', '범인은 셋중에', '범인은 죽었다']);
export const CULPRIT2_CHOICE_PICK = '범인은 외부인';

/** Step-172 actual M109/F0 choice (body 15); first pick. */
export const ELBOW_CHOICE_LABELS = Object.freeze(['팔꿈치로 공격한다', '무기로 공격한다']);
export const ELBOW_CHOICE_PICK = '팔꿈치로 공격한다';

/** Step-174 actual M26/F5 choice (body 17); second pick -> GO kind 3. */
export const LEAD_CHOICE_LABELS = Object.freeze(['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
export const LEAD_CHOICE_PICK = '선호를 앞세웠다';

/** Retired manual offer text (canary, never a requirement): while visible the
 * terminal observation keeps failing, so an old-host paint can never resolve. */
export const RETIRED_OFFER_CANARY = '메뉴로';

/** Terminal map for ending 11 (kind-3 GO site). */
export const ENDING11_TERMINAL_MAP = 108;

/** Declared chained-route default run budget: the full ending1 prefix
 * (~30min) plus the real automatic next-cycle entry and the 174-step ending11
 * second-cycle route (139 more browser actions than the 35-step ending3
 * chain, with six real minigames across maps 0..26/101..104/108/109/111..113/115). */
export const ENDING11_CHAIN_TIMEOUT_MS = 2_400_000;

/**
 * MODEL handoff identity (authored copy, no runtime `.analysis` read).
 * `sourceCommit` is the model source commit; the 155-action ending-1 prefix
 * is played by the browser, steps 1..174 below are the new second cycle.
 */
export const ENDING11_HANDOFF_META = Object.freeze({
  sourceCommit: '0f7831719b7776a287388afe322271d6bbd14fdf',
  steps: 174,
  prefixActions: 155,
  plannedTerminal: Object.freeze({
    mapId: 108,
    funcId: 1,
    byteOffset: 155,
    opcode: 54,
    operands: Object.freeze([11]),
    gameoverKind: 3,
    endingId: 11,
    profileBefore: Object.freeze([2, 0, 0]),
    profileAfter: Object.freeze([2, 8, 0]),
    sourceChain: 'M26 inspect -> M109 elbow choice -> M26 inspect -> M26 lead choice -> op54[11] + GO kind 3',
  }),
});

/**
 * The thirteen blocking-choice answer sites (hand-copied from the handoff
 * `choices[]`; no runtime `.analysis` dependency). `n` is the ANSWER step;
 * the matching to-select investigate is the immediately preceding route step
 * (except step 115, reached by answering step 114 first). `traceKey` names
 * the recorded trace step for the runner evidence gate.
 */
export const ENDING11_CHOICE_SITES = Object.freeze([
  Object.freeze({ n: 4, key: 'dream', mapId: 0, funcId: 21, pc: 23, body: 64, labels: DREAM_REALITY_LABELS, pick: 1 }),
  Object.freeze({ n: 30, key: 'method', mapId: 101, funcId: 0, pc: 55, body: 22, labels: METHOD_TRACE_LABELS, pick: 0 }),
  Object.freeze({ n: 38, key: 'wait', mapId: 4, funcId: 23, pc: 28, body: 57, labels: WAIT_MOVE_LABELS, pick: 0 }),
  Object.freeze({ n: 54, key: 'pillar', mapId: 10, funcId: 3, pc: 22, body: 19, labels: PILLAR_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 81, key: 'culprit', mapId: 9, funcId: 16, pc: 20, body: 28, labels: CULPRIT_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 85, key: 'believe', mapId: 102, funcId: 0, pc: 30, body: 19, labels: BELIEVE_CHOICE_LABELS, pick: 1 }),
  Object.freeze({ n: 98, key: 'bind', mapId: 112, funcId: 1, pc: 41, body: 52, labels: BIND_CHOICE_LABELS, pick: 1 }),
  Object.freeze({ n: 100, key: 'talk', mapId: 113, funcId: 0, pc: 15, body: 12, labels: TALK_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 114, key: 'press', mapId: 18, funcId: 5, pc: 4, body: 13, labels: PRESS_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 115, key: 'follow', mapId: 17, funcId: 4, pc: 11, body: 6, labels: FOLLOW_CHOICE_LABELS, pick: 1 }),
  Object.freeze({ n: 157, key: 'culprit2', mapId: 24, funcId: 6, pc: 31, body: 24, labels: CULPRIT2_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 172, key: 'elbow', mapId: 109, funcId: 0, pc: 32, body: 15, labels: ELBOW_CHOICE_LABELS, pick: 0 }),
  Object.freeze({ n: 174, key: 'lead', mapId: 26, funcId: 5, pc: 4, body: 17, labels: LEAD_CHOICE_LABELS, pick: 1 }),
]);

/** Terminal bank oracles (model-verified full banks, asserted live). */
export const ENDING11_TERMINAL_QUEST = Object.freeze([5, 17, 4, 4, 4, 68, 20, 16, 64]);
export const ENDING11_TERMINAL_EVENTS = Object.freeze([
  222, 255, 127, 254, 255, 255, 79, 255, 243, 255, 255, 255, 255,
  160, 255, 33, 146, 1, 0, 192, 15, 2, 0, 128, 10,
]);

/** Wall minigame (ID0): six regions, 15 hits each (90 real clicks). */
export const MINI0_REGIONS = Object.freeze([0, 1, 2, 3, 4, 5]);
export const MINI0_HITS_PER_REGION = 15;

/** Steam minigame (ID1) holds: model regions [0,1,2,5], 1600ms each. */
export const MINI1_HOLDS = Object.freeze([
  Object.freeze({ index: 0, ms: 1600 }),
  Object.freeze({ index: 1, ms: 1600 }),
  Object.freeze({ index: 2, ms: 1600 }),
  Object.freeze({ index: 5, ms: 1600 }),
]);

/** Sliding-puzzle minigame (ID2) cells (model-verified order). */
export const MINI2_CELLS = Object.freeze([7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8]);

/** Slate minigame (ID3) layers (model-verified moves). */
export const MINI3_LAYERS = Object.freeze([
  Object.freeze({ layer: 0, left: 77, up: 103 }),
  Object.freeze({ layer: 1, left: 69, up: 95 }),
  Object.freeze({ layer: 2, left: 23, up: 49 }),
]);

/** Digit-lock minigame (ID4) edits -> answer 931 (model-verified). */
export const MINI4_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'down', count: 1 }),
  Object.freeze({ index: 1, dir: 'up', count: 3 }),
  Object.freeze({ index: 2, dir: 'up', count: 1 }),
]);
export const MINI4_ANSWER = Object.freeze([9, 3, 1]);

/** Digit-lock minigame (ID6) edits -> answer 415 (model-verified). */
export const MINI6_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'up', count: 4 }),
  Object.freeze({ index: 1, dir: 'up', count: 1 }),
  Object.freeze({ index: 2, dir: 'up', count: 5 }),
]);
export const MINI6_ANSWER = Object.freeze([4, 1, 5]);

/**
 * Pure choice-site lookup (testable): the answer site for route step n, or
 * null when n answers no blocking choice. A wrong/unknown n is null, never
 * a pass.
 */
export function ending11ChoiceSite(n) {
  return ENDING11_CHOICE_SITES.find((s) => s.n === n) ?? null;
}

/**
 * Record one visible ending11-text sighting with duplicate suppression.
 * Pure (testable): keyed on the EXACT title `엔딩11 [어긋난 칼날]`. A bare
 * `엔딩11` substring would also admit wrong-title lines and `엔딩110`; the
 * bracketed full title rejects both. Slicing to the 120-char evidence key
 * and dedup are preserved.
 */
export function noteEnding11Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩11 \[어긋난 칼날\]/);
}

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * source body text id. A missing select or a wrong body is false, never a pass.
 */
export function isEnding11ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure terminal-inventory check (testable): the model records terminal
 * inventory [42] (the independently decoded tail performs no inventory write
 * after the step-174 choice), so exactly ordered [42] at the terminal is
 * required. Extras, duplicates, or reorderings are false, never a pass.
 */
export function isEnding11TerminalInventory(types) {
  return Array.isArray(types) && types.length === 1 && types[0] === 42;
}

/**
 * Pure receipt check (testable): delegates to the maintained native
 * paint-receipt contract in routes.mjs. Wrong/empty pending, negative
 * revision, foreign generation/sessionToken/request/occurrence, missing
 * paintedAt, zero/failed paint, stale serials, wrong-kind, and map/wait
 * mismatches all fail; a missing receipt fails.
 */
export function isEnding11ReceiptCurrent(receipt, live) {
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
 * Pure ending11 terminal readiness (testable): fixed to the M108 / kind 3
 * site. Requires an ACTUALLY VISIBLE `#game` canvas, the hidden obsolete
 * generic panel with ZERO manual buttons, map 108 / wait gameover, the exact
 * pending `{type:gameover,id:3}` request, and one actual successful current
 * paint receipt validated against the same-observation identity (kind 3,
 * map 108, wait gameover). Old-host shapes (visible panel / heading / offer
 * button), missing or stale receipts all fail; no heading/offer is ever
 * required.
 */
export function isEnding11TerminalReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.mapId !== ENDING11_TERMINAL_MAP) return false;
  return isTerminalGameoverKindReady(ui, { expectId: 3, mapId: ENDING11_TERMINAL_MAP });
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
export const ENDING11_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);

/**
 * Automatic GO3→title resolution bound: same automatic-transition class as
 * the existing chain routes (60000ms). The typed GO completion drain runs on
 * the frame loop after the paint boundary releases, then
 * `backToTitle({ mainMenu: true })` mounts the MAIN rows.
 */
export const ENDING11_TITLE_TIMEOUT_MS = 60_000;

/** Stable re-observation dwell after the first title sighting. */
export const ENDING11_TITLE_STABLE_MS = 1_000;

/**
 * Stored profile envelope contract (`src/storage/profile.js` +
 * `src/platform/classic/profile.js`): `{ format: 'roomofprey-profile-v1', version: 1,
 * options: int[5], endings: u8[3] }`. Read-only shape checks only; the
 * route never migrates, writes, or supports legacy opaque tails.
 */
export const ENDING11_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING11_PROFILE_VERSION = 1;
export const ENDING11_PROFILE_OPTIONS = 5;
export const ENDING11_PROFILE_ENDINGS = 3;

/**
 * Pure MAIN-title destination check (testable): the actual five MAIN
 * rows are mounted (the #status line carries no title sentence). Splash-only,
 * pending-terminal, wrong-destination, and missing-menu states are false,
 * never a pass.
 */
export function isEnding11TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING11_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

/**
 * Pure stored-profile envelope check (testable): exact current format and
 * version, five integer options, three u8 ending bytes. Missing/truncated
 * options, unknown fields shapes, and legacy unenveloped tails are false.
 */
export function isEnding11ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING11_PROFILE_FORMAT) return false;
  if (value.version !== ENDING11_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING11_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING11_PROFILE_ENDINGS) return false;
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
export function isEnding11OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING11_PROFILE_OPTIONS || afterOptions.length !== ENDING11_PROFILE_OPTIONS) return false;
  if (!beforeOptions.every((v) => Number.isInteger(v))) return false;
  if (!afterOptions.every((v) => Number.isInteger(v))) return false;
  return beforeOptions.every((v, i) => v === afterOptions[i]);
}

/**
 * Pure ending-11 bank transition over the 3-byte profile bank (testable):
 * `beforeBytes`/`afterBytes` are the observed `[b0,b1,b2]` banks. Accepts
 * ONLY the exact `[2,0,0]` -> `[2,8,0]` transition (ending-11 mask 8 newly
 * set in byte 1, ending-1 mask 2 retained in byte 0). Returns { ok:true } or
 * { ok:false, reason }.
 */
export function isEnding11ProfileTransition(beforeBytes, afterBytes) {
  const valid = (bank) => (
    Array.isArray(bank) && bank.length === 3
    && bank.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
  );
  if (!valid(beforeBytes)) return { ok: false, reason: 'start bank is not 3 u8 bytes' };
  if (!valid(afterBytes)) return { ok: false, reason: 'end bank is not 3 u8 bytes' };
  if (beforeBytes[0] !== 2 || beforeBytes[1] !== 0 || beforeBytes[2] !== 0) {
    return { ok: false, reason: `start bank [${beforeBytes}] is not [2,0,0]` };
  }
  if (afterBytes[0] !== 2 || afterBytes[1] !== 8 || afterBytes[2] !== 0) {
    return { ok: false, reason: `end bank [${afterBytes}] is not [2,8,0]` };
  }
  if ((afterBytes[1] & 8) !== 8) return { ok: false, reason: 'ending-11 bit (mask 8) not set at end' };
  if ((beforeBytes[1] & 8) !== 0) return { ok: false, reason: 'ending-11 bit already set at start (preloaded unlock)' };
  return { ok: true };
}

/**
 * Read the title-completion seam (observation only, never a driver): the
 * host status, the actually mounted native title-menu controls, the exact
 * first-`pre` inspector text the unchanged runner matches the final
 * readback against, plus the read-only terminal receipts/identity pres
 * where the seam provides them. Never clicks, resolves, or mutates.
 */
export async function readEnding11CompletionSeam(page) {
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
export const ENDING11_FINAL_NATIVE_STATE = 9;

/**
 * Pure completion-retention check (testable): the MAIN title destination is
 * observed, the read-only seam exposes an actual latest completion receipt
 * from the SAME immutable owner as the early anchor (family gameover, kind
 * 3, map 108, wait gameover, exact pending gameover3, identical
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
export function isEnding11CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding11TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== ENDING11_TERMINAL_MAP) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING11_FINAL_NATIVE_STATE) return false;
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
export function latestEnding11CompletionReceipt(seam) {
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
export function ending11DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending11: completion seam required for the final readback');
  assert.ok(isEnding11TitleDestination(seam), 'ending11: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 108'),
    'ending11: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending11: final readback needs the retained GO3 kind in the current inspector text',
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
export async function awaitEnding11TitleDestination(ctx, label, {
  timeoutMs = ENDING11_TITLE_TIMEOUT_MS,
  stableMs = ENDING11_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding11CompletionSeam(page);
    if (isEnding11TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding11CompletionSeam(page);
  assert.ok(
    isEnding11TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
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
 * Pure ending11 evidence builder (testable): constructs the single runner
 * `endingEvidence` entry for ending 11 and enforces the exact contract bits
 * that the runner re-validates independently. Throws (never a pass) when:
 * the trace has fewer than 2 steps, a step is empty, timestamps regress,
 * the readback is not the retained GO3 site text, the sighting misses the
 * exact ending11 title, or the bank
 * transition is not exactly `[2,0,0]` -> `[2,8,0]` (ending-11 mask 8 newly
 * set in byte 1, ending-1 mask 2 retained in byte 0).
 */
export function buildEnding11Evidence({
  trace, readback, sighting, receipt, identity, latest, destination,
  beforeEndings, afterEndings,
}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending11: evidence trace needs >= 2 steps');
  for (const entry of trace) {
    assert.ok(entry && typeof entry.step === 'string' && entry.step.length > 0, 'ending11: trace step non-empty');
    assert.ok(Number.isFinite(entry.t), 'ending11: trace timestamp finite');
  }
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i].t >= trace[i - 1].t, 'ending11: trace timestamps non-decreasing');
  }
  // S06-V02/S15-01/S17-01: the readback is the retained GO3 site text
  // (non-announced hook); both site markers must be present.
  assert.ok(
    typeof readback === 'string' && readback.includes('"mapId": 108') && readback.includes('"kind": 3'),
    'ending11: readback must be the retained GO3 site text',
  );
  assert.ok(
    typeof sighting === 'string' && sighting.includes(ENDING11_TEXT),
    'ending11: sighting must carry the exact ending11 title',
  );
  const transition = isEnding11ProfileTransition(beforeEndings, afterEndings);
  assert.equal(transition.ok, true, `ending11: bank [2,0,0] -> [2,8,0] (${transition.reason ?? 'ok'})`);
  return {
    ending: 11,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real thirteen-choice second-cycle route to ending11 and the automatic GO3 return to the MAIN title',
      trace: trace.map((entry) => ({ step: entry.step, t: entry.t })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending11',
      gameover: {
        mapId: ENDING11_TERMINAL_MAP,
        pending: { type: 'gameover', id: 3 },
        sighting,
        receipt,
        identity,
        anchor: receipt,
        latest,
      },
      destination: { status: destination.status, controls: [...destination.controls] },
    },
    store: {
      // No declared before/after bytes: the runner derives the claimed bit
      // transition from its own before/after storage snapshots (absent key
      // at start means unset; a declared `before` can never match an
      // absent key). Same shape as the proven ending4 evidence.
      key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 8,
    },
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

/** Assert panel names match expected types in order (real UI proof). */
async function assertInventoryNames(page, expectedTypes, label) {
  await waitForInventoryNames(page, expectedTypes.map((t) => ITEM_NAMES[t]), `${label}: panel names`);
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
 * Play the wall minigame (ID0) through the canonical native-key wall driver
 * (one observed hit per key, so the intentional one-DOWN-per-render policy is
 * never raced), then keep the existing instruction/result/room-state
 * assertions and settle to idle. Never 나가기/Escape: native ID0 has no cancel
 * path.
 */
async function playMini0Wall(ctx, label, step) {
  const { page } = ctx;
  await requireMinigamePanel(ctx, label);
  const mgText = await minigameText(page);
  assert.match(mgText, /약한 벽을 망치로 부수고 탈출하라/, `instruction shown (got: ${mgText})`);
  await minigameConfirm(ctx, `${label}:instructions`);
  await checkpointShot(ctx, 'fe11-mini0-interaction');
  ctx.record({ caseStep: 'mini0-interaction' });
  const successText = await breakWallMini0(ctx, label);
  await checkpointShot(ctx, 'fe11-mini0-success');
  ctx.record({ caseStep: 'mini0-success', text: successText });
  await minigameConfirm(ctx, `${label}:result`);
  await awaitMinigameClose(ctx, label);
  const settled = await driveToIdle(ctx, { label: `${label}:settle`, timeoutMs: 300000 });
  assert.ok(snapshotIdle(settled.snap), `${label}: settles to idle`);
  assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
  assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini0`);
  await assertInventoryNames(page, step.expInv, label);
  assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini0`);
  assertStepBanks(settled.snap, step, `${label}:after`);
  return settled;
}

/**
 * Run the fresh ending11 second-cycle continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-11 evidence metadata for the case
 *   wrapper to register (no registration here).
 */
export async function runFreshEnding11(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding11: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding11: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;

  // Prefix: the caller's existing, unchanged, strict fresh-ending1 run, once,
  // in this SAME page/context. Its intermediate artifacts stay recorded; only
  // ending 11 is claimed below (the caller's own case proves ending 1).
  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding11: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  // Intermediate gate: the real ending1 terminal must have persisted the
  // full profile envelope before the next cycle is observed (read-only
  // observation): exact v1 format/version, actual observed options[5]
  // recorded for later preservation comparison, endings exactly [2,0,0].
  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending11: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending11: intermediate profile parses');
  assert.equal(isEnding11ProfileEnvelope(storeMid.value), true, 'ending11: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [2, 0, 0], 'ending11: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending11-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  // Native automatic next-cycle entry: the successful GO1 paint transitions
  // to M105 by itself. No manual `새로운 시작 (2주차)` button exists on this
  // path and none is clicked here.
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending11:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending11: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending11: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending11: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding11ProfileEnvelope(storeCycle.value), true, 'ending11: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [2, 0, 0], 'ending11: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding11OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending11: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending11-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending11-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  // Normal next-cycle opening drain: 105->106->0 to room idle. Ordinary
  // driveToIdle still rejects unexpected gameovers/selects/minigames.
  const opening = await driveToIdle(ctx, { label: 'ending11-opening-settle' });
  for (const m of opening.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(opening.mapsSeen.includes(105), `ending11: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending11: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending11: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending11: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending11-map0-idle');
  ctx.record({ caseStep: 'ending11-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const choiceTimes = {};
  const traceStepFor = (site) => `fresh-ending11-choice-${site.key}`;
  let lastMap = 0;

  for (let i = 0; i < ENDING11_ROUTE.length; i++) {
    const step = ENDING11_ROUTE[i];
    const label = `fe11-${step.n}`;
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
      await checkpointShot(ctx, `fe11-map${settled.snap.mapId}-step${step.n}`);
      lastMap = settled.snap.mapId;
      ctx.record({ edgeStep: label, afterMap: settled.snap.mapId });
      continue;
    }
    if (action.clear === true) {
      // Legitimate 사용 해제: the still-selected slate43 must not be
      // carried into the lock inspection.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before clear`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before clear`);
      await clearUseViaEscape(ctx, label);
      const after = await needSnapshot(page, `${label}:after`);
      assert.deepEqual(tupleOf(after), [...step.expUse], `${label}: useData cleared`);
      assert.deepEqual(inventoryTypes(after), [...step.expInv], `${label}: inventory kept`);
      assert.equal(after.mapId, step.after, `${label}: after map ${step.after}`);
      assertStepBanks(after, step, `${label}:after`);
      ctx.record({ clearStep: label, useData: tupleOf(after) });
      continue;
    }
    if (action.mini !== undefined) {
      // Real minigame play with the real rAF clock; the shared gas timer
      // keeps running and is never paused here.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: minigame ${action.mini} on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before mini${action.mini}`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before mini${action.mini}`);
      if (action.mini === 0) {
        const settled = await playMini0Wall(ctx, label, step);
        for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        lastMap = settled.snap.mapId;
        ctx.record({ miniStep: label, mini: 0, afterMap: settled.snap.mapId });
        continue;
      }
      if (action.mini === 1) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /뜨거운 김을 쐬어/, `${label}: steam instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini1Steam(ctx, label, { holds: [...MINI1_HOLDS] });
        await minigameConfirm(ctx, `${label}:result`);
        await awaitMinigameClose(ctx, label);
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        assert.ok(snapshotIdle(settled.snap), `${label}: settles to idle`);
        assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini1`);
        await assertInventoryNames(page, step.expInv, label);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini1`);
        assertStepBanks(settled.snap, step, `${label}:after`);
        await checkpointShot(ctx, `fe11-mini1-success`);
        for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        lastMap = settled.snap.mapId;
        ctx.record({ miniStep: label, mini: 1, afterMap: settled.snap.mapId });
        continue;
      }
      if (action.mini === 2) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /흩어진 블[록럭]을 순서대로 배열하라/, `${label}: slide instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini2Slide(ctx, label, { cells: [...MINI2_CELLS] });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        assert.ok(snapshotIdle(settled.snap), `${label}: settles to idle`);
        assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini2`);
        await assertInventoryNames(page, step.expInv, label);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini2`);
        assertStepBanks(settled.snap, step, `${label}:after`);
        await checkpointShot(ctx, `fe11-mini2-success`);
        for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        lastMap = settled.snap.mapId;
        ctx.record({ miniStep: label, mini: 2, afterMap: settled.snap.mapId });
        continue;
      }
      if (action.mini === 3) {
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /문장 안에 숨겨진 힌트를 찾아라/, `${label}: slate instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveMini3Slate(ctx, label, { layers: MINI3_LAYERS.map((l) => ({ ...l })) });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        assert.ok(snapshotIdle(settled.snap), `${label}: settles to idle`);
        assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after mini3`);
        await assertInventoryNames(page, step.expInv, label);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after mini3`);
        assertStepBanks(settled.snap, step, `${label}:after`);
        await checkpointShot(ctx, `fe11-mini3-return`);
        for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        lastMap = settled.snap.mapId;
        ctx.record({ miniStep: label, mini: 3, afterMap: settled.snap.mapId });
        continue;
      }
      if (action.mini === 4 || action.mini === 6) {
        const id = action.mini;
        const edits = id === 4
          ? MINI4_EDITS.map((e) => ({ ...e }))
          : MINI6_EDITS.map((e) => ({ ...e }));
        const answer = [...(id === 4 ? MINI4_ANSWER : MINI6_ANSWER)];
        await requireMinigamePanel(ctx, label);
        assert.match(await minigameText(page), /세 ?자리 숫자로 된 암호를 입력하라/, `${label}: lock instruction`);
        await minigameConfirm(ctx, `${label}:instructions`);
        await driveLockDigits(ctx, label, { edits, answer });
        const settled = await driveToIdle(ctx, { label: `${label}:settle` });
        assert.ok(snapshotIdle(settled.snap), `${label}: settles to idle`);
        assert.equal(settled.snap.mapId, step.after, `${label}: after map ${step.after}`);
        assert.deepEqual(inventoryTypes(settled.snap), [...step.expInv], `${label}: inventory after lock${id}`);
        await assertInventoryNames(page, step.expInv, label);
        assert.deepEqual(tupleOf(settled.snap), [...step.expUse], `${label}: useData after lock${id}`);
        assertStepBanks(settled.snap, step, `${label}:after`);
        await checkpointShot(ctx, `fe11-lock${id}-success`);
        for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        lastMap = settled.snap.mapId;
        ctx.record({ miniStep: label, mini: id, answer, afterMap: settled.snap.mapId });
        continue;
      }
      throw new Error(`${label}: unknown minigame id ${action.mini} (only 0/1/2/3/4/6 are routed)`);
    }
    if (action.choice !== undefined) {
      throw new Error(`${label}: choice answer without its to-select investigate (pairing broken at step ${step.n})`);
    }

    // World inspect (plain, normal use, transferred use, or inline transferRow).
    // To-select steps stop at an explicit blocking choice whose answer is the
    // immediately following route step; minigame entries stop at the typed
    // handoff; anything else must settle to idle. Unexpected waits throw loudly.
    assert.ok(action.inspect !== undefined, `${label}: unknown action ${JSON.stringify(action)}`);
    if (step.wait === 'select') {
      const answer = ENDING11_ROUTE[i + 1];
      assert.ok(answer && answer.action?.choice !== undefined, `${label}: to-select step needs the following choice answer`);
      const site = ending11ChoiceSite(answer.n);
      assert.ok(site, `${label}: known choice site for answer step ${answer.n}`);
      assert.equal(answer.action.choice, site.pick, `${label}: model pick matches site pick`);
      assert.deepEqual([...answer.select.labels], [...site.labels], `${label}: exact answer labels`);
      assert.equal(answer.select.body, site.body, `${label}: answer body ${site.body}`);
      assert.ok(step.select, `${label}: to-select step carries the select identity`);
      assert.deepEqual([...step.select.labels], [...site.labels], `${label}: exact to-select labels`);
      assert.equal(step.select.body, site.body, `${label}: to-select body ${site.body}`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
      if (action.transferRow !== undefined) {
        // Step 37 only: inline transfer of item 16 to row 20 / profile 7,
        // then the real world input stops at the choice.
        assert.equal(step.n, 37, `${label}: inline transferRow to-select only planned for step 37`);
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
      const aim = await armedWorldPoint(ctx, `${label}:to-select`, step.world, step.eventId);
      const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: aim, eventId: step.eventId }, `${label}:to-select`);
      for (const m of choice.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
      assert.equal(choice.snap.mapId, site.mapId, `${label}: choice waits on map ${site.mapId}`);
      assert.equal(choice.snap.funcId, site.funcId, `${label}: choice func ${site.funcId}`);
      assert.equal(choice.snap.pc, site.pc, `${label}: choice pc ${site.pc}`);
      assert.ok(
        isEnding11ChoiceBody(choice.snap.select, site.body),
        `${label}: choice body ${site.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
      );
      assert.deepEqual(
        (choice.snap.select?.options ?? []).map((o) => o.labelText),
        servedChoiceLabels(choice.snap.mapId, [...site.labels]),
        `${label}: exact live choice labels`,
      );
      assert.deepEqual(inventoryTypes(choice.snap), [...step.expInv], `${label}: choice-stop inventory`);
      assert.deepEqual(tupleOf(choice.snap), [...step.expUse], `${label}: choice-stop useData`);
      assert.deepEqual(choice.snap.pendingRequest ?? null, step.pend ?? null, `${label}: choice-stop pending`);
      assertStepBanks(choice.snap, step, `${label}:select-stop`);
      const picked = site.labels[site.pick];
      const { tChoice } = await chooseExactOption(ctx, `${label}:choice`, {
        expectLabels: [...site.labels],
        pickText: picked,
      });
      choiceTimes[site.key] = tChoice;
      ctx.record({ traceStep: traceStepFor(site), t: tChoice });
      ctx.record({ choiceStep: label, picked, site: site.key });
      if (answer.n === 174) {
        // Terminal answer: the real final input drains DIRECTLY into the
        // typed gameover-3 boundary below (never through driveToIdle, which
        // must keep throwing on gameover). No sightings consumed beforehand.
        i += 1;
        break;
      }
      if (answer.wait === 'select') {
        // Step 114 only: the answer runs to the NEXT blocking choice
        // (step 115). Drain with real inputs, then answer the follow-up
        // choice the same way.
        assert.equal(answer.n, 114, `${label}: chained select only planned after step 114`);
        const followUp = ENDING11_ROUTE[i + 2];
        assert.ok(followUp && followUp.n === 115, `${label}: step 115 follows the chained select`);
        const site115 = ending11ChoiceSite(115);
        assert.ok(site115, `${label}: known choice site 115`);
        assert.equal(followUp.action.choice, site115.pick, `${label}: model pick matches site 115 pick`);
        const drained = await drainToSelectChoice(ctx, `${label}:to-follow-select`);
        for (const m of drained.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.equal(drained.snap.mapId, site115.mapId, `${label}: follow-up choice on map ${site115.mapId}`);
        assert.equal(drained.snap.funcId, site115.funcId, `${label}: follow-up choice func ${site115.funcId}`);
        assert.equal(drained.snap.pc, site115.pc, `${label}: follow-up choice pc ${site115.pc}`);
        assert.ok(
          isEnding11ChoiceBody(drained.snap.select, site115.body),
          `${label}: follow-up choice body ${site115.body} (got ${drained.snap.select?.bodyTextId ?? 'missing'})`,
        );
        assert.deepEqual(
          (drained.snap.select?.options ?? []).map((o) => o.labelText),
          servedChoiceLabels(drained.snap.mapId, [...site115.labels]),
          `${label}: exact live follow-up labels`,
        );
        assert.deepEqual(inventoryTypes(drained.snap), [...followUp.inv], `${label}: follow-up-stop inventory`);
        assert.deepEqual(tupleOf(drained.snap), [...followUp.useBefore], `${label}: follow-up-stop useData`);
        assertStepBanks(drained.snap, followUp, `${label}:follow-up-stop`);
        const picked115 = site115.labels[site115.pick];
        const answered115 = await chooseExactOption(ctx, `${label}:follow-up-choice`, {
          expectLabels: [...site115.labels],
          pickText: picked115,
        });
        choiceTimes[site115.key] = answered115.tChoice;
        ctx.record({ traceStep: traceStepFor(site115), t: answered115.tChoice });
        ctx.record({ choiceStep: `${label}:follow-up`, picked: picked115, site: site115.key });
        const settled115 = await driveToIdle(ctx, { label: `${label}:follow-up-settle` });
        for (const m of settled115.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        assert.equal(settled115.snap.mapId, followUp.after, `${label}: after map ${followUp.after}`);
        assert.deepEqual(inventoryTypes(settled115.snap), [...followUp.expInv], `${label}: strict inventory after follow-up`);
        assert.deepEqual(tupleOf(settled115.snap), [...followUp.expUse], `${label}: useData after follow-up`);
        assertStepBanks(settled115.snap, followUp, `${label}:after-follow-up`);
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
    // normal arm afterwards, which would reset actor 0); normal use arms
    // protagonist actor 0 first; plain inspects directly.
    {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.useBefore], `${label}: useData before investigate`);
      // NOTE: no pending-before oracle here: the model's `pend` describes
      // the AFTER state (a minigame entry only gains its pending request
      // through the investigation below). The after-state assert below and
      // the handoff branch above both check it.
      if (action.transferRow !== undefined) {
        // Step 129 only: inline transfer of item 31 to row 14 / profile 5,
        // then the real world input settles to idle.
        assert.equal(step.n, 129, `${label}: inline transferRow settle only planned for step 129`);
        const entry = CHARACTERS[action.transferRow];
        assert.ok(entry, `${label}: known transfer row ${action.transferRow}`);
        assert.equal(entry.profile, 5, `${label}: row 14 maps to profile 5`);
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
      if (step.pend && step.pend.type === 'minigame') {
        // Minigame entry: stop at the typed handoff, never settle to idle.
        const aim = await armedWorldPoint(ctx, `${label}:mini-entry`, step.world, step.eventId);
        const entryRecord = { mapId: step.mapId, world: aim, eventId: step.eventId, allowMinigame: true };
        const result = await investigateWorldLegal(ctx, entryRecord, label);
        assert.equal(result.stopped, 'minigame', `${label}: stops at minigame handoff`);
        assert.deepEqual(result.snap.pendingRequest, step.pend, `${label}: pending minigame ${step.pend.id}`);
        assert.equal(result.snap.mapId, step.mapId, `${label}: minigame on map ${step.mapId}`);
        assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData at handoff`);
        assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: inventory at handoff`);
        await checkpointShot(ctx, `fe11-minigame${step.pend.id}-entry`);
        ctx.record({ caseStep: `minigame${step.pend.id}-entry`, via: result.via, mapsSeen });
        for (const m of result.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
        continue;
      }
      const aim = await armedWorldPoint(ctx, `${label}:inspect`, step.world, step.eventId);
      const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: aim, eventId: step.eventId, allowMinigame: false }, label);
      for (const m of result.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      assert.equal(result.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(tupleOf(result.snap), [...step.expUse], `${label}: useData after`);
      assert.deepEqual(inventoryTypes(result.snap), [...step.expInv], `${label}: strict inventory after`);
      assert.deepEqual(result.snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending after`);
      assertStepBanks(result.snap, step, `${label}:after`);
      if (result.snap.mapId !== lastMap || result.via !== 'click') {
        await checkpointShot(ctx, `fe11-map${result.snap.mapId}-step${step.n}`);
        lastMap = result.snap.mapId;
      }
      ctx.record({ inspectStep: label, via: result.via, afterMap: result.snap.mapId });
    }
  }

  for (const site of ENDING11_CHOICE_SITES) {
    assert.ok(choiceTimes[site.key] !== undefined && choiceTimes[site.key] !== null, `ending11: ${site.key} choice (step ${site.n}) must have been answered`);
  }

  // Final drain DIRECTLY into the typed gameover-3 boundary with the
  // ending11-specific noter (never through driveToIdle, which must keep
  // throwing on gameover). No sightings are consumed beforehand.
  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'ending11-drain',
    expectId: 3,
    noteSighting: noteEnding11Sighting,
  });
  for (const m of terminal.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(terminal.endingSightings.length > 0, 'ending11: visible ending11 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING11_TEXT)),
    `ending11: exact ${ENDING11_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  assert.equal(terminal.snap.mapId, ENDING11_TERMINAL_MAP, 'ending11: terminal on map 108');
  assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: 3 }, 'ending11: terminal pending gameover 3');
  assert.ok(
    isEnding11TerminalInventory(inventoryTypes(terminal.snap)),
    `ending11: terminal inventory exactly [42] (got [${inventoryTypes(terminal.snap)}])`,
  );
  assert.deepEqual([...(terminal.snap.switches?.quest ?? [])], [...ENDING11_TERMINAL_QUEST], 'ending11: terminal quest bank');
  assert.deepEqual([...(terminal.snap.switches?.events ?? [])], [...ENDING11_TERMINAL_EVENTS], 'ending11: terminal event bank');

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, matching current
  // inspector, plus one actual successful current paint receipt bound to
  // the same-observation identity. The retired offer travels only as a
  // canary (it must stay invisible); no heading/offer is ever required.
  // Observed only — never clicked.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending11-terminal', {
    expectId: 3, mapId: ENDING11_TERMINAL_MAP, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending11: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending11: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending11: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: 3 }, 'ending11: terminal pending request');
  assert.ok(
    isEnding11TerminalReady(terminalUi),
    `ending11: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending11-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending11-terminal-gameover3-ending11', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 108'), 'ending11: inspector shows map 108');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending11: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [2,8,0] (ending-11 mask 8 newly set in byte 1, ending 1
  // retained in byte 0; any extra bit changes a byte value and fails the
  // exact comparison). The runner's own context.storageState remains
  // authoritative for the final evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending11: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending11: end profile parses');
  assert.equal(isEnding11ProfileEnvelope(storeAfter.value), true, 'ending11: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [2, 8, 0], `ending11: endings are [2,8,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.equal((storeAfter.value.endings[1] & 8), 8, 'ending11: ending-11 bit (mask 8, byte 1) set');
  assert.equal((storeAfter.value.endings[0] & 2), 2, 'ending11: ending-1 bit (mask 2, byte 0) retained');
  assert.ok(
    isEnding11OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending11: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending11-terminal-gameover3-ending11',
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
  const { stable: titleStable } = await awaitEnding11TitleDestination(ctx, 'ending11-title', {});
  // Completion evidence from the current read-only seam: the early proven
  // GO3 receipt stays as the anchor while the actual latest exposed receipt
  // must be the same owner's monotonic phase-9 completion (the rolling
  // last-10 window legitimately drops the early anchor). Missing/foreign/
  // regressed finals or a lingering owner fail.
  const seam = await readEnding11CompletionSeam(page);
  assert.ok(
    isEnding11CompletionRetained(seam, terminalUi.receipt),
    `ending11: monotonic phase-9 completion from the GO3 owner at the title destination (identityPresent=${seam.identityPresent} receipts=${Array.isArray(seam.receipts) ? seam.receipts.length : 'none'})`,
  );
  const latestReceipt = latestEnding11CompletionReceipt(seam);
  await checkpointShot(ctx, 'ending11-title-destination');
  const tDestination = Date.now();
  ctx.record({ traceStep: 'fresh-ending11-title-destination', t: tDestination });
  // Verbatim CURRENT final readback: the retained GO3 site text from the
  // currently observed inspector text (the exact text the unchanged runner
  // re-reads at cleanup; non-announced hook, never #status text). The early
  // `"wait": "gameover"` paint readback is preserved separately below and
  // never reused as the final readback.
  const readback = ending11DestinationReadback(seam);

  // Profile storage preserved THROUGH the automatic destination: exact v1
  // envelope, endings still exactly [2,8,0], options still the actually
  // observed intermediate five. Read-only; any reset/truncation fails.
  const storeFinal = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeFinal.present, true, 'ending11: profile persisted through the title destination');
  assert.equal(storeFinal.parseError ?? null, null, 'ending11: destination profile parses');
  assert.equal(isEnding11ProfileEnvelope(storeFinal.value), true, 'ending11: destination profile is the exact v1 envelope');
  assert.deepEqual(storeFinal.value?.endings, [2, 8, 0], `ending11: destination endings are [2,8,0] (got ${JSON.stringify(storeFinal.value?.endings)})`);
  assert.ok(
    isEnding11OptionsPreserved(storeMid.value?.options, storeFinal.value?.options),
    'ending11: five options preserved through the title destination (actual vs actual)',
  );
  ctx.record({
    caseStep: 'ending11-title-destination',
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
    { step: 'fresh-ending11-auto-newcycle', t: tAutoNewcycle },
    ...ENDING11_CHOICE_SITES.map((site) => ({ step: traceStepFor(site), t: choiceTimes[site.key] })),
    { step: 'fresh-ending11-terminal-gameover3-ending11', t: tTerminal },
    { step: 'fresh-ending11-title-destination', t: tDestination },
  ];
  const evidence = buildEnding11Evidence({
    trace,
    readback,
    sighting: terminal.endingSightings.find((s) => s.includes(ENDING11_TEXT)) ?? null,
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
