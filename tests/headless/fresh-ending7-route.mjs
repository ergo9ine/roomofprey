/** Fresh chained ending7 route (second cycle after a real ending-1 prefix).
 *
 * Bounded chained module for the native host, modeled on
 * `tests/headless/fresh-ending3-route.mjs`.
 *
 * Source basis (read-only, never imported at runtime):
 * - `.analysis/claude/routes/ending-7.json` (+ `replay-ending-7.mjs`, exits
 *   0): 268 MODEL-legal actions. Steps 1..155 are exactly the ending-1
 *   prefix the browser already plays; steps 156..268 (113 actions) are the
 *   new second-cycle route, hand-copied as frozen constants into
 *   `tests/headless/fresh-ending7-data.mjs` (world points substituted with
 *   the browser-proven first-chapter point wherever the SAME map+eventId
 *   already ran in the browser; map 9 event 8, map 10 event 6 and map 11
 *   event 9 keep the model hotspot centers — no proven point exists).
 * - New-cycle corridor: M0 dream/reality (Q2) -> M101 method (Q3) ->
 *   M4 wait-move (Q5=0, 다음방으로 이동) -> shared corridor maps 5/4/3/2/7
 *   with waypoint hops (items 19..25, M13, M14 item 26) -> M112 Q18
 *   `아직은 모른다` -> M113 Q21 `이야기하지 않는다` -> M15/M16 items 27/28
 *   -> M17 (E70/E71, item 29) -> M114/F0 byte 170 op54[7] + GO kind 3.
 * - Terminal: M114/F0, gameover kind 3, `}엔딩7 [불신의 끝]&`,
 *   profile `[2,0,0]` -> `[130,0,0]` (bit 7 in byte 0, `endings.0`).
 *
 * Rules honored here: node assert + Playwright page API via existing helpers
 * only; every gameplay step is browser-live via real DOM/canvas input;
 * ?inspect=1 snapshots are observation only; no seed / checkpoint / profile
 * writes, no flag / map / inventory writes, no VM / session API calls, no
 * injected state, no fake timer / minigame success, no direct game API /
 * event dispatch, no hidden legacy controls. The caller passes the current
 * native prefix as `runFreshEnding1` (exactly like the ending-3 route).
 */

import assert from 'node:assert/strict';
import {
  checkpointShot,
  clickWorld,
  eventBit,
  inventoryTypes,
  needSnapshot,
  poll,
  snapKey,
  snapshotIdle,
  statusText,
  switch2bit,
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
  isTerminalGameoverKindReady,
  isTerminalReceiptCurrent,
  navigateUntilVisible,
  noteTerminalSighting,
  openTransfer,
  popupControls,
} from './routes.mjs';
import { CHARACTERS, ITEM_NAMES } from './routes-data.mjs';
import { ENDING7_NEW_STEPS, ENDING7_PREFIX_ACTIONS } from './fresh-ending7-data.mjs';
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

/** Exact ending7 fullscreen text (map114 text 36 `}엔딩7 [불신의 끝]&`). */
export const ENDING7_TEXT = '엔딩7 [불신의 끝]';

/** Second-cycle exact choice branches (body id + ordered labels + pick). */
export const ENDING7_CHOICES = Object.freeze({
  dreamReality: Object.freeze({ body: 64, labels: Object.freeze(['이건 꿈이다', '아니, 현실이다']), pick: '아니, 현실이다' }),
  methodTrace: Object.freeze({ body: 22, labels: Object.freeze(['살해 방법', '범인의 종적']), pick: '살해 방법' }),
  waitMove: Object.freeze({ body: 57, labels: Object.freeze(['다음방으로 이동', '확인까지 기다린다']), pick: '다음방으로 이동' }),
  suspicion: Object.freeze({ body: 19, labels: Object.freeze(['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']), pick: '선호의 수상한 행동' }),
  culprit: Object.freeze({ body: 28, labels: Object.freeze(['범인은 외부인', '범인은 내부인', '범인은 귀신']), pick: '범인은 외부인' }),
  think: Object.freeze({ body: 19, labels: Object.freeze(['그렇다고 생각한다', '아니라고 생각한다']), pick: '그렇다고 생각한다' }),
  passage: Object.freeze({ body: 98, labels: Object.freeze(['통로 쪽을 살폈다', '자리를 지켰다']), pick: '자리를 지켰다' }),
  bind: Object.freeze({ body: 52, labels: Object.freeze(['선호를 결박한다', '아직은 모른다', '사실 내가 범인']), pick: '아직은 모른다' }),
  tell: Object.freeze({ body: 12, labels: Object.freeze(['이야기한다', '이야기하지 않는다']), pick: '이야기하지 않는다' }),
});

/** Trace tag per answer step n (recorded into the event stream for evidence). */
export const ENDING7_CHOICE_TRACE = Object.freeze({
  159: 'fresh-ending7-choice-dream-reality',
  185: 'fresh-ending7-choice-method',
  193: 'fresh-ending7-choice-wait-move',
  209: 'fresh-ending7-choice-suspicion',
  236: 'fresh-ending7-choice-culprit',
  240: 'fresh-ending7-choice-think',
  241: 'fresh-ending7-choice-passage',
  254: 'fresh-ending7-choice-bind',
  256: 'fresh-ending7-choice-tell',
});

/** Retired manual offer text (canary only, never a requirement). */
export const RETIRED_OFFER_CANARY = '메뉴로';

/** Terminal site + bank oracles (authored from the verified model terminal). */
export const ENDING7_TERMINAL_MAP = 114;
export const ENDING7_GAMEOVER_KIND = 3;
export const ENDING7_PROFILE_BEFORE = Object.freeze([2, 0, 0]);
export const ENDING7_PROFILE_AFTER = Object.freeze([130, 0, 0]);
export const ENDING7_BIT_MASK = 128;
export const ENDING7_TERMINAL_EVENTS = Object.freeze({ 71: 1, 72: 0, 73: 0, 74: 0 });
export const ENDING7_TERMINAL_QUEST = Object.freeze({ 18: 1, 20: 0, 21: 1 });
export const ENDING7_TERMINAL_INVENTORY = Object.freeze([29]);

/** Choice branches keyed by body id (body 19 is shared: labels disambiguate). */
export const ENDING7_CHOICES_BY_LABELS = Object.freeze(
  Object.values(ENDING7_CHOICES).map((c) => Object.freeze({ body: c.body, labels: c.labels, pick: c.pick })),
);

/** Verified pick for an exact ordered label list (throws on unknown labels). */
export function ending7VerifiedPick(labels) {
  const hit = ENDING7_CHOICES_BY_LABELS.find((c) => JSON.stringify([...c.labels]) === JSON.stringify([...labels]));
  assert.ok(hit, `ending7: unknown choice labels [${[...labels].join('/')}]`);
  return hit.pick;
}

/**
 * Pure opener/answer pairing check (testable): every choice-opening step
 * (`select` with `pick: null`) is immediately followed by its answering
 * step (same body + ordered labels + the verified pick); every answering
 * step (`choice`) either follows its opener or follows a chained answer
 * that stays in `select` (step 240 -> 241). Returns the ordered pairs.
 * Throws on any structural mismatch, never a pass.
 */
export function pairEnding7ChoiceSteps(steps = ENDING7_NEW_STEPS) {
  assert.ok(Array.isArray(steps) && steps.length > 0, 'ending7: step table required');
  const pairs = [];
  for (let i = 0; i < steps.length; i += 1) {
    const s = steps[i];
    if (s.select && s.select.pick == null) {
      const a = steps[i + 1];
      assert.ok(a && a.choice != null, `ending7: opener n=${s.n} must be followed by its answer step`);
      assert.equal(a.select?.body, s.select.body, `ending7: answer n=${a.n} answers opener body ${s.select.body}`);
      assert.deepEqual([...(a.select?.labels ?? [])], [...s.select.labels], `ending7: answer n=${a.n} keeps the opener labels`);
      assert.ok(a.select?.pick != null, `ending7: answer n=${a.n} carries a pick`);
      assert.equal(a.select.labels[a.select.pick], ending7VerifiedPick([...s.select.labels]), `ending7: answer n=${a.n} pick matches the verified route`);
      pairs.push({ openN: s.n, answerN: a.n, body: s.select.body, chained: false });
    } else if (s.choice != null) {
      const prev = steps[i - 1];
      const prevIsOpener = Boolean(prev && prev.select && prev.select.pick == null);
      if (!prevIsOpener) {
        assert.ok(prev && prev.choice != null && prev.wait === 'select', `ending7: chained answer n=${s.n} must follow a select-staying answer`);
        assert.notEqual(s.select?.body, prev.select?.body, `ending7: chained answer n=${s.n} opens a new choice`);
      }
      assert.equal(s.select.labels[s.select.pick], ending7VerifiedPick([...s.select.labels]), `ending7: answer n=${s.n} pick matches the verified route`);
      if (!pairs.some((p) => p.answerN === s.n)) {
        pairs.push({ openN: prev.n, answerN: s.n, body: s.select.body, chained: !prevIsOpener });
      }
    }
  }
  return pairs;
}

/**
 * Record one visible ending7-text sighting with duplicate suppression.
 * Pure (testable): same contract as the existing generic helper but keyed
 * on the EXACT title `엔딩7 [불신의 끝]`. A bare `엔딩7` substring would
 * also admit wrong-title lines and `엔딩70`; the bracketed full title
 * rejects both.
 */
export function noteEnding7Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩7 \[불신의 끝\]/);
}

/**
 * Pure choice-body check (testable): the waiting select must carry the exact
 * model body text id. A missing select or a wrong body is false, never
 * a pass.
 */
export function isEnding7ChoiceBody(select, body) {
  return select?.bodyTextId === body;
}

/**
 * Pure chained-select classification (testable): judge one observed
 * snapshot against the NEXT expected blocking choice after an answered
 * select. `'stale-answered'` means the answered select is still the
 * pending one (confirm still settling — never judge it as the next
 * choice); `'prematurely-confirmed'` means the exact next labels/body
 * arrived already committed (`confirmed === true` or non-null
 * `confirmedIndex`, including 0), which the drain must fail closed on
 * before answering; `'next'` means the exact next labels (with declared
 * served corrections applied) and body arrived unconfirmed; `'wrong'`
 * means some other choice arrived, which the drain must refuse loudly
 * instead of answering the wrong branch; `'not-select'` for any
 * non-select wait.
 */
export function classifyChainedSelect(snap, { answeredId, nextLabels, nextBody } = {}) {
  if (!snap || snap.wait !== 'select') return 'not-select';
  if (snap.select?.id === answeredId) return 'stale-answered';
  const labels = (snap.select?.options ?? []).map((o) => o.labelText);
  const servedNext = servedChoiceLabels(snap.mapId, nextLabels ?? []);
  if (JSON.stringify(labels) === JSON.stringify(servedNext) && isEnding7ChoiceBody(snap.select, nextBody)) {
    const committed = snap.select?.confirmed === true
      || (snap.select?.confirmedIndex !== null && snap.select?.confirmedIndex !== undefined);
    return committed ? 'prematurely-confirmed' : 'next';
  }
  return 'wrong';
}

/**
 * Pure terminal-inventory check (testable): the verified tail performs no
 * inventory write on the terminal inspect (M17 event 2 with the hammer
 * held), so the terminal inventory must read exactly ordered [29].
 */
export function isEnding7TerminalInventory(types) {
  return Array.isArray(types) && types.length === 1 && types[0] === 29;
}

/**
 * Pure receipt check (testable): the shared native paint-receipt contract
 * (`isTerminalReceiptCurrent`), exercised here with real-shaped fixtures.
 */
export function isEnding7ReceiptCurrent(receipt, live) {
  return isTerminalReceiptCurrent(receipt, live);
}

/**
 * Pure terminal-readiness check (testable): the shared kind-readiness
 * contract fixed to M114 / kind 3.
 */
export function isEnding7TerminalReady(ui) {
  return isTerminalGameoverKindReady(ui, { expectId: ENDING7_GAMEOVER_KIND, mapId: ENDING7_TERMINAL_MAP });
}

/** Native MAIN title rows mounted by the five-row main MenuFrame. */
export const ENDING7_TITLE_MAIN_CONTROLS = Object.freeze(['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);

/** Automatic GO3→title resolution bound + stable dwell (same class as ending3). */
export const ENDING7_TITLE_TIMEOUT_MS = 60_000;
export const ENDING7_TITLE_STABLE_MS = 1_000;

/** Stored profile envelope contract (same as ending3; read-only checks). */
export const ENDING7_PROFILE_FORMAT = 'roomofprey-profile-v1';
export const ENDING7_PROFILE_VERSION = 1;
export const ENDING7_PROFILE_OPTIONS = 5;
export const ENDING7_PROFILE_ENDINGS = 3;

/** Last painted native phase for kind-3 GO completion (0→1→7→8→9→completion). */
export const ENDING7_FINAL_NATIVE_STATE = 9;

/**
 * Pure MAIN-title destination check (testable): the host status names the
 * title screen and the actual five MAIN rows are mounted.
 */
export function isEnding7TitleDestination(state) {
  if (!state || typeof state !== 'object') return false;
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1 (QuitMenu_Select 0x5b9a0 -> loader 5 is silent), so the
  // destination is the mounted MAIN controls (non-announced hook).
  if (!Array.isArray(state.controls)) return false;
  return ENDING7_TITLE_MAIN_CONTROLS.every((id) => state.controls.includes(id));
}

/**
 * Pure stored-profile envelope check (testable): exact current format and
 * version, five integer options, three u8 ending bytes.
 */
export function isEnding7ProfileEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format !== ENDING7_PROFILE_FORMAT) return false;
  if (value.version !== ENDING7_PROFILE_VERSION) return false;
  if (!Array.isArray(value.options) || value.options.length !== ENDING7_PROFILE_OPTIONS) return false;
  if (!value.options.every((v) => Number.isInteger(v))) return false;
  if (!Array.isArray(value.endings) || value.endings.length !== ENDING7_PROFILE_ENDINGS) return false;
  if (!value.endings.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return false;
  return true;
}

/**
 * Pure options-preservation check (testable): both observations carry five
 * integer options and every actual value is unchanged (actual vs actual).
 */
export function isEnding7OptionsPreserved(beforeOptions, afterOptions) {
  if (!Array.isArray(beforeOptions) || !Array.isArray(afterOptions)) return false;
  if (beforeOptions.length !== ENDING7_PROFILE_OPTIONS || afterOptions.length !== ENDING7_PROFILE_OPTIONS) return false;
  if (!beforeOptions.every((v) => Number.isInteger(v))) return false;
  if (!afterOptions.every((v) => Number.isInteger(v))) return false;
  return beforeOptions.every((v, i) => v === afterOptions[i]);
}

/**
 * Read the title-completion seam (observation only, never a driver): the
 * host status, the actually mounted native title-menu controls, the exact
 * first-`pre` inspector text the unchanged runner matches the final
 * readback against, plus the read-only terminal receipts/identity where
 * the seam provides them. Never clicks, resolves, or mutates.
 */
export async function readEnding7CompletionSeam(page) {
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
 * Pure completion-retention check (testable): the MAIN title destination is
 * observed, the read-only seam exposes an actual latest completion receipt
 * from the SAME immutable owner as the early anchor (family gameover, kind
 * 3, map 114, wait gameover, exact pending gameover3, identical
 * sessionToken/request/occurrence), and no terminal identity owns the
 * canvas anymore. Per-frame counters are never equated with the anchor;
 * the latest receipt must be structurally valid at phase 9 and monotonic
 * relative to the anchor.
 */
export function isEnding7CompletionRetained(seam, anchor) {
  if (!seam || typeof seam !== 'object') return false;
  if (!isEnding7TitleDestination(seam)) return false;
  if (!anchor || typeof anchor !== 'object') return false;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return false;
  const latest = seam.receipts[seam.receipts.length - 1];
  if (!latest || typeof latest !== 'object') return false;
  if (latest.family !== 'gameover' || latest.kind !== 3 || latest.mapId !== 114) return false;
  if (latest.wait !== 'gameover') return false;
  if (!latest.pending || latest.pending.type !== 'gameover' || latest.pending.id !== 3) return false;
  if (latest.sessionToken !== anchor.sessionToken) return false;
  if (latest.request !== anchor.request) return false;
  if (latest.occurrence !== anchor.occurrence) return false;
  if (latest.nativeState !== ENDING7_FINAL_NATIVE_STATE) return false;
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
 * candidate the consumer above may judge.
 */
export function latestEnding7CompletionReceipt(seam) {
  if (!seam || typeof seam !== 'object') return null;
  if (!Array.isArray(seam.receipts) || seam.receipts.length === 0) return null;
  const latest = seam.receipts[seam.receipts.length - 1];
  return latest && typeof latest === 'object' ? latest : null;
}

/**
 * Derive the verbatim CURRENT final readback from the title-destination
 * seam: the retained GO3 site text spanning the `"mapId": 114` and
 * `"kind": 3` markers in the currently observed inspector text (the exact
 * text the unchanged runner re-reads at cleanup). This is a non-announced
 * hook: it never comes from the #status sentence (the pack-1 title return
 * writes none) nor from the early `"wait": "gameover"` paint readback,
 * which is preserved separately and never reused here. Throws unless the
 * destination is the native MAIN title and the retained receipt site is
 * present.
 */
export function ending7DestinationReadback(seam) {
  assert.ok(seam && typeof seam === 'object', 'ending7: completion seam required for the final readback');
  assert.ok(isEnding7TitleDestination(seam), 'ending7: final readback binds the native MAIN title destination');
  // S06-V02/S15-01/S17-01: the title return writes no #status sentence
  // in pack 1, so no title-line assert: the retained GO3 site below is
  // the terminal proof and the only readback source (non-announced hook).
  assert.ok(
    typeof seam.inspectorFull === 'string' && seam.inspectorFull.includes('"mapId": 114'),
    'ending7: final readback needs the retained GO3 site in the current inspector text',
  );
  assert.ok(
    seam.inspectorFull.includes('"kind": 3'),
    'ending7: final readback needs the retained GO3 kind in the current inspector text',
  );
  // S06-V02: the readback is the retained GO3 site span from the
  // inspector text (non-announced hook), never the #status sentence.
  const siteMarker = `"mapId": 114`;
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
 * stable dwell. Returns the first and stable seam observations.
 */
export async function awaitEnding7TitleDestination(ctx, label, {
  timeoutMs = ENDING7_TITLE_TIMEOUT_MS,
  stableMs = ENDING7_TITLE_STABLE_MS,
} = {}) {
  const { page } = ctx;
  const first = await poll(page, async () => {
    const seam = await readEnding7CompletionSeam(page);
    if (isEnding7TitleDestination(seam)) return { ok: true, value: seam };
    return { ok: false, detail: `status=${seam.status} controls=${(seam.controls ?? []).join('|')}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} automatic GO3 title return` });
  ctx.record({ titleDestination: label, status: first.status, controls: [...first.controls] });
  await page.waitForTimeout(stableMs);
  const stable = await readEnding7CompletionSeam(page);
  assert.ok(
    isEnding7TitleDestination(stable),
    `${label}: title destination stable (status=${stable.status} controls=${(stable.controls ?? []).join('|')})`,
  );
  return { destination: first, stable };
}

/**
 * Pure ending-evidence entry builder (testable): assembles the single
 * ending-7 evidence entry from the live-observed pieces. The runner
 * cross-checks every field against its own observations; a wrong bit mask,
 * a wrong readback, or an untraced step fails there — never here.
 */
export function buildEnding7Evidence({
  trace, readback, sighting, receipt, identity, latest, destination,
} = {}) {
  assert.ok(Array.isArray(trace) && trace.length >= 2, 'ending7: evidence trace needs at least 2 steps');
  assert.ok(typeof readback === 'string' && readback.includes('"mapId": 114') && readback.includes('"kind": 3'), 'ending7: readback must be the retained GO3 site text');
  return {
    ending: 7,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real corridor choices to ending7 and the automatic GO3 return to the MAIN title',
      trace: trace.map(({ step, t }) => ({ step, t })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending7',
      gameover: {
        mapId: ENDING7_TERMINAL_MAP,
        pending: { type: 'gameover', id: ENDING7_GAMEOVER_KIND },
        sighting: sighting ?? null,
        receipt: receipt ?? null,
        identity: identity ?? null,
        anchor: receipt ?? null,
        latest: latest ?? null,
      },
      destination: destination ? { status: destination.status, controls: [...destination.controls] } : null,
    },
    store: { key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: ENDING7_BIT_MASK },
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

function tupleOf(snap) {
  return [...(snap.useData ?? [])];
}

/** Assert the model event/keyword bank oracles on a live snapshot. */
function assertBanks(snap, step, label) {
  for (const [id, want] of Object.entries(step.obsEvents ?? {})) {
    assert.equal(eventBit(snap, Number(id)), want, `${label}: event ${id}`);
  }
  for (const [id, want] of Object.entries(step.obsKeywords ?? {})) {
    assert.equal(switch2bit(snap, 'keywords', Number(id)), want, `${label}: keyword ${id}`);
  }
}

/** Assert the model pending-request oracle on a live snapshot. */
function assertPend(snap, step, label) {
  assert.deepEqual(snap.pendingRequest ?? null, step.pend ?? null, `${label}: pending request`);
}

/**
 * Terminal inspect driver: real world click on the live map (current
 * camera/viewport, with the keyboard-reveal fallback for offscreen points),
 * then a drain DIRECTLY into the typed gameover boundary with the
 * ending7-specific noter. Never through driveToIdle (which must keep
 * throwing on gameover). Uses only existing exports; the custom noter is
 * the reason this lives here instead of reusing investigateWorldLegal
 * (whose default ending-1 noter would record no ending-7 sighting).
 */
async function driveTerminalInspectToGameover(ctx, record, label, { expectId }) {
  const { page } = ctx;
  const before = await needSnapshot(page, `${label}:before`);
  assert.ok(snapshotIdle(before), `${label}: room must be idle before investigation (wait=${before.wait})`);
  assert.equal(before.mapId, record.mapId, `${label}: expected map ${record.mapId}, on ${before.mapId}`);
  let via = 'click';
  try {
    await clickWorld(ctx, record.world, label);
  } catch (error) {
    const msg = String(error?.message ?? error);
    if (!/outside.*viewport|outside the map viewport/i.test(msg)) throw error;
    via = 'keyboard-reveal-click';
    ctx.record({ investigateFallback: label, reason: msg.slice(0, 220), world: { ...record.world } });
    await navigateUntilVisible(ctx, record.world, label);
    await clickWorld(ctx, record.world, `${label}:revealed`);
    ctx.record({ revealedClick: label, world: { ...record.world } });
  }
  const result = await driveToGameoverBoundary(ctx, {
    label,
    expectId,
    noteSighting: noteEnding7Sighting,
  });
  const after = result.snap;
  ctx.record({
    investigate: label,
    via,
    eventId: record.eventId,
    beforeMap: before.mapId,
    afterMap: after.mapId,
    beforeInventory: inventoryTypes(before),
    afterInventory: inventoryTypes(after),
    beforeUse: [...(before.useData ?? [])],
    afterUse: [...(after.useData ?? [])],
    stopped: result.stopped ?? 'gameover',
  });
  return { ...result, via };
}

/**
 * Chained exact-choice answer: the real native choice flow (exact snapshot
 * labels, native row order/aria, select-then-confirm taps) whose confirm
 * lands on the NEXT blocking choice instead of leaving `select` (step 240
 * answers body 19 straight into the body-98 select). The final barrier
 * polls for the next select with the exact expected labels/body — never a
 * bare sleep, never an assumed click. Mirrors chooseExactOption's oracles;
 * the only difference is the terminal barrier.
 */
async function chooseExactOptionToSelect(ctx, label, { expectLabels, pickText, nextLabels, nextBody } = {}) {
  const { page } = ctx;
  assert.ok(Array.isArray(expectLabels) && expectLabels.length > 0, `${label}: exact expectLabels required`);
  assert.ok(typeof pickText === 'string' && pickText.length > 0, `${label}: exact pickText required`);
  assert.ok(expectLabels.includes(pickText), `${label}: pickText must be one of expectLabels`);
  assert.ok(Array.isArray(nextLabels) && nextLabels.length > 0, `${label}: exact nextLabels required`);
  const snap = await needSnapshot(page, `${label}:before-choice`);
  assert.equal(snap.wait, 'select', `${label}: room must wait on a choice (wait=${snap.wait})`);
  // Declared approved label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS
  // in src/game/vm.js): the shipped expectLabels map to their declared
  // served strings; every other label must match verbatim.
  const servedExpect = servedChoiceLabels(snap.mapId, expectLabels);
  const servedPick = servedChoiceLabel(snap.mapId, pickText);
  const snapLabels = (snap.select?.options ?? []).map((o) => o.labelText);
  assert.deepEqual(snapLabels, servedExpect, `${label}: snapshot choice labels`);
  const choiceId = snap.select?.id;
  assert.ok(typeof choiceId === 'string' && choiceId.length > 0, `${label}: pending select id`);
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
  assert.equal(state.choiceId, choiceId, `${label}: native layer owns the pending select id`);
  assert.equal(state.rows.length, servedExpect.length, `${label}: native row count matches options`);
  state.rows.forEach((row, i) => {
    assert.equal(row.index, String(i), `${label}: native row order ${i}`);
    assert.ok(row.aria.includes(servedExpect[i]), `${label}: native row ${i} aria names the exact label`);
    assert.equal(row.disabled, false, `${label}: native row ${i} enabled in phase 9`);
  });
  const legacyHidden = await page.evaluate(() => document.getElementById('panel-choice')?.hidden !== false);
  assert.equal(legacyHidden, true, `${label}: retired legacy choice panel stays hidden`);
  const pickIndex = servedExpect.indexOf(servedPick);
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
    assert.equal(selectedOnly.select?.id, choiceId, `${label}: same pending id after select`);
    assert.equal(selectedOnly.select?.confirmed ?? false, false, `${label}: no quest commit on select`);
  }
  // Re-bind the target immediately before confirming (same guard as the
  // shared chooseExactOption): this layer must still own THIS pending
  // select, and the picked row must still be its enabled selected row.
  const preConfirm = await readNativeChoice();
  assert.ok(preConfirm, `${label}: native choice layer still open before confirm`);
  assert.equal(preConfirm.choiceId, choiceId, `${label}: native layer still owns the pending select before confirm`);
  const preRow = preConfirm.rows[pickIndex];
  assert.ok(
    preRow && preRow.index === String(pickIndex) && preRow.disabled === false && preRow.aria.includes(servedPick),
    `${label}: picked row ${pickIndex} is the enabled ${servedPick} row before confirm`,
  );
  assert.equal(await selectedIndex(), pickIndex, `${label}: picked row still selected before confirm`);
  const tChoice = Date.now();
  await page.click(`#native-choice-layer >> button[data-choice-action="row"][data-index="${pickIndex}"]`);
  ctx.record({ choiceClick: label, picked: servedPick, t: tChoice, options: [...servedExpect], via: 'native-choice-layer' });
  // Chained drain: the confirm legitimately lands on intermediate dialogue
  // / popup waits before the NEXT blocking choice opens (observed: step 240
  // answers body 19 into dialogue, then the body-98 select). Advance real
  // dialogue with single native Enters and real popup controls until the
  // next select with the exact expected labels/body shows; anything else
  // (idle, gameover, minigame, credits, a wrong select, a stall) throws
  // loudly instead of passing.
  const next = await drainToChainedSelect(ctx, `${label}:chained`, { answeredId: choiceId, nextLabels, nextBody });
  ctx.record({ chainedChoice: label, nextLabels: [...nextLabels], nextBody });
  return { tChoice, snap: next };
}

/**
 * Drain real dialogue/popup waits to the next blocking choice with the
 * exact expected labels/body. Dialogue advances by exactly one released
 * Enter per dialogue identity, synchronized on that Enter's observable
 * reveal/advance effect (`advanceDialogueEnterOnce`) before any next
 * Enter — so the Enter that lands on the next choice is the last input
 * sent and cannot cross it (QA-08). One real popup control per stable
 * popup identity; transient non-blocking waits are only observed with
 * stall detection. Never acknowledges past a
 * gameover/minigame/credits boundary, never settles to idle, never
 * accepts a wrong select.
 */
async function drainToChainedSelect(ctx, label, { answeredId, nextLabels, nextBody, timeoutMs = 300000 } = {}) {
  const { page } = ctx;
  assert.ok(typeof answeredId === 'string' && answeredId.length > 0, `${label}: answered select id required`);
  const start = Date.now();
  let lastKey = null;
  let lastChange = Date.now();
  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: step budget exceeded without reaching the chained choice`);
    }
    const snap = await needSnapshot(page, label);
    if (snap.error || snap.wait === 'blocked') {
      const detail = snap.error ?? { message: 'session blocked' };
      throw new Error(`${label}: halt boundary: ${detail.message ?? 'blocked'}`);
    }
    if (snap.wait === 'select') {
      const verdict = classifyChainedSelect(snap, { answeredId, nextLabels, nextBody });
      if (verdict === 'stale-answered') continue; // confirm still settling; never judge the stale select
      if (verdict === 'next') return snap;
      const labels = (snap.select?.options ?? []).map((o) => o.labelText);
      const servedNext = servedChoiceLabels(snap.mapId, nextLabels);
      if (verdict === 'prematurely-confirmed') {
        throw new Error(
          `${label}: BLOCKED at prematurely confirmed chained choice: ${labels.join('/')} `
          + `body=${snap.select?.bodyTextId ?? 'missing'} confirmed=${snap.select?.confirmed === true} `
          + `confirmedIndex=${JSON.stringify(snap.select?.confirmedIndex ?? null)} `
          + `questId=${JSON.stringify(snap.select?.questId ?? null)} (want unconfirmed ${servedNext.join('/')} body=${nextBody})`,
        );
      }
      throw new Error(`${label}: BLOCKED at wrong choice: ${labels.join('/')} body=${snap.select?.bodyTextId ?? 'missing'} (want ${servedNext.join('/')} body=${nextBody})`);
    }
    if (snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`${label}: BLOCKED at unexpected ${snap.wait} handoff instead of the chained choice [map ${snap.mapId}]`);
    }
    if (snapshotIdle(snap)) {
      throw new Error(`${label}: reached room idle on map ${snap.mapId} instead of the chained choice`);
    }
    if (snap.wait === 'dialogue') {
      const identity = dialogueIdentityOf(snap);
      assert.ok(identity, `${label}: dialogue identity required`);
      const live = await needSnapshot(page, `${label}:dialogue-barrier`);
      if (live.wait === 'select' || dialogueIdentityOf(live) !== identity) continue;
      const fresh = await needSnapshot(page, `${label}:dialogue-commit`);
      if (fresh.wait === 'select' || dialogueIdentityOf(fresh) !== identity) continue;
      // Exactly ONE Enter, key released, then deterministic sync on its
      // real effect (reveal completion via the visible dialogue text, or
      // advance to the next wait/identity). Never send a second Enter
      // from a stale read of this identity: a queued/repeated Enter is
      // what crossed the next choice (map102, QA-08) and confirmed its
      // first row before the driver could pick the verified target.
      // The settled snapshot is re-classified by the loop head above, so
      // landing on the next select returns without any further Enter.
      const settled = await advanceDialogueEnterOnce(page, label, identity);
      ctx.record({
        chainedDrain: label, advance: 'dialogue-enter', identity,
        settledWait: settled.wait ?? null, settledIdentity: dialogueIdentityOf(settled),
      });
      continue;
    }
    if (snap.wait === 'popup') {
      const controls = await popupControls(page);
      const via = await clickPopupControl(page, controls);
      ctx.record({ chainedDrain: label, advance: 'popup', via });
      continue;
    }
    const key = snapKey(snap);
    if (key !== lastKey) {
      lastKey = key;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(`${label}: stalled 30s without snapshot change at ${key}`);
    }
    await page.waitForTimeout(50);
  }
}

/**
 * Run the fresh ending7 continuation after the caller's earned
 * fresh-ending1 prefix.
 *
 * @param ctx Runner context `{ page, record, ... }` (same page/context).
 * @param runFreshEnding1 Caller-supplied current native fresh-ending1 prefix
 *   `async (ctx) => ({ mapsSeen, ... })`. Required; invoked exactly once.
 * @returns Diagnostics + strict ending-7 evidence metadata for the case
 *   wrapper to register (no registration here).
 */
export async function runFreshEnding7(ctx, { runFreshEnding1 } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding7: ctx with page required');
  assert.equal(
    typeof runFreshEnding1,
    'function',
    'runFreshEnding7: runFreshEnding1 callback required (caller-supplied current native fresh-ending1 prefix)',
  );
  const { page } = ctx;
  assert.equal(ENDING7_PREFIX_ACTIONS, 155, 'runFreshEnding7: 155-action prefix');
  assert.equal(ENDING7_NEW_STEPS.length, 113, 'runFreshEnding7: 113 new second-cycle actions');
  assert.equal(ENDING7_NEW_STEPS[0].n, 156, 'runFreshEnding7: new steps start at n=156');
  assert.equal(ENDING7_NEW_STEPS[ENDING7_NEW_STEPS.length - 1].n, 268, 'runFreshEnding7: new steps end at n=268');
  pairEnding7ChoiceSteps(ENDING7_NEW_STEPS);

  // Prefix: the caller's existing, unchanged, strict fresh-ending1 run, once,
  // in this SAME page/context. Its intermediate artifacts stay recorded; only
  // ending 7 is claimed below (the caller's own case proves ending 1).
  const prefix = await runFreshEnding1(ctx);
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'runFreshEnding7: ending1 prefix result with mapsSeen required');
  const mapsSeen = [...prefix.mapsSeen];

  // Intermediate gate: the real ending1 terminal must have persisted the
  // full profile envelope before the next cycle is observed (read-only):
  // exact v1 format/version, actual observed options[5] recorded for later
  // preservation comparison, endings exactly [2,0,0].
  const storeMid = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeMid.present, true, 'ending7: intermediate profile persisted after ending1');
  assert.equal(storeMid.parseError ?? null, null, 'ending7: intermediate profile parses');
  assert.equal(isEnding7ProfileEnvelope(storeMid.value), true, 'ending7: intermediate profile is the exact v1 envelope');
  assert.deepEqual(storeMid.value?.endings, [...ENDING7_PROFILE_BEFORE], 'ending7: intermediate profile is [2,0,0]');
  ctx.record({ caseStep: 'ending7-intermediate-ending1', endings: storeMid.value?.endings, options: [...storeMid.value.options], mapsSeen: [...mapsSeen] });

  // Native automatic next-cycle entry: the successful GO1 paint transitions
  // to M105 by itself. No manual button exists on this path and none is
  // clicked here.
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, 'ending7:auto-newcycle-entered');
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: 'auto new-cycle enters map 105' });
  assert.equal(entered.clearCount, 1, 'ending7: clearCount is 1 after automatic new-cycle entry');
  assert.deepEqual(inventoryTypes(entered), [], 'ending7: inventory reset by automatic new-cycle entry');
  assert.deepEqual(tupleOf(entered), [-1, -1, -1], 'ending7: useData reset by automatic new-cycle entry');
  const storeCycle = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(isEnding7ProfileEnvelope(storeCycle.value), true, 'ending7: new-cycle profile is the exact v1 envelope');
  assert.deepEqual(storeCycle.value?.endings, [...ENDING7_PROFILE_BEFORE], 'ending7: ending-1 bit preserved across automatic new-cycle entry');
  assert.ok(
    isEnding7OptionsPreserved(storeMid.value?.options, storeCycle.value?.options),
    'ending7: five options preserved across automatic new-cycle entry (actual vs actual)',
  );
  const tAutoNewcycle = Date.now();
  ctx.record({ traceStep: 'fresh-ending7-auto-newcycle', t: tAutoNewcycle });
  ctx.record({ caseStep: 'ending7-newcycle-entered', clearCount: entered.clearCount, endings: storeCycle.value?.endings });

  // Normal next-cycle opening drain: 105->106->0 to room idle. Ordinary
  // driveToIdle still rejects unexpected gameovers/selects/minigames.
  const opening = await driveToIdle(ctx, { label: 'ending7-opening-settle' });
  for (const m of opening.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(opening.mapsSeen.includes(105), `ending7: opening visits 105 (${opening.mapsSeen.join(',')})`);
  assert.ok(opening.mapsSeen.includes(106), `ending7: opening visits 106 (${opening.mapsSeen.join(',')})`);
  assert.equal(opening.snap.mapId, 0, 'ending7: next-cycle opening ends on map 0');
  assert.ok(snapshotIdle(opening.snap), `ending7: map 0 entry reaches room idle (wait=${opening.snap.wait})`);
  await checkpointShot(ctx, 'ending7-map0-idle');
  ctx.record({ caseStep: 'ending7-opening-map0-idle', mapsSeen: [...mapsSeen] });

  const tChoices = {};
  const noteMap = (list) => {
    for (const m of list) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  };
  let terminalSightings = [];

  for (let i = 0; i < ENDING7_NEW_STEPS.length; i += 1) {
    const step = ENDING7_NEW_STEPS[i];
    const label = `fe7-${step.n}`;
    if (step.transfer && step.world == null && step.combine == null && step.disassemble == null && step.edge == null) {
      // Standalone explicit transfer via the real 전달 chooser.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before transfer`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before transfer`);
      assertBanks(before, step, `${label}:before`);
      const entry = CHARACTERS[step.transfer.row];
      assert.ok(entry, `${label}: known character row ${step.transfer.row}`);
      const slot = inventoryTypes(before).indexOf(step.transfer.item);
      assert.ok(slot >= 0, `${label}: item ${step.transfer.item} present for transfer`);
      await openTransfer(ctx, ITEM_NAMES[step.transfer.item], `${label}:open`);
      const done = await confirmTransferByRow(ctx, step.transfer.row, `${label}:confirm`, [step.transfer.item, slot, entry.profile]);
      assert.deepEqual(tupleOf(done.snap), [...step.after.use], `${label}: transfer tuple`);
      assert.deepEqual(inventoryTypes(done.snap), [...step.after.inv], `${label}: inventory after transfer`);
      assert.equal(done.snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      assertBanks(done.snap, step, `${label}:after`);
      assertPend(done.snap, step, `${label}:after`);
      ctx.record({ transferStep: label, row: step.transfer.row, name: entry.name, tuple: tupleOf(done.snap) });
      continue;
    }
    if (step.combine) {
      const [a, b] = step.combine;
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before combine`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before combine`);
      assertBanks(before, step, `${label}:before`);
      const snap = await combinePair(ctx, ITEM_NAMES[a], ITEM_NAMES[b], label, [...step.after.inv]);
      assert.deepEqual(tupleOf(snap), [...step.after.use], `${label}: useData after combine`);
      assert.equal(snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      assertBanks(snap, step, `${label}:after`);
      assertPend(snap, step, `${label}:after`);
      ctx.record({ combineStep: label, pair: [a, b], inventory: inventoryTypes(snap) });
      continue;
    }
    if (step.disassemble != null) {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before disassemble`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before disassemble`);
      assertBanks(before, step, `${label}:before`);
      const snap = await disassembleByName(ctx, ITEM_NAMES[step.disassemble], label, [...step.after.inv]);
      assert.deepEqual(tupleOf(snap), [...step.after.use], `${label}: useData after disassemble`);
      assert.equal(snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      assertBanks(snap, step, `${label}:after`);
      assertPend(snap, step, `${label}:after`);
      ctx.record({ disassembleStep: label, item: step.disassemble, inventory: inventoryTypes(snap) });
      continue;
    }
    if (step.edge != null) {
      // Room edge via legal DOWN + confirm movement to the model destination.
      const crossed = await driveEdgeToMap(ctx, step.after.mapId, label, step.mapId);
      noteMap(crossed.mapsSeen);
      assert.deepEqual(inventoryTypes(crossed.snap), [...step.after.inv], `${label}: strict inventory after edge`);
      assert.deepEqual(tupleOf(crossed.snap), [...step.after.use], `${label}: useData after edge`);
      assertBanks(crossed.snap, step, `${label}:after`);
      assertPend(crossed.snap, step, `${label}:after`);
      ctx.record({ edgeStep: label, from: crossed.from, to: crossed.snap.mapId });
      continue;
    }
    if (step.select && step.select.pick == null) {
      // Choice opener: optional inline transfer (n=192) or normal arm
      // (n=158, n=253), then the real world input stops at the blocking
      // choice on the model choice-wait map. The answer is the NEXT step.
      const answer = ENDING7_NEW_STEPS[i + 1];
      assert.ok(answer && answer.choice != null, `${label}: opener needs its answer step next`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before investigate`);
      assertBanks(before, step, `${label}:before`);
      if (step.transferRow != null) {
        assert.ok(step.use != null, `${label}: inline transfer leg requires use`);
        const slot = inventoryTypes(before).indexOf(step.use);
        assert.ok(slot >= 0, `${label}: inline item ${step.use} present for transfer`);
        const entry = CHARACTERS[step.transferRow];
        assert.ok(entry, `${label}: known inline transfer row ${step.transferRow}`);
        await openTransfer(ctx, ITEM_NAMES[step.use], `${label}:open`);
        const done = await confirmTransferByRow(ctx, step.transferRow, `${label}:confirm`, [step.use, slot, entry.profile]);
        assert.deepEqual(tupleOf(done.snap), [step.use, slot, entry.profile], `${label}: inline transfer tuple`);
        ctx.record({ transferStep: label, row: step.transferRow, name: entry.name, tuple: tupleOf(done.snap) });
      } else if (step.use != null) {
        await armItemUse(ctx, ITEM_NAMES[step.use], `${label}:arm`, [step.use, inventoryTypes(before).indexOf(step.use), 0]);
      }
      const choice = await investigateWorldToSelect(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId }, `${label}:to-select`);
      noteMap(choice.mapsSeen);
      assert.equal(choice.stopped, 'select', `${label}: stops at the choice`);
      assert.equal(choice.snap.mapId, step.after.mapId, `${label}: choice waits on map ${step.after.mapId}`);
      assert.ok(
        isEnding7ChoiceBody(choice.snap.select, step.select.body),
        `${label}: choice body ${step.select.body} (got ${choice.snap.select?.bodyTextId ?? 'missing'})`,
      );
      assert.deepEqual([...(choice.snap.select?.options ?? []).map((o) => o.labelText)], servedChoiceLabels(choice.snap.mapId, [...step.select.labels]), `${label}: exact choice labels`);
      // The opened choice already owns the answer step's before-state.
      assert.deepEqual(inventoryTypes(choice.snap), [...answer.before.inv], `${label}: choice inventory matches answer before-state`);
      assert.deepEqual(tupleOf(choice.snap), [...answer.before.use], `${label}: choice useData matches answer before-state`);
      assertPend(choice.snap, step, `${label}:choice`);
      ctx.record({ choiceOpenStep: label, body: step.select.body, afterMap: choice.snap.mapId });
      continue;
    }
    if (step.choice != null) {
      // Choice answer: exact labels + exact pick through the native layer.
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before choice`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before choice`);
      assertBanks(before, step, `${label}:before`);
      const picked = step.select.labels[step.select.pick];
      assert.equal(picked, ending7VerifiedPick([...step.select.labels]), `${label}: pick is the verified route pick`);
      if (step.wait === 'select') {
        // Chained answer (n=240): the confirm lands on the NEXT blocking
        // choice (body 98) instead of leaving `select`.
        const next = ENDING7_NEW_STEPS[i + 1];
        assert.ok(next && next.choice != null, `${label}: chained answer needs its followup answer next`);
        const { tChoice } = await chooseExactOptionToSelect(ctx, `${label}:choice`, {
          expectLabels: [...step.select.labels],
          pickText: picked,
          nextLabels: [...next.select.labels],
          nextBody: next.select.body,
        });
        tChoices[step.n] = tChoice;
        ctx.record({ traceStep: ENDING7_CHOICE_TRACE[step.n], t: tChoice });
        ctx.record({ choiceStep: label, picked, chained: true });
        continue;
      }
      const { tChoice } = await chooseExactOption(ctx, `${label}:choice`, {
        expectLabels: [...step.select.labels],
        pickText: picked,
      });
      tChoices[step.n] = tChoice;
      ctx.record({ traceStep: ENDING7_CHOICE_TRACE[step.n], t: tChoice });
      const settled = await driveToIdle(ctx, { label: `${label}:settle` });
      noteMap(settled.mapsSeen);
      assert.equal(settled.snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      assert.deepEqual(inventoryTypes(settled.snap), [...step.after.inv], `${label}: strict inventory after choice`);
      assert.deepEqual(tupleOf(settled.snap), [...step.after.use], `${label}: useData after choice`);
      assertBanks(settled.snap, step, `${label}:after`);
      assertPend(settled.snap, step, `${label}:after`);
      ctx.record({ choiceStep: label, picked, afterMap: settled.snap.mapId });
      continue;
    }
    if (step.wait === 'gameover') {
      // Terminal inspect (n=268): real world click, then the drain runs
      // DIRECTLY into the typed gameover-3 boundary with the ending7
      // noter (never through driveToIdle). Handled inline; the loop ends.
      assert.equal(step.n, 268, `${label}: only the terminal step may wait on gameover`);
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before terminal inspect`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before terminal inspect`);
      assertBanks(before, step, `${label}:before`);
      const terminal = await driveTerminalInspectToGameover(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId }, `${label}:terminal`, {
        expectId: ENDING7_GAMEOVER_KIND,
      });
      noteMap(terminal.mapsSeen);
      assert.ok(terminal.endingSightings.length > 0, 'ending7: visible ending7 text sighted during drain');
      assert.ok(
        terminal.endingSightings.some((s) => s.includes(ENDING7_TEXT)),
        `ending7: exact ${ENDING7_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
      );
      assert.equal(terminal.snap.mapId, ENDING7_TERMINAL_MAP, 'ending7: terminal on map 114');
      assert.deepEqual(terminal.snap.pendingRequest, { type: 'gameover', id: ENDING7_GAMEOVER_KIND }, 'ending7: terminal pending gameover 3');
      assert.ok(
        isEnding7TerminalInventory(inventoryTypes(terminal.snap)),
        `ending7: terminal inventory exactly [29] (got [${inventoryTypes(terminal.snap)}])`,
      );
      assert.deepEqual(tupleOf(terminal.snap), [-1, -1, -1], 'ending7: terminal useData cleared');
      for (const [id, want] of Object.entries(ENDING7_TERMINAL_EVENTS)) {
        assert.equal(eventBit(terminal.snap, Number(id)), want, `ending7: terminal event ${id}`);
      }
      for (const [id, want] of Object.entries(ENDING7_TERMINAL_QUEST)) {
        assert.equal(switch2bit(terminal.snap, 'quest', Number(id)), want, `ending7: terminal quest ${id}`);
      }
      ctx.record({ terminalStep: label, via: terminal.via, sightings: [...terminal.endingSightings] });
      terminalSightings = [...terminal.endingSightings];
      break;
    }
    // Ordinary inspect: transferred tuples investigate directly (never a
    // normal arm afterwards, which would reset actor 0); normal use arms
    // protagonist actor 0 first; plain inspects directly.
    {
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), [...step.before.inv], `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), [...step.before.use], `${label}: useData before investigate`);
      assertBanks(before, step, `${label}:before`);
      if (step.transferred === true) {
        assert.ok(step.use !== undefined, `${label}: transferred leg requires use`);
      } else if (step.use !== undefined) {
        await armItemUse(ctx, ITEM_NAMES[step.use], `${label}:arm`, [step.use, inventoryTypes(before).indexOf(step.use), 0]);
      }
      const result = await investigateWorldLegal(ctx, { mapId: step.mapId, world: { ...step.world }, eventId: step.eventId, allowMinigame: false }, label);
      noteMap(result.mapsSeen);
      assert.equal(result.snap.mapId, step.after.mapId, `${label}: after map ${step.after.mapId}`);
      assert.deepEqual(tupleOf(result.snap), [...step.after.use], `${label}: useData after`);
      assert.deepEqual(inventoryTypes(result.snap), [...step.after.inv], `${label}: strict inventory after`);
      assertBanks(result.snap, step, `${label}:after`);
      assertPend(result.snap, step, `${label}:after`);
      ctx.record({ inspectStep: label, via: result.via, afterMap: result.snap.mapId });
    }
  }

  for (const n of [159, 185, 193, 209, 236, 240, 241, 254, 256]) {
    assert.ok(tChoices[n] != null, `ending7: choice n=${n} must have been answered`);
  }

  // Terminal re-read from the loop break above: re-observe the typed
  // boundary snapshot for the evidence phase (observation only).
  const terminalSnap = await needSnapshot(page, 'ending7-terminal-reread');
  assert.equal(terminalSnap.mapId, ENDING7_TERMINAL_MAP, 'ending7: terminal still on map 114');
  assert.deepEqual(terminalSnap.pendingRequest, { type: 'gameover', id: ENDING7_GAMEOVER_KIND }, 'ending7: terminal still pending gameover 3');

  // Actual native canvas terminal for kind 3: actually visible canvas,
  // hidden obsolete panel, zero manual buttons, matching current
  // inspector, plus one actual successful current paint receipt bound to
  // the same-observation identity. The retired offer travels only as a
  // canary (it must stay invisible); no heading/offer is ever required.
  // Observed only — never clicked.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'ending7-terminal', {
    expectId: ENDING7_GAMEOVER_KIND, mapId: ENDING7_TERMINAL_MAP, offerButton: RETIRED_OFFER_CANARY,
  });
  assert.equal(terminalUi.canvasVisible, true, 'ending7: native canvas actually visible');
  assert.equal(terminalUi.panelVisible, false, 'ending7: obsolete generic panel hidden');
  assert.deepEqual(terminalUi.buttons, [], 'ending7: no retired manual offer visible');
  assert.deepEqual(terminalUi.pending, { type: 'gameover', id: ENDING7_GAMEOVER_KIND }, 'ending7: terminal pending request');
  assert.ok(
    isEnding7TerminalReady(terminalUi),
    `ending7: native terminal receipt/identity not current (identity=${JSON.stringify(terminalUi.identity)} receipt=${JSON.stringify(terminalUi.receipt)})`,
  );
  await checkpointShot(ctx, 'ending7-terminal-gameover3');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'fresh-ending7-terminal-gameover3-ending7', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 114'), 'ending7: inspector shows map 114');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'ending7: inspector shows gameover wait');

  // Read-only FULL profile proof at the terminal: exact v1 envelope, the
  // actual observed options[5] preserved against the intermediate
  // observation (actual vs actual, never forced defaults), and endings
  // exactly [130,0,0] (ending-7 mask 128 newly set, ending 1 retained).
  // The runner's own context.storageState remains authoritative for the
  // final evidence gate.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'ending7: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'ending7: end profile parses');
  assert.equal(isEnding7ProfileEnvelope(storeAfter.value), true, 'ending7: end profile is the exact v1 envelope');
  assert.deepEqual(storeAfter.value?.endings, [...ENDING7_PROFILE_AFTER], `ending7: endings are [130,0,0] (got ${JSON.stringify(storeAfter.value?.endings)})`);
  assert.equal((storeAfter.value.endings[0] & 128), 128, 'ending7: ending-7 bit (mask 128) set');
  assert.equal((storeAfter.value.endings[0] & 2), 2, 'ending7: ending-1 bit (mask 2) retained');
  assert.ok(
    isEnding7OptionsPreserved(storeMid.value?.options, storeAfter.value?.options),
    'ending7: five options preserved from the intermediate observation to the terminal',
  );
  const finalStatus = await statusText(page);
  ctx.record({
    caseStep: 'ending7-terminal-gameover3-ending7',
    mapsSeen: [...mapsSeen],
    endings: storeAfter.value?.endings,
    options: [...storeAfter.value.options],
    status: finalStatus,
  });

  // Automatic GO3→MAIN-title resolution: the typed completion drain retires
  // the GO3 owner and mounts the MAIN rows by itself. Observe (never click,
  // resolve, or acknowledge). A never-completing GO, splash-only, pending,
  // or missing destination throws loudly instead of passing.
  const { stable: titleStable } = await awaitEnding7TitleDestination(ctx, 'ending7-title', {});
  const seam = await readEnding7CompletionSeam(page);
  assert.ok(
    isEnding7CompletionRetained(seam, terminalUi.receipt),
    `ending7: monotonic phase-9 completion from the GO3 owner at the title destination (identityPresent=${seam.identityPresent} receipts=${Array.isArray(seam.receipts) ? seam.receipts.length : 'none'})`,
  );
  const latestReceipt = latestEnding7CompletionReceipt(seam);
  await checkpointShot(ctx, 'ending7-title-destination');
  const tDestination = Date.now();
  ctx.record({ traceStep: 'fresh-ending7-title-destination', t: tDestination });
  // Verbatim CURRENT final readback: the retained GO3 site text from the
  // currently observed inspector text (the exact text the unchanged runner
  // re-reads at cleanup; non-announced hook, never #status text).
  const readback = ending7DestinationReadback(seam);

  // Profile storage preserved THROUGH the automatic destination: exact v1
  // envelope, endings still exactly [130,0,0], options still the actually
  // observed intermediate five. Read-only; any reset/truncation fails.
  const storeFinal = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeFinal.present, true, 'ending7: profile persisted through the title destination');
  assert.equal(storeFinal.parseError ?? null, null, 'ending7: destination profile parses');
  assert.equal(isEnding7ProfileEnvelope(storeFinal.value), true, 'ending7: destination profile is the exact v1 envelope');
  assert.deepEqual(storeFinal.value?.endings, [...ENDING7_PROFILE_AFTER], `ending7: destination endings are [130,0,0] (got ${JSON.stringify(storeFinal.value?.endings)})`);
  assert.ok(
    isEnding7OptionsPreserved(storeMid.value?.options, storeFinal.value?.options),
    'ending7: five options preserved through the title destination (actual vs actual)',
  );
  ctx.record({
    caseStep: 'ending7-title-destination',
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
    { step: 'fresh-ending7-auto-newcycle', t: tAutoNewcycle },
    { step: 'fresh-ending7-choice-dream-reality', t: tChoices[159] },
    { step: 'fresh-ending7-choice-method', t: tChoices[185] },
    { step: 'fresh-ending7-choice-wait-move', t: tChoices[193] },
    { step: 'fresh-ending7-choice-suspicion', t: tChoices[209] },
    { step: 'fresh-ending7-choice-culprit', t: tChoices[236] },
    { step: 'fresh-ending7-choice-think', t: tChoices[240] },
    { step: 'fresh-ending7-choice-passage', t: tChoices[241] },
    { step: 'fresh-ending7-choice-bind', t: tChoices[254] },
    { step: 'fresh-ending7-choice-tell', t: tChoices[256] },
    { step: 'fresh-ending7-terminal-gameover3-ending7', t: tTerminal },
    { step: 'fresh-ending7-title-destination', t: tDestination },
  ];
  const evidence = buildEnding7Evidence({
    trace,
    readback,
    sighting: terminalSightings.find((s) => s.includes(ENDING7_TEXT)) ?? null,
    receipt: terminalUi.receipt,
    identity: terminalUi.identity,
    latest: latestReceipt,
    destination: { status: titleStable.status, controls: [...titleStable.controls] },
  });
  return {
    mapsSeen: [...new Set(mapsSeen)],
    tAutoNewcycle,
    tChoices: { ...tChoices },
    tTerminal,
    tDestination,
    endingSightings: [...terminalSightings],
    intermediateStore: [...ENDING7_PROFILE_BEFORE],
    intermediateOptions: [...storeMid.value.options],
    storeAfter: storeAfter.value?.endings,
    storeFinal: storeFinal.value?.endings,
    finalOptions: [...storeFinal.value.options],
    destination: { status: titleStable.status, controls: [...titleStable.controls] },
    endingEvidence: [evidence],
  };
}
